import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Download, Plus, Search, Archive } from 'lucide-react';
import type {
  AssessmentFinding,
  EvidenceClassification,
  InfluenceLevel,
  PriorityLevel,
  RelationshipStrength,
  ServicePillar,
  StakeholderRole,
} from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { DocumentSection } from '../documents/DocumentSection';
import { buildCsv, formatShortDate } from '../../lib/crm-logic';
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

const STAKEHOLDER_ROLES: StakeholderRole[] = [
  'Economic Buyer',
  'Decision Maker',
  'Technical Evaluator',
  'Business Influencer',
  'Department Head',
  'Procurement',
  'End User',
  'Gatekeeper',
  'Other',
];

export function ContactsView({ onOpenCompany }: { onOpenCompany: (id: string) => void }) {
  const { state, currentUser, addContact, archiveContact, showToast } = useCrm();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [open, setOpen] = useState(false);

  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);

  const [form, setForm] = useState({
    companyId: '',
    fullName: '',
    jobTitle: '',
    department: '',
    email: '',
    phone: '',
    linkedIn: '',
    country: 'United States',
    location: '',
    decisionRole: 'Decision Maker' as StakeholderRole,
    influenceLevel: 'High' as InfluenceLevel,
    relationshipStrength: 'Developing' as RelationshipStrength,
    source: 'Research',
    notes: '',
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => ({
      ...prev,
      companyId:
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '',
    }));
  }, [open, activeCompanies]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.contacts
      .filter((c) => !c.archived)
      .filter((c) => roleFilter === 'All' || c.decisionRole === roleFilter)
      .filter((c) => !q || c.fullName.toLowerCase().includes(q) || c.jobTitle.toLowerCase().includes(q) || c.email.toLowerCase().includes(q));
  }, [state.contacts, search, roleFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before adding a contact.', 'error');
      return;
    }
    if (!form.fullName.trim()) {
      showToast('Contact full name is required.', 'error');
      return;
    }
    addContact({
      ...form,
      fullName: form.fullName.trim(),
      lastInteractionAt: new Date().toISOString(),
      ownerId: currentUser.id,
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, fullName: '', jobTitle: '', department: '', email: '', phone: '', notes: '' }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Contacts"
        title="Contacts & Stakeholders"
        description="Maintain stakeholder records without assuming buying authority from job titles alone."
        actions={
          <>
            <SecondaryButton
              onClick={() =>
                downloadTextFile(
                  'ranfurly-contacts.csv',
                  buildCsv(
                    ['Name', 'Title', 'Department', 'Email', 'Decision Role', 'Influence', 'Relationship'],
                    rows.map((c) => [c.fullName, c.jobTitle, c.department, c.email, c.decisionRole, c.influenceLevel, c.relationshipStrength])
                  )
                )
              }
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => setOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add Contact</span>
            </PrimaryButton>
          </>
        }
      />

      <div className="flex flex-wrap gap-2.5 mb-5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#6e6c69] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, title, or email..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#ffffff] border border-[#e0e0e0] rounded-md text-[#212121]"
          />
        </div>
        <select aria-label="Filter by stakeholder role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 text-xs bg-[#ffffff] border border-[#e0e0e0] rounded-md text-[#212121]">
          <option value="All">All decision roles</option>
          {STAKEHOLDER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No matching contacts"
          description="Add a stakeholder or adjust your search and role filters."
          actionLabel="Add Contact"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="border border-[#e0e0e0] rounded-md bg-[#ffffff] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Contact</th>
                  <th className="text-left font-medium px-4 py-2.5">Company</th>
                  <th className="text-left font-medium px-4 py-2.5">Decision Role</th>
                  <th className="text-left font-medium px-4 py-2.5">Influence</th>
                  <th className="text-left font-medium px-4 py-2.5">Relationship</th>
                  <th className="text-left font-medium px-4 py-2.5">Last Touch</th>
                  <th className="text-right font-medium px-4 py-2.5">Archive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e0e0]">
                {rows.map((c) => {
                  const comp = state.companies.find((x) => x.id === c.companyId);
                  return (
                    <tr key={c.id} className="hover:bg-[#eeece9]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#212121]">{c.fullName}</p>
                        <p className="text-[11px] text-[#6e6c69]">{c.jobTitle} · {c.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => onOpenCompany(c.companyId)} className="text-[#505050] hover:text-[#b7472a] cursor-pointer">
                          {comp?.name || '—'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[#212121]">{c.decisionRole}</td>
                      <td className="px-4 py-3"><StatusText label={c.influenceLevel} tone={c.influenceLevel === 'High' ? 'positive' : 'neutral'} /></td>
                      <td className="px-4 py-3 text-[#505050]">{c.relationshipStrength}</td>
                      <td className="px-4 py-3 font-mono text-[#6e6c69]">{formatShortDate(c.lastInteractionAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" aria-label={`Archive ${c.fullName}`} onClick={() => archiveContact(c.id)} className="p-1 text-[#6e6c69] hover:text-[#9a2f2a] cursor-pointer">
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Stakeholder / Contact">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select required className={selectCls} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Full Name" required>
              <input required className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </Field>
            <Field label="Job Title"><input className={inputCls} value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} /></Field>
            <Field label="Department"><input className={inputCls} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></Field>
            <Field label="Business Email"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Business Phone"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Decision-Making Role">
              <select className={selectCls} value={form.decisionRole} onChange={(e) => setForm({ ...form, decisionRole: e.target.value as StakeholderRole })}>
                {STAKEHOLDER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Influence Level">
              <select className={selectCls} value={form.influenceLevel} onChange={(e) => setForm({ ...form, influenceLevel: e.target.value as InfluenceLevel })}>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </Field>
            <Field label="Relationship Strength">
              <select className={selectCls} value={form.relationshipStrength} onChange={(e) => setForm({ ...form, relationshipStrength: e.target.value as RelationshipStrength })}>
                {['Strong', 'Warm', 'Developing', 'Neutral', 'Unestablished'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Location"><input className={inputCls} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          </div>
          <Field label="Notes (Authority validation & context)">
            <textarea className={textareaCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Contact</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function StakeholderMapsView() {
  const { state } = useCrm();
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const [selectedCompanyId, setSelectedCompanyId] = useState(activeCompanies[0]?.id || '');

  useEffect(() => {
    if (activeCompanies.length === 0) return;
    if (!selectedCompanyId || !activeCompanies.some((c) => c.id === selectedCompanyId)) {
      setSelectedCompanyId(activeCompanies[0].id);
    }
  }, [activeCompanies, selectedCompanyId]);

  const stakeholders = state.contacts.filter((c) => !c.archived && c.companyId === selectedCompanyId);
  const opps = state.opportunities.filter((o) => !o.archived && o.companyId === selectedCompanyId);

  const buckets: StakeholderRole[] = [
    'Economic Buyer',
    'Decision Maker',
    'Technical Evaluator',
    'Business Influencer',
    'Procurement',
    'Department Head',
    'Gatekeeper',
  ];

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Stakeholder Maps"
        title="Stakeholder Maps"
        description="Visualize buying committees by decision authority and influence level per account. Always verify authority beyond job titles."
        actions={
          <select
            aria-label="Select company for stakeholder map"
            value={selectedCompanyId}
            onChange={(e) => setSelectedCompanyId(e.target.value)}
            className="px-3 py-2 text-xs bg-[#ffffff] border border-[#d4d0cb] rounded-md text-[#212121]"
          >
            {activeCompanies.length === 0 && <option value="">No companies yet</option>}
            {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        }
      />

      {stakeholders.length === 0 ? (
        <EmptyState title="No stakeholders mapped" description="Add contacts to this company to build out its buying committee map." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {buckets.map((role) => {
            const members = stakeholders.filter((s) => s.decisionRole === role);
            if (members.length === 0) return null;
            return (
              <div key={role} className="border border-[#e0e0e0] rounded-md bg-[#ffffff] p-4">
                <div className="flex items-center justify-between border-b border-[#e0e0e0] pb-2.5 mb-3">
                  <h3 className="font-display text-xs font-semibold text-[#212121]">{role}</h3>
                  <span className="text-[11px] font-mono text-[#6e6c69]">{members.length}</span>
                </div>
                <div className="space-y-3">
                  {members.map((m) => (
                    <div key={m.id}>
                      <p className="text-xs font-medium text-[#212121]">{m.fullName}</p>
                      <p className="text-[11px] text-[#505050]">{m.jobTitle} · {m.department}</p>
                      <p className="text-[11px] text-[#6e6c69] mt-0.5">
                        Influence: {m.influenceLevel} · Relationship: {m.relationshipStrength}
                      </p>
                      {m.notes && <p className="text-[11px] text-[#505050] mt-1">{m.notes}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {opps.length > 0 && (
        <div className="mt-6 border border-[#e0e0e0] rounded-md bg-[#ffffff] p-5">
          <h3 className="font-display text-sm font-semibold mb-3">Linked Account Opportunities</h3>
          <div className="divide-y divide-[#e0e0e0] text-xs">
            {opps.map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between">
                <span><span className="font-mono text-[#6e6c69] mr-2">{o.oppCode}</span>{o.title}</span>
                <StatusText label={o.stage} tone={statusToneForStage(o.stage)} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ResearchReportsView() {
  const { state, currentUser, addResearchReport, updateResearchReport, showToast } = useCrm();
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const activeReports = useMemo(() => state.researchReports.filter((r) => !r.archived), [state.researchReports]);
  const [selectedId, setSelectedId] = useState(activeReports[0]?.id || '');
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    companyId: '',
    title: '',
    summary: '',
    businessProfile: '',
    technologyLandscape: '',
    challenges: '',
    opportunitiesIdentified: '',
    limitations: '',
    recommendations: '',
    findingTitle: '',
    findingEvidence: '',
    findingClass: 'Observed' as EvidenceClassification,
    sourceLabel: '',
    sourceUrl: '',
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => ({
      ...prev,
      companyId:
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '',
    }));
  }, [open, activeCompanies]);

  const activeReport = activeReports.find((r) => r.id === selectedId) || activeReports[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before creating a report.', 'error');
      return;
    }
    if (!form.title.trim()) {
      showToast('Report title is required.', 'error');
      return;
    }
    const created = addResearchReport({
      companyId: form.companyId,
      title: form.title.trim(),
      ownerId: currentUser.id,
      reportDate: new Date().toISOString().slice(0, 10),
      status: 'In Review',
      summary: form.summary,
      businessProfile: form.businessProfile,
      businessModel: '',
      operations: '',
      industryOverview: '',
      competitorAnalysis: '',
      digitalPresence: '',
      technologyLandscape: form.technologyLandscape,
      leadershipNotes: '',
      challenges: form.challenges,
      opportunitiesIdentified: form.opportunitiesIdentified,
      limitations: form.limitations,
      recommendations: form.recommendations,
      sources: form.sourceLabel ? [{ id: `src-${Date.now()}`, label: form.sourceLabel, url: form.sourceUrl, type: 'Website' }] : [],
      findings: form.findingTitle ? [{ id: `rf-${Date.now()}`, title: form.findingTitle, summary: form.findingEvidence, evidence: form.findingEvidence, classification: form.findingClass, sourceUrl: form.sourceUrl }] : [],
      attachments: [],
    });
    setSelectedId(created.id);
    setOpen(false);
    setForm((prev) => ({
      ...prev,
      title: '',
      summary: '',
      technologyLandscape: '',
      limitations: '',
      findingTitle: '',
      findingEvidence: '',
      sourceLabel: '',
      sourceUrl: '',
    }));
  };

  const handleExport = () => {
    if (!activeReport) return;
    const comp = state.companies.find((c) => c.id === activeReport.companyId);
    const md = `# ${activeReport.title}\nReport ID: ${activeReport.reportCode}\nCompany: ${comp?.name}\nStatus: ${activeReport.status}\nDate: ${activeReport.reportDate}\n\n## Summary\n${activeReport.summary}\n\n## Technology Landscape\n${activeReport.technologyLandscape}\n\n## Findings\n${activeReport.findings.map((f) => `- [${f.classification}] ${f.title}: ${f.evidence}`).join('\n')}\n\n## Limitations\n${activeReport.limitations}\n`;
    downloadTextFile(`${activeReport.reportCode}.md`, md, 'text/markdown;charset=utf-8;');
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Research Reports"
        title="Company Research Reports"
        description="Evidence-classified organization intelligence distinguishing Verified, Observed, Inferred, Unverified, and Opportunity findings."
        actions={
          <>
            {activeReport && (
              <SecondaryButton onClick={handleExport}>
                <Download className="w-3.5 h-3.5" />
                <span>Export Report</span>
              </SecondaryButton>
            )}
            <PrimaryButton onClick={() => setOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Report</span>
            </PrimaryButton>
          </>
        }
      />

      {activeReports.length === 0 ? (
        <EmptyState
          title="No research reports yet"
          description="Create your first evidence-classified company intelligence report."
          actionLabel="New Report"
          onAction={() => setOpen(true)}
        />
      ) : (
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 border border-[#e0e0e0] rounded-md bg-[#ffffff] divide-y divide-[#e0e0e0] self-start">
          {activeReports.map((r) => {
            const comp = state.companies.find((c) => c.id === r.companyId);
            const active = activeReport?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${active ? 'bg-[#f8ece8]' : 'hover:bg-[#eeece9]'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#6e6c69]">{r.reportCode}</span>
                  <StatusText label={r.status} tone={statusToneForStage(r.status)} />
                </div>
                <p className="text-xs font-medium text-[#212121] mt-1">{r.title}</p>
                <p className="text-[11px] text-[#505050] mt-0.5">{comp?.name} · {r.reportDate}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 border border-[#e0e0e0] rounded-md bg-[#ffffff] p-6 space-y-5">
          {activeReport && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#e0e0e0] pb-4">
                <div>
                  <p className="text-xs font-mono text-[#6e6c69]">{activeReport.reportCode} · {activeReport.reportDate}</p>
                  <h2 className="font-display text-lg font-semibold text-[#212121] mt-1">{activeReport.title}</h2>
                </div>
                {activeReport.status !== 'Approved' && (
                  <SecondaryButton onClick={() => updateResearchReport(activeReport.id, { status: 'Approved', approvedBy: currentUser.id })}>
                    Approve Report
                  </SecondaryButton>
                )}
              </div>

              <div className="text-xs space-y-4">
                <div>
                  <p className="text-[#6e6c69] mb-1">Executive Summary</p>
                  <p className="text-[#212121] leading-relaxed">{activeReport.summary}</p>
                </div>

                <div className="grid md:grid-cols-2 gap-4 pt-3 border-t border-[#e0e0e0]">
                  <div><p className="text-[#6e6c69] mb-1">Business Profile</p><p className="text-[#35322e] leading-relaxed">{activeReport.businessProfile || '—'}</p></div>
                  <div><p className="text-[#6e6c69] mb-1">Technology Landscape</p><p className="text-[#35322e] leading-relaxed">{activeReport.technologyLandscape || '—'}</p></div>
                  <div><p className="text-[#6e6c69] mb-1">Potential Challenges</p><p className="text-[#35322e] leading-relaxed">{activeReport.challenges || '—'}</p></div>
                  <div><p className="text-[#6e6c69] mb-1">Research Limitations</p><p className="text-[#35322e] leading-relaxed">{activeReport.limitations || '—'}</p></div>
                </div>

                <div className="pt-3 border-t border-[#e0e0e0]">
                  <p className="font-display text-sm font-semibold text-[#212121] mb-3">Evidence-Classified Findings</p>
                  <div className="divide-y divide-[#e0e0e0]">
                    {activeReport.findings.map((f) => (
                      <div key={f.id} className="py-2.5 flex items-start justify-between gap-4">
                        <div>
                          <p className="font-medium text-[#212121]">{f.title}</p>
                          <p className="text-[#505050] mt-0.5">{f.evidence}</p>
                        </div>
                        <StatusText label={f.classification} tone={statusToneForStage(f.classification)} />
                      </div>
                    ))}
                  </div>
                </div>

                {activeReport.sources.length > 0 && (
                  <div className="pt-3 border-t border-[#e0e0e0]">
                    <p className="text-[#6e6c69] mb-2">Supporting Sources</p>
                    <ul className="space-y-1">
                      {activeReport.sources.map((s) => (
                        <li key={s.id} className="text-[#b7472a]">
                          <a href={s.url} target="_blank" rel="noreferrer" className="hover:underline">
                            {s.label} ({s.type})
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-4 border-t border-[#e0e0e0]">
                  <DocumentSection
                    moduleType="research"
                    entityId={activeReport.id}
                    entityLabel={`${activeReport.reportCode} · ${activeReport.title}`}
                    companyId={activeReport.companyId}
                    title="Research Documents"
                    compact
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Research Report">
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
            <Field label="Report Title" required>
              <input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
          </div>
          <Field label="Summary"><textarea className={textareaCls} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Technology Landscape"><textarea className={textareaCls} value={form.technologyLandscape} onChange={(e) => setForm({ ...form, technologyLandscape: e.target.value })} /></Field>
            <Field label="Limitations"><textarea className={textareaCls} value={form.limitations} onChange={(e) => setForm({ ...form, limitations: e.target.value })} /></Field>
          </div>
          <div className="border-t border-[#e0e0e0] pt-4 grid sm:grid-cols-3 gap-3">
            <Field label="Initial Finding Title"><input className={inputCls} value={form.findingTitle} onChange={(e) => setForm({ ...form, findingTitle: e.target.value })} /></Field>
            <Field label="Classification">
              <select className={selectCls} value={form.findingClass} onChange={(e) => setForm({ ...form, findingClass: e.target.value as EvidenceClassification })}>
                {['Verified', 'Observed', 'Inferred', 'Unverified', 'Opportunity'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Evidence Note"><input className={inputCls} value={form.findingEvidence} onChange={(e) => setForm({ ...form, findingEvidence: e.target.value })} /></Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Source Label"><input className={inputCls} value={form.sourceLabel} onChange={(e) => setForm({ ...form, sourceLabel: e.target.value })} placeholder="Annual Report, Website, Interview..." /></Field>
            <Field label="Source URL"><input className={inputCls} value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} placeholder="https://..." /></Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Report</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AssessmentsView() {
  const { state, currentUser, addAssessment, convertFindingToOpportunity, showToast } = useCrm();
  const [audienceFilter, setAudienceFilter] = useState<'All' | 'Internal' | 'Client-Facing'>('All');
  const [open, setOpen] = useState(false);

  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);

  const [form, setForm] = useState({
    companyId: '',
    title: '',
    audience: 'Internal' as 'Internal' | 'Client-Facing',
    scope: '',
    priority: 'High' as PriorityLevel,
    findingTitle: '',
    findingDescription: '',
    findingEvidence: '',
    findingClass: 'Observed' as EvidenceClassification,
    findingImplication: '',
    serviceCategory: 'Web Products & Custom Software' as ServicePillar,
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => ({
      ...prev,
      companyId:
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '',
    }));
  }, [open, activeCompanies]);

  const rows = state.assessments.filter((a) => !a.archived && (audienceFilter === 'All' || a.audience === audienceFilter));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before saving an assessment.', 'error');
      return;
    }
    if (!form.title.trim()) {
      showToast('Assessment title is required.', 'error');
      return;
    }
    const findings: AssessmentFinding[] = form.findingTitle
      ? [{
          id: `af-${Date.now()}`,
          title: form.findingTitle,
          description: form.findingDescription,
          evidence: form.findingEvidence,
          classification: form.findingClass,
          businessImplication: form.findingImplication,
          potentialImpact: 'To be validated during discovery.',
          confidence: 'Medium',
          priority: form.priority,
          recommendedAction: form.findingDescription,
          serviceCategory: form.serviceCategory,
        }]
      : [];
    addAssessment({
      companyId: form.companyId,
      title: form.title,
      ownerId: currentUser.id,
      assessmentDate: new Date().toISOString().slice(0, 10),
      scope: form.scope,
      audience: form.audience,
      implications: form.findingImplication,
      recommendations: form.findingDescription,
      limitations: 'Initial assessment scope.',
      overallConfidence: 'Medium',
      priority: form.priority,
      findings,
    });
    setOpen(false);
    setForm({ ...form, title: '', scope: '', findingTitle: '', findingDescription: '', findingEvidence: '', findingImplication: '' });
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Assessments"
        title="Business & Digital Assessments"
        description="Structured capability assessments separating Internal and Client-Facing reports. Convert validated findings directly into opportunities."
        actions={
          <>
            <div className="flex items-center gap-0.5 p-1 bg-[#ffffff] border border-[#e0e0e0] rounded-md">
              {(['All', 'Internal', 'Client-Facing'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAudienceFilter(a)}
                  className={`px-2.5 py-1 text-xs rounded cursor-pointer ${audienceFilter === a ? 'bg-[#b7472a]/20 text-[#b7472a]' : 'text-[#505050]'}`}
                >
                  {a}
                </button>
              ))}
            </div>
            <PrimaryButton onClick={() => setOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Assessment</span>
            </PrimaryButton>
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No assessments yet"
          description="Create an internal or client-facing capability assessment to record evidence-backed findings."
          actionLabel="New Assessment"
          onAction={() => setOpen(true)}
        />
      ) : (
      <div className="space-y-5">
        {rows.map((a) => {
          const comp = state.companies.find((c) => c.id === a.companyId);
          return (
            <div key={a.id} className="border border-[#e0e0e0] rounded-md bg-[#ffffff] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#e0e0e0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono text-[#6e6c69]">{a.assessmentCode} · {comp?.name} · {a.assessmentDate}</p>
                  <h2 className="font-display text-base font-semibold text-[#212121] mt-0.5">{a.title}</h2>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <StatusText label={a.audience} tone="info" />
                  <StatusText label={`${a.priority} Priority`} tone={statusToneForStage(a.priority)} />
                </div>
              </div>
              <div className="p-5 space-y-3 text-xs">
                <p className="text-[#505050]">{a.scope}</p>
                <div className="divide-y divide-[#e0e0e0] border-t border-[#e0e0e0]">
                  {a.findings.map((f) => (
                    <div key={f.id} className="py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-[#212121]">
                          {f.title}
                          <span className="mx-2 text-[#6e6c69]">·</span>
                          <StatusText label={f.classification} tone={statusToneForStage(f.classification)} />
                        </p>
                        <p className="text-[#505050] mt-1">{f.description}</p>
                        <p className="text-[11px] text-[#6e6c69] mt-1">{f.serviceCategory} · Impact: {f.potentialImpact}</p>
                      </div>
                      <div className="shrink-0">
                        {f.convertedOpportunityId ? (
                          <StatusText label="Converted to Opportunity" tone="positive" />
                        ) : (
                          <SecondaryButton onClick={() => convertFindingToOpportunity(a.id, f)}>
                            <span>Convert to Opportunity</span>
                            <ArrowRight className="w-3 h-3" />
                          </SecondaryButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-3 border-t border-[#e0e0e0]">
                  <DocumentSection
                    moduleType="assessment"
                    entityId={a.id}
                    entityLabel={`${a.assessmentCode} · ${a.title}`}
                    companyId={a.companyId}
                    title="Assessment Documents"
                    compact
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Assessment">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select required className={selectCls} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Title" required><input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Audience">
              <select className={selectCls} value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as 'Internal' | 'Client-Facing' })}>
                <option value="Internal">Internal</option>
                <option value="Client-Facing">Client-Facing</option>
              </select>
            </Field>
            <Field label="Priority">
              <select className={selectCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as PriorityLevel })}>
                {['Critical', 'High', 'Medium', 'Low'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Scope"><textarea className={textareaCls} value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} /></Field>
          <div className="border-t border-[#e0e0e0] pt-4 space-y-3">
            <p className="text-xs font-semibold text-[#212121]">Primary Finding</p>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Finding Title"><input className={inputCls} value={form.findingTitle} onChange={(e) => setForm({ ...form, findingTitle: e.target.value })} /></Field>
              <Field label="Service Category">
                <select className={selectCls} value={form.serviceCategory} onChange={(e) => setForm({ ...form, serviceCategory: e.target.value as ServicePillar })}>
                  <option value="Web Products & Custom Software">Web Products &amp; Custom Software</option>
                  <option value="AI & Intelligent Workflows">AI &amp; Intelligent Workflows</option>
                  <option value="Cloud & Delivery Engineering">Cloud &amp; Delivery Engineering</option>
                </select>
              </Field>
            </div>
            <Field label="Description & Recommended Action"><textarea className={textareaCls} value={form.findingDescription} onChange={(e) => setForm({ ...form, findingDescription: e.target.value })} /></Field>
            <Field label="Evidence"><input className={inputCls} value={form.findingEvidence} onChange={(e) => setForm({ ...form, findingEvidence: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#e0e0e0]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Assessment</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
