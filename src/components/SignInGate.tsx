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
    <div className="min-h-screen bg-[#f7f5f2] text-[#212121] grid lg:grid-cols-12">
      {/* Left Brand Panel — aligned with ranfurly.us light identity */}
      <div className="relative lg:col-span-7 hidden lg:flex flex-col justify-between border-r border-[#e0e0e0] rf-hero-grid p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <RanFurlyLogo variant="light" height={30} />
          <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#505050]">
            Private Internal Workspace
          </span>
        </div>

        <div className="max-w-xl">
          <div className="flex items-center gap-2.5 mb-5">
            <span className="inline-block w-6 h-[2px] bg-[#b7472a]" aria-hidden="true" />
            <span className="text-[11.5px] font-extrabold uppercase tracking-[0.11em] text-[#505050]">
              CRM &amp; Business Development Platform
            </span>
          </div>
          <h1 className="font-display text-4xl xl:text-[46px] font-bold tracking-[-0.04em] leading-[1.08] text-[#212121]">
            Centralized intelligence that moves every deal{' '}
            <span className="text-[#b7472a] italic font-semibold">forward.</span>
          </h1>
          <p className="text-[14px] text-[#505050] mt-5 leading-[1.7] max-w-lg">
            Built around RanFurly Systems’ business-first engineering process—connecting account research, digital assessments, opportunity qualification, versioned proposals, and delivery handovers in one audited workspace.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { code: '01', title: 'Invitation Only', desc: 'Single-use verified tokens tied to exact emails' },
              { code: '02', title: 'Live RBAC', desc: 'Permissions enforced at the database layer' },
              { code: '03', title: 'Audited Access', desc: 'Every sign-in, invite, and change is logged' },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-white border border-[#e0e0e0] rounded-[10px] p-4 hover:border-[#b3b1ae] transition-colors"
              >
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-[6px] bg-[#eeece9] text-[10px] font-bold text-[#212121] tabular-nums mb-2.5">
                  {item.code}
                </span>
                <p className="text-xs font-bold text-[#212121]">{item.title}</p>
                <p className="text-[11px] text-[#505050] mt-1 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs font-medium text-[#505050] pt-6 border-t border-[#e0e0e0]">
          <span>© 2026 ranfurly Systems, Inc.</span>
          <span className="text-[#b7472a] font-semibold">San Jose, CA</span>
        </div>
      </div>

      {/* Right Authentication / Access Restricted Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white">
        <div className="lg:hidden mb-8 flex items-center justify-between">
          <RanFurlyLogo variant="light" height={28} />
          <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#505050]">
            Private
          </span>
        </div>

        <div className="my-auto max-w-sm w-full mx-auto">
          {isDenied ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-[11px] font-bold text-[#9a2f2a] mb-5">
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
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#eef5f1] border border-[#cde0d6] text-[11px] font-bold text-[#2f684e] mb-5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Invitation Verification Required</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#eeece9] border border-[#d6d3cf] text-[11px] font-bold text-[#35322e] mb-5">
              <Lock className="w-3.5 h-3.5 text-[#b7472a]" />
              <span>Authorized Personnel Only</span>
            </div>
          )}

          <h2 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[#212121]">
            {hasPendingInviteToken && !isDenied ? 'Accept Team Invitation' : 'Access Restricted'}
          </h2>

          <p className="text-[13px] text-[#505050] mt-3 leading-relaxed">
            {hasPendingInviteToken && !isDenied
              ? 'An invitation link was detected. Sign in with the exact Google account that received this invitation to verify your access and activate your role.'
              : 'RanFurly CRM is a private internal workspace. Access is available exclusively to authorized team members. If you believe you should have access, contact your RanFurly administrator.'}
          </p>

          {isDenied && denialMessage && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-xs text-[#9a2f2a] leading-relaxed"
            >
              <p className="font-bold">Sign-in denied</p>
              <p className="mt-1">{denialMessage}</p>
              {deniedEmail && (
                <p className="mt-1.5 text-[11px] text-[#75221e] font-mono break-all">
                  Attempted account: {deniedEmail}
                </p>
              )}
            </div>
          )}

          <div className="mt-7 space-y-2.5">
            <button
              type="button"
              onClick={signInGoogle}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-xs font-bold rounded-[7px] bg-[#b7472a] text-white hover:bg-[#963820] transition-colors cursor-pointer"
            >
              <span>{isDenied ? 'Sign in with a different Google account' : 'Sign in with Google'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <a
              href="https://www.ranfurly.us/"
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold rounded-[7px] border border-[#d6d3cf] bg-[#faf9f7] text-[#212121] hover:bg-[#eeece9] hover:border-[#b3b1ae] transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#505050]" />
              <span>Contact Administrator</span>
            </a>
          </div>

          <p className="text-[11px] text-[#6e6c69] mt-6 leading-relaxed">
            Having a Google account alone does not grant access. Accounts must be explicitly invited, verified, and active in the RanFurly directory. Unauthorized access attempts are recorded.
          </p>

          {toast && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-2 px-3 py-2 rounded-[7px] border border-[#e6c2be] bg-[#fbf1f0] text-[11px] font-medium text-[#9a2f2a]"
            >
              <span>{toast.message}</span>
              <button type="button" onClick={clearToast} className="font-bold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}
        </div>

        <div className="pt-8 border-t border-[#e0e0e0] flex items-center justify-between text-xs text-[#6e6c69]">
          <span>RanFurly Systems, Inc.</span>
          <a
            href="https://www.ranfurly.us/"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#b7472a] hover:text-[#963820] transition-colors"
          >
            ranfurly.us
          </a>
        </div>
      </div>
    </div>
  );
}
