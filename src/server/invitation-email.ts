import { createHash, createVerify, timingSafeEqual } from 'node:crypto';

export interface EmailProviderConfig {
  configured: boolean;
  provider: 'resend' | null;
  apiKey: string;
  fromAddress: string;
  fromConfigured: boolean;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface InvitationEmailInput {
  recipientName: string;
  recipientEmail: string;
  role: string;
  department: string;
  invitedByName: string;
  expiresAtIso: string;
  inviteUrl: string;
}

export interface ResendSendResult {
  ok: boolean;
  status: 'sent' | 'failed' | 'not_configured';
  messageId?: string;
  error?: string;
}

const DEFAULT_FROM_ADDRESS = 'RanFurly CRM <onboarding@resend.dev>';
const GOOGLE_X509_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const TOKEN_HASH_REGEX = /^[a-f0-9]{64}$/;
const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{32,128}$/;
const EMAIL_REGEX = /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/;
const PLACEHOLDER_KEYS = new Set([
  '',
  'MY_RESEND_API_KEY',
  'YOUR_RESEND_API_KEY',
  'REPLACE_ME',
  'CHANGE_ME',
]);

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
const rateBuckets = new Map<string, number[]>();

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeEmailServer(email: unknown): string {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmailServer(email);
  return clean.length >= 5 && clean.length <= 254 && !/[\r\n]/.test(clean) && EMAIL_REGEX.test(clean);
}

export function validateSenderAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 200 || /[\r\n]/.test(trimmed)) return null;
  // Support "Display Name <user@domain.com>" or bare "user@domain.com"
  const angleMatch = trimmed.match(/^([^<>]{1,100})<([^<>]+)>$/);
  if (angleMatch) {
    const emailPart = angleMatch[2].trim();
    return isValidEmailAddress(emailPart) ? trimmed : null;
  }
  return isValidEmailAddress(trimmed) ? trimmed : null;
}

function stripSurroundingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getEmailProviderConfig(
  env: Record<string, string | undefined>
): EmailProviderConfig {
  const rawKey = stripSurroundingQuotes(env.RESEND_API_KEY || '');
  const isRealKey =
    rawKey.length >= 10 &&
    !PLACEHOLDER_KEYS.has(rawKey.toUpperCase()) &&
    !/\s/.test(rawKey);
  const validatedFrom = validateSenderAddress(stripSurroundingQuotes(env.INVITE_EMAIL_FROM || ''));
  return {
    configured: isRealKey,
    provider: isRealKey ? 'resend' : null,
    apiKey: isRealKey ? rawKey : '',
    fromAddress: validatedFrom || DEFAULT_FROM_ADDRESS,
    fromConfigured: Boolean(validatedFrom),
  };
}

export function verifyInvitationTokenBinding(rawToken: unknown, tokenHash: unknown): boolean {
  if (typeof rawToken !== 'string' || typeof tokenHash !== 'string') return false;
  if (!TOKEN_FORMAT_REGEX.test(rawToken) || !TOKEN_HASH_REGEX.test(tokenHash)) return false;
  const computedHex = createHash('sha256').update(rawToken, 'utf8').digest('hex');
  const a = Buffer.from(computedHex, 'utf8');
  const b = Buffer.from(tokenHash, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function isAllowedOriginUrl(candidate: string): string | null {
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    // Only allow HTTP for explicit local dev hosts
    if (
      parsed.protocol === 'http:' &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      host !== '[::1]'
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function buildSafeInviteBaseUrl(
  appUrlEnv?: string,
  originHeader?: string,
  forwardedHostHeader?: string,
  hostHeader?: string
): string | null {
  const cleanEnv = (appUrlEnv || '').trim();
  if (cleanEnv && cleanEnv !== 'MY_APP_URL') {
    const envOrigin = isAllowedOriginUrl(cleanEnv);
    if (envOrigin) return envOrigin;
  }
  if (originHeader) {
    const headerOrigin = isAllowedOriginUrl(originHeader.trim());
    if (headerOrigin) return headerOrigin;
  }
  const rawHost = (forwardedHostHeader || hostHeader || '').split(',')[0].trim();
  if (rawHost && /^[a-zA-Z0-9.:-]+$/.test(rawHost)) {
    const isLocal =
      rawHost.startsWith('localhost') ||
      rawHost.startsWith('127.0.0.1') ||
      rawHost.startsWith('[::1]');
    const protocol = isLocal ? 'http' : 'https';
    return isAllowedOriginUrl(`${protocol}://${rawHost}`);
  }
  return null;
}

export function buildSafeInviteUrl(baseUrl: string, rawToken: string): string {
  const validOrigin = isAllowedOriginUrl(baseUrl);
  if (!validOrigin) {
    throw new Error('Invalid application base URL.');
  }
  if (!TOKEN_FORMAT_REGEX.test(rawToken)) {
    throw new Error('Invalid invitation token format.');
  }
  const url = new URL('/', validOrigin);
  url.searchParams.set('invite', rawToken);
  return url.toString();
}

export function buildInvitationEmailContent(input: InvitationEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(input.recipientName.trim() || 'Team Member');
  const safeEmail = escapeHtml(normalizeEmailServer(input.recipientEmail));
  const safeRole = escapeHtml(input.role.trim());
  const safeDept = escapeHtml(input.department.trim() || 'RanFurly Systems');
  const safeInviter = escapeHtml(input.invitedByName.trim() || 'RanFurly Administrator');
  const parsedExpiry = new Date(input.expiresAtIso);
  const formattedExpiry = Number.isNaN(parsedExpiry.getTime())
    ? input.expiresAtIso
    : parsedExpiry.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      }) + ' UTC';
  const safeExpiry = escapeHtml(formattedExpiry);
  const safeUrl = escapeHtml(input.inviteUrl);

  const subject = `You're invited to RanFurly Systems CRM (${input.role.trim().replace(/[\r\n]/g, ' ')})`;

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f7f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Montserrat,Roboto,Helvetica,Arial,sans-serif;color:#212121;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f7f5f2;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e0e0e0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 32px;border-bottom:1px solid #eeece9;background-color:#faf9f7;">
                <span style="font-size:20px;font-weight:800;letter-spacing:-0.03em;color:#b7472a;">ranfurly<span style="color:#d9765e;">.</span></span>
                <span style="float:right;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6e6c69;line-height:26px;">Private Internal Workspace</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#b7472a;">Invitation-Only Access</p>
                <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#212121;">Welcome to RanFurly Systems CRM</h1>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#3d3a36;">
                  Hi ${safeName},<br /><br />
                  ${safeInviter} has invited you to join the RanFurly Systems CRM &amp; Business Development Platform.
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f7f5f2;border:1px solid #e0e0e0;border-radius:8px;margin-bottom:24px;">
                  <tr>
                    <td style="padding:14px 18px;font-size:13px;line-height:1.7;color:#35322e;">
                      <strong>Assigned Role:</strong> ${safeRole}<br />
                      <strong>Department:</strong> ${safeDept}<br />
                      <strong>Authorized Email:</strong> ${safeEmail}<br />
                      <strong>Link Expires:</strong> ${safeExpiry}
                    </td>
                  </tr>
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                  <tr>
                    <td style="border-radius:8px;background-color:#b7472a;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">
                        Accept Invitation &amp; Sign in with Google
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#575552;">
                  For your security, this single-use link only activates access when you sign in with the exact verified Google account (<strong>${safeEmail}</strong>) before the expiration date. Do not forward this email.
                </p>
                <p style="margin:0;font-size:11px;line-height:1.5;color:#6e6c69;word-break:break-all;">
                  If the button does not work, copy and paste this link into your browser:<br />
                  <a href="${safeUrl}" style="color:#b7472a;">${safeUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#faf9f7;border-top:1px solid #eeece9;font-size:11px;color:#6e6c69;">
                RanFurly Systems, Inc. &middot; Internal Security Notice<br />
                If you were not expecting this invitation, you may safely ignore this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${input.recipientName.trim() || 'Team Member'},`,
    '',
    `${input.invitedByName.trim() || 'RanFurly Administrator'} has invited you to join RanFurly Systems CRM.`,
    '',
    `Assigned Role: ${input.role.trim()}`,
    `Department: ${input.department.trim() || 'RanFurly Systems'}`,
    `Authorized Email: ${normalizeEmailServer(input.recipientEmail)}`,
    `Expires: ${formattedExpiry}`,
    '',
    `Accept your single-use invitation here:`,
    input.inviteUrl,
    '',
    `Security Notice: Sign in with the exact verified Google account (${normalizeEmailServer(input.recipientEmail)}) before the link expires. Do not forward this link.`,
    '',
    `RanFurly Systems, Inc.`,
  ].join('\n');

  return { subject, html, text };
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function fetchGooglePublicCerts(
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetchImpl(GOOGLE_X509_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 60), 21600) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
  options?: {
    certsOverride?: Record<string, string>;
    nowEpochSec?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<VerifiedFirebaseToken> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing authentication token.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson(headerSeg);
  const payload = decodeBase64UrlJson(payloadSeg);
  if (!header || !payload) {
    throw new Error('Unable to parse authentication token.');
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const nowSec = options?.nowEpochSec ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.aud !== projectId) {
    throw new Error('Authentication token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Authentication token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Authentication token subject is missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Authentication token issued-at time is invalid.');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new Error('A verified email address is required.');
  }

  const certs =
    options?.certsOverride ?? (await fetchGooglePublicCerts(options?.fetchImpl ?? fetch));
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Authentication token signing key not recognized.');
  }

  const signature = Buffer.from(sigSeg.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();
  if (!verifier.verify(pem, signature)) {
    throw new Error('Authentication token signature verification failed.');
  }

  return {
    uid: payload.sub,
    email: normalizeEmailServer(payload.email),
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}

function decodeFirestoreValue(value: Record<string, unknown> | undefined): unknown {
  if (!value) return undefined;
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('nullValue' in value) return null;
  if ('mapValue' in value) {
    const map = value.mapValue as { fields?: Record<string, Record<string, unknown>> };
    return decodeFirestoreFields(map?.fields);
  }
  return undefined;
}

export function decodeFirestoreFields(
  fields: Record<string, Record<string, unknown>> | undefined
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return result;
  for (const [key, val] of Object.entries(fields)) {
    result[key] = decodeFirestoreValue(val);
  }
  return result;
}

export async function fetchFirestoreDocWithBearer(
  projectId: string,
  databaseId: string,
  docPath: string,
  idToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, unknown> | null> {
  const safeDb = databaseId && databaseId.trim() ? databaseId.trim() : '(default)';
  const safePath = docPath
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(safeDb)}/documents/${safePath}`;

  const resp = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (resp.status === 404 || resp.status === 403) {
    return null;
  }
  if (!resp.ok) {
    throw new Error(`Unable to verify authorization record (status ${resp.status}).`);
  }
  const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
  return decodeFirestoreFields(json.fields);
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests = 20,
  windowMs = 10 * 60 * 1000,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const cutoff = nowMs - windowMs;
  const timestamps = (rateBuckets.get(bucketKey) || []).filter((t) => t > cutoff);
  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateBuckets.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(nowMs);
  rateBuckets.set(bucketKey, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

export async function sendViaResend(
  params: {
    apiKey: string;
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<ResendSendResult> {
  if (!params.apiKey) {
    return {
      ok: false,
      status: 'not_configured',
      error: 'Email delivery is not configured on this server.',
    };
  }
  try {
    const resp = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: { message?: string };
    };
    if (!resp.ok) {
      const providerMsg =
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.error?.message === 'string'
          ? data.error.message
          : `Email provider rejected request (HTTP ${resp.status}).`;
      const baseMsg = providerMsg.replace(/re_[A-Za-z0-9_-]{8,}/g, '[redacted]').slice(0, 180);
      const sanitizedMsg =
        resp.status === 401
          ? `${baseMsg}. Ensure RESEND_API_KEY is an active Resend key starting with "re_" (with Sending access and no quotes/spaces), then redeploy or restart.`
          : baseMsg;
      return {
        ok: false,
        status: 'failed',
        error: sanitizedMsg,
      };
    }
    return {
      ok: true,
      status: 'sent',
      messageId: typeof data?.id === 'string' ? data.id : undefined,
    };
  } catch {
    return {
      ok: false,
      status: 'failed',
      error: 'Could not reach the email delivery service. Please share the link manually.',
    };
  }
}

export function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

export async function verifyActiveAdministrator(
  idToken: string,
  projectId: string,
  databaseId: string
): Promise<{ user: VerifiedFirebaseToken; adminName: string }> {
  const verifiedUser = await verifyFirebaseIdToken(idToken, projectId);
  const member = await fetchFirestoreDocWithBearer(
    projectId,
    databaseId,
    `team_members/${verifiedUser.uid}`,
    idToken
  );
  if (!member) {
    throw new Error('FORBIDDEN: Administrator directory record not found.');
  }
  const status = typeof member.status === 'string' ? member.status : '';
  const isActive = member.active === true && status === 'Active';
  const isAdmin = member.role === 'Administrator';
  if (!isActive || !isAdmin) {
    throw new Error('FORBIDDEN: Active Administrator access is required.');
  }
  const adminName =
    typeof member.fullName === 'string' && member.fullName.trim()
      ? member.fullName.trim()
      : verifiedUser.name || verifiedUser.email;
  return { user: verifiedUser, adminName };
}
