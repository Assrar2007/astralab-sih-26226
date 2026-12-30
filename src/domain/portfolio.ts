import type { MissionPlan, MissionRunRecord, ScenarioPreset } from './types';

export type RunStatusFilter = MissionRunRecord['status'] | 'all';

export interface PortfolioFilter {
  query: string;
  scenario: ScenarioPreset | 'all';
  status: RunStatusFilter;
  /** Local calendar dates, YYYY-MM-DD, inclusive */
  fromDate: string;
  toDate: string;
}

export const EMPTY_PORTFOLIO_FILTER: PortfolioFilter = {
  query: '',
  scenario: 'all',
  status: 'all',
  fromDate: '',
  toDate: '',
};

export interface PortfolioSummary {
  plans: number;
  runs: number;
  completed: number;
  aborted: number;
  snapshots: number;
  runsWithFaults: number;
  byScenario: Array<{ scenario: ScenarioPreset; count: number }>;
}

/** Bundled sample records were hand-written for the demo, so they never count as the team's runs. */
export function teamRuns(runs: MissionRunRecord[]): MissionRunRecord[] {
  return runs.filter((r) => !r.isDemoSeed);
}

export function summarizePortfolio(
  plans: MissionPlan[],
  allRuns: MissionRunRecord[],
): PortfolioSummary {
  const runs = teamRuns(allRuns);
  const counts = new Map<ScenarioPreset, number>();
  for (const run of runs) counts.set(run.scenario, (counts.get(run.scenario) ?? 0) + 1);
  const withStatus = (status: MissionRunRecord['status']) =>
    runs.filter((r) => r.status === status).length;
  return {
    plans: plans.length,
    runs: runs.length,
    completed: withStatus('complete'),
    aborted: withStatus('aborted'),
    snapshots: withStatus('in_progress'),
    runsWithFaults: runs.filter((r) => r.warningCount + r.faultCount > 0).length,
    byScenario: [...counts]
      .map(([scenario, count]) => ({ scenario, count }))
      .sort((a, b) => b.count - a.count || a.scenario.localeCompare(b.scenario)),
  };
}

function localDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function inDateRange(iso: string, filter: PortfolioFilter): boolean {
  const date = localDate(iso);
  return (!filter.fromDate || date >= filter.fromDate) && (!filter.toDate || date <= filter.toDate);
}

const nameMatches = (name: string, query: string) =>
  name.toLowerCase().includes(query.trim().toLowerCase());

export function filterRuns(runs: MissionRunRecord[], filter: PortfolioFilter): MissionRunRecord[] {
  return runs.filter(
    (r) =>
      nameMatches(r.planName, filter.query) &&
      (filter.scenario === 'all' || r.scenario === filter.scenario) &&
      (filter.status === 'all' || r.status === filter.status) &&
      inDateRange(r.startedAtIso, filter),
  );
}

/** Scenario and status belong to runs, so with either set a plan needs a matching run. */
export function filterPlans(
  plans: MissionPlan[],
  runs: MissionRunRecord[],
  filter: PortfolioFilter,
): MissionPlan[] {
  const needsRun = filter.scenario !== 'all' || filter.status !== 'all';
  return plans.filter((p) => {
    if (!nameMatches(p.name, filter.query) || !inDateRange(p.updatedAt, filter)) return false;
    return (
      !needsRun ||
      runs.some(
        (r) =>
          r.planId === p.id &&
          (filter.scenario === 'all' || r.scenario === filter.scenario) &&
          (filter.status === 'all' || r.status === filter.status),
      )
    );
  });
}

export interface ActivityItem {
  id: string;
  atIso: string;
  kind: 'plan' | 'run';
  targetId: string;
  title: string;
  detail: string;
}

const RUN_VERB: Record<MissionRunRecord['status'], string> = {
  complete: 'Run completed',
  aborted: 'Run aborted',
  in_progress: 'Snapshot saved',
};

export function recentActivity(
  plans: MissionPlan[],
  runs: MissionRunRecord[],
  limit = 6,
): ActivityItem[] {
  const items: ActivityItem[] = [
    ...plans.map((p) => ({
      id: `plan-${p.id}`,
      atIso: p.updatedAt,
      kind: 'plan' as const,
      targetId: p.id,
      title: p.name,
      detail: p.createdAt === p.updatedAt ? 'Plan created' : 'Plan updated',
    })),
    ...teamRuns(runs).map((r) => ({
      id: `run-${r.id}`,
      atIso: r.endedAtIso,
      kind: 'run' as const,
      targetId: r.id,
      title: r.planName,
      detail: r.origin === 'bench' ? 'Bench run saved' : RUN_VERB[r.status],
    })),
  ];
  return items.sort((a, b) => b.atIso.localeCompare(a.atIso)).slice(0, limit);
}

export function duplicatePlan(plan: MissionPlan, id: string, nowIso: string): MissionPlan {
  const suffix = ' (copy)';
  return {
    ...structuredClone(plan),
    id,
    name: plan.name.slice(0, 64 - suffix.length) + suffix,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
