import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsv,
  calculateQualificationScore,
  calculateWeightedValue,
  computeExecutiveKpis,
  computeExecutiveTimeline,
  computeManagementAlerts,
  computePeriodComparisons,
  computePipelineBreakdown,
  findDuplicateCompanies,
  formatShortDate,
  getReportingPeriodLabel,
  getTimeGreeting,
  normalizeCompanyName,
  normalizeDomain,
  parseCsvLine,
} from './crm-logic';
import { createSeedState } from '../data/seed';

test('normalizeDomain strips protocol, www, and path', () => {
  assert.equal(normalizeDomain('https://www.MeridianLogix.com/about?ref=1'), 'meridianlogix.com');
  assert.equal(normalizeDomain('http://apexhealth.io'), 'apexhealth.io');
});

test('normalizeCompanyName removes corporate suffixes cleanly', () => {
  assert.equal(normalizeCompanyName('Meridian Logistics, Inc.'), 'meridian logistics');
  assert.equal(normalizeCompanyName('Apex Health Technologies LLC'), 'apex health');
});

test('findDuplicateCompanies detects exact domain and similar name matches', () => {
  const seed = createSeedState();
  const domainDup = findDuplicateCompanies(seed.companies, 'Different Name', 'https://www.meridianlogistics.com/contact');
  assert.equal(domainDup.length, 1);
  assert.equal(domainDup[0].reason, 'Exact domain match');

  const nameDup = findDuplicateCompanies(seed.companies, 'Meridian Logistics Corp', 'https://otherdomain.test');
  assert.equal(nameDup.length, 1);
  assert.equal(nameDup[0].reason, 'Similar company name');
});

test('calculateWeightedValue clamps invalid bounds accurately', () => {
  assert.equal(calculateWeightedValue(100000, 65), 65000);
  assert.equal(calculateWeightedValue(100000, 140), 100000);
  assert.equal(calculateWeightedValue(-5000, 50), 0);
});

test('calculateQualificationScore computes weighted recommendation tiers', () => {
  const go = calculateQualificationScore({
    businessNeed: 5,
    strategicFit: 5,
    technicalFeasibility: 4,
    commercialViability: 4,
    stakeholderAccess: 4,
    timing: 4,
    deliveryCapability: 5,
  });
  assert.equal(go.recommendation, 'Go');
  assert.ok(go.score >= 76);

  const noGo = calculateQualificationScore({
    businessNeed: 1,
    strategicFit: 2,
    technicalFeasibility: 2,
    commercialViability: 1,
    stakeholderAccess: 1,
    timing: 2,
    deliveryCapability: 2,
  });
  assert.equal(noGo.recommendation, 'No-Go');
});

test('computeExecutiveKpis derives exact metrics from real records', () => {
  const seed = createSeedState();
  const kpis = computeExecutiveKpis(seed, 'all');
  const activeOpps = seed.opportunities.filter(
    (o) => !o.archived && !['Won', 'Lost', 'Nurture'].includes(o.stage)
  );
  const expectedPipeline = activeOpps.reduce((s, o) => s + o.estimatedValue, 0);
  const expectedWeighted = activeOpps.reduce((s, o) => s + o.weightedValue, 0);
  assert.equal(kpis.totalPipelineValue, expectedPipeline);
  assert.equal(kpis.weightedPipelineValue, expectedWeighted);
  assert.equal(kpis.activeOpportunities, activeOpps.length);
  assert.ok(kpis.winRate >= 0 && kpis.winRate <= 100);
});

test('computeManagementAlerts flags overdue tasks and stalled deals', () => {
  const seed = createSeedState();
  const alerts = computeManagementAlerts(seed, new Date('2026-12-21T12:00:00Z'));
  assert.ok(alerts.length >= 2);
  assert.ok(alerts.some((a) => a.category === 'Overdue Task' || a.category === 'Overdue Follow-up'));
});

test('CSV build and parse preserve quoted commas safely', () => {
  const csv = buildCsv(['Company', 'Notes'], [['Acme, Inc.', 'Said "hello", ready']]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  const parsed = parseCsvLine(lines[1]);
  assert.deepEqual(parsed, ['Acme, Inc.', 'Said "hello", ready']);
});

test('getTimeGreeting and getReportingPeriodLabel produce honest copy', () => {
  assert.equal(getTimeGreeting(new Date('2026-12-21T09:00:00')), 'Good morning');
  assert.equal(getTimeGreeting(new Date('2026-12-21T14:00:00')), 'Good afternoon');
  assert.equal(getTimeGreeting(new Date('2026-12-21T20:00:00')), 'Good evening');
  assert.ok(getReportingPeriodLabel('all', new Date('2026-12-21T12:00:00Z')).startsWith('All recorded activity'));
  assert.ok(getReportingPeriodLabel('30d', new Date('2026-12-21T12:00:00Z')).startsWith('Last 30 days'));
});

test('computePeriodComparisons returns null percentChange when preset is all or prior window empty', () => {
  const seed = createSeedState();
  const allComp = computePeriodComparisons(seed, 'all', new Date('2026-12-21T12:00:00Z'));
  assert.equal(allComp.activePipeline.percentChange, null);
  assert.equal(allComp.closedRevenue.direction, 'none');

  const todayComp = computePeriodComparisons(seed, 'today', new Date('2026-12-21T12:00:00Z'));
  assert.equal(todayComp.prospects.percentChange, null);
});

test('computePipelineBreakdown separates active stages from closed outcomes accurately', () => {
  const seed = createSeedState();
  const breakdown = computePipelineBreakdown(seed);
  const sumActive = breakdown.activeStages.reduce((s, r) => s + r.value, 0);
  assert.equal(sumActive, breakdown.totalActiveValue);
  assert.ok(!breakdown.activeStages.some((r) => r.stage === 'Won' || r.stage === 'Lost' || r.stage === 'Nurture'));
  assert.ok(breakdown.closed.won.count >= 1);
});

test('computeExecutiveTimeline merges and sorts events newest-first', () => {
  const seed = createSeedState();
  const timeline = computeExecutiveTimeline(seed, 5);
  assert.ok(timeline.length > 0 && timeline.length <= 5);
  for (let i = 1; i < timeline.length; i++) {
    assert.ok(new Date(timeline[i - 1].timestamp).getTime() >= new Date(timeline[i].timestamp).getTime());
  }
});

test('formatShortDate safely handles Firestore Timestamp-like objects without throwing', () => {
  assert.equal(formatShortDate(undefined), '—');
  assert.equal(formatShortDate(null), '—');
  assert.equal(formatShortDate(''), '—');
  assert.equal(formatShortDate('2026-12-21T12:00:00.000Z'), 'Dec 21, 2026');
  assert.equal(formatShortDate('not-a-date-extra'), 'not-a-date');
  assert.equal(formatShortDate({ toDate: () => new Date('2026-12-21T12:00:00.000Z') }), 'Dec 21, 2026');
  assert.equal(formatShortDate({ seconds: Math.floor(Date.parse('2026-12-21T12:00:00.000Z') / 1000), nanoseconds: 0 }), 'Dec 21, 2026');
  assert.equal(formatShortDate({ unexpected: true }), '—');
});
