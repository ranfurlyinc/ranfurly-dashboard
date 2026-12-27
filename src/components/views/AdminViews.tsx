import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import type { DocumentTemplate, InvitationRecord, PermissionSet, UserRole } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { buildCsv, formatShortDate } from '../../lib/crm-logic';
import {
  ALL_USER_ROLES,
  getEffectiveInvitationStatus,
  needsLegacyApproval,
  resolveAccountStatus,
  resolveRolePermissions,
} from '../../lib/security-auth';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  downloadTextFile,
  inputCls,
  selectCls,
  textareaCls,
} from '../ui/Primitives';

function defaultExpiryDate(daysAhead = 7): string {
  return new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

function statusPillClasses(status: string): string {
  switch (status) {
    case 'Active':
    case 'Accepted':
      return 'bg-[#f8ece8] border-[#d4d0cb] text-[#b7472a]';
    case 'Pending':
    case 'Invited':
      return 'bg-[#f8f2e6] border-[#e5d7bd] text-[#8a6128]';
    case 'Suspended':
    case 'Expired':
      return 'bg-[#edf1f4] border-[#c9d4dc] text-[#465f6e]';
    case 'Revoked':
    default:
      return 'bg-[#fbf1f0] border-[#e6c2be] text-[#9a2f2a]';
  }
}

export function AdminTeamView() {
  const {
    state,
    currentUser,
    emailProviderConfigured,
    emailProviderStatus,
    refreshEmailProviderStatus,
    createInvitation,
    resendInvitation,
    revokeInvitation,
    updateTeamMemberRole,
    suspendTeamMember,
    reactivateTeamMember,
    revokeTeamMember,
    approveLegacyMember,
    showToast,
  } = useCrm();

  const [activeTab, setActiveTab] = useState<'users' | 'invitations' | 'migration'>('users');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    fullName: '',
    email: '',
    role: 'Business Development Executive' as UserRole,
    department: 'Business Development',
    title: '',
    expiresAt: defaultExpiryDate(7),
  });
  const [issuedLink, setIssuedLink] = useState<{
    email: string;
    role: UserRole;
    expiresAt: string;
    url: string;
    isResend: boolean;
    emailStatus: 'sent' | 'failed' | 'not_configured';
    emailError?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);

  const invitations = state.invitations || [];
  const legacyUsers = useMemo(
    () => state.teamMembers.filter((m) => needsLegacyApproval(m)),
    [state.teamMembers]
  );
  const managedUsers = useMemo(
    () => state.teamMembers.filter((m) => !needsLegacyApproval(m)),
    [state.teamMembers]
  );
  const pendingInviteCount = useMemo(
    () =>
      invitations.filter(
        (i) => getEffectiveInvitationStatus(i.status, i.expiresAt) === 'Pending'
      ).length,
    [invitations]
  );

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const result = await createInvitation(inviteForm);
      setInviteOpen(false);
      setIssuedLink({
        email: result.invitation.emailNormalized,
        role: result.invitation.role,
        expiresAt: result.invitation.expiresAt,
        url: result.inviteLink,
        isResend: false,
        emailStatus: result.emailStatus,
        emailError: result.emailError,
      });
      setCopied(false);
      setActiveTab('invitations');
      setInviteForm({
        fullName: '',
        email: '',
        role: 'Business Development Executive',
        department: 'Business Development',
        title: '',
        expiresAt: defaultExpiryDate(7),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create invitation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (inv: InvitationRecord) => {
    try {
      const result = await resendInvitation(inv.id, defaultExpiryDate(7));
      setIssuedLink({
        email: result.invitation.emailNormalized,
        role: result.invitation.role,
        expiresAt: result.invitation.expiresAt,
        url: result.inviteLink,
        isResend: true,
        emailStatus: result.emailStatus,
        emailError: result.emailError,
      });
      setCopied(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to resend invitation.', 'error');
    }
  };

  const handleCopyLink = async () => {
    if (!issuedLink) return;
    try {
      await navigator.clipboard.writeText(issuedLink.url);
      setCopied(true);
      showToast('Secure invitation link copied to clipboard.');
    } catch {
      showToast('Select and copy the link manually.', 'info');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration · Access Control"
        title="Team Management"
        description="Strict invitation-only onboarding, account lifecycle controls, and live role enforcement for RanFurly Systems CRM."
        actions={
          <PrimaryButton onClick={() => setInviteOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite Member</span>
          </PrimaryButton>
        }
      />

      {emailProviderStatus === 'configured' ? (
        <div className="flex items-start justify-between gap-3 p-4 rounded-[9px] bg-[#f8ece8] border border-[#d4d0cb] text-xs text-[#35322e]">
          <div className="flex items-start gap-3">
            <Check className="w-4 h-4 text-[#b7472a] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-[#212121]">Automated email delivery is active</p>
              <p className="leading-relaxed">
                Invitation emails are sent automatically through the server-side Resend endpoint when you invite or resend. Raw tokens are never stored in Firestore—a one-time copy link is also shown immediately as a backup.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshEmailProviderStatus()}
            className="shrink-0 px-2.5 py-1 rounded-[6px] border border-[#cfcbc5] bg-white/80 text-[#b7472a] text-[11px] font-semibold hover:bg-white cursor-pointer"
          >
            Re-check
          </button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3 p-4 rounded-[9px] bg-[#f8f2e6] border border-[#e5d7bd] text-xs text-[#61441b]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[#8a6128] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-[#212121]">
                {emailProviderStatus === 'checking'
                  ? 'Checking automated email delivery...'
                  : 'Automated email delivery is ready — add your RESEND_API_KEY'}
              </p>
              <p className="leading-relaxed">
                The server-side email endpoint (<span className="font-mono">/api/send-invitation-email</span>) is enabled. Add <span className="font-mono">RESEND_API_KEY</span> (and optionally <span className="font-mono">INVITE_EMAIL_FROM</span> and <span className="font-mono">APP_URL</span>) to your server Secrets / Environment Variables and restart or redeploy to send invitations automatically. Until then, copy the one-time link manually after creating an invite.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshEmailProviderStatus()}
            className="shrink-0 px-2.5 py-1 rounded-[6px] border border-[#dac8a3] bg-white/80 text-[#61441b] text-[11px] font-semibold hover:bg-white cursor-pointer"
          >
            Re-check
          </button>
        </div>
      )}

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Active Users', value: managedUsers.filter((m) => resolveAccountStatus(m) === 'Active').length, color: 'text-[#2f684e]' },
          { label: 'Pending Invites', value: pendingInviteCount, color: 'text-[#8a6128]' },
          { label: 'Suspended / Revoked', value: managedUsers.filter((m) => ['Suspended', 'Revoked'].includes(resolveAccountStatus(m))).length, color: 'text-[#9a2f2a]' },
          { label: 'Legacy Review', value: legacyUsers.length, color: 'text-[#465f6e]' },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white border border-[#e0e0e0] rounded-[10px] p-4"
          >
            <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#6e6c69]">
              {item.label}
            </p>
            <p className={`font-display text-2xl font-bold mt-1 tabular-nums ${item.color}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[#e0e0e0]">
        {[
          { id: 'users' as const, label: `Team Members (${managedUsers.length})` },
          { id: 'invitations' as const, label: `Invitations (${invitations.length})` },
          ...(legacyUsers.length > 0
            ? [{ id: 'migration' as const, label: `Legacy Review (${legacyUsers.length})` }]
            : []),
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-[#b7472a] text-[#b7472a]'
                : 'border-transparent text-[#505050] hover:text-[#212121]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Users Table */}
      {activeTab === 'users' && (
        <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
          <table className="w-full text-xs min-w-[820px]">
            <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
              <tr>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Member</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Department</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Status</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Role</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Last Login</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Joined</th>
                <th className="text-right font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e0e0]">
              {managedUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#6e6c69]">
                    No active team members yet. Invite your first team member to grant access.
                  </td>
                </tr>
              ) : (
                managedUsers.map((m) => {
                  const status = resolveAccountStatus(m);
                  const isSelf = m.uid === currentUser.uid;
                  return (
                    <tr key={m.id} className="hover:bg-[#eeece9]/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#212121]">
                          {m.fullName} {isSelf && <span className="text-[10px] font-bold text-[#b7472a] ml-1">(You)</span>}
                        </p>
                        <p className="text-[11px] text-[#6e6c69]">{m.emailNormalized || m.email || m.uid}</p>
                      </td>
                      <td className="px-3 py-3 text-[#505050]">
                        <p>{m.department || '—'}</p>
                        {m.title && <p className="text-[11px] text-[#6e6c69]">{m.title}</p>}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-[5px] border text-[10.5px] font-bold ${statusPillClasses(status)}`}>
                          {status}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          aria-label={`Role for ${m.fullName}`}
                          value={m.role}
                          disabled={isSelf}
                          onChange={(e) => void updateTeamMemberRole(m.id, e.target.value as UserRole)}
                          className="px-2 py-1 text-[11px] bg-[#faf9f7] border border-[#d6d3cf] rounded-[6px] text-[#212121] font-medium disabled:opacity-60"
                        >
                          {ALL_USER_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">{formatShortDate(m.lastLoginAt)}</td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">
                        <p>{formatShortDate(m.acceptedAt || m.createdAt)}</p>
                        {m.acceptedAt && <p className="text-[10px] text-[#6e6c69]">Accepted</p>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {!isSelf && status === 'Active' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: `Suspend ${m.fullName}?`,
                                description: 'Suspended users immediately lose access to all CRM pages and Firestore data until reactivated.',
                                confirmLabel: 'Suspend Account',
                                tone: 'danger',
                                onConfirm: () => suspendTeamMember(m.id),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#c9d4dc] bg-[#edf1f4] text-[#465f6e] text-[11px] font-semibold hover:bg-[#d8e0e6] cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Suspend</span>
                          </button>
                        )}
                        {!isSelf && status === 'Suspended' && (
                          <button
                            type="button"
                            onClick={() => void reactivateTeamMember(m.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#d4d0cb] bg-[#f8ece8] text-[#b7472a] text-[11px] font-semibold hover:bg-[#e6c8bf] cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Reactivate</span>
                          </button>
                        )}
                        {!isSelf && status !== 'Revoked' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: `Revoke access for ${m.fullName}?`,
                                description: 'Revoking access permanently blocks this account from reading or modifying CRM data.',
                                confirmLabel: 'Revoke Access',
                                tone: 'danger',
                                onConfirm: () => revokeTeamMember(m.id),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#e6c2be] bg-[#fbf1f0] text-[#9a2f2a] text-[11px] font-semibold hover:bg-[#f6dedc] cursor-pointer"
                          >
                            <UserX className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Invitations Table */}
      {activeTab === 'invitations' && (
        <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
          <table className="w-full text-xs min-w-[860px]">
            <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
              <tr>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Invitee</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Assigned Role</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Status</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Invited By</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Created</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Expires</th>
                <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Accepted</th>
                <th className="text-right font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e0e0]">
              {invitations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#6e6c69]">
                    No invitations created yet. Click <strong>Invite Member</strong> to issue a secure single-use invitation.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => {
                  const effStatus = getEffectiveInvitationStatus(inv.status, inv.expiresAt);
                  return (
                    <tr key={inv.id} className="hover:bg-[#eeece9]/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#212121]">{inv.fullName}</p>
                        <p className="text-[11px] text-[#6e6c69]">{inv.emailNormalized}</p>
                      </td>
                      <td className="px-3 py-3 text-[#35322e]">
                        <p className="font-medium">{inv.role}</p>
                        <p className="text-[11px] text-[#6e6c69]">{inv.department}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-[5px] border text-[10.5px] font-bold ${statusPillClasses(effStatus)}`}>
                          {effStatus}
                        </span>
                        {inv.emailDeliveryStatus === 'sent' && (
                          <p className="text-[10px] text-[#b7472a] mt-1">Email sent</p>
                        )}
                        {inv.emailDeliveryStatus === 'failed' && effStatus === 'Pending' && (
                          <p className="text-[10px] text-[#9a2f2a] mt-1">Email failed — copy link</p>
                        )}
                        {inv.emailDeliveryStatus === 'not_configured' && effStatus === 'Pending' && (
                          <p className="text-[10px] text-[#8a6128] mt-1">Manual link copy</p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-[#505050]">{inv.invitedByName}</td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">{formatShortDate(inv.createdAt)}</td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">{formatShortDate(inv.expiresAt)}</td>
                      <td className="px-3 py-3 text-[#505050] whitespace-nowrap">{formatShortDate(inv.acceptedAt)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {(effStatus === 'Pending' || effStatus === 'Expired') && (
                          <button
                            type="button"
                            onClick={() => void handleResend(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#d4d0cb] bg-[#f8ece8] text-[#b7472a] text-[11px] font-semibold hover:bg-[#e6c8bf] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Resend</span>
                          </button>
                        )}
                        {effStatus === 'Pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: `Revoke invitation for ${inv.emailNormalized}?`,
                                description: 'The invitation link will stop working immediately and cannot be accepted.',
                                confirmLabel: 'Revoke Invitation',
                                tone: 'danger',
                                onConfirm: () => revokeInvitation(inv.id),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#e6c2be] bg-[#fbf1f0] text-[#9a2f2a] text-[11px] font-semibold hover:bg-[#f6dedc] cursor-pointer"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Legacy Migration Review Table */}
      {activeTab === 'migration' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-[9px] bg-[#edf1f4] border border-[#c9d4dc] text-xs text-[#465f6e]">
            These existing account records do not have explicit invitation-only approval status. They are <strong>blocked from access</strong> until an administrator explicitly approves or revokes each account.
          </div>
          <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
                <tr>
                  <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Account</th>
                  <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Previous Role</th>
                  <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-3 py-2.5">Created</th>
                  <th className="text-right font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e0e0]">
                {legacyUsers.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#212121]">{m.fullName}</p>
                      <p className="text-[11px] text-[#6e6c69]">{m.emailNormalized || m.uid}</p>
                    </td>
                    <td className="px-3 py-3 text-[#35322e]">{m.role}</td>
                    <td className="px-3 py-3 text-[#505050]">{formatShortDate(m.createdAt)}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void approveLegacyMember(m.id, m.role)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#b7472a] text-white text-[11px] font-bold hover:bg-[#963820] cursor-pointer"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>Approve &amp; Activate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void revokeTeamMember(m.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#e6c2be] bg-[#fbf1f0] text-[#9a2f2a] text-[11px] font-semibold cursor-pointer"
                      >
                        <span>Revoke</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        subtitle="Generates a cryptographically secure, single-use invitation tied strictly to the invitee's verified Google email."
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Full Name" required>
              <input
                required
                className={inputCls}
                placeholder="e.g. Ayesha Khan"
                value={inviteForm.fullName}
                onChange={(e) => setInviteForm({ ...inviteForm, fullName: e.target.value })}
              />
            </Field>
            <Field label="Email Address" required>
              <input
                required
                type="email"
                className={inputCls}
                placeholder="name@ranfurly.us"
                value={inviteForm.email}
                onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Assigned Role" required>
              <select
                className={selectCls}
                value={inviteForm.role}
                onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })}
              >
                {ALL_USER_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Department" required>
              <input
                required
                className={inputCls}
                value={inviteForm.department}
                onChange={(e) => setInviteForm({ ...inviteForm, department: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Job Title (Optional)">
              <input
                className={inputCls}
                placeholder="e.g. Senior Solutions Architect"
                value={inviteForm.title}
                onChange={(e) => setInviteForm({ ...inviteForm, title: e.target.value })}
              />
            </Field>
            <Field label="Invitation Expiry Date" required>
              <input
                required
                type="date"
                min={defaultExpiryDate(1)}
                className={inputCls}
                value={inviteForm.expiresAt}
                onChange={(e) => setInviteForm({ ...inviteForm, expiresAt: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setInviteOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={submitting}>
              <Mail className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? emailProviderConfigured
                    ? 'Sending...'
                    : 'Generating...'
                  : emailProviderConfigured
                  ? 'Send Secure Invitation'
                  : 'Create Secure Invitation'}
              </span>
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* One-Time Copyable Invitation Link Modal */}
      <Modal
        open={Boolean(issuedLink)}
        onClose={() => setIssuedLink(null)}
        title={
          issuedLink?.emailStatus === 'sent'
            ? issuedLink.isResend
              ? 'Fresh Invitation Sent'
              : 'Invitation Email Sent'
            : issuedLink?.isResend
            ? 'Fresh Invitation Link Generated'
            : 'Invitation Created — Copy Link'
        }
        subtitle="Raw invitation tokens are never stored in the database and cannot be viewed again after closing this window."
      >
        {issuedLink && (
          <div className="space-y-4">
            {issuedLink.emailStatus === 'sent' ? (
              <div className="p-3.5 rounded-[7px] bg-[#f8ece8] border border-[#d4d0cb] text-xs text-[#35322e] leading-relaxed">
                <strong>Invitation email sent to {issuedLink.email}.</strong> They can open the email and sign in with that exact verified Google account before <strong>{formatShortDate(issuedLink.expiresAt)}</strong>. You can also copy the single-use backup link below if needed.
              </div>
            ) : issuedLink.emailStatus === 'failed' ? (
              <div className="p-3.5 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-xs text-[#78231f] leading-relaxed">
                <strong>Automated email delivery failed.</strong>{' '}
                {issuedLink.emailError ? `${issuedLink.emailError} ` : ''}
                The invitation is still active—copy and share this single-use link directly with <strong>{issuedLink.email}</strong>. It grants zero access unless they sign in with that exact verified Google account before <strong>{formatShortDate(issuedLink.expiresAt)}</strong>.
              </div>
            ) : (
              <div className="p-3.5 rounded-[7px] bg-[#f8f2e6] border border-[#e5d7bd] text-xs text-[#61441b] leading-relaxed">
                <strong>No email was sent.</strong> <span className="font-mono">RESEND_API_KEY</span> is not configured on this server. Share this single-use link directly with <strong>{issuedLink.email}</strong>. It grants zero access unless they sign in with that exact verified Google account before <strong>{formatShortDate(issuedLink.expiresAt)}</strong>.
              </div>
            )}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#505050]">
                Single-Use Invitation Link ({issuedLink.role})
              </label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={issuedLink.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className={`${inputCls} font-mono text-[11px]`}
                />
                <PrimaryButton onClick={() => void handleCopyLink()}>
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </PrimaryButton>
              </div>
            </div>
            <div className="flex justify-end pt-4 border-t border-[#e0e0e0]">
              <SecondaryButton onClick={() => setIssuedLink(null)}>Done</SecondaryButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Destructive Account/Invitation Action */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        danger={confirmAction?.tone === 'danger'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (action) void action.onConfirm();
        }}
      />
    </div>
  );
}

export function AdminRolesView() {
  const { state, currentUser, updateRolePermission } = useCrm();
  const isAdmin = currentUser.role === 'Administrator';

  const permKeys: [keyof PermissionSet, string][] = [
    ['viewExecutiveDashboard', 'Exec Dashboard'],
    ['manageProspects', 'Prospects'],
    ['manageResearch', 'Research'],
    ['manageOpportunities', 'Opportunities'],
    ['approveQualification', 'Qual. Approval'],
    ['approveCommercial', 'Commercial Approval'],
    ['manageContracts', 'Contracts'],
    ['manageDelivery', 'Delivery'],
    ['viewFinanceAnalytics', 'Finance Reports'],
    ['manageTeamAndConfig', 'System Admin'],
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Administration · Authorization"
        title="Roles & Permissions Matrix"
        description="Configure least-privilege access per role. Core collection authorization and Admin exclusivity are also enforced directly in Cloud Firestore security rules."
      />
      <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
            <tr>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Role</th>
              {permKeys.map(([, label]) => (
                <th key={label} className="text-center font-bold uppercase tracking-[0.05em] text-[10px] px-2.5 py-2.5 whitespace-nowrap">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e0e0e0]">
            {ALL_USER_ROLES.map((role) => {
              const resolved = resolveRolePermissions(role, state.rolePermissionOverrides);
              return (
                <tr key={role} className="hover:bg-[#eeece9]/60">
                  <td className="px-4 py-3 font-semibold text-[#212121] whitespace-nowrap">{role}</td>
                  {permKeys.map(([key, label]) => {
                    const allowed = resolved[key];
                    const locked =
                      role === 'Administrator' || key === 'manageTeamAndConfig' || !isAdmin;
                    return (
                      <td key={key} className="px-2.5 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${label} for ${role}`}
                          checked={allowed}
                          disabled={locked}
                          onChange={(e) => void updateRolePermission(role, key, e.target.checked)}
                          className="accent-[#b7472a] w-3.5 h-3.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[#6e6c69] mt-3">
        System Admin permission is permanently locked to the Administrator role to prevent privilege escalation.
      </p>
    </div>
  );
}

export function AdminServicesView() {
  const { state, addServiceOffering } = useCrm();
  const [newItems, setNewItems] = useState<Record<string, string>>({});

  return (
    <div>
      <PageHeader
        eyebrow="Administration · Services"
        title="Services & Categories"
        description="RanFurly Systems’ three core engineering pillars mapped directly to opportunity qualification and analytics."
      />
      <div className="grid lg:grid-cols-3 gap-5">
        {state.serviceCategories.map((srv) => (
          <div key={srv.id} className="border border-[#e0e0e0] rounded-[9px] bg-white p-5 flex flex-col">
            <h2 className="font-display text-sm font-bold text-[#212121]">{srv.pillar}</h2>
            <p className="text-xs text-[#505050] mt-1.5 leading-relaxed">{srv.description}</p>
            <ul className="mt-4 space-y-1.5 text-xs text-[#35322e] border-t border-[#e0e0e0] pt-4 flex-1">
              {srv.offerings.map((o) => <li key={o}>• {o}</li>)}
            </ul>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const value = (newItems[srv.id] || '').trim();
                if (!value) return;
                addServiceOffering(srv.id, value);
                setNewItems({ ...newItems, [srv.id]: '' });
              }}
              className="mt-4 pt-3 border-t border-[#e0e0e0] flex gap-2"
            >
              <input
                className={inputCls}
                placeholder="Add offering..."
                value={newItems[srv.id] || ''}
                onChange={(e) => setNewItems({ ...newItems, [srv.id]: e.target.value })}
              />
              <SecondaryButton type="submit">Add</SecondaryButton>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminPipelineView() {
  const { state, updatePipelineStageConfig } = useCrm();
  return (
    <div>
      <PageHeader
        eyebrow="Administration · Pipeline"
        title="Pipeline Configuration"
        description="Configure entry/exit criteria, default win probabilities, and expected next actions for all 14 business development stages."
      />
      <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
            <tr>
              <th className="text-left font-medium px-4 py-2.5">#</th>
              <th className="text-left font-medium px-4 py-2.5">Stage</th>
              <th className="text-left font-medium px-4 py-2.5">Entry / Exit Criteria</th>
              <th className="text-left font-medium px-4 py-2.5">Default Role</th>
              <th className="text-right font-medium px-4 py-2.5">Default Prob. %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e0e0e0]">
            {state.pipelineConfig.map((s) => (
              <tr key={s.stage} className="hover:bg-[#eeece9]/60">
                <td className="px-4 py-3 font-mono text-[#6e6c69]">{s.order}</td>
                <td className="px-4 py-3 font-medium text-[#212121] whitespace-nowrap">{s.stage}</td>
                <td className="px-4 py-3 text-[#505050]">
                  <p>{s.entryCriteria}</p>
                  <p className="text-[11px] text-[#6e6c69] mt-0.5">Exit: {s.exitCriteria}</p>
                </td>
                <td className="px-4 py-3 text-[#35322e] whitespace-nowrap">{s.defaultOwnerRole}</td>
                <td className="px-4 py-3 text-right">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`Default probability for ${s.stage}`}
                    value={s.defaultProbability}
                    onChange={(e) => updatePipelineStageConfig(s.stage, { defaultProbability: Number(e.target.value) })}
                    className="w-16 px-2 py-1 text-right font-mono text-xs bg-[#faf9f7] border border-[#d6d3cf] rounded text-[#212121]"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const TEMPLATE_CATEGORIES: DocumentTemplate['category'][] = [
  'LinkedIn Connection',
  'Initial Email',
  'Follow-up',
  'Meeting Request',
  'Post-Meeting',
  'Proposal Executive Summary',
  'Discovery Questionnaire',
];

export function AdminTemplatesView() {
  const { state, addTemplate, showToast } = useCrm();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    category: DocumentTemplate['category'];
    subject: string;
    body: string;
  }>({ name: '', category: 'Initial Email', subject: '', body: '' });

  return (
    <div>
      <PageHeader
        eyebrow="Administration · Templates"
        title="Document & Outreach Templates"
        description="Standardized templates for LinkedIn requests, initial emails, follow-ups, discovery agendas, and proposal summaries."
        actions={<PrimaryButton onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5" /><span>New Template</span></PrimaryButton>}
      />
      {state.templates.length === 0 ? (
        <EmptyState
          title="No templates yet"
          description="Create standardized outreach or proposal templates for your team to reuse."
          actionLabel="New Template"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {state.templates.map((t) => (
            <div key={t.id} className="border border-[#e0e0e0] rounded-[9px] bg-white p-5 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#212121]">{t.name}</h3>
                <span className="text-[#6e6c69] font-mono shrink-0">{t.category}</span>
              </div>
              <p className="text-[#505050]">Subject: {t.subject}</p>
              <p className="text-[#35322e] whitespace-pre-line leading-relaxed pt-2 border-t border-[#e0e0e0]">{t.body}</p>
            </div>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Create Template">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim()) {
              showToast('Template name is required.', 'error');
              return;
            }
            addTemplate({ ...form, name: form.name.trim() });
            setOpen(false);
            setForm({ ...form, name: '', subject: '', body: '' });
          }}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Template Name" required>
              <input required className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Category" required>
              <select
                className={selectCls}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as DocumentTemplate['category'] })}
              >
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Subject"><input className={inputCls} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Body"><textarea className={`${textareaCls} min-h-[140px]`} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Template</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminSettingsView() {
  const { state, updateSettings, updateDocumentCategories, showToast } = useCrm();
  const [draft, setDraft] = useState(state.settings);
  const [newCategory, setNewCategory] = useState('');
  const [savingCats, setSavingCats] = useState(false);

  useEffect(() => {
    setDraft(state.settings);
  }, [state.settings]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategory.trim();
    if (!clean) return;
    if (state.documentCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      showToast('That category already exists.', 'info');
      return;
    }
    setSavingCats(true);
    try {
      await updateDocumentCategories([...state.documentCategories, clean]);
      setNewCategory('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add category.', 'error');
    } finally {
      setSavingCats(false);
    }
  };

  const handleRemoveCategory = async (cat: string) => {
    if (state.documentCategories.length <= 1) {
      showToast('At least one category must remain.', 'info');
      return;
    }
    setSavingCats(true);
    try {
      await updateDocumentCategories(state.documentCategories.filter((c) => c !== cat));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove category.', 'error');
    } finally {
      setSavingCats(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration · Settings"
        title="System Settings"
        description="Configure global company defaults, pipeline stall alert thresholds, commercial approval policies, and document categories."
      />
      <div className="max-w-2xl border border-[#e0e0e0] rounded-[9px] bg-white p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Company Name"><input className={inputCls} value={draft.companyName} onChange={(e) => setDraft({ ...draft, companyName: e.target.value })} /></Field>
          <Field label="Official Website"><input className={inputCls} value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} /></Field>
          <Field label="Default Currency">
            <select className={selectCls} value={draft.defaultCurrency} onChange={(e) => setDraft({ ...draft, defaultCurrency: e.target.value })}>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </Field>
          <Field label="Stalled Deal Alert Threshold (Days)">
            <input type="number" min={1} max={90} className={inputCls} value={draft.stalledDealDays} onChange={(e) => setDraft({ ...draft, stalledDealDays: Number(e.target.value) })} />
          </Field>
        </div>
        <label className="flex items-center gap-2.5 text-xs text-[#35322e] cursor-pointer">
          <input
            type="checkbox"
            checked={draft.requireMgmtApprovalForWon}
            onChange={(e) => setDraft({ ...draft, requireMgmtApprovalForWon: e.target.checked })}
            className="accent-[#b7472a]"
          />
          <span>Require Management, Finance, or Administrator authorization before marking opportunities Won</span>
        </label>
        <div className="pt-2">
          <PrimaryButton onClick={() => updateSettings(draft)}>Save System Settings</PrimaryButton>
        </div>
      </div>

      {/* Document Categories Management */}
      <div className="max-w-2xl border border-[#e0e0e0] rounded-[9px] bg-white p-6 space-y-4">
        <div>
          <h2 className="font-display text-sm font-bold text-[#212121]">Document Categories</h2>
          <p className="text-xs text-[#505050] mt-0.5">
            Manage categories available when uploading or editing documents across the CRM.
          </p>
        </div>
        <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
          <input
            className={`${inputCls} flex-1`}
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="New category name (e.g., Security Audit)"
          />
          <PrimaryButton type="submit" disabled={savingCats || !newCategory.trim()}>
            Add Category
          </PrimaryButton>
        </form>
        <div className="flex flex-wrap gap-2">
          {state.documentCategories.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border border-[#e0e0e0] bg-[#f7f5f2] text-xs font-medium text-[#212121]"
            >
              <span>{cat}</span>
              <button
                type="button"
                disabled={savingCats}
                aria-label={`Remove ${cat}`}
                onClick={() => void handleRemoveCategory(cat)}
                className="text-[#6e6c69] hover:text-[#9a2f2a] cursor-pointer"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminAuditLogsView() {
  const { state } = useCrm();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'security'>('all');

  const SECURITY_ACTIONS = new Set([
    'INVITATION_CREATED',
    'INVITATION_SENT',
    'INVITATION_RESENT',
    'INVITATION_ACCEPTED',
    'INVITATION_EXPIRED',
    'INVITATION_REVOKED',
    'USER_ACTIVATED',
    'USER_SUSPENDED',
    'USER_REACTIVATED',
    'USER_REVOKED',
    'ROLE_CHANGED',
    'PERMISSIONS_UPDATED',
    'MIGRATION_USER_APPROVED',
    'UNAUTHORIZED_ACCESS_ATTEMPT',
  ]);

  const filtered = state.auditLogs.filter((l) => {
    if (categoryFilter === 'security' && !SECURITY_ACTIONS.has(l.action)) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.entityName.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <PageHeader
        eyebrow="Administration · Security & Audit"
        title="Audit Logs"
        description="Immutable append-only history of invitations, role changes, access denials, stage transitions, and commercial approvals. Sensitive tokens are never logged."
        actions={
          <SecondaryButton
            onClick={() =>
              downloadTextFile(
                'ranfurly-audit-logs.csv',
                buildCsv(
                  ['Timestamp', 'Actor', 'Action', 'Entity Type', 'Entity', 'Details'],
                  filtered.map((l) => [l.createdAt, l.actorName, l.action, l.entityType, l.entityName, l.details])
                )
              )
            }
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </SecondaryButton>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter audit trail by actor, action, entity, or detail..."
          className="w-full max-w-md px-3 py-2 text-xs bg-white border border-[#e0e0e0] rounded-[7px] text-[#212121]"
        />
        <div className="inline-flex rounded-[7px] border border-[#e0e0e0] bg-[#eeece9] p-0.5">
          {[
            { id: 'all' as const, label: 'All Events' },
            { id: 'security' as const, label: 'Security & Access' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCategoryFilter(opt.id)}
              className={`px-3 py-1 text-[11px] font-semibold rounded-[5px] cursor-pointer ${
                categoryFilter === opt.id ? 'bg-white text-[#b7472a] shadow-xs' : 'text-[#505050]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="border border-[#e0e0e0] rounded-[9px] bg-white overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
            <tr>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Date</th>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Actor</th>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Action</th>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Entity</th>
              <th className="text-left font-bold uppercase tracking-[0.06em] text-[10px] px-4 py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e0e0e0]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#6e6c69]">
                  No audit events match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.id} className="hover:bg-[#eeece9]/60">
                  <td className="px-4 py-2.5 font-mono text-[#6e6c69] whitespace-nowrap">{formatShortDate(l.createdAt)}</td>
                  <td className="px-4 py-2.5 text-[#212121] whitespace-nowrap font-medium">{l.actorName}</td>
                  <td className={`px-4 py-2.5 whitespace-nowrap font-semibold ${l.action === 'UNAUTHORIZED_ACCESS_ATTEMPT' || l.action.includes('REVOKED') || l.action.includes('SUSPENDED') ? 'text-[#9a2f2a]' : 'text-[#b7472a]'}`}>
                    {l.action}
                  </td>
                  <td className="px-4 py-2.5 text-[#35322e]">{l.entityName}</td>
                  <td className="px-4 py-2.5 text-[#505050]">{l.details}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
