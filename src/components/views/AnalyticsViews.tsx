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

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#dce5dc] rounded-[9px] bg-white divide-x divide-[#dfe6e1] mb-6 overflow-hidden">
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#526158]">Research Completion</p><p className="font-display text-2xl font-bold text-[#15231f] mt-1.5 tabular-nums">{researchRate}%</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#526158]">Win Rate</p><p className="font-display text-2xl font-bold mt-1.5 tabular-nums text-[#174c3b]">{kpis.winRate}%</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#526158]">Weighted Pipeline</p><p className="font-display text-2xl font-bold text-[#15231f] mt-1.5 tabular-nums">{formatCompactCurrency(kpis.weightedPipelineValue)}</p></div>
        <div className="p-5"><p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#526158]">Closed Revenue</p><p className="font-display text-2xl font-bold text-[#15231f] mt-1.5 tabular-nums">{formatCompactCurrency(kpis.closedRevenue)}</p></div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 mb-6">
        <div className="lg:col-span-7 border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white p-5">
          <h2 className="font-display text-[13.5px] font-bold text-[#15231f] mb-4">
            {mode === 'revenue' ? 'Value by Service Pillar' : 'Pipeline Value by Stage'}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mode === 'revenue' ? byService : byStage} margin={{ top: 8, right: 8, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6ece7" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#53615a', fontSize: 10 }} axisLine={{ stroke: '#dfe6e1' }} tickLine={false} angle={-25} textAnchor="end" interval={0} />
                <YAxis tick={{ fill: '#68766e', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} />
                <Tooltip cursor={{ fill: 'rgba(23,76,59,0.05)' }} contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #dce5dc', borderRadius: 7, fontSize: 12, color: '#15231f', boxShadow: '0 10px 24px #1d372712' }} labelStyle={{ fontWeight: 700, color: '#15231f', marginBottom: 4 }} formatter={(v: unknown) => [formatCurrency(Number(v || 0)), 'Value']} />
                <Bar dataKey="value" fill="#174c3b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white p-5">
          <h2 className="font-display text-[13.5px] font-bold text-[#15231f] mb-4">
            {mode === 'proposals' ? 'Proposal Status Breakdown' : 'Lost Opportunity Analysis'}
          </h2>
          {mode === 'proposals' ? (
            <div className="divide-y divide-[#dfe6e1] text-xs">
              {proposalStats.map((ps) => (
                <div key={ps.status} className="py-2.5 flex justify-between">
                  <span className="font-medium text-[#15231f]">{ps.status}</span>
                  <span className="font-semibold text-[#53615a] tabular-nums">{ps.count} · {formatCurrency(ps.value)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#dfe6e1] text-xs">
              {lossReasons.length === 0 ? (
                <p className="text-[#53615a] py-4">No lost opportunities recorded.</p>
              ) : (
                lossReasons.map((lr) => (
                  <div key={lr.reason} className="py-2.5 flex justify-between">
                    <span className="font-medium text-[#15231f]">{lr.reason}</span>
                    <span className="font-bold text-[#9a3c35] tabular-nums">{lr.count} deals</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border border-[#dce5dc] border-t-2 border-t-[#c9d8c7] rounded-[9px] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#dfe6e1]">
          <h2 className="font-display text-[13.5px] font-bold text-[#15231f]">Team Contribution Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#f3f5f1] text-[#526158] border-b border-[#dfe6e1]">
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
            <tbody className="divide-y divide-[#dfe6e1]">
              {team.map((t) => (
                <tr key={t.member.id} className="hover:bg-[#f5f7f5]">
                  <td className="px-5 py-2.5 font-semibold text-[#15231f]">{t.member.fullName}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{t.assignedProspects}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{t.researchCompleted}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{t.outreachCount}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{t.meetingsCount}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#53615a] font-medium">{t.proposalsPrepared}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums font-bold text-[#174c3b]">{formatCurrency(t.revenueGenerated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
