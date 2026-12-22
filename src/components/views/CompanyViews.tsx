import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Plus,
  Search,
  Upload,
  Archive,
  AlertTriangle,
} from 'lucide-react';
import type { Company, RelationshipStatus, ResearchStatus } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  buildCsv,
  findDuplicateCompanies,
  formatCurrency,
  formatShortDate,
  parseCsvLine,
} from '../../lib/crm-logic';
import {
  ConfirmDialog,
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

const PROFILE_TABS = [
  'Overview',
  'Business Intelligence',
  'Research Reports',
  'Digital Assessments',
  'Contacts & Stakeholders',
  'Opportunities',
  'Outreach History',
  'Meetings',
  'Proposals',
  'Tasks',
  'Documents',
  'Activity Timeline',
] as const;

export function CompaniesListView({
  prospectsOnly = false,
  onOpenCompany,
}: {
  prospectsOnly?: boolean;
  onOpenCompany: (companyId: string) => void;
}) {
  const { state, currentUser, addCompany, archiveCompany, importCompanies, showToast } = useCrm();
  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'name' | 'employees' | 'updated'>('updated');
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<Company | null>(null);

  const [form, setForm] = useState({
    name: '',
    website: '',
    industry: 'Logistics & Supply Chain',
    subIndustry: '',
    country: 'United States',
    city: '',
    companySize: 'Mid-Market',
    employeeCount: 250,
    parentOrg: '',
    subsidiaries: '',
    businessDescription: '',
    businessModel: '',
    linkedIn: '',
    socialProfiles: '',
    researchStatus: 'Not Started' as ResearchStatus,
    relationshipStatus: 'Prospect' as RelationshipStatus,
    accountOwnerId: currentUser.id,
    notes: '',
  });
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!createOpen) return;
    setFormError('');
    setForm((prev) => ({
      ...prev,
      accountOwnerId:
        prev.accountOwnerId && state.teamMembers.some((m) => m.id === prev.accountOwnerId)
          ? prev.accountOwnerId
          : currentUser.id,
    }));
  }, [createOpen, currentUser.id, state.teamMembers]);

  const duplicates = useMemo(
    () => (form.name.trim() || form.website.trim() ? findDuplicateCompanies(state.companies, form.name, form.website) : []),
    [state.companies, form.name, form.website]
  );

  const industries = useMemo(() => {
    const set = new Set(state.companies.filter((c) => !c.archived).map((c) => c.industry));
    return ['All', ...Array.from(set)];
  }, [state.companies]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.companies
      .filter((c) => !c.archived)
      .filter((c) => (prospectsOnly ? !c.isClient : true))
      .filter((c) => industryFilter === 'All' || c.industry === industryFilter)
      .filter((c) => statusFilter === 'All' || c.researchStatus === statusFilter)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.domainNormalized.includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.companyCode.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'employees') return b.employeeCount - a.employeeCount;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [state.companies, prospectsOnly, industryFilter, statusFilter, search, sortBy]);

  const handleExport = () => {
    const csv = buildCsv(
      ['Company ID', 'Name', 'Website', 'Industry', 'Country', 'City', 'Size', 'Employees', 'Research Status', 'Relationship Status'],
      rows.map((c) => [c.companyCode, c.name, c.website, c.industry, c.country, c.city, c.companySize, c.employeeCount, c.researchStatus, c.relationshipStatus])
    );
    downloadTextFile(prospectsOnly ? 'ranfurly-prospects.csv' : 'ranfurly-companies.csv', csv);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Company name is required.');
      return;
    }
    if (!form.industry.trim() || !form.country.trim()) {
      setFormError('Industry and headquarters country are required.');
      return;
    }
    setFormError('');
    const created = addCompany({
      ...form,
      name: form.name.trim(),
      industry: form.industry.trim(),
      country: form.country.trim(),
      operatingRegions: [form.country.trim()],
      isClient: form.relationshipStatus === 'Active Client',
    });
    setCreateOpen(false);
    setForm({
      ...form,
      name: '',
      website: '',
      subIndustry: '',
      city: '',
      businessDescription: '',
      businessModel: '',
      linkedIn: '',
      notes: '',
    });
    onOpenCompany(created.id);
  };

  const handleImportCsv = () => {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      showToast('Paste a CSV header row followed by at least one company row.', 'error');
      return;
    }
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const parsed = lines
      .slice(1)
      .map((line) => {
        const vals = parseCsvLine(line);
        const get = (key: string) => {
          const idx = headers.findIndex((h) => h.includes(key));
          return idx >= 0 ? vals[idx] : '';
        };
        return {
          name: (get('name') || vals[0] || '').trim(),
          website: get('website') || vals[1] || '',
          industry: get('industry') || 'Technology',
          country: get('country') || 'United States',
          city: get('city') || '',
          employeeCount: Number(get('employee')) || 150,
        };
      })
      .filter((row) => row.name.length > 0);
    if (parsed.length === 0) {
      showToast('No valid company rows found in the CSV input.', 'error');
      return;
    }
    importCompanies(parsed);
    setCsvText('');
    setImportOpen(false);
  };

  return (
    <div>
      <PageHeader
        breadcrumb={`Business Development / ${prospectsOnly ? 'Prospects' : 'Companies & Accounts'}`}
        title={prospectsOnly ? 'Prospects' : 'Companies & Accounts'}
        description={
          prospectsOnly
            ? 'Prospective organizations under research, assessment, and qualification before client conversion.'
            : 'Centralized organization directory with deduplication checks, ownership, and 12-tab intelligence profiles.'
        }
        actions={
          <>
            <SecondaryButton onClick={() => setImportOpen(true)}>
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </SecondaryButton>
            <SecondaryButton onClick={handleExport}>
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </SecondaryButton>
            <PrimaryButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add Company</span>
            </PrimaryButton>
          </>
        }
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 mb-5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#68766e] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by company name, domain, country, or ID..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f] placeholder:text-[#88a98e] focus:outline-none focus:border-[#174c3b]"
          />
        </div>
        <select
          aria-label="Filter by industry"
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]"
        >
          {industries.map((ind) => (
            <option key={ind} value={ind}>
              {ind === 'All' ? 'All industries' : ind}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by research status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]"
        >
          {['All', 'Not Started', 'In Progress', 'Completed', 'Approved', 'Needs Update'].map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All research statuses' : s}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort companies"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'employees' | 'updated')}
          className="px-3 py-2 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]"
        >
          <option value="updated">Sort: Recently Updated</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="employees">Sort: Employee Count</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No matching companies"
          description="Adjust your search filters or add a new organization to begin intelligence research."
          actionLabel="Add Company"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Company</th>
                  <th className="text-left font-medium px-4 py-2.5">Industry</th>
                  <th className="text-left font-medium px-4 py-2.5">Location</th>
                  <th className="text-right font-medium px-4 py-2.5">Employees</th>
                  <th className="text-left font-medium px-4 py-2.5">Research</th>
                  <th className="text-left font-medium px-4 py-2.5">Relationship</th>
                  <th className="text-left font-medium px-4 py-2.5">Owner</th>
                  <th className="text-right font-medium px-4 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dce5dc]">
                {rows.map((c) => {
                  const owner = state.teamMembers.find((m) => m.id === c.accountOwnerId);
                  return (
                    <tr key={c.id} className="hover:bg-[#eef3ed] transition-colors">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenCompany(c.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-medium text-[#15231f] group-hover:text-[#174c3b] transition-colors">
                            {c.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#68766e] mt-0.5">
                            {c.companyCode} · {c.domainNormalized || 'No domain'}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[#344b39]">{c.industry}</td>
                      <td className="px-4 py-3 text-[#53615a] whitespace-nowrap">
                        {c.city ? `${c.city}, ` : ''}{c.country}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#15231f]">
                        {c.employeeCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText label={c.researchStatus} tone={statusToneForStage(c.researchStatus)} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusText label={c.relationshipStatus} tone={c.isClient ? 'positive' : 'neutral'} />
                      </td>
                      <td className="px-4 py-3 text-[#53615a] whitespace-nowrap">{owner?.fullName || 'Unassigned'}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenCompany(c.id)}
                          className="text-xs text-[#174c3b] hover:underline mr-3 cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          aria-label={`Archive ${c.name}`}
                          onClick={() => setArchiveTarget(c)}
                          className="p-1 text-[#68766e] hover:text-[#9a3c35] cursor-pointer align-middle"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 border-t border-[#dce5dc] text-[11px] text-[#68766e] flex items-center justify-between">
            <span>Showing {rows.length} active records</span>
            <span className="font-mono">Archived records preserved safely</span>
          </div>
        </div>
      )}

      {/* Create Company Modal with live duplicate detection */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Company / Prospect"
        subtitle="Automatic deduplication checks normalized domain and corporate name."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {duplicates.length > 0 && (
            <div className="border border-[#e7dfc9] bg-[#f8f4e9] rounded-md p-3 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#806c42] shrink-0 mt-0.5" />
              <div className="text-xs text-[#6b5a36]">
                <p className="font-semibold">Potential duplicate detected</p>
                {duplicates.map((d) => (
                  <p key={d.company.id} className="mt-0.5">
                    {d.company.name} ({d.company.domainNormalized}) — {d.reason}
                  </p>
                ))}
              </div>
            </div>
          )}

          {formError && <p className="text-xs text-[#9a3c35]">{formError}</p>}

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company Name" required>
              <input required className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Vantage Maritime Group" />
            </Field>
            <Field label="Official Website">
              <input className={inputCls} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://example.com" />
            </Field>
            <Field label="Industry" required>
              <input required className={inputCls} value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
            </Field>
            <Field label="Sub-Industry">
              <input className={inputCls} value={form.subIndustry} onChange={(e) => setForm({ ...form, subIndustry: e.target.value })} />
            </Field>
            <Field label="Headquarters Country" required>
              <input required className={inputCls} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
            </Field>
            <Field label="City">
              <input className={inputCls} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="Company Size">
              <select className={selectCls} value={form.companySize} onChange={(e) => setForm({ ...form, companySize: e.target.value })}>
                <option value="SMB">SMB (1–99)</option>
                <option value="Mid-Market">Mid-Market (100–999)</option>
                <option value="Enterprise">Enterprise (1,000+)</option>
              </select>
            </Field>
            <Field label="Estimated Employee Count">
              <input type="number" min={1} className={inputCls} value={form.employeeCount} onChange={(e) => setForm({ ...form, employeeCount: Number(e.target.value) })} />
            </Field>
            <Field label="Research Status">
              <select className={selectCls} value={form.researchStatus} onChange={(e) => setForm({ ...form, researchStatus: e.target.value as ResearchStatus })}>
                {['Not Started', 'In Progress', 'Completed', 'Approved', 'Needs Update'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Relationship Status">
              <select className={selectCls} value={form.relationshipStatus} onChange={(e) => setForm({ ...form, relationshipStatus: e.target.value as RelationshipStatus })}>
                {['Prospect', 'Engaged', 'Active Opportunity', 'Active Client', 'Former Client', 'Dormant'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Account Owner">
              <select className={selectCls} value={form.accountOwnerId} onChange={(e) => setForm({ ...form, accountOwnerId: e.target.value })}>
                {state.teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName} ({m.role})</option>
                ))}
              </select>
            </Field>
            <Field label="LinkedIn Profile URL">
              <input className={inputCls} value={form.linkedIn} onChange={(e) => setForm({ ...form, linkedIn: e.target.value })} placeholder="https://linkedin.com/company/..." />
            </Field>
          </div>
          <Field label="Business Description">
            <textarea className={textareaCls} value={form.businessDescription} onChange={(e) => setForm({ ...form, businessDescription: e.target.value })} />
          </Field>
          <Field label="Internal Notes">
            <textarea className={textareaCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setCreateOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Create Company</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Companies via CSV"
        subtitle="Paste CSV lines with header row: name,website,industry,country,city,employees"
      >
        <div className="space-y-4">
          <textarea
            className={`${textareaCls} min-h-[160px] font-mono`}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={`name,website,industry,country,city,employees\nBeacon Freight,https://beaconfreight.com,Logistics,United States,Dallas,420`}
          />
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setImportOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={handleImportCsv}>Import Rows</PrimaryButton>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Company Record?"
        message={`Archive "${archiveTarget?.name}"? Soft deletion preserves linked research reports, opportunities, proposals, and audit history.`}
        confirmLabel="Archive"
        danger
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) archiveCompany(archiveTarget.id);
          setArchiveTarget(null);
        }}
      />
    </div>
  );
}

export function CompanyProfileView({
  companyId,
  onBack,
}: {
  companyId: string;
  onBack: () => void;
}) {
  const { state, updateCompany } = useCrm();
  const [tab, setTab] = useState<(typeof PROFILE_TABS)[number]>('Overview');

  const company = state.companies.find((c) => c.id === companyId);
  if (!company) {
    return (
      <EmptyState
        title="Company not found"
        description="This organization record may have been archived or removed."
        actionLabel="Back to Companies"
        onAction={onBack}
      />
    );
  }

  const contacts = state.contacts.filter((c) => !c.archived && c.companyId === company.id);
  const reports = state.researchReports.filter((r) => !r.archived && r.companyId === company.id);
  const assessments = state.assessments.filter((a) => !a.archived && a.companyId === company.id);
  const opps = state.opportunities.filter((o) => !o.archived && o.companyId === company.id);
  const outreach = state.outreach.filter((a) => !a.archived && a.companyId === company.id);
  const meetings = state.meetings.filter((m) => !m.archived && m.companyId === company.id);
  const proposals = state.proposals.filter((p) => !p.archived && p.companyId === company.id);
  const tasks = state.tasks.filter((t) => !t.archived && t.companyId === company.id);
  const logs = state.auditLogs.filter((l) => l.entityId === company.id || l.entityName.includes(company.name));
  const owner = state.teamMembers.find((m) => m.id === company.accountOwnerId);

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-[#53615a] hover:text-[#15231f] mb-4 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Companies</span>
      </button>

      <PageHeader
        breadcrumb={`${company.companyCode} · ${company.industry}`}
        title={company.name}
        description={`${company.city ? `${company.city}, ` : ''}${company.country} · ${company.employeeCount.toLocaleString()} employees · Owner: ${owner?.fullName || 'Unassigned'}`}
        actions={
          <>
            {company.website && (
              <a
                href={company.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#c9d8c7] bg-[#eef3ed] text-[#15231f] hover:bg-[#edf4e8]"
              >
                <span>Website</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <select
              aria-label="Update company research status"
              value={company.researchStatus}
              onChange={(e) => updateCompany(company.id, { researchStatus: e.target.value as ResearchStatus })}
              className="px-3 py-2 text-xs bg-[#ffffff] border border-[#c9d8c7] rounded-md text-[#15231f]"
            >
              {['Not Started', 'In Progress', 'Completed', 'Approved', 'Needs Update'].map((s) => (
                <option key={s} value={s}>Research: {s}</option>
              ))}
            </select>
          </>
        }
      />

      {/* 12 Profile Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#dce5dc] mb-6 pb-px" role="tablist">
        {PROFILE_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              tab === t
                ? 'border-[#174c3b] text-[#174c3b]'
                : 'border-transparent text-[#53615a] hover:text-[#15231f]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5">
        {tab === 'Overview' && (
          <div className="grid md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-4">
              <div>
                <p className="text-[#68766e] mb-1">Business Description</p>
                <p className="text-[#15231f] leading-relaxed">{company.businessDescription || 'No description added.'}</p>
              </div>
              <div>
                <p className="text-[#68766e] mb-1">Business Model</p>
                <p className="text-[#15231f] leading-relaxed">{company.businessModel || '—'}</p>
              </div>
              <div>
                <p className="text-[#68766e] mb-1">Internal Notes</p>
                <p className="text-[#344b39] leading-relaxed">{company.notes || '—'}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-y-3 gap-x-4 border-t md:border-t-0 md:border-l border-[#dce5dc] pt-4 md:pt-0 md:pl-6">
              <div><dt className="text-[#68766e]">Company ID</dt><dd className="font-mono mt-0.5">{company.companyCode}</dd></div>
              <div><dt className="text-[#68766e]">Normalized Domain</dt><dd className="font-mono mt-0.5">{company.domainNormalized || '—'}</dd></div>
              <div><dt className="text-[#68766e]">Sub-Industry</dt><dd className="mt-0.5">{company.subIndustry || '—'}</dd></div>
              <div><dt className="text-[#68766e]">Company Size</dt><dd className="mt-0.5">{company.companySize}</dd></div>
              <div><dt className="text-[#68766e]">Operating Regions</dt><dd className="mt-0.5">{company.operatingRegions.join(', ')}</dd></div>
              <div><dt className="text-[#68766e]">Relationship</dt><dd className="mt-0.5"><StatusText label={company.relationshipStatus} tone={company.isClient ? 'positive' : 'neutral'} /></dd></div>
              <div><dt className="text-[#68766e]">Parent Org</dt><dd className="mt-0.5">{company.parentOrg || '—'}</dd></div>
              <div><dt className="text-[#68766e]">Subsidiaries</dt><dd className="mt-0.5">{company.subsidiaries || '—'}</dd></div>
              <div><dt className="text-[#68766e]">Created</dt><dd className="font-mono mt-0.5">{formatShortDate(company.createdAt)}</dd></div>
              <div><dt className="text-[#68766e]">Last Updated</dt><dd className="font-mono mt-0.5">{formatShortDate(company.updatedAt)}</dd></div>
            </dl>
          </div>
        )}

        {tab === 'Business Intelligence' && (
          <div className="space-y-4 text-xs">
            <h3 className="font-display text-sm font-semibold">Synthesized Intelligence Summary</h3>
            <p className="text-[#344b39] leading-relaxed">
              {reports[0]?.summary || 'No approved intelligence summary recorded yet. Add a research report to capture technology landscape, competitors, and operational opportunities.'}
            </p>
            <div className="grid md:grid-cols-3 gap-4 pt-3 border-t border-[#dce5dc]">
              <div><p className="text-[#68766e] mb-1">Technology Landscape</p><p className="text-[#15231f]">{reports[0]?.technologyLandscape || '—'}</p></div>
              <div><p className="text-[#68766e] mb-1">Identified Challenges</p><p className="text-[#15231f]">{reports[0]?.challenges || '—'}</p></div>
              <div><p className="text-[#68766e] mb-1">Opportunities Identified</p><p className="text-[#15231f]">{reports[0]?.opportunitiesIdentified || '—'}</p></div>
            </div>
          </div>
        )}

        {tab === 'Research Reports' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {reports.length === 0 ? <p className="text-[#53615a] py-4">No research reports linked to this company.</p> : reports.map((r) => (
              <div key={r.id} className="py-3 flex items-start justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{r.reportCode} · {r.title}</p><p className="text-[#53615a] mt-1">{r.summary}</p></div>
                <StatusText label={r.status} tone={statusToneForStage(r.status)} />
              </div>
            ))}
          </div>
        )}

        {tab === 'Digital Assessments' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {assessments.length === 0 ? <p className="text-[#53615a] py-4">No assessments recorded for this company.</p> : assessments.map((a) => (
              <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{a.assessmentCode} · {a.title}</p><p className="text-[#53615a] mt-1">{a.scope} · {a.findings.length} findings</p></div>
                <StatusText label={a.audience} tone="info" />
              </div>
            ))}
          </div>
        )}

        {tab === 'Contacts & Stakeholders' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {contacts.length === 0 ? <p className="text-[#53615a] py-4">No stakeholders mapped yet.</p> : contacts.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{c.fullName}</p><p className="text-[#53615a] mt-0.5">{c.jobTitle} · {c.department} · {c.email}</p></div>
                <div className="text-right"><p className="text-[#15231f]">{c.decisionRole}</p><p className="text-[#68766e]">{c.influenceLevel} influence</p></div>
              </div>
            ))}
          </div>
        )}

        {tab === 'Opportunities' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {opps.length === 0 ? <p className="text-[#53615a] py-4">No opportunities created yet.</p> : opps.map((o) => (
              <div key={o.id} className="py-3 flex items-center justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{o.oppCode} · {o.title}</p><p className="text-[#53615a] mt-0.5">{o.serviceCategory}</p></div>
                <div className="text-right"><p className="font-mono text-[#15231f]">{formatCurrency(o.estimatedValue)}</p><StatusText label={o.stage} tone={statusToneForStage(o.stage)} /></div>
              </div>
            ))}
          </div>
        )}

        {tab === 'Outreach History' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {outreach.length === 0 ? <p className="text-[#53615a] py-4">No outreach logs recorded.</p> : outreach.map((a) => (
              <div key={a.id} className="py-3"><p className="font-medium text-[#15231f]">{a.activityType} · {a.subject}</p><p className="text-[#53615a] mt-0.5">{a.outcome} · {formatShortDate(a.date)}</p></div>
            ))}
          </div>
        )}

        {tab === 'Meetings' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {meetings.length === 0 ? <p className="text-[#53615a] py-4">No discovery meetings scheduled.</p> : meetings.map((m) => (
              <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{m.title}</p><p className="text-[#53615a] mt-0.5">{formatShortDate(m.scheduledAt)} · {m.format}</p></div>
                <StatusText label={m.status} tone={statusToneForStage(m.status)} />
              </div>
            ))}
          </div>
        )}

        {tab === 'Proposals' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {proposals.length === 0 ? <p className="text-[#53615a] py-4">No proposals issued yet.</p> : proposals.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{p.proposalCode} · {p.title} (v{p.version})</p><p className="text-[#53615a] mt-0.5">{p.proposalType}</p></div>
                <div className="text-right"><p className="font-mono text-[#15231f]">{formatCurrency(p.amount)}</p><StatusText label={p.status} tone={statusToneForStage(p.status)} /></div>
              </div>
            ))}
          </div>
        )}

        {tab === 'Tasks' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {tasks.length === 0 ? <p className="text-[#53615a] py-4">No open tasks linked to this company.</p> : tasks.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                <div><p className="font-medium text-[#15231f]">{t.title}</p><p className="text-[#53615a] mt-0.5 font-mono">Due {t.dueDate}</p></div>
                <StatusText label={t.status} tone={statusToneForStage(t.status)} />
              </div>
            ))}
          </div>
        )}

        {tab === 'Documents' && (
          <div className="text-xs space-y-2">
            {reports.flatMap((r) => r.attachments).length === 0 && proposals.length === 0 ? (
              <p className="text-[#53615a] py-4">No attached documents yet.</p>
            ) : (
              <>
                {reports.flatMap((r) => r.attachments.map((file) => (
                  <div key={file} className="py-2 border-b border-[#dce5dc] flex justify-between">
                    <span className="text-[#15231f] font-mono">{file}</span>
                    <span className="text-[#68766e]">Research attachment</span>
                  </div>
                )))}
                {proposals.map((p) => (
                  <div key={p.id} className="py-2 border-b border-[#dce5dc] flex justify-between">
                    <span className="text-[#15231f]">{p.proposalCode} — {p.title} (v{p.version})</span>
                    <span className="text-[#68766e]">Proposal document</span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'Activity Timeline' && (
          <div className="divide-y divide-[#dce5dc] text-xs">
            {logs.length === 0 ? <p className="text-[#53615a] py-4">No logged history entries yet.</p> : logs.map((l) => (
              <div key={l.id} className="py-3 flex justify-between gap-4">
                <div><p className="text-[#15231f] font-medium">{l.action}</p><p className="text-[#53615a] mt-0.5">{l.details}</p></div>
                <span className="font-mono text-[#68766e] shrink-0">{formatShortDate(l.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
