import { Plus } from 'lucide-react';
import { useCrm } from '../../store/crm-context';
import { DocumentSection } from '../documents/DocumentSection';
import { formatCurrency } from '../../lib/crm-logic';
import {
  EmptyState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  statusToneForStage,
} from '../ui/Primitives';

export function ActiveClientsView({
  mode,
  onOpenCompany,
}: {
  mode: 'clients' | 'accounts' | 'development' | 'renewals';
  onOpenCompany: (companyId: string) => void;
}) {
  const { state, currentUser, addOpportunity } = useCrm();
  const clients = state.companies.filter((c) => !c.archived && c.isClient);

  const meta = {
    clients: {
      crumb: 'Delivery & Clients / Active Clients',
      title: 'Active Clients',
      desc: 'Converted enterprise clients with full historical research, contracts, and communication timelines retained.',
    },
    accounts: {
      crumb: 'Delivery & Clients / Client Accounts',
      title: 'Client Accounts',
      desc: 'Commercial account summary linking signed contracts, satisfaction scores, and account owners.',
    },
    development: {
      crumb: 'Delivery & Clients / Account Development',
      title: 'Account Development',
      desc: 'Long-term client health, stakeholder satisfaction, and structured follow-on engagement planning.',
    },
    renewals: {
      crumb: 'Delivery & Clients / Renewals & Expansion',
      title: 'Renewals & Expansion Opportunities',
      desc: 'Distinguishes existing client expansion and retainer renewals from net-new client acquisition.',
    },
  }[mode];

  const expansionOpps = state.opportunities.filter((o) => !o.archived && o.isExpansion);
  const newClientWon = state.opportunities.filter((o) => !o.archived && o.stage === 'Won' && !o.isExpansion).reduce((s, o) => s + o.estimatedValue, 0);
  const expansionWon = state.opportunities.filter((o) => !o.archived && o.stage === 'Won' && o.isExpansion).reduce((s, o) => s + o.estimatedValue, 0);

  return (
    <div>
      <PageHeader breadcrumb={meta.crumb} title={meta.title} description={meta.desc} />

      {mode === 'renewals' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 border border-[#e0e0e0] rounded-md bg-[#ffffff] divide-y sm:divide-y-0 sm:divide-x divide-[#e0e0e0] mb-6">
          <div className="p-5">
            <p className="text-xs text-[#505050]">New Client Revenue (Won)</p>
            <p className="font-mono text-2xl font-semibold mt-1 tabular-nums">{formatCurrency(newClientWon)}</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#505050]">Client Expansion Revenue (Won)</p>
            <p className="font-mono text-2xl font-semibold mt-1 tabular-nums text-[#b7472a]">{formatCurrency(expansionWon)}</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#505050]">Active Expansion Pipeline</p>
            <p className="font-mono text-2xl font-semibold mt-1 tabular-nums">
              {formatCurrency(expansionOpps.filter((o) => o.stage !== 'Won' && o.stage !== 'Lost').reduce((s, o) => s + o.estimatedValue, 0))}
            </p>
          </div>
        </div>
      )}

      {clients.length === 0 ? (
        <EmptyState title="No active clients yet" description="Convert a Won opportunity to create an active client account." />
      ) : (
        <div className="space-y-4">
          {clients.map((comp) => {
            const ca = state.clientAccounts.find((x) => x.companyId === comp.id);
            const contracts = state.contracts.filter((c) => c.companyId === comp.id);
            const contractTotal = contracts.reduce((s, c) => s + c.value, 0);
            const owner = state.teamMembers.find((m) => m.id === comp.accountOwnerId);
            return (
              <div key={comp.id} className="border border-[#e0e0e0] rounded-md bg-[#ffffff] p-5 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#e0e0e0] pb-3">
                  <div>
                    <button type="button" onClick={() => onOpenCompany(comp.id)} className="font-display text-base font-semibold text-[#212121] hover:text-[#b7472a] cursor-pointer">
                      {comp.name}
                    </button>
                    <p className="text-[#505050] mt-0.5">{comp.industry} · {comp.country} · Owner: {owner?.fullName}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {ca && <StatusText label={ca.healthStatus} tone={statusToneForStage(ca.healthStatus)} />}
                    <SecondaryButton onClick={() => onOpenCompany(comp.id)}>Open Full Profile</SecondaryButton>
                    <PrimaryButton
                      onClick={() =>
                        addOpportunity({
                          title: `${comp.name.split(' ')[0]} Phase Next Expansion`,
                          companyId: comp.id,
                          description: 'Follow-on expansion engagement identified during account development review.',
                          businessProblem: 'Expand platform capabilities across additional teams.',
                          proposedSolution: 'Scoped next-phase engineering delivery.',
                          industry: comp.industry,
                          serviceCategory: 'Web Products & Custom Software',
                          estimatedValue: ca?.maintenanceOpportunityValue || 65000,
                          currency: 'USD',
                          probability: 40,
                          classification: 'Strategic',
                          priority: 'Medium',
                          complexity: 'Medium',
                          ownerId: currentUser.id,
                          technicalOwnerId:
                            state.teamMembers.find((m) => m.role === 'Technical Lead' && m.active)?.id || currentUser.id,
                          expectedCloseDate: '2027-06-30',
                          source: 'Existing Client Expansion',
                          stage: 'Qualified',
                          nextAction: 'Schedule quarterly account review',
                          nextActionDate: '2027-01-20',
                          competitors: '',
                          risks: '',
                          dependencies: '',
                          notes: '',
                          isExpansion: true,
                          qualificationScores: { businessNeed: 4, strategicFit: 5, technicalFeasibility: 5, commercialViability: 4, stakeholderAccess: 5, timing: 4, deliveryCapability: 5 },
                        })
                      }
                    >
                      <Plus className="w-3 h-3" />
                      <span>Expansion Opp</span>
                    </PrimaryButton>
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div><p className="text-[#6e6c69]">Active Contract Value</p><p className="font-mono text-sm mt-0.5 text-[#212121]">{formatCurrency(contractTotal)}</p></div>
                  <div><p className="text-[#6e6c69]">Renewal Date</p><p className="font-mono text-sm mt-0.5">{ca?.renewalDate || '—'}</p></div>
                  <div><p className="text-[#6e6c69]">Maintenance / Expansion Est.</p><p className="font-mono text-sm mt-0.5">{formatCurrency((ca?.maintenanceOpportunityValue || 0) + (ca?.expansionOpportunityValue || 0))}</p></div>
                  <div><p className="text-[#6e6c69]">Satisfaction Score</p><p className="font-mono text-sm mt-0.5 text-[#b7472a]">{ca ? `${ca.satisfactionScore} / 10` : '—'}</p></div>
                </div>
                {ca?.feedbackNotes && <p className="text-[#35322e] leading-relaxed">{ca.feedbackNotes}</p>}
                <div className="pt-3 border-t border-[#e0e0e0]">
                  <DocumentSection
                    moduleType="client"
                    entityId={ca?.id || comp.id}
                    entityLabel={comp.name}
                    companyId={comp.id}
                    title="Client & Contract Documents"
                    compact
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProjectHandoverView() {
  const { state, updateHandover } = useCrm();

  return (
    <div>
      <PageHeader
        breadcrumb="Delivery & Clients / Project Handover"
        title="Project Handovers"
        description="Structured delivery dossiers ensuring zero context loss between business development and engineering execution."
      />

      {state.handovers.length === 0 ? (
        <EmptyState title="No handover dossiers" description="Convert a Won opportunity to generate a structured handover checklist." />
      ) : (
        <div className="space-y-5">
          {state.handovers.map((h) => {
            const comp = state.companies.find((c) => c.id === h.companyId);
            const opp = state.opportunities.find((o) => o.id === h.opportunityId);
            const completed = h.checklist.filter((i) => i.completed).length;
            return (
              <div key={h.id} className="border border-[#e0e0e0] rounded-md bg-[#ffffff] p-5 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#e0e0e0] pb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#212121]">{comp?.name} — {opp?.title}</h2>
                    <p className="text-[#6e6c69] font-mono mt-0.5">{h.timeline} · Checklist {completed}/{h.checklist.length} complete</p>
                  </div>
                  <select
                    aria-label="Handover status"
                    value={h.status}
                    onChange={(e) => updateHandover(h.id, { status: e.target.value as typeof h.status })}
                    className="px-2.5 py-1.5 text-xs bg-[#f7f5f2] border border-[#e0e0e0] rounded text-[#212121]"
                  >
                    {['Draft', 'Pending Acceptance', 'Accepted', 'In Delivery'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  <div><p className="text-[#6e6c69] mb-1">Business Objectives</p><p className="text-[#212121]">{h.objectives || '—'}</p></div>
                  <div><p className="text-[#6e6c69] mb-1">Approved Scope &amp; Deliverables</p><p className="text-[#212121]">{h.deliverables || h.finalScope || '—'}</p></div>
                  <div><p className="text-[#6e6c69] mb-1">Commercial Commitments</p><p className="text-[#b7472a]">{h.commercialCommitments || '—'}</p></div>
                </div>

                <div className="border-t border-[#e0e0e0] pt-4">
                  <p className="font-semibold text-[#212121] mb-2.5">Delivery Acceptance Checklist</p>
                  <div className="space-y-2">
                    {h.checklist.map((item) => (
                      <label key={item.id} className="flex items-center gap-2.5 cursor-pointer text-[#35322e]">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() =>
                            updateHandover(h.id, {
                              checklist: h.checklist.map((x) =>
                                x.id === item.id ? { ...x, completed: !x.completed } : x
                              ),
                            })
                          }
                          className="accent-[#b7472a]"
                        />
                        <span className={item.completed ? 'line-through text-[#6e6c69]' : ''}>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="pt-3 border-t border-[#e0e0e0]">
                  <DocumentSection
                    moduleType="handover"
                    entityId={h.id}
                    entityLabel={`${comp?.name || 'Client'} — ${opp?.title || 'Handover'}`}
                    companyId={h.companyId}
                    title="Handover & Delivery Documents"
                    compact
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
