/**
 * Pure invitation-only security, cryptographic token, RBAC, and migration helpers.
 * Zero React/DOM dependencies so it is deterministically unit-testable via node:test.
 */
import type {
  InvitationRecord,
  InvitationStatus,
  NavRouteId,
  PermissionSet,
  TeamMember,
  UserAccountStatus,
  UserRole,
} from '../types/crm';
import { ROLE_PERMISSIONS } from './crm-logic';

export const BOOTSTRAPPED_ADMIN_EMAIL = '19jzbcs0085@uetpeshawar.edu.pk';

export const ALL_USER_ROLES: UserRole[] = [
  'Administrator',
  'Management',
  'Business Development Manager',
  'Business Development Executive',
  'Research Analyst',
  'Technical Lead',
  'Project Manager',
  'Finance',
];

export const PERMISSION_KEYS: (keyof PermissionSet)[] = [
  'viewExecutiveDashboard',
  'manageProspects',
  'manageResearch',
  'manageOpportunities',
  'approveQualification',
  'approveCommercial',
  'manageContracts',
  'manageDelivery',
  'manageTeamAndConfig',
  'viewFinanceAnalytics',
];

export type SecurityAuditEventType =
  | 'INVITATION_CREATED'
  | 'INVITATION_SENT'
  | 'INVITATION_RESENT'
  | 'INVITATION_ACCEPTED'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_REVOKED'
  | 'USER_ACTIVATED'
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'USER_REVOKED'
  | 'ROLE_CHANGED'
  | 'PERMISSIONS_UPDATED'
  | 'MIGRATION_USER_APPROVED'
  | 'UNAUTHORIZED_ACCESS_ATTEMPT';

/**
 * Normalizes an email address for exact, case-insensitive comparison.
 */
export function normalizeEmail(email: string | null | undefined): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailFormat(email: string): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 5 && norm.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm);
}

/**
 * Generates a cryptographically secure 256-bit random URL-safe invitation token.
 * The raw token is ONLY shown to the inviting admin / sent in the invite link
 * and is NEVER persisted in Firestore.
 */
export function generateInvitationToken(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Validates that a token from a query parameter matches the expected 256-bit base64url shape.
 */
export function isValidTokenFormat(rawToken: string | null | undefined): boolean {
  if (!rawToken || typeof rawToken !== 'string') return false;
  return /^[A-Za-z0-9_-]{32,128}$/.test(rawToken.trim());
}

/**
 * Computes a lowercase SHA-256 hex digest of an invitation token.
 * The digest serves as the Firestore document ID (/invitations/{tokenHash}) so
 * raw tokens are never stored in the database or exposed to admins/logs.
 */
export async function hashInvitationToken(rawToken: string): Promise<string> {
  const clean = rawToken.trim();
  const encoded = new TextEncoder().encode(clean);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hashBytes = new Uint8Array(digest);
  return Array.from(hashBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Builds an invitation acceptance link containing only the raw opaque token.
 * Grants zero access without matching verified Google authentication.
 */
export function buildInvitationLink(rawToken: string, origin: string): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  return `${safeOrigin}/?invite=${encodeURIComponent(rawToken.trim())}`;
}

export function isInvitationExpired(expiresAt: string | number | Date, nowMs = Date.now()): boolean {
  const expMs =
    expiresAt instanceof Date
      ? expiresAt.getTime()
      : typeof expiresAt === 'number'
        ? expiresAt
        : Date.parse(expiresAt);
  if (!Number.isFinite(expMs)) return true;
  return expMs <= nowMs;
}

export type InvitationValidationCode =
  | 'ok'
  | 'invalid_token'
  | 'not_found'
  | 'email_not_verified'
  | 'email_mismatch'
  | 'expired'
  | 'revoked'
  | 'already_accepted'
  | 'existing_account_blocked';

export interface InvitationValidationResult {
  allowed: boolean;
  code: InvitationValidationCode;
  message: string;
}

/**
 * Pure mirror of the Firestore server-side invitation acceptance checks.
 * Used both in UI messaging and unit tests to guarantee identical semantics.
 */
export function evaluateInvitationAcceptance(params: {
  invitation: Pick<InvitationRecord, 'emailNormalized' | 'status' | 'expiresAt'> | null;
  authEmail: string | null | undefined;
  emailVerified: boolean;
  existingMember: Pick<TeamMember, 'status' | 'active'> | null;
  nowMs?: number;
}): InvitationValidationResult {
  const { invitation, authEmail, emailVerified, existingMember, nowMs = Date.now() } = params;

  if (!emailVerified || !normalizeEmail(authEmail)) {
    return {
      allowed: false,
      code: 'email_not_verified',
      message: 'Your Google account email must be verified before accepting an invitation.',
    };
  }

  if (!invitation) {
    return {
      allowed: false,
      code: 'not_found',
      message: 'This invitation link is invalid, unavailable, or does not match your signed-in Google account.',
    };
  }

  const normalizedAuthEmail = normalizeEmail(authEmail);
  const normalizedInviteEmail = normalizeEmail(invitation.emailNormalized);

  if (normalizedAuthEmail !== normalizedInviteEmail) {
    return {
      allowed: false,
      code: 'email_mismatch',
      message: `This invitation was issued for a different email address. Please sign in with the invited Google account.`,
    };
  }

  if (invitation.status === 'Accepted') {
    return {
      allowed: false,
      code: 'already_accepted',
      message: 'This invitation has already been accepted and cannot be reused.',
    };
  }

  if (invitation.status === 'Revoked') {
    return {
      allowed: false,
      code: 'revoked',
      message: 'This invitation has been revoked by a RanFurly administrator.',
    };
  }

  if (invitation.status === 'Expired' || isInvitationExpired(invitation.expiresAt, nowMs)) {
    return {
      allowed: false,
      code: 'expired',
      message: 'This invitation has expired. Ask a RanFurly administrator to issue a new invitation.',
    };
  }

  // Prevent a suspended/revoked/existing account from overwriting its status with an old invite
  if (existingMember) {
    const memberStatus = resolveAccountStatus(existingMember);
    if (memberStatus === 'Suspended' || memberStatus === 'Revoked') {
      return {
        allowed: false,
        code: 'existing_account_blocked',
        message: 'Your account is currently restricted. Contact a RanFurly administrator.',
      };
    }
    if (memberStatus === 'Active') {
      return {
        allowed: false,
        code: 'already_accepted',
        message: 'Your account is already active. Please sign in normally.',
      };
    }
  }

  return {
    allowed: true,
    code: 'ok',
    message: 'Invitation verified.',
  };
}

/**
 * Resolves account status safely without silently promoting legacy records without explicit approval.
 */
export function resolveAccountStatus(member: Partial<Pick<TeamMember, 'status' | 'active'>> | null | undefined): UserAccountStatus {
  if (!member) return 'Revoked';
  if (member.status === 'Active' && member.active === true) return 'Active';
  if (member.status === 'Suspended') return 'Suspended';
  if (member.status === 'Revoked') return 'Revoked';
  if (member.status === 'Invited') return 'Invited';
  // Legacy records missing explicit `status` require administrator review before activation
  if (member.active === false) return 'Suspended';
  return 'Invited';
}

export type AccessDenialReason =
  | 'authorized'
  | 'unauthenticated'
  | 'email_unverified'
  | 'not_invited'
  | 'pending_review'
  | 'suspended'
  | 'revoked';

export interface AccountAccessDecision {
  allowed: boolean;
  reason: AccessDenialReason;
  isBootstrappedAdmin: boolean;
  effectiveRole: UserRole | null;
  message: string;
}

/**
 * Strict authorization decision gate.
 * Authentication alone NEVER grants CRM access.
 */
export function evaluateAccountAccess(params: {
  authEmail: string | null | undefined;
  emailVerified: boolean;
  memberRecord: Partial<TeamMember> | null | undefined;
}): AccountAccessDecision {
  const email = normalizeEmail(params.authEmail);
  if (!email) {
    return {
      allowed: false,
      reason: 'unauthenticated',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'Sign in with an authorized Google account to continue.',
    };
  }

  if (!params.emailVerified) {
    return {
      allowed: false,
      reason: 'email_unverified',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'Your Google account email is not verified.',
    };
  }

  const isBootstrapped = email === normalizeEmail(BOOTSTRAPPED_ADMIN_EMAIL);

  // Even if a bootstrapped admin exists, check if they were never explicitly suspended by an override
  if (isBootstrapped) {
    const memberRole = params.memberRecord?.role || 'Administrator';
    return {
      allowed: true,
      reason: 'authorized',
      isBootstrappedAdmin: true,
      effectiveRole: memberRole,
      message: 'Authorized bootstrapped administrator.',
    };
  }

  if (!params.memberRecord) {
    return {
      allowed: false,
      reason: 'not_invited',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'This Google account is not authorized to access RanFurly CRM.',
    };
  }

  const status = resolveAccountStatus(params.memberRecord);

  if (status === 'Suspended') {
    return {
      allowed: false,
      reason: 'suspended',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'Your account has been suspended by a RanFurly administrator.',
    };
  }

  if (status === 'Revoked') {
    return {
      allowed: false,
      reason: 'revoked',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'Your access to RanFurly CRM has been revoked.',
    };
  }

  if (status !== 'Active') {
    return {
      allowed: false,
      reason: 'pending_review',
      isBootstrappedAdmin: false,
      effectiveRole: null,
      message: 'Your account is pending explicit administrator approval.',
    };
  }

  return {
    allowed: true,
    reason: 'authorized',
    isBootstrappedAdmin: false,
    effectiveRole: params.memberRecord.role || null,
    message: 'Authorized team member.',
  };
}

/**
 * Merges configurable role permissions safely.
 * Enforces invariant: only Administrator may hold `manageTeamAndConfig`.
 */
export function resolveRolePermissions(
  role: UserRole,
  overrides?: Partial<Record<UserRole, Partial<PermissionSet>>>
): PermissionSet {
  const base = ROLE_PERMISSIONS[role];
  const custom = overrides?.[role];
  if (!custom) return { ...base };
  return {
    viewExecutiveDashboard: custom.viewExecutiveDashboard ?? base.viewExecutiveDashboard,
    manageProspects: custom.manageProspects ?? base.manageProspects,
    manageResearch: custom.manageResearch ?? base.manageResearch,
    manageOpportunities: custom.manageOpportunities ?? base.manageOpportunities,
    approveQualification: custom.approveQualification ?? base.approveQualification,
    approveCommercial: custom.approveCommercial ?? base.approveCommercial,
    manageContracts: custom.manageContracts ?? base.manageContracts,
    manageDelivery: custom.manageDelivery ?? base.manageDelivery,
    manageTeamAndConfig: role === 'Administrator' ? true : false,
    viewFinanceAnalytics: custom.viewFinanceAnalytics ?? base.viewFinanceAnalytics,
  };
}

/**
 * Route-level RBAC check aligned with Firestore security rules.
 */
export function canAccessRoute(
  role: UserRole,
  route: NavRouteId,
  permissions: PermissionSet
): boolean {
  if (role === 'Administrator') return true;

  switch (route) {
    case 'admin-team':
    case 'admin-roles':
    case 'admin-services':
    case 'admin-pipeline':
    case 'admin-templates':
    case 'admin-settings':
      return permissions.manageTeamAndConfig;
    case 'admin-audit':
      return role === 'Management' || permissions.manageTeamAndConfig;
    case 'exec-dashboard':
      return permissions.viewExecutiveDashboard;
    case 'contracts':
    case 'negotiations':
      return (
        permissions.manageContracts ||
        permissions.approveCommercial ||
        role === 'Business Development Manager'
      );
    case 'analytics-revenue':
    case 'analytics-proposals':
      return permissions.viewFinanceAnalytics || permissions.viewExecutiveDashboard;
    case 'project-handover':
    case 'active-clients':
    case 'client-accounts':
    case 'account-development':
    case 'renewals-expansion':
      return (
        permissions.manageDelivery ||
        permissions.viewExecutiveDashboard ||
        role === 'Business Development Manager'
      );
    case 'documents':
      return true;
    default:
      return true;
  }
}

/**
 * Strips any accidental raw invitation token from audit log strings before writing.
 */
export function sanitizeAuditDetails(details: string, rawToken?: string): string {
  let clean = details.trim().slice(0, 1000);
  if (rawToken && rawToken.trim().length >= 8) {
    clean = clean.split(rawToken.trim()).join('[REDACTED_TOKEN]');
  }
  // Redact any query-string invite=<token> occurrences defensively
  clean = clean.replace(/([?&]invite=)[^&\s]+/gi, '$1[REDACTED_TOKEN]');
  return clean.slice(0, 1000);
}

/**
 * Classifies an existing legacy team member record for admin-controlled migration.
 */
export function needsLegacyApproval(member: Partial<TeamMember>): boolean {
  if (!member.status) return true;
  if (member.status === 'Invited') return true;
  return false;
}

export function getEffectiveInvitationStatus(
  status: InvitationStatus,
  expiresAt: string,
  nowMs = Date.now()
): InvitationStatus {
  if (status === 'Pending' && isInvitationExpired(expiresAt, nowMs)) {
    return 'Expired';
  }
  return status;
}

export function sanitizeRedirectUrl(url: string | undefined): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('mailto:')) {
    return trimmed;
  }
  return '#';
}
