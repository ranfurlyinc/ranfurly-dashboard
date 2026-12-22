import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  buildInvitationEmailContent,
  buildSafeInviteBaseUrl,
  buildSafeInviteUrl,
  checkRateLimit,
  extractBearerToken,
  fetchFirestoreDocWithBearer,
  getEmailProviderConfig,
  normalizeEmailServer,
  sendViaResend,
  verifyActiveAdministrator,
  verifyInvitationTokenBinding,
} from './invitation-email.ts';

interface MinimalRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface MinimalResponse {
  status(code: number): MinimalResponse;
  setHeader(name: string, value: string): unknown;
  json(payload: unknown): unknown;
}

const sendInvitationSchema = z.object({
  rawToken: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
  tokenHash: z.string().regex(/^[a-f0-9]{64}$/),
  recipientEmail: z.string().email().max(254),
  recipientName: z.string().trim().min(1).max(160).optional(),
  role: z.string().trim().min(1).max(80).optional(),
  department: z.string().trim().min(1).max(120).optional(),
});

function loadFirebaseAppletConfig(): { projectId: string; databaseId: string } {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
  if (!parsed.projectId) {
    throw new Error('Firebase project configuration is missing.');
  }
  return {
    projectId: parsed.projectId,
    databaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

function getHeader(req: MinimalRequest, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()] ?? req.headers[name];
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' ? value : undefined;
}

function applySecurityHeaders(res: MinimalResponse): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function mapAuthErrorStatus(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : 'Unauthorized';
  if (msg.startsWith('FORBIDDEN:')) {
    return { status: 403, message: msg.replace('FORBIDDEN: ', '') };
  }
  return { status: 401, message: 'Valid verified authentication is required.' };
}

export async function handleEmailStatusRequest(
  req: MinimalRequest,
  res: MinimalResponse
): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const idToken = extractBearerToken(getHeader(req, 'authorization'));
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const fb = loadFirebaseAppletConfig();
    await verifyActiveAdministrator(idToken, fb.projectId, fb.databaseId);
    const config = getEmailProviderConfig(process.env);
    res.status(200).json({
      configured: config.configured,
      provider: config.provider,
      fromConfigured: config.fromConfigured,
    });
  } catch (err) {
    const mapped = mapAuthErrorStatus(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
}

export async function handleSendInvitationEmailRequest(
  req: MinimalRequest,
  res: MinimalResponse
): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, status: 'failed', error: 'Method not allowed.' });
    return;
  }

  const idToken = extractBearerToken(getHeader(req, 'authorization'));
  if (!idToken) {
    res.status(401).json({ ok: false, status: 'failed', error: 'Authentication required.' });
    return;
  }

  let adminUid = '';
  let adminName = '';
  let fb: { projectId: string; databaseId: string };
  try {
    fb = loadFirebaseAppletConfig();
    const admin = await verifyActiveAdministrator(idToken, fb.projectId, fb.databaseId);
    adminUid = admin.user.uid;
    adminName = admin.adminName;
  } catch (err) {
    const mapped = mapAuthErrorStatus(err);
    res.status(mapped.status).json({ ok: false, status: 'failed', error: mapped.message });
    return;
  }

  const limit = checkRateLimit(`invite-email:${adminUid}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({
      ok: false,
      status: 'failed',
      error: `Too many invitation emails sent. Wait ${limit.retryAfterSec} seconds and try again.`,
    });
    return;
  }

  const parsed = sendInvitationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      status: 'failed',
      error: 'Invalid invitation email request payload.',
    });
    return;
  }

  const { rawToken, tokenHash, recipientEmail } = parsed.data;
  const normalizedRecipient = normalizeEmailServer(recipientEmail);

  if (!verifyInvitationTokenBinding(rawToken, tokenHash)) {
    res.status(400).json({
      ok: false,
      status: 'failed',
      error: 'Invitation token verification failed.',
    });
    return;
  }

  // Verify the invitation exists in Firestore as Pending, unexpired, and bound to this email
  const invitationDoc = await fetchFirestoreDocWithBearer(
    fb.projectId,
    fb.databaseId,
    `invitations/${tokenHash}`,
    idToken
  );
  if (!invitationDoc) {
    res.status(404).json({
      ok: false,
      status: 'failed',
      error: 'Pending invitation record was not found.',
    });
    return;
  }
  const storedStatus = typeof invitationDoc.status === 'string' ? invitationDoc.status : '';
  const storedEmail = normalizeEmailServer(invitationDoc.emailNormalized);
  const storedExpiresAt = typeof invitationDoc.expiresAt === 'string' ? invitationDoc.expiresAt : '';
  const expiryMs = new Date(storedExpiresAt).getTime();

  if (storedStatus !== 'Pending') {
    res.status(409).json({
      ok: false,
      status: 'failed',
      error: 'Only pending invitations can be emailed.',
    });
    return;
  }
  if (!storedEmail || storedEmail !== normalizedRecipient) {
    res.status(400).json({
      ok: false,
      status: 'failed',
      error: 'Recipient email does not match the invitation record.',
    });
    return;
  }
  if (Number.isNaN(expiryMs) || expiryMs <= Date.now()) {
    res.status(400).json({
      ok: false,
      status: 'failed',
      error: 'This invitation has already expired.',
    });
    return;
  }

  const emailConfig = getEmailProviderConfig(process.env);
  if (!emailConfig.configured) {
    res.status(503).json({
      ok: false,
      status: 'not_configured',
      error:
        'RESEND_API_KEY is not configured on this server. Copy the one-time link to send it manually.',
    });
    return;
  }

  const baseUrl = buildSafeInviteBaseUrl(
    process.env.APP_URL,
    getHeader(req, 'origin'),
    getHeader(req, 'x-forwarded-host'),
    getHeader(req, 'host')
  );
  if (!baseUrl) {
    res.status(400).json({
      ok: false,
      status: 'failed',
      error: 'Unable to determine a safe application URL for the invitation link.',
    });
    return;
  }

  const inviteUrl = buildSafeInviteUrl(baseUrl, rawToken);
  const emailContent = buildInvitationEmailContent({
    recipientName:
      (typeof invitationDoc.fullName === 'string' && invitationDoc.fullName) ||
      parsed.data.recipientName ||
      'Team Member',
    recipientEmail: storedEmail,
    role:
      (typeof invitationDoc.role === 'string' && invitationDoc.role) ||
      parsed.data.role ||
      'Team Member',
    department:
      (typeof invitationDoc.department === 'string' && invitationDoc.department) ||
      parsed.data.department ||
      'RanFurly Systems',
    invitedByName:
      (typeof invitationDoc.invitedByName === 'string' && invitationDoc.invitedByName) ||
      adminName,
    expiresAtIso: storedExpiresAt,
    inviteUrl,
  });

  const sendResult = await sendViaResend({
    apiKey: emailConfig.apiKey,
    from: emailConfig.fromAddress,
    to: storedEmail,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  if (!sendResult.ok) {
    const httpCode = sendResult.status === 'not_configured' ? 503 : 502;
    res.status(httpCode).json(sendResult);
    return;
  }

  res.status(200).json({
    ok: true,
    status: 'sent',
    messageId: sendResult.messageId,
  });
}
