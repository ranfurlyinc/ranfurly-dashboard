import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCrm } from '../../store/crm-context';
import {
  PIPELINE_STAGES,
  computeExecutiveKpis,
  computeTeamMetrics,
  formatCompactCurrency,
  formatCurrency,
} from '../../lib/crm-logic';
import { PageHeader } from '../ui/Primitives';

export function AnalyticsView({
  mode,
}: {
  mode: 'bd' | 'pipeline' | 'proposals' | 'team' | 'revenue' | 'conversion';
}) {
  const { state } = useCrm();
  const kpis = useMemo(() => computeExecutiveKpis(state, 'all'), [state]);
  const team = useMemo(() => computeTeamMetrics(state), [state]);

  const byService = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of state.opportunities.filter((x) => !x.archived && x.stage !== 'Lost')) {
      map.set(o.serviceCategory, (map.get(o.serviceCategory) || 0) + o.estimatedValue);
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label: label.split('&')[0].trim(), value }));
  }, [state.opportunities]);

  const byStage = useMemo(() => {
    return PIPELINE_STAGES.map((s) => {
      const opps = state.opportunities.filter((o) => !o.archived && o.stage === s);
      return { label: s.slice(0, 14), count: opps.length, value: opps.reduce((acc, o) => acc + o.estimatedValue, 0) };
    });
  }, [state.opportunities]);

  const lossReasons = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of state.opportunities.filter((x) => !x.archived && x.stage === 'Lost')) {
      const r = o.lossReason || 'Unspecified';
      map.set(r, (map.get(r) || 0) + 1);
    }
    return Array.from(map.entries()).map(([reason, count]) => ({ reason, count }));
  }, [state.opportunities]);

  const proposalStats = useMemo(() => {
    const map = new Map<string, { count: number; value: number }>();
    for (const p of state.proposals.filter((x) => !x.archived)) {
      const cur = map.get(p.status) || { count: 0, value: 0 };
      map.set(p.status, { count: cur.count + 1, value: cur.value + p.amount });
    }
    return Array.from(map.entries()).map(([status, v]) => ({ status, ...v }));
  }, [state.proposals]);

  const researchRate = state.companies.length
    ? Math.round((state.companies.filter((c) => !c.archived && (c.researchStatus === 'Completed' || c.researchStatus === 'Approved')).length / state.companies.filter((c) => !c.archived).length) * 100)
    : 0;

  const titles = {
    bd: ['Analytics / Business Development', 'Business Development Analytics', 'Live conversion velocity, research completion rate, win rate, and loss analysis.'],
    pipeline: ['Analytics / Sales Pipeline', 'Sales Pipeline Analytics', 'Stage-by-stage distribution and weighted value across RanFurly’s 14 stages.'],
    proposals: ['Analytics / Proposal Performance', 'Proposal Performance', 'Volume and value across proposal statuses and revision cycles.'],
    team: ['Analytics / Team Performance', 'Team Performance', 'Individual contribution across research, outreach, discovery, proposals, and revenue.'],
    revenue: ['Analytics / Revenue', 'Revenue Analytics', 'Closed won revenue, forecast pipeline, and breakdown by service pillar.'],
    conversion: ['Analytics / Conversion', 'Conversion Analytics', 'Funnel progression efficiency from research through won commercial agreements.'],
  }[mode];

  return (
    <div>
      <PageHeader breadcrumb={titles[0]} title={titles[1]} description={titles[2]} />

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#e0e0e0] rounded-[9px] bg-white divide-x divide-[#e0e0e0] mb-6 overflow-hidden">
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#505050]">Research Completion</p><p className="font-display text-2xl font-bold text-[#212121] mt-1.5 tabular-nums">{researchRate}%</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#505050]">Win Rate</p><p className="font-display text-2xl font-bold mt-1.5 tabular-nums text-[#b7472a]">{kpis.winRate}%</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#505050]">Weighted Pipeline</p><p className="font-display text-2xl font-bold text-[#212121] mt-1.5 tabular-nums">{formatCompactCurrency(kpis.weightedPipelineValue)}</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#505050]">Closed Revenue</p><p className="font-display text-2xl font-bold text-[#212121] mt-1.5 tabular-nums">{formatCompactCurrency(kpis.closedRevenue)}</p></div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 mb-6">
        <div className="lg:col-span-7 border border-[#e0e0e0] rounded-[10px] bg-white p-5">
          <h2 className="font-display text-[13.5px] font-bold text-[#212121] mb-4">
            {mode === 'revenue' ? 'Value by Service Pillar' : 'Pipeline Value by Stage'}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mode === 'revenue' ? byService : byStage} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eae7e2" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#505050', fontSize: 10 }} axisLine={{ stroke: '#e0e0e0' }} tickLine={false} angle={-25} textAnchor="end" interval={0} />
                <YAxis tick={{ fill: '#6e6c69', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} />
                <Tooltip cursor={{ fill: 'rgba(33,33,33,0.05)' }} contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e0e0e0', borderRadius: 7, fontSize: 12, color: '#212121', boxShadow: '0 10px 24px rgba(23,22,21,0.09)' }} labelStyle={{ fontWeight: 700, color: '#212121', marginBottom: 4 }} formatter={(v: unknown) => [formatCurrency(Number(v || 0)), 'Value']} />
                <Bar dataKey="value" fill="#b7472a" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 border border-[#e0e0e0] rounded-[10px] bg-white p-5">
          <h2 className="font-display text-[13.5px] font-bold text-[#212121] mb-4">
            {mode === 'proposals' ? 'Proposal Status Breakdown' : 'Lost Opportunity Analysis'}
          </h2>
          {mode === 'proposals' ? (
            <div className="divide-y divide-[#e0e0e0] text-xs">
              {proposalStats.map((ps) => (
                <div key={ps.status} className="py-2.5 flex justify-between">
                  <span className="font-medium text-[#212121]">{ps.status}</span>
                  <span className="font-semibold text-[#505050] tabular-nums">{ps.count} · {formatCurrency(ps.value)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#e0e0e0] text-xs">
              {lossReasons.length === 0 ? (
                <p className="text-[#505050] py-4">No lost opportunities recorded.</p>
              ) : (
                lossReasons.map((lr) => (
                  <div key={lr.reason} className="py-2.5 flex justify-between">
                    <span className="font-medium text-[#212121]">{lr.reason}</span>
                    <span className="font-bold text-[#9a2f2a] tabular-nums">{lr.count} deals</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border border-[#e0e0e0] rounded-[10px] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e0e0e0]">
          <h2 className="font-display text-[13.5px] font-bold text-[#212121]">Team Contribution Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#eeece9] text-[#505050] border-b border-[#e0e0e0]">
              <tr>
                <th className="text-left text-[11px] font-bold uppercase tracking-[0.06em] px-5 py-2.5">Member</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-4 py-2.5">Prospects</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-4 py-2.5">Research</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-4 py-2.5">Outreach</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-4 py-2.5">Meetings</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-4 py-2.5">Proposals</th>
                <th className="text-right text-[11px] font-bold uppercase tracking-[0.06em] px-5 py-2.5">Revenue Won</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e0e0]">
              {team.map((t) => (
                <tr key={t.member.id} className="hover:bg-[#f7f5f2]">
                  <td className="px-5 py-2.5 font-semibold text-[#212121]">{t.member.fullName}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#505050] font-medium">{t.assignedProspects}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#505050] font-medium">{t.researchCompleted}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#505050] font-medium">{t.outreachCount}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#505050] font-medium">{t.meetingsCount}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#505050] font-medium">{t.proposalsPrepared}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums font-bold text-[#b7472a]">{formatCurrency(t.revenueGenerated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
