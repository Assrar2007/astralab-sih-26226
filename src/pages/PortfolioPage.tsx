import React, { useState } from 'react';
import { Copy, Download, Plus } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { Button, EmptyState, Field, Panel, Stat } from '../components/ui';
import { downloadJson, INPUT_CLASS } from '../components/controls';
import { SCENARIO_META } from '../domain/constants';
import {
  EMPTY_PORTFOLIO_FILTER,
  filterPlans,
  filterRuns,
  recentActivity,
  summarizePortfolio,
  teamRuns,
  type PortfolioFilter,
} from '../domain/portfolio';
import { formatDistance, formatDuration, formatIsoShort } from '../domain/units';
import { serializeMissionReportExport, validateMissionPlan } from '../domain/validation';
import type { NavRoute } from '../domain/types';

export const PortfolioPage: React.FC = () => {
  const {
    workspace,
    activePlan,
    selectPlan,
    createPlan,
    duplicatePlan,
    setRoute,
    openTimeline,
    setSelectedRunId,
  } = useMission();
  const units = workspace.settings.unitSystem;
  const [filter, setFilter] = useState<PortfolioFilter>(EMPTY_PORTFOLIO_FILTER);
  const [showSamples, setShowSamples] = useState(false);
  const [message, setMessage] = useState('');

  const summary = summarizePortfolio(workspace.plans, workspace.runs);
  const listed = showSamples ? workspace.runs : teamRuns(workspace.runs);
  const runs = filterRuns(listed, filter);
  const plans = filterPlans(workspace.plans, listed, filter);
  const activity = recentActivity(workspace.plans, workspace.runs);
  const sampleCount = workspace.runs.length - summary.runs;
  const maxScenario = Math.max(1, ...summary.byScenario.map((s) => s.count));
  const filtered = JSON.stringify(filter) !== JSON.stringify(EMPTY_PORTFOLIO_FILTER);

  const openPlan = (id: string, route: NavRoute) => {
    selectPlan(id);
    setRoute(route);
  };
  const openReport = (id: string) => {
    setSelectedRunId(id);
    setRoute('reports');
  };

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm text-slate-300">
          Plans and simulated runs saved in this browser. All runs are software simulations.
        </p>
        <Button
          variant="primary"
          onClick={() => {
            createPlan(`Mission ${workspace.plans.length + 1}`);
            setRoute('planner');
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          New plan
        </Button>
      </section>

      <section aria-label="Portfolio totals" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Saved plans" value={summary.plans} />
        <Stat label="Completed runs" value={summary.completed} />
        <Stat label="Aborted runs" value={summary.aborted} />
        <Stat label="Snapshots" value={summary.snapshots} note="Saved mid-run" />
        <Stat label="Runs with alerts" value={summary.runsWithFaults} note={`Of ${summary.runs} runs`} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Runs by scenario">
          {summary.byScenario.length === 0 ? (
            <EmptyState
              title="No runs saved yet"
              action={<Button onClick={() => setRoute('simulation')}>Open Simulation</Button>}
            >
              A run is saved when it completes or is aborted.
            </EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {summary.byScenario.map((s) => (
                <li key={s.scenario} className="grid grid-cols-[11rem_1fr_2rem] items-center gap-3 text-xs">
                  <span className="text-slate-200">{SCENARIO_META[s.scenario].label}</span>
                  <span className="h-2.5">
                    <span
                      className="block h-full rounded-r bg-[#3987e5]"
                      style={{ width: `${(s.count / maxScenario) * 100}%` }}
                    />
                  </span>
                  <span className="metric-value text-right text-slate-100">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent activity">
          <ul className="space-y-1">
            {activity.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => (a.kind === 'plan' ? openPlan(a.targetId, 'planner') : openTimeline(a.targetId))}
                  className="flex w-full flex-wrap justify-between gap-x-3 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-800/60"
                >
                  <span className="text-slate-100">
                    {a.detail}: {a.title}
                  </span>
                  <span className="text-slate-400">{formatIsoShort(a.atIso)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <section aria-label="Filters" className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end">
        <Field label="Mission name" className="col-span-2 lg:col-span-1">
          <input
            type="search"
            className={INPUT_CLASS}
            value={filter.query}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          />
        </Field>
        <Field label="Scenario">
          <select
            className={INPUT_CLASS}
            value={filter.scenario}
            onChange={(e) => setFilter({ ...filter, scenario: e.target.value as PortfolioFilter['scenario'] })}
          >
            <option value="all">All scenarios</option>
            {Object.entries(SCENARIO_META).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Run status">
          <select
            className={INPUT_CLASS}
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value as PortfolioFilter['status'] })}
          >
            <option value="all">All statuses</option>
            <option value="complete">Completed</option>
            <option value="aborted">Aborted</option>
            <option value="in_progress">Snapshot</option>
          </select>
        </Field>
        <Field label="From date">
          <input
            type="date"
            className={`${INPUT_CLASS} scheme-dark`}
            value={filter.fromDate}
            onChange={(e) => setFilter({ ...filter, fromDate: e.target.value })}
          />
        </Field>
        <Field label="To date">
          <input
            type="date"
            className={`${INPUT_CLASS} scheme-dark`}
            value={filter.toDate}
            onChange={(e) => setFilter({ ...filter, toDate: e.target.value })}
          />
        </Field>
        <Button disabled={!filtered} onClick={() => setFilter(EMPTY_PORTFOLIO_FILTER)}>
          Clear filters
        </Button>
      </section>

      <Panel
        title={`Plans (${plans.length})`}
        description={
          filter.scenario !== 'all' || filter.status !== 'all'
            ? 'Showing plans that have a run matching the scenario and status filters.'
            : undefined
        }
      >
        <p role="status" className="sr-only">
          {message}
        </p>
        {plans.length === 0 ? (
          <EmptyState title="No plans match these filters">Clear a filter to see more.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-800">
            {plans.map((p) => {
              const v = validateMissionPlan(p);
              const warnings = v.issues.length;
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p.name}</span>
                      {p.id === activePlan.id && <StatusBadge status="info" compact label="Selected" />}
                      <StatusBadge
                        status={!v.valid ? 'fault' : warnings > 0 ? 'warning' : 'nominal'}
                        compact
                        label={!v.valid ? 'Needs fixes' : warnings > 0 ? 'Ready with warnings' : 'Ready'}
                      />
                    </div>
                    <div className="mt-1 text-slate-400">
                      {p.waypoints.length} waypoints, {formatDistance(v.estimate.totalDistanceM, units)},{' '}
                      {p.payloadIds.length} payload{p.payloadIds.length === 1 ? '' : 's'}. Updated{' '}
                      {formatIsoShort(p.updatedAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button aria-label={`Open ${p.name} in the planner`} onClick={() => openPlan(p.id, 'planner')}>
                      Open plan
                    </Button>
                    <Button aria-label={`Analyze ${p.name}`} onClick={() => openPlan(p.id, 'analysis')}>
                      Analyze
                    </Button>
                    <Button
                      aria-label={`Duplicate ${p.name}`}
                      onClick={() => {
                        const copy = duplicatePlan(p.id);
                        if (copy) setMessage(`Created ${copy.name}.`);
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title={`Runs (${runs.length})`}
        actions={
          sampleCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                className="h-4 w-4 accent-cyan-400"
                checked={showSamples}
                onChange={(e) => setShowSamples(e.target.checked)}
              />
              Show {sampleCount} bundled sample{sampleCount === 1 ? '' : 's'}
            </label>
          )
        }
        description="Bundled samples were written by hand for the demo, so they never count toward the totals above."
      >
        {runs.length === 0 ? (
          listed.length === 0 ? (
            <EmptyState
              title="No runs saved yet"
              action={<Button onClick={() => setRoute('simulation')}>Open Simulation</Button>}
            >
              Run a plan and it will appear here.
            </EmptyState>
          ) : (
            <EmptyState title="No runs match these filters">Clear a filter to see more.</EmptyState>
          )
        ) : (
          <ul className="divide-y divide-slate-800">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{r.planName}</span>
                    <StatusBadge
                      status={r.status === 'in_progress' ? 'paused' : r.status}
                      compact
                      label={r.status === 'in_progress' ? 'Snapshot' : undefined}
                    />
                    {r.isDemoSeed && <StatusBadge status="offline" compact label="Bundled sample" />}
                    {r.origin === 'bench' && <StatusBadge status="info" compact label="From bench" />}
                  </div>
                  <div className="mt-1 text-slate-400">
                    {SCENARIO_META[r.scenario].label}, {formatDuration(r.elapsedSec)},{' '}
                    {r.finalBatteryPct.toFixed(1)}% battery left, {r.warningCount + r.faultCount} alerts.{' '}
                    {formatIsoShort(r.startedAtIso)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button aria-label={`Inspect run of ${r.planName}`} onClick={() => openTimeline(r.id)}>
                    Inspect
                  </Button>
                  <Button aria-label={`Open report for ${r.planName}`} onClick={() => openReport(r.id)}>
                    Report
                  </Button>
                  <Button
                    aria-label={`Export report for ${r.planName}`}
                    onClick={() => downloadJson(`astralab-report-${r.id}.json`, serializeMissionReportExport(r))}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};
