import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, Calendar } from 'lucide-react';
import type { OutreachType } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import { formatShortDate } from '../../lib/crm-logic';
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

const OUTREACH_TYPES: OutreachType[] = [
  'LinkedIn Connection',
  'LinkedIn Message',
  'Email',
  'Phone Call',
  'Meeting',
  'Referral',
  'Follow-up',
  'Event',
  'Other',
];

export function EngagementPlansView() {
  const { state } = useCrm();
  const prospects = state.companies.filter((c) => !c.archived && !c.isClient);
  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Engagement Plans"
        title="Engagement Plans"
        description="Coordinate account-level outreach strategy across mapped buying committees, research evidence, and discovery goals."
      />
      {prospects.length === 0 ? (
        <EmptyState
          title="No prospect accounts yet"
          description="Add a prospect organization under Companies & Accounts to build its account engagement plan."
        />
      ) : (
      <div className="grid md:grid-cols-2 gap-4">
        {prospects.map((comp) => {
            const contacts = state.contacts.filter((cnt) => !cnt.archived && cnt.companyId === comp.id);
            const activities = state.outreach.filter((a) => !a.archived && a.companyId === comp.id);
            const opps = state.opportunities.filter((o) => !o.archived && o.companyId === comp.id);
            return (
              <div key={comp.id} className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5 space-y-3">
                <div className="flex items-start justify-between gap-3 border-b border-[#dce5dc] pb-3">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-[#15231f]">{comp.name}</h2>
                    <p className="text-[11px] text-[#68766e]">{comp.industry} · {comp.country}</p>
                  </div>
                  <StatusText label={comp.relationshipStatus} tone={statusToneForStage(comp.researchStatus)} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><p className="text-[#68766e]">Stakeholders</p><p className="font-mono text-sm mt-0.5">{contacts.length}</p></div>
                  <div><p className="text-[#68766e]">Touchpoints</p><p className="font-mono text-sm mt-0.5">{activities.length}</p></div>
                  <div><p className="text-[#68766e]">Opportunities</p><p className="font-mono text-sm mt-0.5">{opps.length}</p></div>
                </div>
                <p className="text-xs text-[#53615a] leading-relaxed">
                  {opps[0]?.nextAction ? `Next planned move: ${opps[0].nextAction}` : 'Complete research dossier and map primary decision maker before initiating outreach.'}
                </p>
              </div>
            );
        })}
      </div>
      )}
    </div>
  );
}

export function OutreachView() {
  const { state, currentUser, addOutreach, showToast } = useCrm();
  const [typeFilter, setTypeFilter] = useState('All');
  const [open, setOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);

  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);

  const [form, setForm] = useState({
    companyId: '',
    contactId: '',
    opportunityId: '',
    activityType: 'Email' as OutreachType,
    subject: '',
    message: '',
    outcome: 'Sent — awaiting response',
    nextAction: '',
    nextActionDate: '2026-12-28',
    sequenceStep: 1,
  });

  useEffect(() => {
    if (!open) return;
    setForm((prev) => {
      const companyId =
        prev.companyId && activeCompanies.some((c) => c.id === prev.companyId)
          ? prev.companyId
          : activeCompanies[0]?.id || '';
      const validContact = state.contacts.some((c) => !c.archived && c.id === prev.contactId && c.companyId === companyId);
      const validOpp = state.opportunities.some((o) => !o.archived && o.id === prev.opportunityId && o.companyId === companyId);
      return {
        ...prev,
        companyId,
        contactId: validContact ? prev.contactId : '',
        opportunityId: validOpp ? prev.opportunityId : '',
      };
    });
  }, [open, activeCompanies, state.contacts, state.opportunities]);

  const companyContacts = useMemo(
    () => state.contacts.filter((c) => !c.archived && c.companyId === form.companyId),
    [state.contacts, form.companyId]
  );

  const companyOpps = useMemo(
    () => state.opportunities.filter((o) => !o.archived && o.companyId === form.companyId),
    [state.opportunities, form.companyId]
  );

  const rows = state.outreach.filter((a) => !a.archived && (typeFilter === 'All' || a.activityType === typeFilter));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before logging outreach.', 'error');
      return;
    }
    if (!form.subject.trim()) {
      showToast('Outreach subject is required.', 'error');
      return;
    }
    addOutreach({
      ...form,
      subject: form.subject.trim(),
      contactId: form.contactId || undefined,
      opportunityId: form.opportunityId || undefined,
      date: new Date().toISOString(),
      ownerId: currentUser.id,
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, subject: '', message: '', nextAction: '' }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Outreach Activities"
        title="Outreach & Engagement Log"
        description="Track multi-touch LinkedIn, email, call, and referral sequences. Messages are logged manually—no external messages are sent automatically."
        actions={
          <>
            <SecondaryButton onClick={() => setTplOpen(true)}>Message Templates</SecondaryButton>
            <PrimaryButton onClick={() => setOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>Log Activity</span>
            </PrimaryButton>
          </>
        }
      />

      <div className="flex items-center gap-1.5 flex-wrap mb-5">
        {['All', ...OUTREACH_TYPES].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
              typeFilter === t
                ? 'border-[#174c3b] bg-[#174c3b]/15 text-[#174c3b]'
                : 'border-[#dce5dc] bg-[#ffffff] text-[#53615a]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No outreach activities logged"
          description="Log LinkedIn touches, emails, calls, or referrals to maintain account engagement history."
          actionLabel="Log Activity"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="border border-[#dce5dc] rounded-md bg-[#ffffff] divide-y divide-[#dce5dc]">
          {rows.map((a) => {
            const comp = state.companies.find((c) => c.id === a.companyId);
            const cnt = state.contacts.find((c) => c.id === a.contactId);
            const owner = state.teamMembers.find((m) => m.id === a.ownerId);
            return (
              <div key={a.id} className="p-4 flex flex-col md:flex-row md:items-start md:justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-[#15231f]">
                    {a.activityType} · Step {a.sequenceStep} — {a.subject}
                  </p>
                  <p className="text-[#53615a]">{comp?.name}{cnt ? ` · ${cnt.fullName}` : ''} · Logged by {owner?.fullName}</p>
                  <p className="text-[#344b39]">{a.message}</p>
                  <p className="text-[11px] text-[#174c3b]">Outcome: {a.outcome}{a.nextAction ? ` · Next: ${a.nextAction} (${a.nextActionDate})` : ''}</p>
                </div>
                <span className="font-mono text-[#68766e] shrink-0">{formatShortDate(a.date)}</span>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log Outreach Activity">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Company" required>
              <select
                required
                className={selectCls}
                value={form.companyId}
                onChange={(e) => setForm({ ...form, companyId: e.target.value, contactId: '', opportunityId: '' })}
              >
                <option value="" disabled>
                  {activeCompanies.length === 0 ? 'No companies yet — create a company first' : 'Select a company...'}
                </option>
                {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Contact (Optional)">
              <select className={selectCls} value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
                <option value="">No specific contact</option>
                {companyContacts.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
            </Field>
            <Field label="Opportunity (Optional)">
              <select className={selectCls} value={form.opportunityId} onChange={(e) => setForm({ ...form, opportunityId: e.target.value })}>
                <option value="">No linked opportunity</option>
                {companyOpps.map((o) => <option key={o.id} value={o.id}>{o.oppCode} — {o.title}</option>)}
              </select>
            </Field>
            <Field label="Activity Type">
              <select className={selectCls} value={form.activityType} onChange={(e) => setForm({ ...form, activityType: e.target.value as OutreachType })}>
                {OUTREACH_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Subject" required><input required className={inputCls} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
            <Field label="Sequence Step"><input type="number" min={1} className={inputCls} value={form.sequenceStep} onChange={(e) => setForm({ ...form, sequenceStep: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Message / Summary Notes"><textarea className={textareaCls} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Outcome"><input className={inputCls} value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} /></Field>
            <Field label="Next Action Date"><input type="date" className={inputCls} value={form.nextActionDate} onChange={(e) => setForm({ ...form, nextActionDate: e.target.value })} /></Field>
          </div>
          <Field label="Next Action"><input className={inputCls} value={form.nextAction} onChange={(e) => setForm({ ...form, nextAction: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Log Activity</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={tplOpen} onClose={() => setTplOpen(false)} title="Reusable Outreach Templates">
        {state.templates.length === 0 ? (
          <EmptyState title="No templates configured" description="Create reusable email and LinkedIn templates under Administration → Templates." />
        ) : (
          <div className="space-y-4">
            {state.templates.map((t) => (
              <div key={t.id} className="border border-[#dce5dc] rounded-md p-4 bg-[#f5f7f5]">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-xs font-semibold text-[#15231f]">{t.name}</p>
                    <p className="text-[11px] text-[#68766e]">{t.category}</p>
                  </div>
                  <SecondaryButton
                    onClick={() => {
                      void navigator.clipboard?.writeText(t.body);
                      showToast(`Copied "${t.name}" to clipboard`);
                    }}
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </SecondaryButton>
                </div>
                <p className="text-xs text-[#344b39] whitespace-pre-line leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function DiscoveryMeetingsView() {
  const { state, currentUser, addMeeting, addTask, showToast } = useCrm();
  const [open, setOpen] = useState(false);
  const activeCompanies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const activeMeetings = state.meetings.filter((m) => !m.archived);
  const [form, setForm] = useState({
    companyId: '',
    title: '',
    scheduledAt: '2026-12-30T14:00',
    format: 'Video Call' as 'Video Call' | 'On-Site' | 'Phone' | 'Workshop',
    agenda: '',
    requirements: '',
    existingSystems: '',
    budget: '',
    timeline: '',
    followUpActions: '',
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId) {
      showToast('Select or create a company before scheduling a meeting.', 'error');
      return;
    }
    if (!form.title.trim()) {
      showToast('Meeting title is required.', 'error');
      return;
    }
    addMeeting({
      ...form,
      title: form.title.trim(),
      participants: [currentUser.fullName],
      ownerId: currentUser.id,
      status: 'Scheduled',
      notes: '',
      challenges: '',
      desiredOutcomes: '',
      decisionProcess: '',
      risks: '',
      questionnaire: { 'Existing Stack': form.existingSystems || 'TBD', 'Budget Range': form.budget || 'TBD' },
    });
    setOpen(false);
    setForm((prev) => ({ ...prev, title: '', agenda: '', requirements: '', existingSystems: '', budget: '', timeline: '', followUpActions: '' }));
  };

  return (
    <div>
      <PageHeader
        breadcrumb="Business Development / Discovery Meetings"
        title="Discovery Meetings"
        description="Capture structured discovery notes, requirements, budget, and decision-making process—and spawn follow-up tasks directly."
        actions={
          <PrimaryButton onClick={() => setOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule Meeting</span>
          </PrimaryButton>
        }
      />

      {activeMeetings.length === 0 ? (
        <EmptyState
          title="No discovery meetings scheduled"
          description="Schedule a discovery call or workshop to document requirements, systems, and follow-up actions."
          actionLabel="Schedule Meeting"
          onAction={() => setOpen(true)}
        />
      ) : (
      <div className="space-y-4">
        {activeMeetings.map((m) => {
          const comp = state.companies.find((c) => c.id === m.companyId);
          return (
            <div key={m.id} className="border border-[#dce5dc] rounded-md bg-[#ffffff] p-5 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#dce5dc] pb-3">
                <div>
                  <p className="font-display text-sm font-semibold text-[#15231f]">{m.title}</p>
                  <p className="text-[#53615a] mt-0.5 flex items-center gap-2">
                    <Calendar className="w-3 h-3" />
                    <span>{comp?.name} · {formatShortDate(m.scheduledAt)} · {m.format}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusText label={m.status} tone={statusToneForStage(m.status)} />
                  <SecondaryButton
                    onClick={() =>
                      addTask({
                        title: `Follow-up: ${m.followUpActions || m.title}`,
                        description: m.agenda,
                        assignedToId: currentUser.id,
                        companyId: m.companyId,
                        opportunityId: m.opportunityId,
                        priority: 'High',
                        status: 'Not Started',
                        dueDate: '2027-01-05',
                        isFollowUp: true,
                      })
                    }
                  >
                    Create Follow-up Task
                  </SecondaryButton>
                </div>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                <div><p className="text-[#68766e] mb-1">Business Requirements</p><p className="text-[#15231f]">{m.requirements || '—'}</p></div>
                <div><p className="text-[#68766e] mb-1">Existing Systems</p><p className="text-[#15231f]">{m.existingSystems || '—'}</p></div>
                <div><p className="text-[#68766e] mb-1">Budget &amp; Timeline</p><p className="text-[#15231f]">{m.budget || 'TBD'} · {m.timeline || 'TBD'}</p></div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Schedule Discovery Meeting">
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
            <Field label="Meeting Title" required><input required className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Date & Time"><input type="datetime-local" className={inputCls} value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></Field>
            <Field label="Format">
              <select className={selectCls} value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value as 'Video Call' | 'On-Site' | 'Phone' | 'Workshop' })}>
                <option value="Video Call">Video Call</option>
                <option value="On-Site">On-Site</option>
                <option value="Phone">Phone</option>
                <option value="Workshop">Workshop</option>
              </select>
            </Field>
            <Field label="Budget"><input className={inputCls} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></Field>
            <Field label="Timeline"><input className={inputCls} value={form.timeline} onChange={(e) => setForm({ ...form, timeline: e.target.value })} /></Field>
          </div>
          <Field label="Agenda"><textarea className={textareaCls} value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} /></Field>
          <Field label="Business Requirements"><textarea className={textareaCls} value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} /></Field>
          <Field label="Existing Systems"><input className={inputCls} value={form.existingSystems} onChange={(e) => setForm({ ...form, existingSystems: e.target.value })} /></Field>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#dfe6e1]">
            <SecondaryButton onClick={() => setOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Meeting</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
