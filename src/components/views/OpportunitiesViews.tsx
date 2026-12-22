import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Search,
  CheckCircle2,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ComplexityLevel,
  LossReason,
  Opportunity,
  OpportunityClassification,
  PipelineStage,
  PriorityLevel,
  QualificationScores,
  ServicePillar,
} from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  PIPELINE_STAGES,
  buildCsv,
  calculateQualificationScore,
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
} from '../../lib/crm-logic';
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  downloadTextFile,
  inputCls,
  selectCls,
  statusToneForStage,
  textareaCls,
} from '../ui/Primitives';

type OppViewMode = 'kanban' | 'table' | 'list' | 'company' | 'owner' | 'calendar';

const LOSS_REASONS: LossReason[] = [
  'Price',
  'Competitor selected',
  'Budget unavailable',
  'Timing',
  'No decision',
  'Scope mismatch',
  'Technical limitations',
  'Internal cancellation',
  'Other',
];

export function OpportunitiesView({ onOpenCompany }: { onOpenCompany: (id: string) => void }) {
  const { state, currentUser, permissions, addOpportunity, moveOpportunityStage, updateOpportunity, showToast } = useCrm();
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const [view, setView] = useState<OppViewMode>('kanban');
  const [search, setSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState('All');
  const [ownerFilter, setOwnerFilter] = useState('All');
  const [dragOppId, setDragOppId] = useState<string | null>(null);

  const [pendingMove, setPendingMove] = useState<{ opp: Opportunity; toStage: PipelineStage } | null>(null);
  const [moveNote, setMoveNote] = useState('');
  const [lossReason, setLossReason] = useState<LossReason>('Timing');
  const [lossNotes, setLossNotes] = useState('');

  const [qualOpp, setQualOpp] = useState<Opportunity | null>(null);
  const [qualDraft, setQualDraft] = useState<QualificationScores>({
    businessNeed: 4,
    strategicFit: 4,
    technicalFeasibility: 4,
    commercialViability: 4,
    stakeholderAccess: 4,
    timing: 4,
    deliveryCapability: 4,
    reasoning: '',
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    companyId: '',
    title: '',
    serviceCategory: 'Web Products & Custom Software' as ServicePillar,
    estimatedValue: 100000,
    probability: 25,
    stage: 'Qualified' as PipelineStage,
    priority: 'High' as PriorityLevel,
    classification: 'Strategic' as OpportunityClassification,
    complexity: 'Medium' as ComplexityLevel,
    expectedCloseDate: '2027-03-31',
    nextAction: '',
    nextActionDate: '2027-01-10',
    businessProblem: '',
    proposedSolution: '',
    isExpansion: false,
  });

  useEffect(() => {
    if (!createOpen) return;
    setForm((prev) => ({
      ...prev,
      companyId:
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '',
    }));
  }, [createOpen, activeCompanies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.opportunities
      .filter((o) => !o.archived)
      .filter((o) => serviceFilter === 'All' || o.serviceCategory === serviceFilter)
      .filter((o) => ownerFilter === 'All' || o.ownerId === ownerFilter)
      .filter((o) => !q || o.title.toLowerCase().includes(q) || o.oppCode.toLowerCase().includes(q));
  }, [state.opportunities, search, serviceFilter, ownerFilter]);

  const confirmStageMove = () => {
    if (!pendingMove) return;
    const ok = moveOpportunityStage(pendingMove.opp.id, pendingMove.toStage, moveNote, {
      lossReason: pendingMove.toStage === 'Lost' ? lossReason : undefined,
      lossNotes: pendingMove.toStage === 'Lost' ? lossNotes : undefined,
    });
    if (ok) {
      setPendingMove(null);
      setMoveNote('');
      setLossNotes('');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before adding an opportunity.', 'error');
      return;
    }
    if (!form.title.trim()) {
      showToast('Opportunity title is required.', 'error');
      return;
    }
    const comp = activeCompanies.find((c) => c.id === form.companyId);
    const technicalLeadId =
      state.teamMembers.find((m) => m.role === 'Technical Lead' && m.active)?.id || currentUser.id;
    addOpportunity({
      title: form.title.trim(),
      companyId: form.companyId,
      description: form.proposedSolution,
      businessProblem: form.businessProblem,
      proposedSolution: form.proposedSolution,
      industry: comp?.industry || 'Technology',
      serviceCategory: form.serviceCategory,
      estimatedValue: Number(form.estimatedValue) || 0,
      currency: state.settings.defaultCurrency,
      probability: Number(form.probability) || 0,
      classification: form.classification,
      priority: form.priority,
      complexity: form.complexity,
      ownerId: currentUser.id,
      technicalOwnerId: technicalLeadId,
      expectedCloseDate: form.expectedCloseDate,
      source: 'Direct BD',
      stage: form.stage,
      nextAction: form.nextAction,
      nextActionDate: form.nextActionDate,
      competitors: '',
      risks: '',
      dependencies: '',
      notes: '',
      isExpansion: form.isExpansion,
      qualificationScores: {
        businessNeed: 4,
        strategicFit: 4,
        technicalFeasibility: 4,
        commercialViability: 4,
        stakeholderAccess: 3,
        timing: 3,
        deliveryCapability: 5,
        reasoning: 'Initial qualification score.',
      },
    });
    setCreateOpen(false);
    setForm({ ...form, title: '', businessProblem: '', proposedSolution: '', nextAction: '' });
  };

  const openQualification = (opp: Opportunity) => {
    setQualOpp(opp);
    setQualDraft({ ...opp.qualificationScores });
  };

  const liveQual = calculateQualificationScore(qualDraft);

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Opportunities"
        title="Opportunities & Pipeline"
        description="Track every deal across RanFurly’s 14-stage pipeline with weighted qualification scoring, drag-and-drop stage governance, and audit history."
        actions={
          <>
            <SecondaryButton
              onClick={() =>
                downloadTextFile(
                  'ranfurly-opportunities.csv',
                  buildCsv(
                    ['Code', 'Title', 'Stage', 'Service Pillar', 'Value', 'Probability', 'Weighted', 'Priority', 'Close Date'],
                    filtered.map((o) => [o.oppCode, o.title, o.stage, o.serviceCategory, o.estimatedValue, o.probability, o.weightedValue, o.priority, o.expectedCloseDate])
                  )
                )
              }
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Opportunity</span>
            </PrimaryButton>
          </>
        }
      />

      {/* View Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-0.5 p-1 bg-[#ffffff] border border-[#dce5dc] rounded-md overflow-x-auto max-w-full">
          {(['kanban', 'table', 'list', 'company', 'owner', 'calendar'] as OppViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setView(m)}
              className={`px-2.5 py-1 text-xs font-medium rounded capitalize whitespace-nowrap cursor-pointer ${
                view === m ? 'bg-[#174c3b]/20 text-[#174c3b]' : 'text-[#53615a] hover:text-[#15231f]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#68766e] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or title..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f] w-48"
            />
          </div>
          <select aria-label="Filter by service pillar" value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]">
            <option value="All">All service pillars</option>
            <option value="Web Products & Custom Software">Web Products &amp; Custom Software</option>
            <option value="AI & Intelligent Workflows">AI &amp; Intelligent Workflows</option>
            <option value="Cloud & Delivery Engineering">Cloud &amp; Delivery Engineering</option>
          </select>
          <select aria-label="Filter by owner" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]">
            <option value="All">All owners</option>
            {state.teamMembers.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
          </select>
        </div>
      </div>

      {/* Kanban View */}
      {view === 'kanban' && (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-3 min-w-max">
            {PIPELINE_STAGES.map((stage) => {
              const items = filtered.filter((o) => o.stage === stage);
              const stageSum = items.reduce((s, o) => s + o.estimatedValue, 0);
              return (
                <div
                  key={stage}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragOppId) return;
                    const opp = state.opportunities.find((o) => o.id === dragOppId);
                    setDragOppId(null);
                    if (opp && opp.stage !== stage) setPendingMove({ opp, toStage: stage });
                  }}
                  className="w-64 shrink-0 border border-[#dce5dc] rounded-md bg-[#f3f5f1] flex flex-col max-h-[68vh]"
                >
                  <div className="px-3 py-2.5 border-b border-[#dce5dc] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#15231f] truncate">{stage}</span>
                    <span className="text-[11px] font-mono text-[#68766e] tabular-nums shrink-0">
                      {items.length} · {formatCompactCurrency(stageSum)}
                    </span>
                  </div>
                  <div className="p-2 space-y-2 overflow-y-auto flex-1">
                    {items.length === 0 ? (
                      <p className="text-[11px] text-[#88a98e] py-4 text-center">Drop deal here</p>
                    ) : (
                      items.map((o) => {
                        const comp = state.companies.find((c) => c.id === o.companyId);
                        return (
                          <div
                            key={o.id}
                            draggable
                            onDragStart={() => setDragOppId(o.id)}
                            className="p-3 rounded-md border border-[#dce5dc] bg-[#fbfcfb] hover:border-[#adc39f] cursor-grab active:cursor-grabbing space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono text-[#68766e]">{o.oppCode}</span>
                              <StatusText label={o.priority} tone={statusToneForStage(o.priority)} />
                            </div>
                            <p className="text-xs font-medium text-[#15231f] leading-snug">{o.title}</p>
                            <p className="text-[11px] text-[#53615a] truncate">{comp?.name}</p>
                            <div className="pt-2 border-t border-[#dce5dc] flex items-center justify-between text-[11px]">
                              <span className="font-mono text-[#174c3b] tabular-nums">{formatCurrency(o.estimatedValue)}</span>
                              <button
                                type="button"
                                onClick={() => openQualification(o)}
                                className="text-[#53615a] hover:text-[#15231f] cursor-pointer"
                              >
                                {o.qualificationRecommendation}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Table View */}
      {view === 'table' && (
        filtered.length === 0 ? (
          <EmptyState title="No matching opportunities" description="Adjust your filters or create a new opportunity." actionLabel="New Opportunity" onAction={() => setCreateOpen(true)} />
        ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Opportunity</th>
                  <th className="text-left font-medium px-4 py-2.5">Company</th>
                  <th className="text-left font-medium px-4 py-2.5">Stage</th>
                  <th className="text-right font-medium px-4 py-2.5">Value</th>
                  <th className="text-right font-medium px-4 py-2.5">Weighted</th>
                  <th className="text-left font-medium px-4 py-2.5">Qual.</th>
                  <th className="text-right font-medium px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5dc]">
                {filtered.map((o) => {
                  const comp = state.companies.find((c) => c.id === o.companyId);
                  return (
                    <tr key={o.id} className="hover:bg-[#eef3ed]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#15231f]">{o.title}</p>
                        <p className="text-[11px] font-mono text-[#68766e]">{o.oppCode} · {o.serviceCategory}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => onOpenCompany(o.companyId)} className="text-[#53615a] hover:text-[#174c3b] cursor-pointer">
                          {comp?.name}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Change stage for ${o.title}`}
                          value={o.stage}
                          onChange={(e) => setPendingMove({ opp: o, toStage: e.target.value as PipelineStage })}
                          className="px-2 py-1 text-xs bg-[#f5f7f5] border border-[#dce5dc] rounded text-[#15231f]"
                        >
                          {PIPELINE_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15231f]">{formatCurrency(o.estimatedValue)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#53615a]">{formatCurrency(o.weightedValue)}</td>
                      <td className="px-4 py-3"><StatusText label={o.qualificationRecommendation} tone={statusToneForStage(o.qualificationRecommendation)} /></td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => openQualification(o)} className="text-[#174c3b] hover:underline inline-flex items-center gap-1 cursor-pointer">
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Score</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        )
      )}

      {/* List View */}
      {view === 'list' && (
        filtered.length === 0 ? (
          <EmptyState title="No matching opportunities" description="Adjust your filters or create a new opportunity." actionLabel="New Opportunity" onAction={() => setCreateOpen(true)} />
        ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] divide-y divide-[#dce5dc]">
          {filtered.map((o) => {
            const comp = state.companies.find((c) => c.id === o.companyId);
            return (
              <div key={o.id} className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#15231f]"><span className="font-mono text-[#68766e] mr-2">{o.oppCode}</span>{o.title}</p>
                  <p className="text-xs text-[#53615a] mt-0.5">{comp?.name} · {o.businessProblem || o.description}</p>
                  <p className="text-[11px] text-[#68766e] mt-1">Next: {o.nextAction || 'Unscheduled'} · Target Close: {o.expectedCloseDate}</p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <p className="font-mono text-sm font-semibold text-[#15231f]">{formatCurrency(o.estimatedValue)}</p>
                  <StatusText label={`${o.stage} (${o.probability}%)`} tone={statusToneForStage(o.stage)} />
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {/* Company-based & Owner-based grouped views */}
      {(view === 'company' || view === 'owner') && (
        filtered.length === 0 ? (
          <EmptyState title="No matching opportunities" description="Adjust your filters or create a new opportunity." actionLabel="New Opportunity" onAction={() => setCreateOpen(true)} />
        ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {Array.from(
            filtered.reduce((map, o) => {
              const key = view === 'company'
                ? state.companies.find((c) => c.id === o.companyId)?.name || 'Unknown'
                : state.teamMembers.find((m) => m.id === o.ownerId)?.fullName || 'Unassigned';
              map.set(key, [...(map.get(key) || []), o]);
              return map;
            }, new Map<string, Opportunity[]>())
          ).map(([group, opps]) => (
            <div key={group} className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-4">
              <div className="flex items-center justify-between border-b border-[#dce5dc] pb-2 mb-3">
                <h3 className="font-display text-sm font-semibold text-[#15231f]">{group}</h3>
                <span className="font-mono text-xs text-[#174c3b] tabular-nums">
                  {formatCurrency(opps.reduce((s, x) => s + x.estimatedValue, 0))}
                </span>
              </div>
              <div className="divide-y divide-[#dce5dc] text-xs">
                {opps.map((o) => (
                  <div key={o.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#344b39] truncate">{o.title}</span>
                    <StatusText label={o.stage} tone={statusToneForStage(o.stage)} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {/* Calendar View (grouped by expected closing date) */}
      {view === 'calendar' && (
        filtered.length === 0 ? (
          <EmptyState title="No matching opportunities" description="Adjust your filters or create a new opportunity." actionLabel="New Opportunity" onAction={() => setCreateOpen(true)} />
        ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] divide-y divide-[#dce5dc]">
          {[...filtered]
            .sort((a, b) => a.expectedCloseDate.localeCompare(b.expectedCloseDate))
            .map((o) => (
              <div key={o.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-mono text-[#174c3b] w-28 shrink-0">{formatShortDate(o.expectedCloseDate)}</span>
                  <div className="min-w-0">
                    <p className="font-medium text-[#15231f] truncate">{o.title}</p>
                    <p className="text-[11px] text-[#68766e]">{o.oppCode} · {o.nextAction || 'No next action'}</p>
                  </div>
                </div>
                <span className="font-mono text-[#15231f] tabular-nums shrink-0">{formatCurrency(o.estimatedValue)}</span>
              </div>
            ))}
        </div>
        )
      )}

      {/* Stage Change Confirmation Modal */}
      <Modal
        open={Boolean(pendingMove)}
        onClose={() => setPendingMove(null)}
        title="Confirm Pipeline Stage Transition"
        subtitle={pendingMove ? `${pendingMove.opp.oppCode}: ${pendingMove.opp.stage} → ${pendingMove.toStage}` : ''}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          {pendingMove?.toStage === 'Won' && !permissions.approveCommercial && (
            <p className="text-xs text-[#9a3c35] border border-[#e6c2be] bg-[#fbf1f0] rounded-md p-3">
              Your current role ({currentUser.role}) does not hold commercial approval authority to mark opportunities Won. Switch to Management, Finance, or Administrator.
            </p>
          )}
          {pendingMove?.toStage === 'Lost' && (
            <>
              <Field label="Loss Reason" required>
                <select className={selectCls} value={lossReason} onChange={(e) => setLossReason(e.target.value as LossReason)}>
                  {LOSS_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </Field>
              <Field label="Loss Retrospective Notes">
                <textarea className={textareaCls} value={lossNotes} onChange={(e) => setLossNotes(e.target.value)} />
              </Field>
            </>
          )}
          <Field label="Stage Transition Note (Logged in Audit Trail)">
            <textarea className={textareaCls} value={moveNote} onChange={(e) => setMoveNote(e.target.value)} placeholder="Record approval reference, client feedback, or commercial confirmation..." />
          </Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setPendingMove(null)}>Cancel</SecondaryButton>
            <PrimaryButton
              disabled={pendingMove?.toStage === 'Won' && !permissions.approveCommercial}
              onClick={confirmStageMove}
            >
              Confirm Stage Change
            </PrimaryButton>
          </div>
        </div>
      </Modal>

      {/* Qualification Framework Modal */}
      <Modal
        open={Boolean(qualOpp)}
        onClose={() => setQualOpp(null)}
        title="Opportunity Qualification Framework"
        subtitle={qualOpp ? `${qualOpp.oppCode} · ${qualOpp.title}` : ''}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 border border-[#dce5dc] rounded-md bg-[#f5f7f5]">
            <div>
              <p className="text-xs text-[#53615a]">Weighted Qualification Score</p>
              <p className="font-mono text-2xl font-semibold text-[#15231f] mt-1 tabular-nums">{liveQual.score} / 100</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#53615a]">Recommendation</p>
              <p className="text-sm font-semibold mt-1">
                <StatusText label={liveQual.recommendation} tone={statusToneForStage(liveQual.recommendation)} />
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['businessNeed', 'Business Need (20%)'],
                ['strategicFit', 'Strategic Fit (15%)'],
                ['technicalFeasibility', 'Technical Feasibility (15%)'],
                ['commercialViability', 'Commercial Viability (15%)'],
                ['stakeholderAccess', 'Stakeholder Accessibility (15%)'],
                ['timing', 'Timing (10%)'],
                ['deliveryCapability', 'Delivery Capability (10%)'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={`${label}: ${qualDraft[key]} / 5`}>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={qualDraft[key]}
                  onChange={(e) => setQualDraft({ ...qualDraft, [key]: Number(e.target.value) })}
                  className="w-full accent-[#174c3b]"
                />
              </Field>
            ))}
          </div>

          <Field label="Scoring Reasoning (Does not replace management approval)">
            <textarea
              className={textareaCls}
              value={qualDraft.reasoning || ''}
              onChange={(e) => setQualDraft({ ...qualDraft, reasoning: e.target.value })}
            />
          </Field>

          <div className="flex flex-wrap justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setQualOpp(null)}>Close</SecondaryButton>
            {permissions.approveQualification && qualOpp && (
              <SecondaryButton
                onClick={() => {
                  updateOpportunity(qualOpp.id, {
                    qualificationScores: qualDraft,
                    managementApprovedBy: currentUser.id,
                  });
                  setQualOpp(null);
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#174c3b]" />
                <span>Save &amp; Record Mgmt Approval</span>
              </SecondaryButton>
            )}
            {qualOpp && (
              <PrimaryButton
                onClick={() => {
                  updateOpportunity(qualOpp.id, { qualificationScores: qualDraft });
                  setQualOpp(null);
                }}
              >
                Save Score
              </PrimaryButton>
            )}
          </div>
        </div>
      </Modal>

      {/* Create Opportunity Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Opportunity">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select required className={selectCls} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Opportunity Title" required><input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Service Pillar">
              <select className={selectCls} value={form.serviceCategory} onChange={(e) => setForm({ ...form, serviceCategory: e.target.value as ServicePillar })}>
                <option value="Web Products & Custom Software">Web Products &amp; Custom Software</option>
                <option value="AI & Intelligent Workflows">AI &amp; Intelligent Workflows</option>
                <option value="Cloud & Delivery Engineering">Cloud &amp; Delivery Engineering</option>
              </select>
            </Field>
            <Field label="Estimated Deal Value (USD)"><input type="number" min={0} className={inputCls} value={form.estimatedValue} onChange={(e) => setForm({ ...form, estimatedValue: Number(e.target.value) })} /></Field>
            <Field label="Probability (%)"><input type="number" min={0} max={100} className={inputCls} value={form.probability} onChange={(e) => setForm({ ...form, probability: Number(e.target.value) })} /></Field>
            <Field label="Pipeline Stage">
              <select className={selectCls} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as PipelineStage })}>
                {PIPELINE_STAGES.filter((s) => s !== 'Won').map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select className={selectCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as PriorityLevel })}>
                {['Critical', 'High', 'Medium', 'Low'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Expected Close Date"><input type="date" className={inputCls} value={form.expectedCloseDate} onChange={(e) => setForm({ ...form, expectedCloseDate: e.target.value })} /></Field>
          </div>
          <Field label="Business Problem"><textarea className={textareaCls} value={form.businessProblem} onChange={(e) => setForm({ ...form, businessProblem: e.target.value })} /></Field>
          <Field label="Proposed Solution"><textarea className={textareaCls} value={form.proposedSolution} onChange={(e) => setForm({ ...form, proposedSolution: e.target.value })} /></Field>
          <div className="flex items-center gap-2 text-xs">
            <input type="checkbox" id="isExp" checked={form.isExpansion} onChange={(e) => setForm({ ...form, isExpansion: e.target.checked })} className="accent-[#174c3b]" />
            <label htmlFor="isExp" className="text-[#344b39]">Existing client expansion opportunity</label>
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setCreateOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Opportunity</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function WonLostOpportunitiesView({ mode }: { mode: 'won' | 'lost' }) {
  const { state, convertWonToClientHandover } = useCrm();
  const targetStage = mode === 'won' ? 'Won' : 'Lost';
  const rows = state.opportunities.filter((o) => !o.archived && o.stage === targetStage);
  const total = rows.reduce((s, o) => s + o.estimatedValue, 0);

  return (
    <div>
      <PageHeader
        breadcrumb={`Sales & Proposals / ${mode === 'won' ? 'Won' : 'Lost'} Opportunities`}
        title={mode === 'won' ? 'Won Opportunities' : 'Lost Opportunities'}
        description={
          mode === 'won'
            ? 'Commercially approved engagements ready to convert into active client accounts and delivery handovers.'
            : 'Closed-lost retrospective log capturing root reasons to sharpen RanFurly’s qualification and pricing.'
        }
      />

      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5 mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs text-[#53615a]">{mode === 'won' ? 'Total Closed Won Revenue' : 'Total Closed Lost Value'}</p>
          <p className="font-mono text-2xl font-semibold mt-1 tabular-nums text-[#15231f]">{formatCurrency(total)}</p>
        </div>
        <span className="text-xs font-mono text-[#68766e]">{rows.length} opportunities</span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={`No ${mode} opportunities`}
          description={`Opportunities transitioned to ${targetStage} will appear here automatically.`}
        />
      ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] divide-y divide-[#dce5dc]">
          {rows.map((o) => {
            const comp = state.companies.find((c) => c.id === o.companyId);
            const hasHandover = state.handovers.some((h) => h.opportunityId === o.id);
            return (
              <div key={o.id} className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#15231f]">
                    <span className="font-mono text-[#68766e] mr-2">{o.oppCode}</span>
                    {o.title}
                  </p>
                  <p className="text-xs text-[#53615a] mt-0.5">
                    {comp?.name} · {o.serviceCategory} · {o.isExpansion ? 'Existing Client Expansion' : 'New Client Acquisition'}
                  </p>
                  {mode === 'lost' && (
                    <p className="text-xs text-[#9a3c35] mt-1">
                      Reason: {o.lossReason || 'Unspecified'} {o.lossNotes ? `— ${o.lossNotes}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-sm font-semibold tabular-nums">{formatCurrency(o.estimatedValue)}</span>
                  {mode === 'won' && (
                    hasHandover ? (
                      <StatusText label="Handover Created" tone="positive" />
                    ) : (
                      <SecondaryButton onClick={() => convertWonToClientHandover(o.id)}>
                        <span>Convert to Handover</span>
                        <ArrowRight className="w-3 h-3" />
                      </SecondaryButton>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
