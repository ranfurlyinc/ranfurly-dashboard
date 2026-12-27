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
    <div className="min-h-[100dvh] rf-hero-grid text-[#212121] flex flex-col justify-between px-5 py-5 sm:px-8 sm:py-8 lg:px-14 lg:py-10">
      {/* Top Bar */}
      <header className="w-full max-w-[1440px] mx-auto flex items-center justify-between gap-4">
        <RanFurlyLogo variant="light" height={25} />
        <span className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.11em] text-[#505050] whitespace-nowrap">
          <span className="sm:hidden">Private</span>
          <span className="hidden sm:inline">Private Internal Workspace</span>
        </span>
      </header>

      {/* Centered Login Card over the architectural warm paper grid background */}
      <main className="my-auto py-8 sm:py-12 w-full flex items-center justify-center">
        <div className="w-full max-w-[440px] bg-white border border-[#e0e0e0] rounded-[12px] p-6 sm:p-8 lg:p-9 shadow-[0_12px_32px_rgba(33,33,33,0.06)]">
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

          <h1 className="font-display text-[23px] sm:text-[26px] font-bold tracking-[-0.03em] text-[#212121] leading-tight">
            {hasPendingInviteToken && !isDenied ? 'Accept Team Invitation' : 'Access Restricted'}
          </h1>

          <p className="text-[13px] text-[#505050] mt-3 leading-relaxed">
            {hasPendingInviteToken && !isDenied
              ? 'An invitation link was detected. Sign in with the exact Google account that received this invitation to verify your access and activate your role.'
              : 'This is a private internal workspace. Access is available exclusively to authorized team members. If you believe you should have access, contact your ranfurly administrator.'}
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
      </main>

      {/* Footer */}
      <footer className="w-full max-w-[1440px] mx-auto pt-5 sm:pt-6 border-t border-[#e0e0e0] flex items-center justify-center text-center text-xs font-medium text-[#505050]">
        <span>© 2026 ranfurly Systems, Inc.</span>
      </footer>
    </div>
  );
}
