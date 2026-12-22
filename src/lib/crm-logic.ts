import type {
  Company,
  CrmState,
  DateFilterPreset,
  Opportunity,
  PermissionSet,
  PipelineStage,
  QualificationRecommendation,
  QualificationScores,
  UserRole,
} from '../types/crm';

export const PIPELINE_STAGES: PipelineStage[] = [
  'New Prospect',
  'Researching',
  'Assessment',
  'Qualified',
  'Stakeholder Mapping',
  'Outreach',
  'Discovery',
  'Solution Design',
  'Proposal Preparation',
  'Proposal Submitted',
  'Negotiation',
  'Won',
  'Lost',
  'Nurture',
];

export const ROLE_PERMISSIONS: Record<UserRole, PermissionSet> = {
  Administrator: {
    viewExecutiveDashboard: true,
    manageProspects: true,
    manageResearch: true,
    manageOpportunities: true,
    approveQualification: true,
    approveCommercial: true,
    manageContracts: true,
    manageDelivery: true,
    manageTeamAndConfig: true,
    viewFinanceAnalytics: true,
  },
  Management: {
    viewExecutiveDashboard: true,
    manageProspects: true,
    manageResearch: true,
    manageOpportunities: true,
    approveQualification: true,
    approveCommercial: true,
    manageContracts: true,
    manageDelivery: true,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: true,
  },
  'Business Development Manager': {
    viewExecutiveDashboard: true,
    manageProspects: true,
    manageResearch: true,
    manageOpportunities: true,
    approveQualification: true,
    approveCommercial: false,
    manageContracts: false,
    manageDelivery: false,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: true,
  },
  'Research Analyst': {
    viewExecutiveDashboard: false,
    manageProspects: true,
    manageResearch: true,
    manageOpportunities: false,
    approveQualification: false,
    approveCommercial: false,
    manageContracts: false,
    manageDelivery: false,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: false,
  },
  'Business Development Executive': {
    viewExecutiveDashboard: false,
    manageProspects: true,
    manageResearch: false,
    manageOpportunities: true,
    approveQualification: false,
    approveCommercial: false,
    manageContracts: false,
    manageDelivery: false,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: false,
  },
  'Technical Lead': {
    viewExecutiveDashboard: false,
    manageProspects: false,
    manageResearch: true,
    manageOpportunities: true,
    approveQualification: false,
    approveCommercial: false,
    manageContracts: false,
    manageDelivery: true,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: false,
  },
  'Project Manager': {
    viewExecutiveDashboard: false,
    manageProspects: false,
    manageResearch: false,
    manageOpportunities: false,
    approveQualification: false,
    approveCommercial: false,
    manageContracts: false,
    manageDelivery: true,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: false,
  },
  Finance: {
    viewExecutiveDashboard: true,
    manageProspects: false,
    manageResearch: false,
    manageOpportunities: false,
    approveQualification: false,
    approveCommercial: true,
    manageContracts: true,
    manageDelivery: false,
    manageTeamAndConfig: false,
    viewFinanceAnalytics: true,
  },
};

export const QUALIFICATION_WEIGHTS: Record<
  keyof Omit<QualificationScores, 'reasoning'>,
  number
> = {
  businessNeed: 0.2,
  strategicFit: 0.15,
  technicalFeasibility: 0.15,
  commercialViability: 0.15,
  stakeholderAccess: 0.15,
  timing: 0.1,
  deliveryCapability: 0.1,
};

export function normalizeDomain(website: string): string {
  const cleaned = website
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0];
  return cleaned;
}

export function normalizeCompanyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|co|plc|group|technologies|systems|solutions)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function findDuplicateCompanies(
  companies: Company[],
  candidateName: string,
  candidateWebsite: string,
  excludeId?: string
): { company: Company; reason: 'Exact domain match' | 'Similar company name' }[] {
  const domain = normalizeDomain(candidateWebsite);
  const normName = normalizeCompanyName(candidateName);
  const matches: { company: Company; reason: 'Exact domain match' | 'Similar company name' }[] = [];

  for (const company of companies) {
    if (company.archived || company.id === excludeId) continue;
    const compDomain = company.domainNormalized || normalizeDomain(company.website);
    if (domain && compDomain && domain === compDomain) {
      matches.push({ company, reason: 'Exact domain match' });
      continue;
    }
    if (normName && normName.length >= 3) {
      const existingNorm = normalizeCompanyName(company.name);
      if (existingNorm === normName || (existingNorm.length >= 5 && normName.includes(existingNorm))) {
        matches.push({ company, reason: 'Similar company name' });
      }
    }
  }
  return matches;
}

export function calculateWeightedValue(estimatedValue: number, probability: number): number {
  const safeVal = Math.max(0, Number.isFinite(estimatedValue) ? estimatedValue : 0);
  const safeProb = Math.min(100, Math.max(0, Number.isFinite(probability) ? probability : 0));
  return Math.round(safeVal * (safeProb / 100));
}

export function calculateQualificationScore(scores: QualificationScores): {
  score: number;
  recommendation: QualificationRecommendation;
} {
  let total = 0;
  (Object.keys(QUALIFICATION_WEIGHTS) as (keyof typeof QUALIFICATION_WEIGHTS)[]).forEach((key) => {
    const val = Math.min(5, Math.max(1, Number(scores[key]) || 1));
    total += (val / 5) * 100 * QUALIFICATION_WEIGHTS[key];
  });
  const score = Math.round(total);
  let recommendation: QualificationRecommendation = 'No-Go';
  if (score >= 76) recommendation = 'Go';
  else if (score >= 58) recommendation = 'Conditional Go';
  else if (score >= 42) recommendation = 'Nurture';
  return { score, recommendation };
}

export function isDateInRange(isoDate: string | undefined, preset: DateFilterPreset, now = new Date()): boolean {
  if (!isoDate || preset === 'all') return true;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const diffMs = now.getTime() - parsed.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  switch (preset) {
    case 'today':
      return (
        parsed.getUTCFullYear() === now.getUTCFullYear() &&
        parsed.getUTCMonth() === now.getUTCMonth() &&
        parsed.getUTCDate() === now.getUTCDate()
      );
    case '7d':
      return diffDays <= 7 && diffDays >= -365;
    case '30d':
      return diffDays <= 30 && diffDays >= -365;
    case '90d':
      return diffDays <= 90 && diffDays >= -365;
    case 'year':
      return parsed.getUTCFullYear() === now.getUTCFullYear();
    default:
      return true;
  }
}

export interface ExecutiveKpis {
  totalProspects: number;
  companiesUnderResearch: number;
  qualifiedOpportunities: number;
  activeOpportunities: number;
  outreachActivities: number;
  discoveryMeetings: number;
  proposalsInPrep: number;
  proposalsSubmitted: number;
  proposalsWon: number;
  proposalsLost: number;
  totalPipelineValue: number;
  weightedPipelineValue: number;
  closedRevenue: number;
  winRate: number;
  avgDealValue: number;
  expansionRevenue: number;
  newClientRevenue: number;
}

const QUALIFIED_OR_LATER: Set<PipelineStage> = new Set([
  'Qualified',
  'Stakeholder Mapping',
  'Outreach',
  'Discovery',
  'Solution Design',
  'Proposal Preparation',
  'Proposal Submitted',
  'Negotiation',
]);

export function computeExecutiveKpis(
  state: CrmState,
  preset: DateFilterPreset = 'all',
  now = new Date()
): ExecutiveKpis {
  const companies = state.companies.filter((c) => !c.archived && isDateInRange(c.createdAt, preset, now));
  const opportunities = state.opportunities.filter((o) => !o.archived && isDateInRange(o.createdAt, preset, now));
  const outreach = state.outreach.filter((a) => !a.archived && isDateInRange(a.date, preset, now));
  const meetings = state.meetings.filter((m) => !m.archived && isDateInRange(m.scheduledAt, preset, now));
  const proposals = state.proposals.filter((p) => !p.archived && isDateInRange(p.prepDate, preset, now));

  const activeOpps = opportunities.filter(
    (o) => o.stage !== 'Won' && o.stage !== 'Lost' && o.stage !== 'Nurture'
  );
  const qualifiedOpps = opportunities.filter((o) => QUALIFIED_OR_LATER.has(o.stage));
  const wonOpps = opportunities.filter((o) => o.stage === 'Won');
  const lostOpps = opportunities.filter((o) => o.stage === 'Lost');

  const closedRevenue = wonOpps.reduce((sum, o) => sum + o.estimatedValue, 0);
  const expansionRevenue = wonOpps.filter((o) => o.isExpansion).reduce((sum, o) => sum + o.estimatedValue, 0);
  const newClientRevenue = closedRevenue - expansionRevenue;
  const totalPipelineValue = activeOpps.reduce((sum, o) => sum + o.estimatedValue, 0);
  const weightedPipelineValue = activeOpps.reduce((sum, o) => sum + o.weightedValue, 0);
  const decidedCount = wonOpps.length + lostOpps.length;
  const winRate = decidedCount > 0 ? Math.round((wonOpps.length / decidedCount) * 100) : 0;
  const avgDealValue = wonOpps.length > 0 ? Math.round(closedRevenue / wonOpps.length) : activeOpps.length > 0 ? Math.round(totalPipelineValue / activeOpps.length) : 0;

  return {
    totalProspects: companies.filter((c) => !c.isClient).length,
    companiesUnderResearch: companies.filter((c) => c.researchStatus === 'In Progress').length,
    qualifiedOpportunities: qualifiedOpps.length,
    activeOpportunities: activeOpps.length,
    outreachActivities: outreach.length,
    discoveryMeetings: meetings.length,
    proposalsInPrep: proposals.filter((p) => p.status === 'Draft' || p.status === 'Internal Review' || p.status === 'Approved').length,
    proposalsSubmitted: proposals.filter((p) => ['Submitted', 'Under Review', 'Revision Requested', 'Negotiation'].includes(p.status)).length,
    proposalsWon: proposals.filter((p) => p.status === 'Accepted').length,
    proposalsLost: proposals.filter((p) => p.status === 'Rejected' || p.status === 'Expired' || p.status === 'Withdrawn').length,
    totalPipelineValue,
    weightedPipelineValue,
    closedRevenue,
    winRate,
    avgDealValue,
    expansionRevenue,
    newClientRevenue,
  };
}

export interface ManagementAlert {
  id: string;
  severity: 'High' | 'Medium';
  category: string;
  message: string;
  entityType: 'opportunity' | 'task' | 'proposal';
  entityId: string;
}

export function computeManagementAlerts(state: CrmState, now = new Date()): ManagementAlert[] {
  const alerts: ManagementAlert[] = [];
  const stalledDays = state.settings.stalledDealDays || 14;
  const nowMs = now.getTime();

  for (const opp of state.opportunities) {
    if (opp.archived || opp.stage === 'Won' || opp.stage === 'Lost' || opp.stage === 'Nurture') continue;

    if (!opp.ownerId) {
      alerts.push({
        id: `unassigned-${opp.id}`,
        severity: 'High',
        category: 'Unassigned Opportunity',
        message: `${opp.oppCode} ${opp.title} has no assigned owner.`,
        entityType: 'opportunity',
        entityId: opp.id,
      });
    }

    if (!opp.nextActionDate) {
      alerts.push({
        id: `no-next-${opp.id}`,
        severity: 'Medium',
        category: 'Missing Next Action Date',
        message: `${opp.oppCode} ${opp.title} is missing a scheduled next action date.`,
        entityType: 'opportunity',
        entityId: opp.id,
      });
    }

    const updatedMs = new Date(opp.updatedAt).getTime();
    const ageDays = Math.floor((nowMs - updatedMs) / (1000 * 60 * 60 * 24));
    if (ageDays >= stalledDays) {
      alerts.push({
        id: `stalled-${opp.id}`,
        severity: 'High',
        category: 'Stalled Progress',
        message: `${opp.oppCode} ${opp.title} has had no updates for ${ageDays} days.`,
        entityType: 'opportunity',
        entityId: opp.id,
      });
    }
  }

  for (const task of state.tasks) {
    if (task.archived || task.status === 'Completed' || task.status === 'Cancelled') continue;
    const dueMs = new Date(task.dueDate).getTime();
    if (!Number.isNaN(dueMs) && dueMs < nowMs) {
      alerts.push({
        id: `overdue-${task.id}`,
        severity: 'High',
        category: task.isFollowUp ? 'Overdue Follow-up' : 'Overdue Task',
        message: `${task.title} was due ${formatShortDate(task.dueDate)}.`,
        entityType: 'task',
        entityId: task.id,
      });
    }
  }

  for (const prop of state.proposals) {
    if (prop.archived) continue;
    if (prop.status === 'Submitted' || prop.status === 'Under Review') {
      alerts.push({
        id: `prop-await-${prop.id}`,
        severity: 'Medium',
        category: 'Proposal Awaiting Decision',
        message: `${prop.proposalCode} ${prop.title} ($${prop.amount.toLocaleString()}) awaits client decision.`,
        entityType: 'proposal',
        entityId: prop.id,
      });
    }
  }

  return alerts;
}

export function formatCurrency(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatCompactCurrency(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
}

export function formatShortDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  let d: Date;
  if (value instanceof Date) {
    d = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    d = new Date(value);
  } else if (typeof value === 'object') {
    if ('toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
      d = (value as { toDate: () => Date }).toDate();
    } else if ('seconds' in value && typeof (value as { seconds: unknown }).seconds === 'number') {
      const secs = (value as { seconds: number }).seconds;
      const nanos =
        'nanoseconds' in value && typeof (value as { nanoseconds: unknown }).nanoseconds === 'number'
          ? (value as { nanoseconds: number }).nanoseconds
          : 0;
      d = new Date(secs * 1000 + Math.floor(nanos / 1_000_000));
    } else if ('_seconds' in value && typeof (value as { _seconds: unknown })._seconds === 'number') {
      const secs = (value as { _seconds: number })._seconds;
      const nanos =
        '_nanoseconds' in value && typeof (value as { _nanoseconds: unknown })._nanoseconds === 'number'
          ? (value as { _nanoseconds: number })._nanoseconds
          : 0;
      d = new Date(secs * 1000 + Math.floor(nanos / 1_000_000));
    } else {
      return '—';
    }
  } else {
    return '—';
  }
  if (Number.isNaN(d.getTime())) {
    return typeof value === 'string' ? value.slice(0, 10) : '—';
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: (string | number | boolean | undefined)[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function computeTeamMetrics(state: CrmState) {
  return state.teamMembers
    .filter((m) => m.active)
    .map((member) => {
      const assignedProspects = state.companies.filter((c) => !c.archived && c.accountOwnerId === member.id).length;
      const researchCompleted = state.researchReports.filter((r) => !r.archived && r.ownerId === member.id && (r.status === 'Approved' || r.status === 'In Review')).length;
      const managedOpps = state.opportunities.filter((o) => !o.archived && o.ownerId === member.id);
      const outreachCount = state.outreach.filter((a) => !a.archived && a.ownerId === member.id).length;
      const meetingsCount = state.meetings.filter((m) => !m.archived && m.ownerId === member.id).length;
      const proposalsPrepared = state.proposals.filter((p) => !p.archived && p.ownerId === member.id).length;
      const wonOpps = managedOpps.filter((o) => o.stage === 'Won');
      const revenueGenerated = wonOpps.reduce((s, o) => s + o.estimatedValue, 0);
      return {
        member,
        assignedProspects,
        researchCompleted,
        opportunitiesManaged: managedOpps.length,
        outreachCount,
        meetingsCount,
        proposalsPrepared,
        dealsWon: wonOpps.length,
        revenueGenerated,
      };
    });
}

export function getTimeGreeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function getReportingPeriodLabel(preset: DateFilterPreset, now = new Date()): string {
  const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  switch (preset) {
    case 'today':
      return `Today · ${fmt(now)}`;
    case '7d': {
      const start = new Date(now.getTime() - 7 * 86_400_000);
      return `Last 7 days · ${fmt(start)} – ${fmt(now)}`;
    }
    case '30d': {
      const start = new Date(now.getTime() - 30 * 86_400_000);
      return `Last 30 days · ${fmt(start)} – ${fmt(now)}`;
    }
    case '90d': {
      const start = new Date(now.getTime() - 90 * 86_400_000);
      return `Last 90 days · ${fmt(start)} – ${fmt(now)}`;
    }
    case 'year':
      return `Year to date · Jan 1 – ${fmt(now)}`;
    case 'all':
    default:
      return `All recorded activity through ${fmt(now)}`;
  }
}

export interface PeriodDelta {
  current: number;
  previous: number;
  percentChange: number | null; // null when previous === 0 or no comparison window exists
  direction: 'up' | 'down' | 'flat' | 'none';
}

function makeDelta(current: number, previous: number | null): PeriodDelta {
  if (previous === null || previous <= 0) {
    return { current, previous: previous ?? 0, percentChange: null, direction: 'none' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return {
    current,
    previous,
    percentChange: pct,
    direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat',
  };
}

function isInWindow(iso: string | undefined, startMs: number, endMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t >= startMs && t < endMs;
}

export interface ExecutivePeriodComparisons {
  prospects: PeriodDelta;
  qualifiedOpps: PeriodDelta;
  activePipeline: PeriodDelta;
  weightedPipeline: PeriodDelta;
  proposalsSubmitted: PeriodDelta;
  wonDeals: PeriodDelta;
  closedRevenue: PeriodDelta;
  winRate: PeriodDelta;
}

/**
 * Computes honest prior-period comparisons strictly from stored record timestamps.
 * Never fabricates historical trends when preset is 'all' or prior baseline is zero.
 */
export function computePeriodComparisons(
  state: CrmState,
  preset: DateFilterPreset,
  now = new Date()
): ExecutivePeriodComparisons {
  const current = computeExecutiveKpis(state, preset, now);

  if (preset === 'all') {
    return {
      prospects: makeDelta(current.totalProspects, null),
      qualifiedOpps: makeDelta(current.qualifiedOpportunities, null),
      activePipeline: makeDelta(current.totalPipelineValue, null),
      weightedPipeline: makeDelta(current.weightedPipelineValue, null),
      proposalsSubmitted: makeDelta(current.proposalsSubmitted, null),
      wonDeals: makeDelta(current.proposalsWon, null),
      closedRevenue: makeDelta(current.closedRevenue, null),
      winRate: makeDelta(current.winRate, null),
    };
  }

  const nowMs = now.getTime();
  const windowDays =
    preset === 'today' ? 1 : preset === '7d' ? 7 : preset === '30d' ? 30 : preset === '90d' ? 90 : 365;
  const currentStartMs =
    preset === 'year'
      ? Date.UTC(now.getUTCFullYear(), 0, 1)
      : nowMs - windowDays * 86_400_000;
  const prevEndMs = currentStartMs;
  const prevStartMs =
    preset === 'year'
      ? Date.UTC(now.getUTCFullYear() - 1, 0, 1)
      : currentStartMs - windowDays * 86_400_000;

  const prevCompanies = state.companies.filter((c) => !c.archived && !c.isClient && isInWindow(c.createdAt, prevStartMs, prevEndMs));
  const prevOpps = state.opportunities.filter((o) => !o.archived && isInWindow(o.createdAt, prevStartMs, prevEndMs));
  const prevActive = prevOpps.filter((o) => o.stage !== 'Won' && o.stage !== 'Lost' && o.stage !== 'Nurture');
  const prevWon = prevOpps.filter((o) => o.stage === 'Won');
  const prevLost = prevOpps.filter((o) => o.stage === 'Lost');
  const prevProposals = state.proposals.filter(
    (p) =>
      !p.archived &&
      isInWindow(p.prepDate, prevStartMs, prevEndMs) &&
      ['Submitted', 'Under Review', 'Revision Requested', 'Negotiation'].includes(p.status)
  );
  const prevDecided = prevWon.length + prevLost.length;
  const prevWinRate = prevDecided > 0 ? Math.round((prevWon.length / prevDecided) * 100) : 0;

  return {
    prospects: makeDelta(current.totalProspects, prevCompanies.length),
    qualifiedOpps: makeDelta(current.qualifiedOpportunities, prevOpps.filter((o) => QUALIFIED_OR_LATER.has(o.stage)).length),
    activePipeline: makeDelta(current.totalPipelineValue, prevActive.reduce((s, o) => s + o.estimatedValue, 0)),
    weightedPipeline: makeDelta(current.weightedPipelineValue, prevActive.reduce((s, o) => s + o.weightedValue, 0)),
    proposalsSubmitted: makeDelta(current.proposalsSubmitted, prevProposals.length),
    wonDeals: makeDelta(current.proposalsWon, prevWon.length),
    closedRevenue: makeDelta(current.closedRevenue, prevWon.reduce((s, o) => s + o.estimatedValue, 0)),
    winRate: makeDelta(current.winRate, prevDecided > 0 ? prevWinRate : 0),
  };
}

export interface PipelineStageSummaryRow {
  stage: PipelineStage;
  shortLabel: string;
  count: number;
  value: number;
  weightedValue: number;
  sharePct: number;
}

export function computePipelineBreakdown(state: CrmState): {
  activeStages: PipelineStageSummaryRow[];
  totalActiveValue: number;
  totalActiveCount: number;
  closed: {
    won: { count: number; value: number };
    lost: { count: number; value: number };
    nurture: { count: number; value: number };
  };
} {
  const openOpps = state.opportunities.filter(
    (o) => !o.archived && o.stage !== 'Won' && o.stage !== 'Lost' && o.stage !== 'Nurture'
  );
  const totalActiveValue = openOpps.reduce((s, o) => s + o.estimatedValue, 0);
  const activeStages: PipelineStageSummaryRow[] = PIPELINE_STAGES.filter(
    (s) => s !== 'Won' && s !== 'Lost' && s !== 'Nurture'
  ).map((stage) => {
    const opps = openOpps.filter((o) => o.stage === stage);
    const value = opps.reduce((s, o) => s + o.estimatedValue, 0);
    const weightedValue = opps.reduce((s, o) => s + o.weightedValue, 0);
    const sharePct = totalActiveValue > 0 ? Math.round((value / totalActiveValue) * 100) : 0;
    const shortLabel = stage
      .replace('Proposal Preparation', 'Proposal Prep')
      .replace('Proposal Submitted', 'Proposal Sent')
      .replace('Stakeholder Mapping', 'Stakeholders');
    return {
      stage,
      shortLabel,
      count: opps.length,
      value,
      weightedValue,
      sharePct,
    };
  });

  const wonOpps = state.opportunities.filter((o) => !o.archived && o.stage === 'Won');
  const lostOpps = state.opportunities.filter((o) => !o.archived && o.stage === 'Lost');
  const nurtureOpps = state.opportunities.filter((o) => !o.archived && o.stage === 'Nurture');

  return {
    activeStages,
    totalActiveValue,
    totalActiveCount: openOpps.length,
    closed: {
      won: { count: wonOpps.length, value: wonOpps.reduce((s, o) => s + o.estimatedValue, 0) },
      lost: { count: lostOpps.length, value: lostOpps.reduce((s, o) => s + o.estimatedValue, 0) },
      nurture: { count: nurtureOpps.length, value: nurtureOpps.reduce((s, o) => s + o.estimatedValue, 0) },
    },
  };
}

export interface TimelineEvent {
  id: string;
  title: string;
  entityName: string;
  actorName: string;
  actorInitials: string;
  detail: string;
  timestamp: string;
  category: 'Audit' | 'Outreach' | 'Meeting';
  tone: 'positive' | 'info' | 'warning' | 'neutral';
}

export function computeExecutiveTimeline(state: CrmState, maxItems = 7): TimelineEvent[] {
  const memberMap = new Map(state.teamMembers.map((m) => [m.id, m]));
  const compMap = new Map(state.companies.map((c) => [c.id, c]));

  const initialsOf = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'RF';

  const events: TimelineEvent[] = [];

  for (const log of state.auditLogs) {
    events.push({
      id: `audit-${log.id}`,
      title: log.action,
      entityName: log.entityName,
      actorName: log.actorName,
      actorInitials: initialsOf(log.actorName),
      detail: log.details,
      timestamp: log.createdAt,
      category: 'Audit',
      tone:
        log.action.toLowerCase().includes('approved') || log.action.toLowerCase().includes('completed')
          ? 'positive'
          : log.action.toLowerCase().includes('version')
            ? 'info'
            : 'neutral',
    });
  }

  for (const out of state.outreach) {
    if (out.archived) continue;
    const owner = memberMap.get(out.ownerId);
    const comp = compMap.get(out.companyId);
    events.push({
      id: `out-${out.id}`,
      title: `${out.activityType} logged`,
      entityName: comp?.name || 'Account',
      actorName: owner?.fullName || 'Team Member',
      actorInitials: owner?.initials || 'TM',
      detail: out.outcome || out.subject || out.message,
      timestamp: out.date,
      category: 'Outreach',
      tone: 'info',
    });
  }

  for (const mtg of state.meetings) {
    if (mtg.archived) continue;
    const owner = memberMap.get(mtg.ownerId);
    const comp = compMap.get(mtg.companyId);
    events.push({
      id: `mtg-${mtg.id}`,
      title: mtg.status === 'Completed' ? 'Discovery completed' : 'Discovery scheduled',
      entityName: comp?.name || mtg.title,
      actorName: owner?.fullName || 'Team Member',
      actorInitials: owner?.initials || 'TM',
      detail: `${mtg.title} · ${mtg.format}`,
      timestamp: mtg.scheduledAt,
      category: 'Meeting',
      tone: mtg.status === 'Completed' ? 'positive' : 'warning',
    });
  }

  return events
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, maxItems);
}

