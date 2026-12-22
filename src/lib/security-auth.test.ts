import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  buildInvitationLink,
  canAccessRoute,
  evaluateAccountAccess,
  evaluateInvitationAcceptance,
  generateInvitationToken,
  getEffectiveInvitationStatus,
  hashInvitationToken,
  isValidTokenFormat,
  needsLegacyApproval,
  normalizeEmail,
  resolveRolePermissions,
  sanitizeAuditDetails,
} from './security-auth';
import { ROLE_PERMISSIONS } from './crm-logic';

test('normalizeEmail performs strict trim and lowercase normalization', () => {
  assert.equal(normalizeEmail('  Alice.Smith@RanFurly.US '), 'alice.smith@ranfurly.us');
  assert.equal(normalizeEmail(null), '');
});

test('CSPRNG invitation tokens are unpredictable, valid format, and SHA-256 hashed', async () => {
  const t1 = generateInvitationToken();
  const t2 = generateInvitationToken();
  assert.notEqual(t1, t2);
  assert.equal(isValidTokenFormat(t1), true);
  assert.equal(isValidTokenFormat('short'), false);
  assert.equal(isValidTokenFormat('bad token with spaces!'), false);

  const h1 = await hashInvitationToken(t1);
  const h1Repeat = await hashInvitationToken(t1);
  const h2 = await hashInvitationToken(t2);
  assert.equal(h1.length, 64);
  assert.equal(h1, h1Repeat);
  assert.notEqual(h1, t1);
  assert.notEqual(h1, h2);

  const link = buildInvitationLink(t1, 'https://dashboard.ranfurly.us/');
  assert.ok(link.startsWith('https://dashboard.ranfurly.us/?invite='));
});

test('Security Test 1: Invited Google account with verified matching email succeeds', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  const res = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'new.hire@ranfurly.us',
      status: 'Pending',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'New.Hire@RanFurly.us',
    emailVerified: true,
    existingMember: null,
    nowMs: now,
  });
  assert.equal(res.allowed, true);
  assert.equal(res.code, 'ok');
});

test('Security Test 2: Uninvited Google account is denied access', () => {
  const res = evaluateAccountAccess({
    authEmail: 'stranger@gmail.com',
    emailVerified: true,
    memberRecord: null,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.reason, 'not_invited');
  assert.equal(res.effectiveRole, null);
});

test('Security Test 3: Different Google email cannot accept an invitation', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  const res = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'intended@ranfurly.us',
      status: 'Pending',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'attacker@gmail.com',
    emailVerified: true,
    existingMember: null,
    nowMs: now,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'email_mismatch');
});

test('Security Test 4: Expired invitation cannot be accepted', () => {
  const now = Date.parse('2026-12-29T00:00:00.000Z');
  const res = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'hire@ranfurly.us',
      status: 'Pending',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'hire@ranfurly.us',
    emailVerified: true,
    existingMember: null,
    nowMs: now,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'expired');
  assert.equal(getEffectiveInvitationStatus('Pending', '2026-12-28T12:00:00.000Z', now), 'Expired');
});

test('Security Test 5: Revoked invitation cannot be accepted', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  const res = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'hire@ranfurly.us',
      status: 'Revoked',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'hire@ranfurly.us',
    emailVerified: true,
    existingMember: null,
    nowMs: now,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'revoked');
});

test('Security Test 6: Already accepted invitation cannot be reused', () => {
  const now = Date.parse('2026-12-21T12:00:00.000Z');
  const res = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'hire@ranfurly.us',
      status: 'Accepted',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'hire@ranfurly.us',
    emailVerified: true,
    existingMember: null,
    nowMs: now,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'already_accepted');
});

test('Security Test 7 & 8: Suspended and revoked accounts are blocked from access and re-invite', () => {
  const suspended = evaluateAccountAccess({
    authEmail: 'user@ranfurly.us',
    emailVerified: true,
    memberRecord: { role: 'Business Development Executive', status: 'Suspended', active: false },
  });
  assert.equal(suspended.allowed, false);
  assert.equal(suspended.reason, 'suspended');

  const revoked = evaluateAccountAccess({
    authEmail: 'user@ranfurly.us',
    emailVerified: true,
    memberRecord: { role: 'Business Development Manager', status: 'Revoked', active: false },
  });
  assert.equal(revoked.allowed, false);
  assert.equal(revoked.reason, 'revoked');

  const reInvite = evaluateInvitationAcceptance({
    invitation: {
      emailNormalized: 'user@ranfurly.us',
      status: 'Pending',
      expiresAt: '2026-12-28T12:00:00.000Z',
    },
    authEmail: 'user@ranfurly.us',
    emailVerified: true,
    existingMember: { status: 'Suspended', active: false },
    nowMs: Date.parse('2026-12-21T12:00:00.000Z'),
  });
  assert.equal(reInvite.allowed, false);
  assert.equal(reInvite.code, 'existing_account_blocked');
});

test('Security Test 9: Non-admin cannot self-grant Administrator permissions via overrides', () => {
  const perms = resolveRolePermissions('Research Analyst', {
    'Research Analyst': { manageTeamAndConfig: true },
  });
  assert.equal(perms.manageTeamAndConfig, false);
  assert.equal(canAccessRoute('Research Analyst', 'admin-team', perms), false);
  assert.equal(canAccessRoute('Research Analyst', 'contracts', perms), false);
  assert.equal(canAccessRoute('Research Analyst', 'admin-audit', perms), false);
  assert.equal(canAccessRoute('Administrator', 'admin-team', ROLE_PERMISSIONS.Administrator), true);
});

test('Security Test 10: Legacy records missing explicit approval status are not auto-authorized', () => {
  assert.equal(needsLegacyApproval({ active: true }), true);
  const access = evaluateAccountAccess({
    authEmail: 'legacy@ranfurly.us',
    emailVerified: true,
    memberRecord: { role: 'Business Development Executive', active: true },
  });
  assert.equal(access.allowed, false);
  assert.equal(access.reason, 'pending_review');
});

test('Bootstrapped admin requires verified email', () => {
  const unverified = evaluateAccountAccess({
    authEmail: BOOTSTRAPPED_ADMIN_EMAIL,
    emailVerified: false,
    memberRecord: null,
  });
  assert.equal(unverified.allowed, false);
  assert.equal(unverified.reason, 'email_unverified');

  const verified = evaluateAccountAccess({
    authEmail: BOOTSTRAPPED_ADMIN_EMAIL.toUpperCase(),
    emailVerified: true,
    memberRecord: null,
  });
  assert.equal(verified.allowed, true);
  assert.equal(verified.isBootstrappedAdmin, true);
});

test('Audit sanitizer redacts raw tokens and invite query strings', () => {
  const raw = generateInvitationToken();
  const out = sanitizeAuditDetails(`Created invite https://dashboard.ranfurly.us/?invite=${raw} token=${raw}`, raw);
  assert.equal(out.includes(raw), false);
  assert.ok(out.includes('[REDACTED_TOKEN]'));
});
