import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  buildInvitationEmailContent,
  buildSafeInviteBaseUrl,
  buildSafeInviteUrl,
  checkRateLimit,
  decodeFirestoreFields,
  escapeHtml,
  getEmailProviderConfig,
  validateSenderAddress,
  verifyFirebaseIdToken,
  verifyInvitationTokenBinding,
} from './invitation-email.ts';

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test('escapeHtml neutralizes HTML and attribute injection characters', () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script>'&`),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&#39;&amp;'
  );
});

test('getEmailProviderConfig ignores empty and placeholder API keys', () => {
  assert.equal(getEmailProviderConfig({}).configured, false);
  assert.equal(getEmailProviderConfig({ RESEND_API_KEY: 'MY_RESEND_API_KEY' }).configured, false);
  assert.equal(getEmailProviderConfig({ RESEND_API_KEY: 'short' }).configured, false);
  const configured = getEmailProviderConfig({
    RESEND_API_KEY: 're_test_valid_1234567890',
    INVITE_EMAIL_FROM: 'RanFurly CRM <noreply@ranfurly.us>',
  });
  assert.equal(configured.configured, true);
  assert.equal(configured.provider, 'resend');
  assert.equal(configured.fromConfigured, true);
  assert.equal(configured.fromAddress, 'RanFurly CRM <noreply@ranfurly.us>');

  const quoted = getEmailProviderConfig({
    RESEND_API_KEY: '"re_test_quoted_1234567890"',
    INVITE_EMAIL_FROM: "'RanFurly CRM <noreply@ranfurly.us>'",
  });
  assert.equal(quoted.configured, true);
  assert.equal(quoted.apiKey, 're_test_quoted_1234567890');
  assert.equal(quoted.fromConfigured, true);
  assert.equal(quoted.fromAddress, 'RanFurly CRM <noreply@ranfurly.us>');
});

test('validateSenderAddress rejects header injection and malformed addresses', () => {
  assert.equal(validateSenderAddress('noreply@ranfurly.us'), 'noreply@ranfurly.us');
  assert.equal(
    validateSenderAddress('RanFurly CRM <noreply@ranfurly.us>'),
    'RanFurly CRM <noreply@ranfurly.us>'
  );
  assert.equal(validateSenderAddress('bad\r\nBcc: attacker@evil.com'), null);
  assert.equal(validateSenderAddress('not-an-email'), null);
});

test('verifyInvitationTokenBinding enforces SHA-256 hash match', () => {
  const rawToken = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AaBbCc';
  const expectedHash = createHash('sha256').update(rawToken, 'utf8').digest('hex');
  assert.equal(verifyInvitationTokenBinding(rawToken, expectedHash), true);
  assert.equal(verifyInvitationTokenBinding(`${rawToken}x`, expectedHash), false);
  assert.equal(verifyInvitationTokenBinding('short', expectedHash), false);
  assert.equal(verifyInvitationTokenBinding(rawToken, '0'.repeat(64)), false);
});

test('buildSafeInviteBaseUrl prefers APP_URL and rejects unsafe schemes', () => {
  assert.equal(
    buildSafeInviteBaseUrl('https://dashboard.ranfurly.us/some/path', 'https://evil.example'),
    'https://dashboard.ranfurly.us'
  );
  assert.equal(
    buildSafeInviteBaseUrl('javascript:alert(1)', 'https://dashboard.ranfurly.us'),
    'https://dashboard.ranfurly.us'
  );
  assert.equal(
    buildSafeInviteBaseUrl('MY_APP_URL', undefined, 'dashboard.ranfurly.us'),
    'https://dashboard.ranfurly.us'
  );
  assert.equal(
    buildSafeInviteBaseUrl('', undefined, 'localhost:3000'),
    'http://localhost:3000'
  );
  assert.equal(buildSafeInviteBaseUrl('http://public.example.com'), null);
  assert.equal(
    buildSafeInviteUrl('https://dashboard.ranfurly.us', 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'),
    'https://dashboard.ranfurly.us/?invite=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'
  );
});

test('buildInvitationEmailContent escapes untrusted strings in HTML and includes text fallback', () => {
  const email = buildInvitationEmailContent({
    recipientName: '<img src=x onerror=alert(1)>',
    recipientEmail: 'alice@ranfurly.us',
    role: 'Research Analyst',
    department: 'Strategy & <Ops>',
    invitedByName: 'Admin "One"',
    expiresAtIso: '2026-12-30T23:59:59.000Z',
    inviteUrl: 'https://dashboard.ranfurly.us/?invite=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
  });
  assert.ok(!email.html.includes('<img src=x'));
  assert.ok(email.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(email.html.includes('Strategy &amp; &lt;Ops&gt;'));
  assert.ok(email.html.includes('Admin &quot;One&quot;'));
  assert.ok(email.text.includes('https://dashboard.ranfurly.us/?invite=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'));
});

test('decodeFirestoreFields decodes REST value types cleanly', () => {
  const decoded = decodeFirestoreFields({
    status: { stringValue: 'Pending' },
    active: { booleanValue: true },
    resentCount: { integerValue: '2' },
    expiresAt: { timestampValue: '2026-12-30T23:59:59Z' },
  });
  assert.deepEqual(decoded, {
    status: 'Pending',
    active: true,
    resentCount: 2,
    expiresAt: '2026-12-30T23:59:59Z',
  });
});

test('checkRateLimit caps repeated sends per window', () => {
  const key = `test-limit-${Math.random()}`;
  const t0 = 1_000_000;
  assert.equal(checkRateLimit(key, 2, 60_000, t0).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000, t0 + 1000).allowed, true);
  const blocked = checkRateLimit(key, 2, 60_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);
  assert.equal(checkRateLimit(key, 2, 60_000, t0 + 61_000).allowed, true);
});

test('verifyFirebaseIdToken validates RS256 signature, issuer, audience, expiry, and emailVerified', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const projectId = 'gen-lang-client-test';
  const nowSec = 1_700_000_000;

  const makeJwt = (header: Record<string, unknown>, payload: Record<string, unknown>) => {
    const h = toBase64Url(JSON.stringify(header));
    const p = toBase64Url(JSON.stringify(payload));
    const sig = sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey);
    return `${h}.${p}.${toBase64Url(sig)}`;
  };

  const validJwt = makeJwt(
    { alg: 'RS256', kid: 'test-kid' },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-123',
      email: 'Admin@RanFurly.us',
      email_verified: true,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    }
  );
  const verified = await verifyFirebaseIdToken(validJwt, projectId, {
    certsOverride: { 'test-kid': publicPem },
    nowEpochSec: nowSec,
  });
  assert.equal(verified.uid, 'uid-123');
  assert.equal(verified.email, 'admin@ranfurly.us');

  const expiredJwt = makeJwt(
    { alg: 'RS256', kid: 'test-kid' },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-123',
      email: 'admin@ranfurly.us',
      email_verified: true,
      iat: nowSec - 7200,
      exp: nowSec - 1,
    }
  );
  await assert.rejects(() =>
    verifyFirebaseIdToken(expiredJwt, projectId, {
      certsOverride: { 'test-kid': publicPem },
      nowEpochSec: nowSec,
    })
  );

  const unverifiedJwt = makeJwt(
    { alg: 'RS256', kid: 'test-kid' },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-123',
      email: 'admin@ranfurly.us',
      email_verified: false,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    }
  );
  await assert.rejects(() =>
    verifyFirebaseIdToken(unverifiedJwt, projectId, {
      certsOverride: { 'test-kid': publicPem },
      nowEpochSec: nowSec,
    })
  );

  const wrongAudJwt = makeJwt(
    { alg: 'RS256', kid: 'test-kid' },
    {
      aud: 'other-project',
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-123',
      email: 'admin@ranfurly.us',
      email_verified: true,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    }
  );
  await assert.rejects(() =>
    verifyFirebaseIdToken(wrongAudJwt, projectId, {
      certsOverride: { 'test-kid': publicPem },
      nowEpochSec: nowSec,
    })
  );
});
