import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useCrm } from '../store/crm-context';
import { RanFurlyLogo } from './ui/DesignSystem';

export function SignInGate() {
  const { signInGoogle, enterPreviewMode } = useCrm();

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#15231f] grid lg:grid-cols-12">
      {/* Left Brand Panel — inspired directly by ranfurly.us light hero */}
      <div className="relative lg:col-span-7 hidden lg:flex flex-col justify-between border-r border-[#dfe6e1] rf-hero-grid p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <RanFurlyLogo variant="light" height={30} />
          <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#526158]">
            Internal Operations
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
              { title: 'Web Products', desc: 'Custom software, portals, and enterprise APIs', accent: '#86ae58' },
              { title: 'AI & Workflows', desc: 'Agents, n8n pipelines, MCP, and IDP', accent: '#83b9a5' },
              { title: 'Cloud Delivery', desc: 'DevOps, IaC, reliability, and migration', accent: '#82a7d0' },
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

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12 lg:p-16 bg-white">
        <div className="lg:hidden mb-8">
          <RanFurlyLogo variant="light" height={28} />
        </div>

        <div className="my-auto max-w-sm w-full mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[7px] bg-[#edf4e8] border border-[#dbe8d6] text-[11px] font-bold text-[#174c3b] mb-5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Role-Based Workspace Access</span>
          </div>

          <h2 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[#15231f]">
            Sign in to CRM
          </h2>
          <p className="text-[13px] text-[#53615a] mt-2 leading-relaxed">
            Authenticate with your authorized Google account to sync with Cloud Firestore, or open the interactive preview workspace with sample RanFurly records.
          </p>

          <div className="mt-8 space-y-2.5">
            <button
              type="button"
              onClick={signInGoogle}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-xs font-bold rounded-[7px] bg-[#174c3b] text-white hover:bg-[#0f392b] transition-colors cursor-pointer"
            >
              <span>Sign in with Google</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={enterPreviewMode}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold rounded-[7px] border border-[#d6e0d9] bg-[#fbfcfb] text-[#15231f] hover:bg-[#eef3ed] hover:border-[#adc39f] transition-colors cursor-pointer"
            >
              <span>Explore Interactive Preview</span>
            </button>
          </div>

          <p className="text-[11px] text-[#68766e] mt-6 leading-relaxed">
            Interactive preview saves changes locally in your browser. Google sign-in activates cloud-backed persistence, audit logging, and security rule enforcement.
          </p>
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
