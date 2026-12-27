import { useEffect, useMemo, useState } from 'react';
import { Plus, Printer, History } from 'lucide-react';
import type { ContractStatus, Proposal, ProposalStatus, ProposalType } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { DocumentSection } from '../documents/DocumentSection';
import { formatCurrency, formatShortDate } from '../../lib/crm-logic';
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  inputCls,
  selectCls,
  statusToneForStage,
  textareaCls,
} from '../ui/Primitives';

const PROPOSAL_TYPES: ProposalType[] = [
  'Digital & Business Assessment',
  'Technical Assessment',
  'Solution & Implementation Proposal',
  'Software Development Proposal',
  'AI & Automation Proposal',
  'Cloud & Infrastructure Proposal',
  'Maintenance & Support Proposal',
  'Consulting Proposal',
  'Other',
];

const PROPOSAL_STATUSES: ProposalStatus[] = [
  'Draft',
  'Internal Review',
  'Approved',
  'Submitted',
  'Under Review',
  'Revision Requested',
  'Negotiation',
  'Accepted',
  'Rejected',
  'Expired',
  'Withdrawn',
];

export function ProposalsView({ documentsMode = false }: { documentsMode?: boolean }) {
  const { state, currentUser, permissions, addProposal, updateProposal, showToast } = useCrm();
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const activeProposals = useMemo(() => state.proposals.filter((p) => !p.archived), [state.proposals]);
  const [selectedId, setSelectedId] = useState(activeProposals[0]?.id || '');
  const [createOpen, setCreateOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revAmount, setRevAmount] = useState(0);
  const [revSummary, setRevSummary] = useState('');
  const [revExec, setRevExec] = useState('');

  const [form, setForm] = useState({
    companyId: '',
    opportunityId: '',
    title: '',
    proposalType: 'Solution & Implementation Proposal' as ProposalType,
    amount: 120000,
    executiveSummary: '',
    scopeOfWork: '',
    deliverables: '',
    timeline: '12 weeks',
    commercialTerms: 'Fixed-price milestone billing, Net 30.',
  });

  useEffect(() => {
    if (!createOpen) return;
    setForm((prev) => {
      const companyId =
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '';
      const opps = state.opportunities.filter((o) => !o.archived && o.companyId === companyId);
      const oppValid = opps.some((o) => o.id === prev.opportunityId);
      return {
        ...prev,
        companyId,
        opportunityId: oppValid ? prev.opportunityId : opps[0]?.id || '',
      };
    });
  }, [createOpen, activeCompanies, state.opportunities]);

  const companyOpps = useMemo(
    () => state.opportunities.filter((o) => !o.archived && o.companyId === form.companyId),
    [state.opportunities, form.companyId]
  );

  const active = activeProposals.find((p) => p.id === selectedId) || activeProposals[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before creating a proposal.', 'error');
      return;
    }
    if (!form.title.trim()) {
      showToast('Proposal title is required.', 'error');
      return;
    }
    const created = addProposal({
      companyId: form.companyId,
      opportunityId: form.opportunityId,
      title: form.title.trim(),
      ownerId: currentUser.id,
      proposalType: form.proposalType,
      version: 1,
      prepDate: new Date().toISOString().slice(0, 10),
      submissionDate: '',
      validityDate: '2027-03-31',
      expectedCloseDate: '2027-02-28',
      currency: 'USD',
      amount: Number(form.amount) || 0,
      status: 'Draft',
      sections: {
        executiveSummary: form.executiveSummary,
        clientRequirements: 'Synchronized from discovery sessions.',
        currentSituation: '',
        businessChallenges: '',
        proposedSolution: form.scopeOfWork,
        technicalApproach: '',
        scopeOfWork: form.scopeOfWork,
        deliverables: form.deliverables,
        timeline: form.timeline,
        projectPhases: '',
        responsibilities: '',
        assumptions: '',
        exclusions: '',
        acceptanceCriteria: 'Joint UAT sign-off.',
        commercialTerms: form.commercialTerms,
        paymentMilestones: '30% Kickoff / 40% Delivery / 30% Acceptance',
        optionalFutureOpportunities: '',
        nextSteps: 'Review and issue signed SOW.',
      },
    });
    setSelectedId(created.id);
    setCreateOpen(false);
    setForm({ ...form, title: '', executiveSummary: '', scopeOfWork: '', deliverables: '' });
  };

  const openRevision = (p: Proposal) => {
    setRevAmount(p.amount);
    setRevExec(p.sections.executiveSummary);
    setRevSummary('');
    setReviseOpen(true);
  };

  return (
    <div>
      <PageHeader
        breadcrumb={`Sales & Proposals / ${documentsMode ? 'Proposal Documents' : 'Proposal Management'}`}
        title={documentsMode ? 'Proposal Documents' : 'Proposal Management'}
        description="Structured proposal authoring with immutable version retention before modifying approved or submitted proposals, plus print-ready PDF export."
        actions={
          <>
            {active && (
              <>
                <SecondaryButton onClick={() => setHistoryOpen(true)}>
                  <History className="w-3.5 h-3.5" />
                  <span>Versions ({active.versionHistory.length + 1})</span>
                </SecondaryButton>
                <SecondaryButton onClick={() => window.print()}>
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </SecondaryButton>
              </>
            )}
            <PrimaryButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Proposal</span>
            </PrimaryButton>
          </>
        }
      />

      {activeProposals.length === 0 ? (
        <EmptyState
          title="No proposals yet"
          description="Create your first structured commercial proposal with immutable version history."
          actionLabel="New Proposal"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 border border-[#e0e0e0] rounded-md bg-[#ffffff] divide-y divide-[#e0e0e0] self-start no-print">
          {activeProposals.map((p) => {
            const comp = state.companies.find((c) => c.id === p.companyId);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${active?.id === p.id ? 'bg-[#f8ece8]' : 'hover:bg-[#eeece9]'}`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#6e6c69]">{p.proposalCode} · v{p.version}</span>
                  <StatusText label={p.status} tone={statusToneForStage(p.status)} />
                </div>
                <p className="text-xs font-medium text-[#212121] mt-1">{p.title}</p>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-[#505050]">
                  <span>{comp?.name}</span>
                  <span className="font-mono text-[#212121]">{formatCurrency(p.amount)}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {active && (
            <div className="print-sheet border border-[#e0e0e0] rounded-md bg-[#ffffff] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-[#e0e0e0] pb-5">
                <div>
                  <p className="text-xs font-mono text-[#b7472a]">
                    RanFurly Systems, Inc. · {active.proposalCode} · Version {active.version}
                  </p>
                  <h2 className="font-display text-xl font-semibold text-[#212121] mt-1">{active.title}</h2>
                  <p className="text-xs text-[#505050] mt-1">
                    {active.proposalType} · Prepared {active.prepDate} · Valid through {active.validityDate}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-mono text-2xl font-semibold text-[#212121] tabular-nums">{formatCurrency(active.amount)}</p>
                  <div className="mt-2 flex items-center gap-2 sm:justify-end no-print">
                    <select
                      aria-label="Proposal status"
                      value={active.status}
                      onChange={(e) => {
                        const next = e.target.value as ProposalStatus;
                        if (next === 'Approved' && !permissions.approveCommercial) return;
                        updateProposal(active.id, { status: next });
                      }}
                      className="px-2 py-1 text-xs bg-[#f7f5f2] border border-[#d4d0cb] rounded text-[#212121]"
                    >
                      {PROPOSAL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <SecondaryButton onClick={() => openRevision(active)}>Revise (New Version)</SecondaryButton>
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6 text-xs leading-relaxed">
                {[
                  ['Executive Summary', active.sections.executiveSummary],
                  ['Client Requirements', active.sections.clientRequirements],
                  ['Proposed Solution', active.sections.proposedSolution],
                  ['Technical Approach', active.sections.technicalApproach],
                  ['Scope of Work', active.sections.scopeOfWork],
                  ['Deliverables', active.sections.deliverables],
                  ['Timeline & Phases', `${active.sections.timeline} — ${active.sections.projectPhases}`],
                  ['Assumptions & Exclusions', `${active.sections.assumptions} Excludes: ${active.sections.exclusions}`],
                  ['Commercial Terms', active.sections.commercialTerms],
                  ['Payment Milestones', active.sections.paymentMilestones],
                  ['Acceptance Criteria', active.sections.acceptanceCriteria],
                  ['Next Steps', active.sections.nextSteps],
                ].map(([heading, content]) => (
                  <div key={heading} className="space-y-1">
                    <p className="text-[#6e6c69] font-medium">{heading}</p>
                    <p className="text-[#35322e]">{content || '—'}</p>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-[#e0e0e0]">
                <DocumentSection
                  moduleType="proposal"
                  entityId={active.id}
                  entityLabel={`${active.proposalCode} · ${active.title} (v${active.version})`}
                  companyId={active.companyId}
                  title="Proposal Documents & Revisions"
                  compact
                />
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Revise Proposal (Preserves Version History) */}
      <Modal open={reviseOpen} onClose={() => setReviseOpen(false)} title="Save New Proposal Version" subtitle="Previous approved or submitted version is preserved immutably.">
        <div className="space-y-4">
          <Field label="Revision Summary" required>
            <input className={inputCls} value={revSummary} onChange={(e) => setRevSummary(e.target.value)} placeholder="e.g. Adjusted pricing after scope refinement" />
          </Field>
          <Field label="Revised Amount (USD)">
            <input type="number" className={inputCls} value={revAmount} onChange={(e) => setRevAmount(Number(e.target.value))} />
          </Field>
          <Field label="Updated Executive Summary">
            <textarea className={textareaCls} value={revExec} onChange={(e) => setRevExec(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setReviseOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                if (!active) return;
                updateProposal(
                  active.id,
                  { amount: revAmount, sections: { ...active.sections, executiveSummary: revExec } },
                  true,
                  revSummary || `Revised to v${active.version + 1}`
                );
                setReviseOpen(false);
              }}
            >
              Publish Version {(active?.version || 1) + 1}
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* Version History Modal */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Proposal Version History">
        {active && (
          <div className="space-y-3 text-xs">
            <div className="p-3 border border-[#b7472a]/40 bg-[#b7472a]/10 rounded-md flex justify-between">
              <div>
                <p className="font-semibold text-[#212121]">Version {active.version} (Current)</p>
                <p className="text-[#505050] mt-0.5">{active.status}</p>
              </div>
              <span className="font-mono font-semibold text-[#b7472a]">{formatCurrency(active.amount)}</span>
            </div>
            {active.versionHistory.map((v) => (
              <div key={v.version} className="p-3 border border-[#e0e0e0] rounded-md flex justify-between">
                <div>
                  <p className="font-medium text-[#212121]">Version {v.version} · {v.status}</p>
                  <p className="text-[#505050] mt-0.5">{v.summary}</p>
                  <p className="text-[11px] font-mono text-[#6e6c69] mt-0.5">Saved by {v.savedBy} on {formatShortDate(v.savedAt)}</p>
                </div>
                <span className="font-mono text-[#35322e]">{formatCurrency(v.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Create Proposal Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Proposal">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select
                required
                className={selectCls}
                value={form.companyId}
                onChange={(e) => {
                  const nextCompId = e.target.value;
                  const firstOpp = state.opportunities.find((o) => !o.archived && o.companyId === nextCompId)?.id || '';
                  setForm({ ...form, companyId: nextCompId, opportunityId: firstOpp });
                }}
              >
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Opportunity">
              <select className={selectCls} value={form.opportunityId} onChange={(e) => setForm({ ...form, opportunityId: e.target.value })}>
                <option value="">No linked opportunity</option>
                {companyOpps.map((o) => <option key={o.id} value={o.id}>{o.oppCode} — {o.title}</option>)}
              </select>
            </Field>
            <Field label="Proposal Title" required><input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Proposal Type">
              <select className={selectCls} value={form.proposalType} onChange={(e) => setForm({ ...form, proposalType: e.target.value as ProposalType })}>
                {PROPOSAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Amount (USD)"><input type="number" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} /></Field>
            <Field label="Timeline"><input className={inputCls} value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })} /></Field>
          </div>
          <Field label="Executive Summary"><textarea className={textareaCls} value={form.executiveSummary} onChange={(e) => setForm({ ...form, executiveSummary: e.target.value })} /></Field>
          <Field label="Scope of Work"><textarea className={textareaCls} value={form.scopeOfWork} onChange={(e) => setForm({ ...form, scopeOfWork: e.target.value })} /></Field>
          <Field label="Deliverables"><input className={inputCls} value={form.deliverables} onChange={(e) => setForm({ ...form, deliverables: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setCreateOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Draft Proposal</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function NegotiationsView() {
  const { state, currentUser, addNegotiation, showToast } = useCrm();
  const [open, setOpen] = useState(false);
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const [form, setForm] = useState({
    companyId: '',
    opportunityId: '',
    proposalId: '',
    clientFeedback: '',
    scopeChanges: '',
    discountPercent: 0,
    revisedPricing: 150000,
    pendingApprovals: '',
    expectedDecisionDate: '2027-01-20',
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => {
      const companyId =
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '';
      const opps = state.opportunities.filter((o) => !o.archived && o.companyId === companyId);
      const props = state.proposals.filter((p) => !p.archived && p.companyId === companyId);
      return {
        ...prev,
        companyId,
        opportunityId: opps.some((o) => o.id === prev.opportunityId) ? prev.opportunityId : opps[0]?.id || '',
        proposalId: props.some((p) => p.id === prev.proposalId) ? prev.proposalId : props[0]?.id || '',
      };
    });
  }, [open, activeCompanies, state.opportunities, state.proposals]);

  const companyOpps = useMemo(
    () => state.opportunities.filter((o) => !o.archived && o.companyId === form.companyId),
    [state.opportunities, form.companyId]
  );

  const companyProposals = useMemo(
    () => state.proposals.filter((p) => !p.archived && p.companyId === form.companyId),
    [state.proposals, form.companyId]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before logging a negotiation.', 'error');
      return;
    }
    addNegotiation({
      ...form,
      requestedChanges: form.scopeChanges,
      budgetDiscussion: '',
      notes: form.clientFeedback,
      status: 'Active',
      ownerId: currentUser.id,
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, clientFeedback: '', scopeChanges: '', pendingApprovals: '', discountPercent: 0 }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Sales & Proposals / Negotiations"
        title="Negotiations"
        description="Log client feedback, requested scope changes, pricing revisions, discounts, and pending commercial approvals."
        actions={<PrimaryButton onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5" /><span>Log Negotiation</span></PrimaryButton>}
      />
      {state.negotiations.length === 0 ? (
        <EmptyState
          title="No negotiations logged"
          description="Record commercial feedback, discount requests, and pricing revisions during active proposal reviews."
          actionLabel="Log Negotiation"
          onAction={() => setOpen(true)}
        />
      ) : (
      <div className="space-y-4">
        {state.negotiations.map((n) => {
          const comp = state.companies.find((c) => c.id === n.companyId);
          return (
            <div key={n.id} className="border border-[#e0e0e0] rounded-md bg-[#ffffff] p-5 text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-[#e0e0e0] pb-3">
                <div>
                  <p className="font-display text-sm font-semibold text-[#212121]">{comp?.name}</p>
                  <p className="text-[#6e6c69] font-mono mt-0.5">Decision Target: {n.expectedDecisionDate}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-base font-semibold text-[#b7472a]">{formatCurrency(n.revisedPricing)}</p>
                  <StatusText label={n.status} tone={statusToneForStage(n.status)} />
                </div>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                <div><p className="text-[#6e6c69] mb-1">Client Feedback</p><p className="text-[#212121]">{n.clientFeedback}</p></div>
                <div><p className="text-[#6e6c69] mb-1">Scope Changes</p><p className="text-[#212121]">{n.scopeChanges || '—'}</p></div>
                <div><p className="text-[#6e6c69] mb-1">Pending Approvals</p><p className="text-[#8a6128]">{n.pendingApprovals || 'None'}</p></div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log Negotiation Entry">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select
                required
                className={selectCls}
                value={form.companyId}
                onChange={(e) => {
                  const nextCompId = e.target.value;
                  const firstOpp = state.opportunities.find((o) => !o.archived && o.companyId === nextCompId)?.id || '';
                  const firstProp = state.proposals.find((p) => !p.archived && p.companyId === nextCompId)?.id || '';
                  setForm({ ...form, companyId: nextCompId, opportunityId: firstOpp, proposalId: firstProp });
                }}
              >
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Opportunity">
              <select className={selectCls} value={form.opportunityId} onChange={(e) => setForm({ ...form, opportunityId: e.target.value })}>
                <option value="">No linked opportunity</option>
                {companyOpps.map((o) => <option key={o.id} value={o.id}>{o.oppCode} — {o.title}</option>)}
              </select>
            </Field>
            <Field label="Proposal">
              <select className={selectCls} value={form.proposalId} onChange={(e) => setForm({ ...form, proposalId: e.target.value })}>
                <option value="">No linked proposal</option>
                {companyProposals.map((p) => <option key={p.id} value={p.id}>{p.proposalCode} — {p.title}</option>)}
              </select>
            </Field>
            <Field label="Revised Pricing (USD)"><input type="number" className={inputCls} value={form.revisedPricing} onChange={(e) => setForm({ ...form, revisedPricing: Number(e.target.value) })} /></Field>
            <Field label="Discount (%)"><input type="number" min={0} max={50} className={inputCls} value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: Number(e.target.value) })} /></Field>
            <Field label="Expected Decision Date"><input type="date" className={inputCls} value={form.expectedDecisionDate} onChange={(e) => setForm({ ...form, expectedDecisionDate: e.target.value })} /></Field>
          </div>
          <Field label="Client Feedback"><textarea className={textareaCls} value={form.clientFeedback} onChange={(e) => setForm({ ...form, clientFeedback: e.target.value })} /></Field>
          <Field label="Scope Changes"><input className={inputCls} value={form.scopeChanges} onChange={(e) => setForm({ ...form, scopeChanges: e.target.value })} /></Field>
          <Field label="Pending Approvals"><input className={inputCls} value={form.pendingApprovals} onChange={(e) => setForm({ ...form, pendingApprovals: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function ContractsView() {
  const { state, currentUser, permissions, addContract, updateContract, showToast } = useCrm();
  const [open, setOpen] = useState(false);
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const [form, setForm] = useState({
    companyId: '',
    opportunityId: '',
    proposalId: '',
    value: 150000,
    startDate: '2027-01-15',
    endDate: '2027-12-31',
    paymentTerms: 'Net 30 · Milestone billing',
    purchaseOrder: '',
    signedDocName: '',
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => {
      const companyId =
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '';
      const opps = state.opportunities.filter((o) => !o.archived && o.companyId === companyId);
      const props = state.proposals.filter((p) => !p.archived && p.companyId === companyId);
      return {
        ...prev,
        companyId,
        opportunityId: opps.some((o) => o.id === prev.opportunityId) ? prev.opportunityId : opps[0]?.id || '',
        proposalId: props.some((p) => p.id === prev.proposalId) ? prev.proposalId : props[0]?.id || '',
      };
    });
  }, [open, activeCompanies, state.opportunities, state.proposals]);

  const companyOpps = useMemo(
    () => state.opportunities.filter((o) => !o.archived && o.companyId === form.companyId),
    [state.opportunities, form.companyId]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before adding a contract.', 'error');
      return;
    }
    addContract({
      ...form,
      currency: 'USD',
      status: 'Draft',
      approvedBy: currentUser.fullName,
      ownerId: currentUser.id,
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, purchaseOrder: '', signedDocName: '' }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Sales & Proposals / Contracts"
        title="Contracts & Purchase Orders"
        description="Executed agreements, billing schedules, and commercial approvals. Status modifications are restricted by role permissions."
        actions={
          <PrimaryButton onClick={() => setOpen(true)} disabled={!permissions.manageContracts}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Contract</span>
          </PrimaryButton>
        }
      />

      {state.contracts.length === 0 ? (
        <EmptyState
          title="No contracts recorded"
          description="Executed statements of work and purchase orders will appear here."
          actionLabel={permissions.manageContracts ? 'Add Contract' : undefined}
          onAction={permissions.manageContracts ? () => setOpen(true) : undefined}
        />
      ) : (
      <div className="border border-[#e0e0e0] rounded-md bg-[#ffffff] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Contract ID</th>
                <th className="text-left font-medium px-4 py-2.5">Company</th>
                <th className="text-right font-medium px-4 py-2.5">Value</th>
                <th className="text-left font-medium px-4 py-2.5">PO #</th>
                <th className="text-left font-medium px-4 py-2.5">Term</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e0e0]">
              {state.contracts.map((c) => {
                const comp = state.companies.find((x) => x.id === c.companyId);
                return (
                  <tr key={c.id} className="hover:bg-[#eeece9]">
                    <td className="px-4 py-3 font-mono text-[#212121]">{c.contractCode}</td>
                    <td className="px-4 py-3 text-[#35322e]">{comp?.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#b7472a]">{formatCurrency(c.value)}</td>
                    <td className="px-4 py-3 font-mono text-[#505050]">{c.purchaseOrder || '—'}</td>
                    <td className="px-4 py-3 text-[#505050] font-mono">{c.startDate} → {c.endDate}</td>
                    <td className="px-4 py-3">
                      {permissions.manageContracts ? (
                        <select
                          aria-label={`Update status for ${c.contractCode}`}
                          value={c.status}
                          onChange={(e) => updateContract(c.id, { status: e.target.value as ContractStatus })}
                          className="px-2 py-1 text-xs bg-[#f7f5f2] border border-[#e0e0e0] rounded text-[#212121]"
                        >
                          {['Draft', 'Legal Review', 'Pending Signature', 'Active', 'Completed', 'Terminated'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <StatusText label={c.status} tone={statusToneForStage(c.status)} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Contract Record">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select
                required
                className={selectCls}
                value={form.companyId}
                onChange={(e) => {
                  const nextCompId = e.target.value;
                  const firstOpp = state.opportunities.find((o) => !o.archived && o.companyId === nextCompId)?.id || '';
                  const firstProp = state.proposals.find((p) => !p.archived && p.companyId === nextCompId)?.id || '';
                  setForm({ ...form, companyId: nextCompId, opportunityId: firstOpp, proposalId: firstProp });
                }}
              >
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Opportunity">
              <select className={selectCls} value={form.opportunityId} onChange={(e) => setForm({ ...form, opportunityId: e.target.value })}>
                <option value="">No linked opportunity</option>
                {companyOpps.map((o) => <option key={o.id} value={o.id}>{o.oppCode} — {o.title}</option>)}
              </select>
            </Field>
            <Field label="Contract Value (USD)"><input type="number" className={inputCls} value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} /></Field>
            <Field label="Purchase Order #"><input className={inputCls} value={form.purchaseOrder} onChange={(e) => setForm({ ...form, purchaseOrder: e.target.value })} /></Field>
            <Field label="Start Date"><input type="date" className={inputCls} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
            <Field label="End Date"><input type="date" className={inputCls} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
          </div>
          <Field label="Signed Document Filename"><input className={inputCls} value={form.signedDocName} onChange={(e) => setForm({ ...form, signedDocName: e.target.value })} /></Field>
          <Field label="Payment Terms"><input className={inputCls} value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Contract</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
