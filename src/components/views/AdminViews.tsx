import { useState } from 'react';
import { Download, Plus } from 'lucide-react';
import type { UserRole } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { ROLE_PERMISSIONS, buildCsv, formatShortDate } from '../../lib/crm-logic';
import {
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

const ALL_ROLES: UserRole[] = [
  'Administrator',
  'Management',
  'Business Development Manager',
  'Research Analyst',
  'Business Development Executive',
  'Technical Lead',
  'Project Manager',
  'Finance',
];

export function AdminTeamView() {
  const { state, addTeamMember, updateTeamMemberRole } = useCrm();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', title: '', department: 'Business Development', role: 'Business Development Executive' as UserRole });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    const initials = form.fullName.split(/\s+/).map((w) => w[0]?.toUpperCase()).join('').slice(0, 2);
    addTeamMember({ ...form, initials, active: true });
    setOpen(false);
    setForm({ ...form, fullName: '', title: '' });
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / Team Members"
        title="Team Members"
        description="Manage RanFurly Systems internal users and assign role-based permissions."
        actions={<PrimaryButton onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5" /><span>Add Member</span></PrimaryButton>}
      />
      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
            <tr>
              <th className="text-left font-medium px-5 py-2.5">Member</th>
              <th className="text-left font-medium px-4 py-2.5">Title</th>
              <th className="text-left font-medium px-4 py-2.5">Department</th>
              <th className="text-left font-medium px-5 py-2.5">Assigned Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dce5dc]">
            {state.teamMembers.map((m) => (
              <tr key={m.id} className="hover:bg-[#eef3ed]">
                <td className="px-5 py-3 font-medium text-[#15231f]">{m.fullName}</td>
                <td className="px-4 py-3 text-[#53615a]">{m.title}</td>
                <td className="px-4 py-3 text-[#53615a]">{m.department}</td>
                <td className="px-5 py-3">
                  <select
                    aria-label={`Role for ${m.fullName}`}
                    value={m.role}
                    onChange={(e) => updateTeamMemberRole(m.id, e.target.value as UserRole)}
                    className="px-2.5 py-1 text-xs bg-[#f5f7f5] border border-[#dce5dc] rounded text-[#15231f]"
                  >
                    {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add Team Member">
        <form onSubmit={handleAdd} className="space-y-4">
          <Field label="Full Name" required><input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Title"><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Department"><input className={inputCls} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></Field>
          </div>
          <Field label="Role">
            <select className={selectCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
              {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <div className="flex justify-end gap-2.5">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Add Member</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminRolesView() {
  const permKeys = [
    ['viewExecutiveDashboard', 'Exec Dashboard'],
    ['manageProspects', 'Prospects'],
    ['manageResearch', 'Research'],
    ['manageOpportunities', 'Opportunities'],
    ['approveQualification', 'Qual. Approval'],
    ['approveCommercial', 'Commercial Approval'],
    ['manageContracts', 'Contracts'],
    ['manageDelivery', 'Delivery'],
    ['manageTeamAndConfig', 'System Admin'],
  ] as const;

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / Roles & Permissions"
        title="Roles & Permissions Matrix"
        description="Enforces least-privilege authorization across commercial approvals, contracts, intelligence, and system administration."
      />
      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
            <tr>
              <th className="text-left font-medium px-4 py-2.5">Role</th>
              {permKeys.map(([, label]) => (
                <th key={label} className="text-center font-medium px-3 py-2.5 whitespace-nowrap">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dce5dc]">
            {ALL_ROLES.map((role) => (
              <tr key={role} className="hover:bg-[#eef3ed]">
                <td className="px-4 py-3 font-medium text-[#15231f] whitespace-nowrap">{role}</td>
                {permKeys.map(([key]) => (
                  <td key={key} className="px-3 py-3 text-center font-mono">
                    {ROLE_PERMISSIONS[role][key] ? (
                      <span className="text-[#174c3b]">Allow</span>
                    ) : (
                      <span className="text-[#88a98e]">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminServicesView() {
  const { state, addServiceOffering } = useCrm();
  const [newItems, setNewItems] = useState<Record<string, string>>({});

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / Services & Categories"
        title="Services & Categories"
        description="RanFurly Systems’ three core engineering pillars mapped directly to opportunity qualification and analytics."
      />
      <div className="grid lg:grid-cols-3 gap-5">
        {state.serviceCategories.map((srv) => (
          <div key={srv.id} className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5 flex flex-col">
            <h2 className="font-display text-sm font-semibold text-[#15231f]">{srv.pillar}</h2>
            <p className="text-xs text-[#53615a] mt-1.5 leading-relaxed">{srv.description}</p>
            <ul className="mt-4 space-y-1.5 text-xs text-[#344b39] border-t border-[#dce5dc] pt-4 flex-1">
              {srv.offerings.map((o) => <li key={o}>• {o}</li>)}
            </ul>
            <div className="mt-4 pt-3 border-t border-[#dce5dc] flex gap-2">
              <input
                className={inputCls}
                placeholder="Add offering..."
                value={newItems[srv.id] || ''}
                onChange={(e) => setNewItems({ ...newItems, [srv.id]: e.target.value })}
              />
              <SecondaryButton
                onClick={() => {
                  addServiceOffering(srv.id, newItems[srv.id] || '');
                  setNewItems({ ...newItems, [srv.id]: '' });
                }}
              >
                Add
              </SecondaryButton>
            </div>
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
        breadcrumb="Administration / Pipeline Configuration"
        title="Pipeline Configuration"
        description="Configure entry/exit criteria, default win probabilities, and expected next actions for all 14 business development stages."
      />
      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
            <tr>
              <th className="text-left font-medium px-4 py-2.5">#</th>
              <th className="text-left font-medium px-4 py-2.5">Stage</th>
              <th className="text-left font-medium px-4 py-2.5">Entry / Exit Criteria</th>
              <th className="text-left font-medium px-4 py-2.5">Default Role</th>
              <th className="text-right font-medium px-4 py-2.5">Default Prob. %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dce5dc]">
            {state.pipelineConfig.map((s) => (
              <tr key={s.stage} className="hover:bg-[#eef3ed]">
                <td className="px-4 py-3 font-mono text-[#68766e]">{s.order}</td>
                <td className="px-4 py-3 font-medium text-[#15231f] whitespace-nowrap">{s.stage}</td>
                <td className="px-4 py-3 text-[#53615a]">
                  <p>{s.entryCriteria}</p>
                  <p className="text-[11px] text-[#68766e] mt-0.5">Exit: {s.exitCriteria}</p>
                </td>
                <td className="px-4 py-3 text-[#344b39] whitespace-nowrap">{s.defaultOwnerRole}</td>
                <td className="px-4 py-3 text-right">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label={`Default probability for ${s.stage}`}
                    value={s.defaultProbability}
                    onChange={(e) => updatePipelineStageConfig(s.stage, { defaultProbability: Number(e.target.value) })}
                    className="w-16 px-2 py-1 text-right font-mono text-xs bg-[#f5f7f5] border border-[#dce5dc] rounded text-[#15231f]"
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

export function AdminTemplatesView() {
  const { state, addTemplate } = useCrm();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'Initial Email' as const, subject: '', body: '' });

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / Document Templates"
        title="Document & Outreach Templates"
        description="Standardized templates for LinkedIn requests, initial emails, follow-ups, discovery agendas, and proposal summaries."
        actions={<PrimaryButton onClick={() => setOpen(true)}><Plus className="w-3.5 h-3.5" /><span>New Template</span></PrimaryButton>}
      />
      <div className="grid md:grid-cols-2 gap-4">
        {state.templates.map((t) => (
          <div key={t.id} className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5 text-xs space-y-2">
            <div className="flex justify-between">
              <h3 className="font-display text-sm font-semibold text-[#15231f]">{t.name}</h3>
              <span className="text-[#68766e] font-mono">{t.category}</span>
            </div>
            <p className="text-[#53615a]">Subject: {t.subject}</p>
            <p className="text-[#344b39] whitespace-pre-line leading-relaxed pt-2 border-t border-[#dce5dc]">{t.body}</p>
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Create Template">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim()) return;
            addTemplate(form);
            setOpen(false);
            setForm({ ...form, name: '', subject: '', body: '' });
          }}
          className="space-y-4"
        >
          <Field label="Template Name" required><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Subject"><input className={inputCls} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Body"><textarea className={`${textareaCls} min-h-[140px]`} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Template</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminSettingsView() {
  const { state, updateSettings } = useCrm();
  const [draft, setDraft] = useState(state.settings);

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / System Settings"
        title="System Settings"
        description="Configure global company defaults, pipeline stall alert thresholds, and commercial approval policies."
      />
      <div className="max-w-2xl border border-[#dce5dc] rounded-md bg-[#ffffff] p-6 space-y-5">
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
        <label className="flex items-center gap-2.5 text-xs text-[#344b39] cursor-pointer">
          <input
            type="checkbox"
            checked={draft.requireMgmtApprovalForWon}
            onChange={(e) => setDraft({ ...draft, requireMgmtApprovalForWon: e.target.checked })}
            className="accent-[#174c3b]"
          />
          <span>Require Management, Finance, or Administrator authorization before marking opportunities Won</span>
        </label>
        <div className="pt-2">
          <PrimaryButton onClick={() => updateSettings(draft)}>Save System Settings</PrimaryButton>
        </div>
      </div>
    </div>
  );
}

export function AdminAuditLogsView() {
  const { state } = useCrm();
  const [search, setSearch] = useState('');
  const filtered = state.auditLogs.filter(
    (l) =>
      !search.trim() ||
      l.action.toLowerCase().includes(search.toLowerCase()) ||
      l.entityName.toLowerCase().includes(search.toLowerCase()) ||
      l.actorName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <PageHeader
        breadcrumb="Administration / Audit Logs"
        title="Audit Logs"
        description="Immutable append-only history of record creations, stage transitions, proposal versions, and permission changes."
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
      <div className="mb-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter audit trail by actor, action, or entity..."
          className="w-full max-w-md px-3 py-2 text-xs bg-[#ffffff] border border-[#dce5dc] rounded-md text-[#15231f]"
        />
      </div>
      <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[#f3f5f1] text-[#53615a] border-b border-[#dce5dc]">
            <tr>
              <th className="text-left font-medium px-4 py-2.5">Date</th>
              <th className="text-left font-medium px-4 py-2.5">Actor</th>
              <th className="text-left font-medium px-4 py-2.5">Action</th>
              <th className="text-left font-medium px-4 py-2.5">Entity</th>
              <th className="text-left font-medium px-4 py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dce5dc]">
            {filtered.map((l) => (
              <tr key={l.id} className="hover:bg-[#eef3ed]">
                <td className="px-4 py-2.5 font-mono text-[#68766e] whitespace-nowrap">{formatShortDate(l.createdAt)}</td>
                <td className="px-4 py-2.5 text-[#15231f] whitespace-nowrap">{l.actorName}</td>
                <td className="px-4 py-2.5 text-[#174c3b] whitespace-nowrap">{l.action}</td>
                <td className="px-4 py-2.5 text-[#344b39]">{l.entityName}</td>
                <td className="px-4 py-2.5 text-[#53615a]">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
