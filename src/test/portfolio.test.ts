import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS, SEEDED_DEMO_RUNS } from '../domain/constants';
import {
  duplicatePlan,
  EMPTY_PORTFOLIO_FILTER,
  filterPlans,
  filterRuns,
  recentActivity,
  summarizePortfolio,
} from '../domain/portfolio';
import { MissionPlanSchema } from '../domain/validation';
import { parseRoute, ROUTES } from '../state/routing';
import type { MissionRunRecord } from '../domain/types';

const base = SEEDED_DEMO_RUNS[0]!;
const make = (patch: Partial<MissionRunRecord>): MissionRunRecord => ({ ...base, isDemoSeed: undefined, ...patch });
const runs = [
  make({ id: 'a', status: 'complete', startedAtIso: '2026-12-10T12:00:00.000Z' }),
  make({ id: 'b', status: 'aborted', scenario: 'comms_shadow', warningCount: 1, startedAtIso: '2026-12-20T12:00:00.000Z' }),
  make({ id: 'c', status: 'in_progress', planId: 'plan-crater-rim', planName: 'Crater Rim Survey A1' }),
];
const F = EMPTY_PORTFOLIO_FILTER;

describe('Mission portfolio', () => {
  it('counts saved runs and ignores bundled samples', () => {
    const s = summarizePortfolio(DEFAULT_PLANS, [...runs, ...SEEDED_DEMO_RUNS]);
    expect(s).toMatchObject({ plans: 2, runs: 3, completed: 1, aborted: 1, snapshots: 1, runsWithFaults: 1 });
    expect(s.byScenario).toEqual([
      { scenario: 'nominal_traverse', count: 2 },
      { scenario: 'comms_shadow', count: 1 },
    ]);
    expect(summarizePortfolio(DEFAULT_PLANS, SEEDED_DEMO_RUNS).runs).toBe(0);
  });

  it('filters runs by name, scenario, status, and inclusive dates', () => {
    const ids = (patch: Partial<typeof F>) => filterRuns(runs, { ...F, ...patch }).map((r) => r.id);
    expect(ids({ query: ' crater ' })).toEqual(['c']);
    expect(ids({ scenario: 'comms_shadow' })).toEqual(['b']);
    expect(ids({ status: 'complete' })).toEqual(['a']);
    expect(ids({ fromDate: '2026-12-20', toDate: '2026-12-20' })).toEqual(['b']);
  });

  it('matches plans through their runs when filtering by scenario', () => {
    expect(filterPlans(DEFAULT_PLANS, runs, F)).toHaveLength(2);
    expect(filterPlans(DEFAULT_PLANS, runs, { ...F, scenario: 'comms_shadow' }).map((p) => p.id)).toEqual([
      'plan-solar-loop',
    ]);
  });

  it('sorts activity newest first and leaves samples out', () => {
    const items = recentActivity(DEFAULT_PLANS, [...runs, ...SEEDED_DEMO_RUNS], 10);
    expect(items).toHaveLength(5);
    expect(items.map((i) => i.atIso)).toEqual(items.map((i) => i.atIso).sort().reverse());
  });

  it('duplicates a plan as an independent, valid copy', () => {
    const source = { ...DEFAULT_PLANS[0]!, name: 'N'.repeat(64) };
    const copy = duplicatePlan(source, 'new-id', '2026-12-30T00:00:00.000Z');
    expect(MissionPlanSchema.safeParse(copy).success).toBe(true);
    expect(copy.name.endsWith('(copy)')).toBe(true);
    copy.waypoints[0]!.x = 99;
    expect(source.waypoints[0]!.x).not.toBe(99);
  });
});

describe('Routing', () => {
  it('parses every known route and rejects unknown ones', () => {
    for (const r of ROUTES) expect(parseRoute(`#/${r.id}`)).toBe(r.id);
    expect(parseRoute('')).toBe('overview');
    expect(parseRoute('#/nope')).toBeNull();
  });
});
