import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type {
  NavRouteId,
  OutreachType,
  PipelineStage,
  PriorityLevel,
  ServicePillar,
  StakeholderRole,
} from '../types/crm';
import { useCrm } from '../store/crm-context';
import { calculateWeightedValue, findDuplicateCompanies } from '../lib/crm-logic';
import { SideDrawer } from './ui/DesignSystem';
import { Field, PrimaryButton, SecondaryButton, inputCls, selectCls, textareaCls } from './ui/Primitives';

export type QuickCreateKind =
  | 'company'
  | 'contact'
  | 'opportunity'
  | 'task'
  | 'outreach'
  | 'meeting';

export function QuickCreateDrawer({
  kind,
  onClose,
  onNavigate,
  onOpenCompany,
}: {
  kind: QuickCreateKind | null;
  onClose: () => void;
  onNavigate: (r: NavRouteId) => void;
  onOpenCompany: (companyId: string) => void;
}) {
  const {
    state,
    currentUser,
    addCompany,
    addContact,
    addOpportunity,
    addTask,
    addOutreach,
    addMeeting,
    showToast,
  } = useCrm();

  const companies = useMemo(() => state.companies.filter((c) => !c.archived), [state.companies]);
  const contacts = useMemo(() => state.contacts.filter((c) => !c.archived), [state.contacts]);
  const members = useMemo(() => state.teamMembers.filter((m) => m.active), [state.teamMembers]);
  const defaultCompanyId = companies[0]?.id || '';

  // Form states
  const [compName, setCompName] = useState('');
  const [compWebsite, setCompWebsite] = useState('');
  const [compIndustry, setCompIndustry] = useState('Logistics & Supply Chain');
  const [compCountry, setCompCountry] = useState('United States');
  const [compCity, setCompCity] = useState('');
  const [compSize, setCompSize] = useState('250–1,000');
  const [compDesc, setCompDesc] = useState('');

  const [ctCompanyId, setCtCompanyId] = useState(defaultCompanyId);
  const [ctName, setCtName] = useState('');
  const [ctTitle, setCtTitle] = useState('');
  const [ctEmail, setCtEmail] = useState('');
  const [ctDept, setCtDept] = useState('Engineering');
  const [ctRole, setCtRole] = useState<StakeholderRole>('Decision Maker');

  const [oppCompanyId, setOppCompanyId] = useState(defaultCompanyId);
  const [oppTitle, setOppTitle] = useState('');
  const [oppService, setOppService] = useState<ServicePillar>('Web Products & Custom Software');
  const [oppStage, setOppStage] = useState<PipelineStage>('Qualified');
  const [oppValue, setOppValue] = useState('95000');
  const [oppProb, setOppProb] = useState('35');
  const [oppPriority, setOppPriority] = useState<PriorityLevel>('High');
  const [oppNextAction, setOppNextAction] = useState('');
  const [oppNextDate, setOppNextDate] = useState('2026-12-30');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskOwnerId, setTaskOwnerId] = useState(currentUser.id);
  const [taskDue, setTaskDue] = useState('2026-12-28');
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('High');
  const [taskFollowUp, setTaskFollowUp] = useState(true);
  const [taskNotes, setTaskNotes] = useState('');

  const [outCompanyId, setOutCompanyId] = useState(defaultCompanyId);
  const [outType, setOutType] = useState<OutreachType>('Email');
  const [outSummary, setOutSummary] = useState('');
  const [outOutcome, setOutOutcome] = useState('');

  const [mtgCompanyId, setMtgCompanyId] = useState(defaultCompanyId);
  const [mtgTitle, setMtgTitle] = useState('');
  const [mtgDate, setMtgDate] = useState('2026-12-29T16:00');
  const [mtgFormat, setMtgFormat] = useState<'Video Call' | 'Phone' | 'On-Site' | 'Workshop'>('Video Call');
  const [mtgObjective, setMtgObjective] = useState('');

  useEffect(() => {
    if (!kind) return;
    if (!ctCompanyId && defaultCompanyId) setCtCompanyId(defaultCompanyId);
    if (!oppCompanyId && defaultCompanyId) setOppCompanyId(defaultCompanyId);
    if (!outCompanyId && defaultCompanyId) setOutCompanyId(defaultCompanyId);
    if (!mtgCompanyId && defaultCompanyId) setMtgCompanyId(defaultCompanyId);
    if (!taskOwnerId && currentUser.id) setTaskOwnerId(currentUser.id);
  }, [kind, defaultCompanyId, ctCompanyId, oppCompanyId, outCompanyId, mtgCompanyId, taskOwnerId, currentUser.id]);

  const dupMatches = useMemo(() => {
    if (kind !== 'company' || (!compName.trim() && !compWebsite.trim())) return [];
    return findDuplicateCompanies(state.companies, compName, compWebsite);
  }, [kind, state.companies, compName, compWebsite]);

  if (!kind) return null;

  const meta: Record<QuickCreateKind, { title: string; subtitle: string; cta: string }> = {
    company: {
      title: 'New Company',
      subtitle: 'Add a prospect or account with live duplicate domain verification.',
      cta: 'Create Company',
    },
    contact: {
      title: 'New Contact',
      subtitle: 'Register a decision-maker or stakeholder linked to an account.',
      cta: 'Create Contact',
    },
    opportunity: {
      title: 'New Opportunity',
      subtitle: 'Create a pipeline deal with automatic weighted value calculation.',
      cta: 'Create Opportunity',
    },
    task: {
      title: 'New Task',
      subtitle: 'Assign a follow-up or delivery task with an explicit due date.',
      cta: 'Create Task',
    },
    outreach: {
      title: 'Log Activity',
      subtitle: 'Record an outreach touchpoint in the account interaction history.',
      cta: 'Save Activity',
    },
    meeting: {
      title: 'Schedule Meeting',
      subtitle: 'Create a discovery meeting record linked to a target account.',
      cta: 'Schedule Meeting',
    },
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (kind === 'company') {
      if (!compName.trim()) {
        showToast('Company name is required.', 'error');
        return;
      }
      const created = addCompany({
        name: compName.trim(),
        website: compWebsite.trim(),
        industry: compIndustry.trim() || 'Technology',
        subIndustry: '',
        country: compCountry.trim() || 'United States',
        city: compCity.trim(),
        operatingRegions: [compCountry.trim() || 'United States'],
        companySize: compSize,
        employeeCount: 250,
        parentOrg: '',
        subsidiaries: '',
        businessDescription: compDesc.trim(),
        businessModel: 'B2B',
        linkedIn: '',
        socialProfiles: '',
        researchStatus: 'Not Started',
        relationshipStatus: 'Prospect',
        accountOwnerId: currentUser.id,
        notes: '',
        isClient: false,
      });
      setCompName('');
      setCompWebsite('');
      setCompCity('');
      setCompDesc('');
      onClose();
      onOpenCompany(created.id);
      return;
    }

    if (kind === 'contact') {
      if (!ctName.trim() || !ctCompanyId) {
        showToast('Contact name and company are required.', 'error');
        return;
      }
      addContact({
        companyId: ctCompanyId,
        fullName: ctName.trim(),
        jobTitle: ctTitle.trim() || 'Stakeholder',
        department: ctDept.trim() || 'Operations',
        linkedIn: '',
        email: ctEmail.trim(),
        phone: '',
        country: 'United States',
        location: '',
        decisionRole: ctRole,
        influenceLevel: ctRole === 'Economic Buyer' || ctRole === 'Decision Maker' ? 'High' : 'Medium',
        relationshipStrength: 'Developing',
        source: 'Quick Create',
        lastInteractionAt: new Date().toISOString(),
        ownerId: currentUser.id,
        notes: '',
      });
      setCtName('');
      setCtTitle('');
      setCtEmail('');
      onClose();
      onNavigate('contacts');
      return;
    }

    if (kind === 'opportunity') {
      if (!oppTitle.trim() || !oppCompanyId) {
        showToast('Opportunity title and company are required.', 'error');
        return;
      }
      const company = companies.find((c) => c.id === oppCompanyId);
      addOpportunity({
        companyId: oppCompanyId,
        title: oppTitle.trim(),
        description: `Created via quick create for ${company?.name || 'account'}.`,
        businessProblem: 'Operational improvement and digital modernization need identified.',
        proposedSolution: '',
        serviceCategory: oppService,
        industry: company?.industry || 'Technology',
        stage: oppStage,
        priority: oppPriority,
        classification: 'Immediate',
        complexity: 'Medium',
        estimatedValue: Math.max(0, Number(oppValue) || 0),
        currency: state.settings.defaultCurrency || 'USD',
        probability: Math.min(100, Math.max(0, Number(oppProb) || 0)),
        expectedCloseDate: oppNextDate || '2027-02-28',
        source: 'Quick Create',
        ownerId: currentUser.id,
        technicalOwnerId: currentUser.id,
        competitors: '',
        risks: '',
        dependencies: '',
        notes: '',
        nextAction: oppNextAction.trim() || 'Schedule discovery review',
        nextActionDate: oppNextDate,
        qualificationScores: {
          businessNeed: 4,
          strategicFit: 4,
          technicalFeasibility: 3,
          commercialViability: 3,
          stakeholderAccess: 3,
          timing: 3,
          deliveryCapability: 4,
          reasoning: 'Initial qualification created via quick-create drawer.',
        },
        isExpansion: Boolean(company?.isClient),
      });
      setOppTitle('');
      setOppNextAction('');
      onClose();
      onNavigate('opportunities');
      return;
    }

    if (kind === 'task') {
      if (!taskTitle.trim()) {
        showToast('Task title is required.', 'error');
        return;
      }
      addTask({
        title: taskTitle.trim(),
        description: taskNotes.trim(),
        companyId: '',
        opportunityId: '',
        assignedToId: taskOwnerId || currentUser.id,
        dueDate: taskDue || '2026-12-28',
        priority: taskPriority,
        status: 'Not Started',
        isFollowUp: taskFollowUp,
      });
      setTaskTitle('');
      setTaskNotes('');
      onClose();
      onNavigate(taskFollowUp ? 'follow-ups' : 'my-tasks');
      return;
    }

    if (kind === 'outreach') {
      if (!outSummary.trim() || !outCompanyId) {
        showToast('Account and outreach summary are required.', 'error');
        return;
      }
      const contact = contacts.find((c) => c.companyId === outCompanyId);
      addOutreach({
        companyId: outCompanyId,
        contactId: contact?.id || '',
        opportunityId: '',
        activityType: outType,
        date: new Date().toISOString(),
        ownerId: currentUser.id,
        subject: outSummary.trim().slice(0, 72),
        message: outSummary.trim(),
        outcome: outOutcome.trim() || 'Logged for follow-up',
        nextAction: 'Follow up with contact',
        nextActionDate: '',
        sequenceStep: 1,
      });
      setOutSummary('');
      setOutOutcome('');
      onClose();
      onNavigate('outreach');
      return;
    }

    if (kind === 'meeting') {
      if (!mtgTitle.trim() || !mtgCompanyId) {
        showToast('Meeting title and account are required.', 'error');
        return;
      }
      addMeeting({
        companyId: mtgCompanyId,
        opportunityId: '',
        title: mtgTitle.trim(),
        scheduledAt: new Date(mtgDate).toISOString(),
        format: mtgFormat,
        ownerId: currentUser.id,
        participants: [],
        agenda: 'Business context, operational bottlenecks, and technical landscape',
        notes: mtgObjective.trim() || 'Initial discovery and requirements validation',
        requirements: '',
        existingSystems: '',
        challenges: '',
        desiredOutcomes: mtgObjective.trim(),
        budget: '',
        timeline: '',
        decisionProcess: '',
        risks: '',
        followUpActions: '',
        questionnaire: {},
        status: 'Scheduled',
      });
      setMtgTitle('');
      setMtgObjective('');
      onClose();
      onNavigate('discovery-meetings');
    }
  };

  const formId = `rf-quick-create-${kind}`;
  const weightedPreview = calculateWeightedValue(Number(oppValue) || 0, Number(oppProb) || 0);

  return (
    <SideDrawer
      open={Boolean(kind)}
      onClose={onClose}
      title={meta[kind].title}
      subtitle={meta[kind].subtitle}
      widthClass="max-w-md"
      footer={
        <>
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" form={formId}>
            {meta[kind].cta}
          </PrimaryButton>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {kind === 'company' && (
          <>
            <Field label="Company Name" required>
              <input className={inputCls} value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="e.g. Vantage Industrial Group" required />
            </Field>
            <Field label="Website" hint="Domain is normalized automatically for duplicate detection.">
              <input className={inputCls} value={compWebsite} onChange={(e) => setCompWebsite(e.target.value)} placeholder="https://example.com" />
            </Field>
            {dupMatches.length > 0 && (
              <div className="p-3 rounded-[7px] border border-[#e5d7bd] bg-[#f8f2e6] text-xs text-[#8a6128] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Possible duplicate detected</p>
                  <p className="text-[11px] text-[#714f20] mt-0.5">
                    Matches {dupMatches.map((m) => `${m.company.name} (${m.reason})`).join(', ')}.
                  </p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Industry">
                <input className={inputCls} value={compIndustry} onChange={(e) => setCompIndustry(e.target.value)} />
              </Field>
              <Field label="Company Size">
                <select className={selectCls} value={compSize} onChange={(e) => setCompSize(e.target.value)}>
                  <option>10–50</option>
                  <option>50–250</option>
                  <option>250–1,000</option>
                  <option>1,000–5,000</option>
                  <option>5,000+</option>
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Country">
                <input className={inputCls} value={compCountry} onChange={(e) => setCompCountry(e.target.value)} />
              </Field>
              <Field label="City">
                <input className={inputCls} value={compCity} onChange={(e) => setCompCity(e.target.value)} placeholder="Chicago" />
              </Field>
            </div>
            <Field label="Business Summary">
              <textarea className={textareaCls} value={compDesc} onChange={(e) => setCompDesc(e.target.value)} placeholder="Core operations, growth triggers, or engineering needs..." />
            </Field>
          </>
        )}

        {kind === 'contact' && (
          <>
            <Field label="Account" required>
              <select className={selectCls} value={ctCompanyId} onChange={(e) => setCtCompanyId(e.target.value)} required>
                <option value="" disabled>{companies.length === 0 ? 'No companies yet — create a company first' : 'Select an account...'}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Full Name" required>
              <input className={inputCls} value={ctName} onChange={(e) => setCtName(e.target.value)} placeholder="Maya Patel" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Job Title">
                <input className={inputCls} value={ctTitle} onChange={(e) => setCtTitle(e.target.value)} placeholder="VP Engineering" />
              </Field>
              <Field label="Department">
                <input className={inputCls} value={ctDept} onChange={(e) => setCtDept(e.target.value)} />
              </Field>
            </div>
            <Field label="Decision-Making Role">
              <select className={selectCls} value={ctRole} onChange={(e) => setCtRole(e.target.value as StakeholderRole)}>
                {(['Economic Buyer', 'Decision Maker', 'Technical Evaluator', 'Business Influencer', 'Department Head', 'Procurement', 'End User', 'Gatekeeper', 'Other'] as StakeholderRole[]).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Work Email">
              <input type="email" className={inputCls} value={ctEmail} onChange={(e) => setCtEmail(e.target.value)} placeholder="name@company.com" />
            </Field>
          </>
        )}

        {kind === 'opportunity' && (
          <>
            <Field label="Account" required>
              <select className={selectCls} value={oppCompanyId} onChange={(e) => setOppCompanyId(e.target.value)} required>
                <option value="" disabled>{companies.length === 0 ? 'No companies yet — create a company first' : 'Select an account...'}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Opportunity Title" required>
              <input className={inputCls} value={oppTitle} onChange={(e) => setOppTitle(e.target.value)} placeholder="Customer Portal Modernization & API Layer" required />
            </Field>
            <Field label="Service Pillar">
              <select className={selectCls} value={oppService} onChange={(e) => setOppService(e.target.value as ServicePillar)}>
                <option value="Web Products & Custom Software">Web Products &amp; Custom Software</option>
                <option value="AI & Intelligent Workflows">AI &amp; Intelligent Workflows</option>
                <option value="Cloud & Delivery Engineering">Cloud &amp; Delivery Engineering</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Pipeline Stage">
                <select className={selectCls} value={oppStage} onChange={(e) => setOppStage(e.target.value as PipelineStage)}>
                  <option value="New Prospect">New Prospect</option>
                  <option value="Researching">Researching</option>
                  <option value="Assessment">Assessment</option>
                  <option value="Qualified">Qualified</option>
                  <option value="Stakeholder Mapping">Stakeholder Mapping</option>
                  <option value="Outreach">Outreach</option>
                  <option value="Discovery">Discovery</option>
                  <option value="Solution Design">Solution Design</option>
                  <option value="Proposal Preparation">Proposal Preparation</option>
                </select>
              </Field>
              <Field label="Priority">
                <select className={selectCls} value={oppPriority} onChange={(e) => setOppPriority(e.target.value as PriorityLevel)}>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Estimated Value (USD)">
                <input type="number" min={0} className={`${inputCls} font-mono tabular-nums`} value={oppValue} onChange={(e) => setOppValue(e.target.value)} />
              </Field>
              <Field label="Probability (%)">
                <input type="number" min={0} max={100} className={`${inputCls} font-mono tabular-nums`} value={oppProb} onChange={(e) => setOppProb(e.target.value)} />
              </Field>
            </div>
            <div className="flex items-center justify-between px-3 py-2 rounded-[7px] border border-[#e6c8bf] bg-[#f8ece8] text-xs">
              <span className="font-medium text-[#35322e]">Calculated Weighted Value</span>
              <span className="font-bold text-[#b7472a] tabular-nums">
                ${weightedPreview.toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Next Action">
                <input className={inputCls} value={oppNextAction} onChange={(e) => setOppNextAction(e.target.value)} placeholder="Confirm discovery agenda" />
              </Field>
              <Field label="Next Action Date">
                <input type="date" className={`${inputCls} font-mono`} value={oppNextDate} onChange={(e) => setOppNextDate(e.target.value)} />
              </Field>
            </div>
          </>
        )}

        {kind === 'task' && (
          <>
            <Field label="Task Title" required>
              <input className={inputCls} value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Follow up on technical scoping memo" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Assignee">
                <select className={selectCls} value={taskOwnerId} onChange={(e) => setTaskOwnerId(e.target.value)}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.fullName}</option>
                  ))}
                </select>
              </Field>
              <Field label="Due Date">
                <input type="date" className={`${inputCls} font-mono`} value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
              </Field>
            </div>
            <Field label="Priority">
              <select className={selectCls} value={taskPriority} onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-xs font-medium text-[#35322e] cursor-pointer">
              <input type="checkbox" checked={taskFollowUp} onChange={(e) => setTaskFollowUp(e.target.checked)} className="accent-[#b7472a]" />
              <span>Track as a business development follow-up</span>
            </label>
            <Field label="Notes">
              <textarea className={textareaCls} value={taskNotes} onChange={(e) => setTaskNotes(e.target.value)} placeholder="Context or acceptance criteria..." />
            </Field>
          </>
        )}

        {kind === 'outreach' && (
          <>
            <Field label="Account" required>
              <select className={selectCls} value={outCompanyId} onChange={(e) => setOutCompanyId(e.target.value)} required>
                <option value="" disabled>{companies.length === 0 ? 'No companies yet — create a company first' : 'Select an account...'}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Communication Type">
              <select className={selectCls} value={outType} onChange={(e) => setOutType(e.target.value as OutreachType)}>
                {(['Email', 'LinkedIn Message', 'LinkedIn Connection', 'Phone Call', 'Meeting', 'Referral', 'Follow-up', 'Event'] as OutreachType[]).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Summary" required>
              <textarea className={textareaCls} value={outSummary} onChange={(e) => setOutSummary(e.target.value)} placeholder="Key points discussed or sent..." required />
            </Field>
            <Field label="Outcome">
              <input className={inputCls} value={outOutcome} onChange={(e) => setOutOutcome(e.target.value)} placeholder="Requested follow-up architecture call" />
            </Field>
          </>
        )}

        {kind === 'meeting' && (
          <>
            <Field label="Account" required>
              <select className={selectCls} value={mtgCompanyId} onChange={(e) => setMtgCompanyId(e.target.value)} required>
                <option value="" disabled>{companies.length === 0 ? 'No companies yet — create a company first' : 'Select an account...'}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Meeting Title" required>
              <input className={inputCls} value={mtgTitle} onChange={(e) => setMtgTitle(e.target.value)} placeholder="Operational Discovery Session" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date & Time">
                <input type="datetime-local" className={`${inputCls} font-mono`} value={mtgDate} onChange={(e) => setMtgDate(e.target.value)} />
              </Field>
              <Field label="Format">
                <select className={selectCls} value={mtgFormat} onChange={(e) => setMtgFormat(e.target.value as 'Video Call' | 'Phone' | 'On-Site' | 'Workshop')}>
                  <option value="Video Call">Video Call</option>
                  <option value="Phone">Phone</option>
                  <option value="On-Site">On-Site</option>
                  <option value="Workshop">Workshop</option>
                </select>
              </Field>
            </div>
            <Field label="Objective">
              <textarea className={textareaCls} value={mtgObjective} onChange={(e) => setMtgObjective(e.target.value)} placeholder="Validate requirements, owners, and timeline..." />
            </Field>
          </>
        )}
      </form>
    </SideDrawer>
  );
}
