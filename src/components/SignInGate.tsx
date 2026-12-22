import { ArrowRight, Lock, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCrm } from '../store/crm-context';
import { RanFurlyLogo } from './ui/DesignSystem';

export function SignInGate() {
  const {
    mode,
    signInGoogle,
    hasPendingInviteToken,
    denialReason,
    denialMessage,
    deniedEmail,
    toast,
    clearToast,
  } = useCrm();

  const isDenied = mode === 'denied';

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#15231f] grid lg:grid-cols-12">
      {/* Left Brand Panel — aligned with ranfurly.us light identity */}
      <div className="relative lg:col-span-7 hidden lg:flex flex-col justify-between border-r border-[#dfe6e1] rf-hero-grid p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <RanFurlyLogo variant="light" height={30} />
          <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#526158]">
            Private Internal Workspace
          </span>
        </div>

        <div className="max-w-xl">
          <div className="flex items-center gap-2.5 mb-5">
            <span className="inline-block w-6 h-[2px] bg-[#174c3b]" aria-hidden="true" />
            <span className="text-[11.5px] font-extrabold uppercase tracking-[0.11em] text-[#526158]">
              CRM &amp; Business Development Platform
            </span>
          </div>
          <h1 className="font-display text-4xl xl:text-[46px] font-bold tracking-[-0.04em] leading-[1.08] text-[#15231f]">
            Centralized intelligence that moves every deal{' '}
            <span className="text-[#174c3b] italic font-semibold">forward.</span>
          </h1>
          <p className="text-[14px] text-[#53615a] mt-5 leading-[1.7] max-w-lg">
            Built around RanFurly Systems’ business-first engineering process—connecting account research, digital assessments, opportunity qualification, versioned proposals, and delivery handovers in one audited workspace.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { title: 'Invitation Only', desc: 'Single-use verified tokens tied to exact emails', accent: '#86ae58' },
              { title: 'Live RBAC', desc: 'Permissions enforced at the database layer', accent: '#83b9a5' },
              { title: 'Audited Access', desc: 'Every sign-in, invite, and change is logged', accent: '#82a7d0' },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-white border border-[#dce5dc] rounded-[9px] p-4 border-t-2"
                style={{ borderTopColor: item.accent }}
              >
                <p className="text-xs font-bold text-[#15231f]">{item.title}</p>
                <p className="text-[11px] text-[#53615a] mt-1 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs font-medium text-[#53615a] pt-6 border-t border-[#dfe6e1]">
          <span>© 2026 ranfurly Systems, Inc.</span>
          <span className="text-[#174c3b] font-semibold">San Jose, CA</span>
        </div>
      </div>

      {/* Right Authentication / Access Restricted Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white">
        <div className="lg:hidden mb-8 flex items-center justify-between">
          <RanFurlyLogo variant="light" height={28} />
          <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#526158]">
            Private
          </span>
        </div>

        <div className="my-auto max-w-sm w-full mx-auto">
          {isDenied ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-[11px] font-bold text-[#9a3c35] mb-5">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {denialReason === 'suspended'
                  ? 'Account Suspended'
                  : denialReason === 'revoked'
                    ? 'Access Revoked'
                    : denialReason === 'pending_review'
                      ? 'Approval Pending'
                      : 'Unauthorized Account'}
              </span>
            </div>
          ) : hasPendingInviteToken ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#edf4e8] border border-[#c9d8c7] text-[11px] font-bold text-[#174c3b] mb-5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Invitation Verification Required</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#f3f5f1] border border-[#d6e0d9] text-[11px] font-bold text-[#344b39] mb-5">
              <Lock className="w-3.5 h-3.5 text-[#174c3b]" />
              <span>Authorized Personnel Only</span>
            </div>
          )}

          <h2 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[#15231f]">
            {hasPendingInviteToken && !isDenied ? 'Accept Team Invitation' : 'Access Restricted'}
          </h2>

          <p className="text-[13px] text-[#53615a] mt-3 leading-relaxed">
            {hasPendingInviteToken && !isDenied
              ? 'An invitation link was detected. Sign in with the exact Google account that received this invitation to verify your access and activate your role.'
              : 'RanFurly CRM is a private internal workspace. Access is available exclusively to authorized team members. If you believe you should have access, contact your RanFurly administrator.'}
          </p>

          {isDenied && denialMessage && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-xs text-[#9a3c35] leading-relaxed"
            >
              <p className="font-bold">Sign-in denied</p>
              <p className="mt-1">{denialMessage}</p>
              {deniedEmail && (
                <p className="mt-1.5 text-[11px] text-[#7a312b] font-mono break-all">
                  Attempted account: {deniedEmail}
                </p>
              )}
            </div>
          )}

          <div className="mt-7 space-y-2.5">
            <button
              type="button"
              onClick={signInGoogle}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-xs font-bold rounded-[7px] bg-[#174c3b] text-white hover:bg-[#0f392b] transition-colors cursor-pointer"
            >
              <span>{isDenied ? 'Sign in with a different Google account' : 'Sign in with Google'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <a
              href="https://www.ranfurly.us/"
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold rounded-[7px] border border-[#d6e0d9] bg-[#fbfcfb] text-[#15231f] hover:bg-[#eef3ed] hover:border-[#adc39f] transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#53615a]" />
              <span>Contact Administrator</span>
            </a>
          </div>

          <p className="text-[11px] text-[#68766e] mt-6 leading-relaxed">
            Having a Google account alone does not grant access. Accounts must be explicitly invited, verified, and active in the RanFurly directory. Unauthorized access attempts are recorded.
          </p>

          {toast && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-2 px-3 py-2 rounded-[7px] border border-[#e6c2be] bg-[#fbf1f0] text-[11px] font-medium text-[#9a3c35]"
            >
              <span>{toast.message}</span>
              <button type="button" onClick={clearToast} className="font-bold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}
        </div>

        <div className="pt-8 border-t border-[#dfe6e1] flex items-center justify-between text-xs text-[#68766e]">
          <span>RanFurly Systems, Inc.</span>
          <a
            href="https://www.ranfurly.us/"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#174c3b] hover:text-[#52733f] transition-colors"
          >
            ranfurly.us
          </a>
        </div>
      </div>
    </div>
  );
}
