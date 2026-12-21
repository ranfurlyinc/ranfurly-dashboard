import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Calendar,
  Download,
  Palette,
  Plus,
} from 'lucide-react';
import type { DateFilterPreset, NavRouteId } from '../../types/crm';
import { useCrm } from '../../store/crm-context';
import {
  buildCsv,
  computeExecutiveKpis,
  computeExecutiveTimeline,
  computeManagementAlerts,
  computePeriodComparisons,
  computePipelineBreakdown,
  computeTeamMetrics,
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
  getReportingPeriodLabel,
  getTimeGreeting,
} from '../../lib/crm-logic';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  downloadTextFile,
  statusToneForStage,
} from '../ui/Primitives';
import {
  ActivityTimeline,
  ChartContainer,
  MetricCard,
  UserAvatar,
} from '../ui/DesignSystem';

const DATE_PRESETS: { id: DateFilterPreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'year', label: 'YTD' },
  { id: 'all', label: 'All' },
];

// Official RanFurly forest green + exact --pillar-accent hues from https://www.ranfurly.us/
const DONUT_COLORS = ['#174c3b', '#86ae58', '#83b9a5', '#82a7d0', '#bb9c7e', '#b59dc9'];

export function ExecutiveDashboardView({
  onNavigate,
  onOpenCompany,
  onNewOpportunity,
  onOpenDesignSystem,
}: {
  onNavigate: (r: NavRouteId) => void;
  onOpenCompany: (companyId: string) => void;
  onNewOpportunity?: () => void;
  onOpenDesignSystem?: () => void;
}) {
  const { state, currentUser, showToast } = useCrm();
  const [preset, setPreset] = useState<DateFilterPreset>('all');
  const [distTab, setDistTab] = useState<'service' | 'industry' | 'country' | 'priority'>('service');
  const [alertTab, setAlertTab] = useState<'all' | 'overdue' | 'stalled' | 'approvals' | 'meetings'>('all');

  const kpis = useMemo(() => computeExecutiveKpis(state, preset), [state, preset]);
  const deltas = useMemo(() => computePeriodComparisons(state, preset), [state, preset]);
  const pipeline = useMemo(() => computePipelineBreakdown(state), [state]);
  const alerts = useMemo(() => computeManagementAlerts(state), [state]);
  const timeline = useMemo(() => computeExecutiveTimeline(state, 7), [state]);
  const teamMetrics = useMemo(() => computeTeamMetrics(state), [state]);

  const greeting = useMemo(() => getTimeGreeting(), []);
  const firstName = currentUser.fullName.split(' ')[0] || currentUser.fullName;
  const reportingLabel = useMemo(() => getReportingPeriodLabel(preset), [preset]);

  const upcomingMeetings = useMemo(
    () =>
      state.meetings
        .filter((m) => !m.archived && m.status === 'Scheduled')
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    [state.meetings]
  );

  const revenueTrendData = useMemo(() => {
    const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map((m, idx) => {
      const monthNum = 7 + idx;
      const monthStr = `2026-${String(monthNum).padStart(2, '0')}`;
      const won = state.opportunities
        .filter((o) => !o.archived && o.stage === 'Won' && o.updatedAt.startsWith(monthStr))
        .reduce((s, o) => s + o.estimatedValue, 0);
      const weightedAdded = state.opportunities
        .filter((o) => !o.archived && o.createdAt.startsWith(monthStr))
        .reduce((s, o) => s + o.weightedValue, 0);
      return { month: m, won, weightedAdded };
    });
  }, [state.opportunities]);

  const distributionData = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of state.opportunities) {
      if (o.archived || o.stage === 'Lost') continue;
      let key = o.serviceCategory as string;
      if (distTab === 'industry') key = o.industry;
      else if (distTab === 'country') {
        key = state.companies.find((c) => c.id === o.companyId)?.country || 'Unknown';
      } else if (distTab === 'priority') key = o.priority;
      map.set(key, (map.get(key) || 0) + o.estimatedValue);
    }
    const total = Array.from(map.values()).reduce((s, v) => s + v, 0) || 1;
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value, pct: Math.round((value / total) * 100) }))
      .sort((a, b) => b.value - a.value);
  }, [state.opportunities, state.companies, distTab]);

  type ActionRow = {
    id: string;
    group: 'overdue' | 'stalled' | 'approvals' | 'meetings';
    category: string;
    message: string;
    severityLabel: string;
    tone: 'danger' | 'warning' | 'info';
    onAction: () => void;
  };

  const attentionItems = useMemo<ActionRow[]>(() => {
    const rows: ActionRow[] = [];
    for (const a of alerts) {
      let group: ActionRow['group'] = 'stalled';
      if (a.category.toLowerCase().includes('overdue')) group = 'overdue';
      else if (a.entityType === 'proposal' || a.category.toLowerCase().includes('proposal')) group = 'approvals';
      rows.push({
        id: a.id,
        group,
        category: a.category,
        message: a.message,
        severityLabel: a.severity,
        tone: a.severity === 'High' ? 'danger' : 'warning',
        onAction: () => {
          if (a.entityType === 'task') onNavigate('follow-ups');
          else if (a.entityType === 'proposal') onNavigate('proposals');
          else onNavigate('opportunities');
        },
      });
    }
    for (const m of upcomingMeetings) {
      const comp = state.companies.find((c) => c.id === m.companyId);
      rows.push({
        id: `mtg-${m.id}`,
        group: 'meetings',
        category: 'Upcoming Discovery',
        message: `${m.title}${comp ? ` · ${comp.name}` : ''} (${formatShortDate(m.scheduledAt)})`,
        severityLabel: m.format,
        tone: 'info',
        onAction: () => onNavigate('discovery-meetings'),
      });
    }
    return rows;
  }, [alerts, upcomingMeetings, state.companies, onNavigate]);

  const filteredAttention = useMemo(
    () => (alertTab === 'all' ? attentionItems : attentionItems.filter((i) => i.group === alertTab)),
    [attentionItems, alertTab]
  );

  const weightedCoveragePct =
    kpis.totalPipelineValue > 0
      ? Math.round((kpis.weightedPipelineValue / kpis.totalPipelineValue) * 100)
      : 0;

  const decidedTotal =
    pipeline.closed.won.count + pipeline.closed.lost.count;

  const comparisonNote = (delta: { percentChange: number | null }, fallback: string) =>
    delta.percentChange !== null ? 'vs. prior period' : fallback;

  const handleExportReport = () => {
    const csv = buildCsv(
      ['Section', 'Metric / Label', 'Count / Value', 'Notes'],
      [
        ['Executive Summary', 'Reporting Period', reportingLabel, `Preset: ${preset}`],
        ['KPI', 'Total Prospects', kpis.totalProspects, `${kpis.companiesUnderResearch} under research`],
        ['KPI', 'Qualified Opportunities', kpis.qualifiedOpportunities, `${kpis.activeOpportunities} active`],
        ['KPI', 'Active Pipeline (USD)', kpis.totalPipelineValue, 'Open pipeline excluding Won/Lost/Nurture'],
        ['KPI', 'Weighted Pipeline (USD)', kpis.weightedPipelineValue, `${weightedCoveragePct}% coverage`],
        ['KPI', 'Proposals Submitted', kpis.proposalsSubmitted, `${kpis.proposalsInPrep} in preparation`],
        ['KPI', 'Won Deals', kpis.proposalsWon, `${kpis.proposalsLost} lost/expired proposals`],
        ['KPI', 'Closed Revenue (USD)', kpis.closedRevenue, `${formatCurrency(kpis.expansionRevenue)} expansion`],
        ['KPI', 'Win Rate (%)', `${kpis.winRate}%`, `${decidedTotal} decided opportunities`],
        ...pipeline.activeStages.map((s) => ['Pipeline Stage', s.stage, s.value, `${s.count} opportunities (${s.sharePct}%)`]),
        ...teamMetrics.map((t) => ['Team Performance', t.member.fullName, t.revenueGenerated, `${t.member.role} · ${t.opportunitiesManaged} opps · ${t.dealsWon} won`]),
      ]
    );
    downloadTextFile(`ranfurly-executive-report-${preset}.csv`, csv);
    showToast('Executive report exported as CSV.', 'success');
  };

  const maxStageVal = Math.max(...pipeline.activeStages.map((s) => s.value), 1);

  return (
    <div>
      <PageHeader
        eyebrow={`${greeting}, ${firstName}`}
        title="Executive Dashboard"
        description={reportingLabel}
        actions={
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto max-w-full">
            <div
              className="grid grid-cols-3 sm:flex items-center gap-0.5 p-0.5 bg-[#f3f5f1] border border-[#dfe6e1] rounded-[7px] w-full sm:w-auto"
              role="group"
              aria-label="Date range filter"
            >
              {DATE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={`px-2.5 py-[5px] text-[11px] font-semibold text-center rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                    preset === p.id
                      ? 'bg-white text-[#174c3b] shadow-[0_1px_2px_rgba(21,35,31,0.08)]'
                      : 'text-[#53615a] hover:text-[#15231f]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {onOpenDesignSystem && (
              <SecondaryButton onClick={onOpenDesignSystem} ariaLabel="Open Design System">
                <Palette className="w-3.5 h-3.5 text-[#174c3b]" />
                <span>Design System</span>
              </SecondaryButton>
            )}
            <SecondaryButton onClick={handleExportReport} ariaLabel="Export executive report">
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </SecondaryButton>
            <PrimaryButton
              onClick={() => (onNewOpportunity ? onNewOpportunity() : onNavigate('opportunities'))}
            >
              <Plus className="w-3.5 h-3.5 text-[#c9ee73]" />
              <span>New Opportunity</span>
            </PrimaryButton>
          </div>
        }
      />

      {/* KPI Matrix — clean light bordered grid */}
      <section
        aria-label="Key performance indicators"
        className="grid grid-cols-2 lg:grid-cols-4 border border-[#dce5dc] rounded-[9px] bg-white overflow-hidden mb-5"
      >
        <div className="border-b border-r border-[#dfe6e1]">
          <MetricCard
            label="Total Prospects"
            value={String(kpis.totalProspects)}
            delta={deltas.prospects}
            context={comparisonNote(deltas.prospects, `${kpis.companiesUnderResearch} under research`)}
            onClick={() => onNavigate('prospects')}
          />
        </div>
        <div className="border-b lg:border-r border-[#dfe6e1]">
          <MetricCard
            label="Qualified Opportunities"
            value={String(kpis.qualifiedOpportunities)}
            delta={deltas.qualifiedOpps}
            context={comparisonNote(deltas.qualifiedOpps, `${kpis.activeOpportunities} open in pipeline`)}
            onClick={() => onNavigate('opportunities')}
          />
        </div>
        <div className="border-b border-r border-[#dfe6e1]">
          <MetricCard
            label="Active Pipeline"
            value={formatCompactCurrency(kpis.totalPipelineValue)}
            delta={deltas.activePipeline}
            context={comparisonNote(deltas.activePipeline, `${kpis.activeOpportunities} active deals`)}
            onClick={() => onNavigate('opportunities')}
          />
        </div>
        <div className="border-b border-[#dfe6e1]">
          <MetricCard
            label="Weighted Pipeline"
            value={formatCompactCurrency(kpis.weightedPipelineValue)}
            delta={deltas.weightedPipeline}
            progressPct={weightedCoveragePct}
            context={comparisonNote(deltas.weightedPipeline, `${weightedCoveragePct}% probability-adjusted`)}
            onClick={() => onNavigate('analytics-pipeline')}
          />
        </div>
        <div className="border-b lg:border-b-0 border-r border-[#dfe6e1]">
          <MetricCard
            label="Proposals Submitted"
            value={String(kpis.proposalsSubmitted)}
            delta={deltas.proposalsSubmitted}
            context={comparisonNote(deltas.proposalsSubmitted, `${kpis.proposalsInPrep} in preparation`)}
            onClick={() => onNavigate('proposals')}
          />
        </div>
        <div className="border-b lg:border-b-0 lg:border-r border-[#dfe6e1]">
          <MetricCard
            label="Won Deals"
            value={String(pipeline.closed.won.count)}
            delta={deltas.wonDeals}
            context={comparisonNote(deltas.wonDeals, `${pipeline.closed.lost.count} lost · ${pipeline.closed.nurture.count} nurture`)}
            onClick={() => onNavigate('won-opportunities')}
          />
        </div>
        <div className="border-r border-[#dfe6e1]">
          <MetricCard
            label="Closed Revenue"
            value={formatCompactCurrency(kpis.closedRevenue)}
            delta={deltas.closedRevenue}
            context={comparisonNote(deltas.closedRevenue, `${formatCompactCurrency(kpis.expansionRevenue)} expansion`)}
            onClick={() => onNavigate('analytics-revenue')}
          />
        </div>
        <div>
          <MetricCard
            label="Win Rate"
            value={decidedTotal > 0 ? `${kpis.winRate}%` : '—'}
            delta={deltas.winRate}
            progressPct={decidedTotal > 0 ? kpis.winRate : 0}
            context={decidedTotal > 0 ? `${pipeline.closed.won.count} of ${decidedTotal} decided deals` : 'No closed deals in period'}
            onClick={() => onNavigate('analytics-conversion')}
          />
        </div>
      </section>

      {/* Hero Analytical Split */}
      <section className="grid lg:grid-cols-12 gap-5 mb-5">
        <ChartContainer
          className="lg:col-span-7"
          title="Sales Pipeline Progression"
          subtitle={`${pipeline.totalActiveCount} open opportunities · ${formatCurrency(pipeline.totalActiveValue)} active value`}
          actionLabel="Open Pipeline"
          onAction={() => onNavigate('opportunities')}
          legend={
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-5">
                <span className="text-[#53615a]">
                  Won <span className="font-bold text-[#174c3b] ml-1 tabular-nums">{pipeline.closed.won.count} ({formatCompactCurrency(pipeline.closed.won.value)})</span>
                </span>
                <span className="text-[#53615a]">
                  Lost <span className="font-bold text-[#9a3c35] ml-1 tabular-nums">{pipeline.closed.lost.count} ({formatCompactCurrency(pipeline.closed.lost.value)})</span>
                </span>
                <span className="text-[#53615a]">
                  Nurture <span className="font-bold text-[#344b39] ml-1 tabular-nums">{pipeline.closed.nurture.count}</span>
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#68766e]">Weighted {formatCompactCurrency(kpis.weightedPipelineValue)}</span>
            </div>
          }
        >
          <div className="space-y-0.5 mt-0.5">
            {pipeline.activeStages.map((row) => {
              const barWidth = row.value > 0 ? Math.max(4, Math.round((row.value / maxStageVal) * 100)) : 0;
              return (
                <button
                  key={row.stage}
                  type="button"
                  onClick={() => onNavigate('opportunities')}
                  className="w-full grid grid-cols-12 items-center gap-3 py-[4.5px] px-2 -mx-2 rounded-[6px] hover:bg-[#eef3ed] transition-colors text-left cursor-pointer group"
                >
                  <span className="col-span-4 sm:col-span-3 text-[11.5px] font-medium text-[#344b39] group-hover:text-[#15231f] truncate">
                    {row.shortLabel}
                  </span>
                  <div className="col-span-4 sm:col-span-5 flex items-center gap-2">
                    <div className="flex-1 h-[6px] bg-[#edf3eb] rounded-full overflow-hidden">
                      {barWidth > 0 && (
                        <div
                          className="h-full bg-[#174c3b] group-hover:bg-[#0f392b] transition-[width,background-color] duration-200 rounded-full"
                          style={{ width: `${barWidth}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="col-span-1 text-right text-[11px] font-semibold text-[#68766e] tabular-nums">
                    {row.count}
                  </span>
                  <span className="col-span-3 text-right text-[11.5px] font-semibold text-[#15231f] tabular-nums whitespace-nowrap">
                    {row.value > 0 ? formatCompactCurrency(row.value) : '—'}
                    {row.sharePct > 0 && (
                      <span className="hidden sm:inline text-[#68766e] font-medium text-[10px] ml-1.5">
                        {row.sharePct}%
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </ChartContainer>

        <ChartContainer
          className="lg:col-span-5"
          title="Revenue & Forecast"
          subtitle="Closed won vs. weighted added (H2 2026)"
          actionLabel="Full Analytics"
          onAction={() => onNavigate('analytics-revenue')}
          legend={
            <>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-[2px] bg-[#174c3b]" />
                <span>Won Revenue</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 border-t-2 border-[#86ae58]" />
                <span>Weighted Pipeline Added</span>
              </span>
            </>
          }
        >
          <div className="h-[272px] w-full mt-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={revenueTrendData} margin={{ top: 10, right: 6, left: -10, bottom: 2 }}>
                <CartesianGrid stroke="#e6ece7" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#53615a', fontSize: 11 }}
                  axisLine={{ stroke: '#dfe6e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#68766e', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(23, 76, 59, 0.05)' }}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #dce5dc',
                    borderRadius: 7,
                    fontSize: 12,
                    color: '#15231f',
                    boxShadow: '0 10px 24px #1d372712',
                  }}
                  formatter={(v: unknown, name: unknown) => [
                    formatCurrency(Number(v || 0)),
                    name === 'won' ? 'Won Revenue' : 'Weighted Added',
                  ]}
                  labelStyle={{ color: '#15231f', fontWeight: 700, marginBottom: 4 }}
                />
                <Bar dataKey="won" fill="#174c3b" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Line
                  type="linear"
                  dataKey="weightedAdded"
                  stroke="#86ae58"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#ffffff', stroke: '#86ae58', strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: '#c9ee73', stroke: '#174c3b', strokeWidth: 1.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartContainer>
      </section>

      {/* Actionable Row: Attention Required + Activity Timeline */}
      <section className="grid lg:grid-cols-12 gap-5 mb-5">
        <div className="lg:col-span-6 border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white flex flex-col">
          <div className="px-5 pt-4 pb-3 border-b border-[#dfe6e1] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-[13.5px] font-bold text-[#15231f]">
                Attention Required
              </h2>
              <span className="text-[11px] font-bold text-[#806c42] tabular-nums">
                {attentionItems.length} items
              </span>
            </div>
            <div className="flex items-center gap-0.5 bg-[#f3f5f1] border border-[#dfe6e1] rounded-[7px] p-0.5 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'overdue', label: 'Overdue' },
                  { id: 'stalled', label: 'Stalled' },
                  { id: 'approvals', label: 'Approvals' },
                  { id: 'meetings', label: 'Meetings' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAlertTab(t.id)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-[5px] transition-colors whitespace-nowrap cursor-pointer ${
                    alertTab === t.id
                      ? 'bg-white text-[#174c3b] shadow-[0_1px_2px_rgba(21,35,31,0.08)]'
                      : 'text-[#53615a] hover:text-[#15231f]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#dfe6e1] max-h-[340px] overflow-y-auto px-5">
            {filteredAttention.length === 0 ? (
              <p className="text-xs text-[#68766e] py-10 text-center">
                No items require attention in this category.
              </p>
            ) : (
              filteredAttention.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onAction}
                  className="w-full py-3 flex items-start justify-between gap-4 hover:bg-[#f5f7f5] px-2 -mx-2 transition-colors text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#15231f] leading-snug">{item.message}</p>
                    <p className="text-[11px] text-[#68766e] mt-0.5">{item.category}</p>
                  </div>
                  <StatusText label={item.severityLabel} tone={item.tone} />
                </button>
              ))
            )}
          </div>
        </div>

        <ChartContainer
          className="lg:col-span-6"
          title="Recent Activity Timeline"
          subtitle="Unified stream of approvals, outreach, and discovery meetings"
          actionLabel="Full Feed"
          onAction={() => onNavigate('activity-feed')}
        >
          <div className="mt-1">
            <ActivityTimeline events={timeline} />
          </div>
        </ChartContainer>
      </section>

      {/* Bottom Analytical Row: Portfolio Breakdown + Team Performance */}
      <section className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white p-5 flex flex-col">
          <div className="flex flex-col gap-2.5 mb-4">
            <h2 className="font-display text-[13.5px] font-bold text-[#15231f]">Portfolio Breakdown</h2>
            <div className="grid grid-cols-4 gap-0.5 bg-[#f3f5f1] border border-[#dfe6e1] rounded-[7px] p-0.5">
              {(['service', 'industry', 'country', 'priority'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDistTab(t)}
                  className={`px-1.5 py-1 text-[10.5px] font-semibold rounded-[5px] capitalize cursor-pointer text-center ${
                    distTab === t
                      ? 'bg-white text-[#174c3b] shadow-[0_1px_2px_rgba(21,35,31,0.08)]'
                      : 'text-[#53615a] hover:text-[#15231f]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 flex-1">
            <div className="h-[188px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={76}
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={2}
                  >
                    {distributionData.map((_, idx) => (
                      <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #dce5dc',
                      borderRadius: 7,
                      fontSize: 12,
                      color: '#15231f',
                      boxShadow: '0 10px 24px #1d372712',
                    }}
                    formatter={(v: unknown) => formatCurrency(Number(v || 0))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="divide-y divide-[#dfe6e1] border-t border-[#dfe6e1]">
              {distributionData.slice(0, 5).map((row, idx) => (
                <div key={row.name} className="flex items-center justify-between gap-2 py-2 text-[11.5px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                    />
                    <span className="font-medium text-[#344b39] truncate">{row.name}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#15231f] tabular-nums shrink-0">
                    {formatCompactCurrency(row.value)}
                    <span className="text-[#68766e] font-medium ml-1.5">{row.pct}%</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#dfe6e1] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-[#15231f]">Team Performance</h2>
              <p className="text-[11px] font-medium text-[#68766e] mt-0.5">Live attribution across pipeline, proposals, and closed revenue</p>
            </div>
            <SecondaryButton onClick={() => onNavigate('analytics-team')}>Full Report</SecondaryButton>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs">
              <thead className="bg-[#f3f5f1] text-[#526158] border-b border-[#dfe6e1]">
                <tr>
                  <th className="text-left text-[10.5px] font-bold uppercase tracking-[0.05em] pl-5 pr-2 py-2.5">Member</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] px-2 py-2.5">Prosp.</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] px-2 py-2.5">Opps</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] px-2 py-2.5">Mtgs</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] px-2 py-2.5">Props.</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] px-2 py-2.5">Won</th>
                  <th className="text-right text-[10.5px] font-bold uppercase tracking-[0.05em] pl-2 pr-5 py-2.5">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfe6e1]">
                {teamMetrics.map((row) => (
                  <tr key={row.member.id} className="hover:bg-[#f5f7f5] transition-colors">
                    <td className="pl-5 pr-2 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar initials={row.member.initials} name={row.member.fullName} size="xs" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#15231f] leading-tight">{row.member.fullName}</p>
                          <p className="text-[10px] font-medium text-[#68766e] truncate max-w-[165px]">{row.member.role}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{row.assignedProspects}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{row.opportunitiesManaged}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{row.meetingsCount}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{row.proposalsPrepared}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums font-bold text-[#174c3b]">{row.dealsWon}</td>
                    <td className="pl-2 pr-5 py-2.5 text-right tabular-nums font-semibold text-[#15231f] whitespace-nowrap">{formatCurrency(row.revenueGenerated)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Quiet quick-jump footer row for active clients */}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-[#68766e]">
        <span>Active client accounts:</span>
        {state.companies
          .filter((c) => !c.archived && c.isClient)
          .map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenCompany(c.id)}
              className="text-[#174c3b] hover:text-[#52733f] underline-offset-4 hover:underline transition-colors cursor-pointer font-semibold"
            >
              {c.name}
            </button>
          ))}
      </div>
    </div>
  );
}

export function MyDashboardView({
  onNavigate,
  onOpenCompany,
}: {
  onNavigate: (r: NavRouteId) => void;
  onOpenCompany: (companyId: string) => void;
}) {
  const { state, currentUser, updateTask } = useCrm();

  const myCompanies = state.companies.filter((c) => !c.archived && c.accountOwnerId === currentUser.id);
  const myOpps = state.opportunities.filter((o) => !o.archived && o.ownerId === currentUser.id);
  const myTasks = state.tasks.filter((t) => !t.archived && t.assignedToId === currentUser.id && t.status !== 'Completed');
  const myMeetings = state.meetings.filter((m) => !m.archived && m.ownerId === currentUser.id && m.status === 'Scheduled');

  return (
    <div>
      <PageHeader
        eyebrow={`${getTimeGreeting()}, ${currentUser.fullName.split(' ')[0]}`}
        title="My Dashboard"
        description={`${currentUser.title} · ${currentUser.role} · Focused view of accounts, opportunities, meetings, and tasks assigned to you.`}
        actions={
          <>
            <SecondaryButton onClick={() => onNavigate('my-tasks')}>My Tasks</SecondaryButton>
            <PrimaryButton onClick={() => onNavigate('opportunities')}>Manage Pipeline</PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#dce5dc] rounded-[9px] bg-white overflow-hidden mb-5">
        <div className="border-r border-b lg:border-b-0 border-[#dfe6e1]">
          <MetricCard label="Assigned Accounts" value={String(myCompanies.length)} context="Owned accounts" onClick={() => onNavigate('companies')} />
        </div>
        <div className="lg:border-r border-b lg:border-b-0 border-[#dfe6e1]">
          <MetricCard label="My Opportunities" value={String(myOpps.length)} context={formatCompactCurrency(myOpps.reduce((s, o) => s + o.estimatedValue, 0)) + ' total'} onClick={() => onNavigate('opportunities')} />
        </div>
        <div className="border-r border-[#dfe6e1]">
          <MetricCard label="Open Tasks" value={String(myTasks.length)} context="Assigned to you" onClick={() => onNavigate('my-tasks')} />
        </div>
        <div>
          <MetricCard label="Upcoming Meetings" value={String(myMeetings.length)} context="Scheduled discovery" onClick={() => onNavigate('discovery-meetings')} />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 border border-[#dce5dc] rounded-[9px] bg-white p-5">
          <h2 className="font-display text-[13.5px] font-bold text-[#15231f] mb-4">My Active Opportunities</h2>
          {myOpps.length === 0 ? (
            <p className="text-xs text-[#68766e] py-4">No opportunities currently assigned to your profile.</p>
          ) : (
            <div className="divide-y divide-[#dfe6e1]">
              {myOpps.map((o) => {
                const comp = state.companies.find((c) => c.id === o.companyId);
                return (
                  <div key={o.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#15231f] truncate">
                        <span className="font-mono text-[#68766e] font-normal mr-2">{o.oppCode}</span>
                        {o.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenCompany(o.companyId)}
                        className="text-[11px] font-medium text-[#53615a] hover:text-[#174c3b] mt-0.5 cursor-pointer"
                      >
                        {comp?.name} · {o.serviceCategory}
                      </button>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-[#15231f] tabular-nums">{formatCurrency(o.estimatedValue)}</p>
                      <StatusText label={o.stage} tone={statusToneForStage(o.stage)} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="border border-[#dce5dc] rounded-[9px] bg-white p-5">
            <h2 className="font-display text-[13.5px] font-bold text-[#15231f] mb-4">My Open Tasks</h2>
            {myTasks.length === 0 ? (
              <p className="text-xs text-[#68766e] py-3">All assigned tasks are completed.</p>
            ) : (
              <div className="divide-y divide-[#dfe6e1]">
                {myTasks.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#15231f]">{t.title}</p>
                      <p className="text-[11px] text-[#68766e] mt-0.5 tabular-nums">Due {t.dueDate}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateTask(t.id, { status: 'Completed' })}
                      className="text-[11px] font-bold text-[#174c3b] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Mark Done
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-[#dce5dc] rounded-[9px] bg-white p-5">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-3.5 h-3.5 text-[#174c3b]" />
              <h2 className="font-display text-[13.5px] font-bold text-[#15231f]">Scheduled Meetings</h2>
            </div>
            {myMeetings.length === 0 ? (
              <p className="text-xs text-[#68766e]">No scheduled meetings owned by you.</p>
            ) : (
              <div className="space-y-2.5">
                {myMeetings.map((m) => (
                  <div key={m.id} className="border-t border-[#dfe6e1] pt-2.5 first:border-t-0 first:pt-0">
                    <p className="text-xs font-semibold text-[#15231f]">{m.title}</p>
                    <p className="text-[11px] text-[#68766e] mt-0.5 tabular-nums">{formatShortDate(m.scheduledAt)} · {m.format}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ActivityFeedView() {
  const { state } = useCrm();
  const [filterType, setFilterType] = useState('All');

  const types = ['All', 'Company', 'Opportunity', 'Proposal', 'ResearchReport', 'Outreach', 'Task', 'Contract', 'Handover'];
  const filtered = state.auditLogs.filter((l) => filterType === 'All' || l.entityType === filterType);

  return (
    <div>
      <PageHeader
        title="Activity Feed"
        description="Chronological stream of business development events, approvals, proposals, and status changes across RanFurly Systems."
      />

      <div className="flex items-center gap-1.5 flex-wrap mb-5">
        {types.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[7px] border transition-colors cursor-pointer ${
              filterType === t
                ? 'border-[#dbe8d6] bg-[#edf4e8] text-[#174c3b]'
                : 'border-[#dce5dc] bg-white text-[#53615a] hover:text-[#15231f] hover:bg-[#f3f5f1]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="border border-[#dce5dc] rounded-[9px] bg-white divide-y divide-[#dfe6e1]">
        {filtered.map((item) => (
          <div key={item.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-[#f5f7f5] transition-colors">
            <div className="min-w-0">
              <p className="text-xs text-[#15231f]">
                <span className="font-bold text-[#174c3b]">{item.action}</span>
                <span className="text-[#88a98e] mx-2">·</span>
                <span className="font-semibold">{item.entityName}</span>
                <span className="text-[#68766e] ml-2 font-mono text-[11px]">{item.entityType}</span>
              </p>
              <p className="text-xs text-[#53615a] mt-0.5">{item.details}</p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-xs font-semibold text-[#344b39]">{item.actorName}</p>
              <p className="text-[11px] text-[#68766e] tabular-nums">{formatShortDate(item.createdAt)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
