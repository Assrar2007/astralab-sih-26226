import React, { useState } from 'react';
import { CheckCircle2, Download, MinusCircle, Play, RotateCcw, Save, Trash2, XCircle } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { Button, EmptyState, Field, Panel, Stat } from '../components/ui';
import { downloadJson, INPUT_CLASS } from '../components/controls';
import { SCENARIO_META } from '../domain/constants';
import { formatIsoShort } from '../domain/units';
import { CHECK_GROUP_LABELS, countChecks, serializeBenchExport } from '../sim/verification';
import type { BenchRun, CheckGroup, CheckStatus, ScenarioPreset, VerificationCheck } from '../domain/types';

const STATUS_VIEW: Record<CheckStatus, { label: string; color: string; icon: React.FC<{ className?: string }> }> = {
  pass: { label: 'Pass', color: 'text-emerald-300', icon: CheckCircle2 },
  fail: { label: 'Fail', color: 'text-rose-300', icon: XCircle },
  skipped: { label: 'Skipped', color: 'text-slate-300', icon: MinusCircle },
};

export const BenchPage: React.FC = () => {
  const {
    workspace,
    activePlan,
    benchResult,
    benchScenario,
    setBenchScenario,
    runBench,
    resetBench,
    saveBenchRun,
    deleteBenchRun,
    saveRunRecord,
  } = useMission();
  const [planId, setPlanId] = useState(activePlan.id);
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);
  const plan = workspace.plans.find((p) => p.id === planId) ?? activePlan;

  const savedOpen = workspace.benchRuns.find((b) => b.id === openSavedId) ?? null;
  const shown: BenchRun | null = savedOpen ?? benchResult?.bench ?? null;
  const isLogged = !!shown && workspace.benchRuns.some((b) => b.id === shown.id);
  const inHistory = !!benchResult && workspace.runs.some((r) => r.id === benchResult.scenarioRun.id);
  const stale = !savedOpen && !!shown && (shown.scenario !== benchScenario || shown.planId !== plan.id);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <StatusBadge status="simulated" label="Software simulation checks" />
        <p className="max-w-2xl text-sm text-slate-300">
          The bench runs the same engine as the live simulator and compares what happened with what the
          documentation says should happen. It does not test a physical rover or qualify anything for flight.
        </p>
      </div>

      <Panel
        title="Set up"
        description="Plan checks use the plan you pick. Fault procedures always use a fixed reference route, so they repeat exactly."
      >
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Scenario preset" className="w-full sm:w-60">
            <select
              className={INPUT_CLASS}
              value={benchScenario}
              onChange={(e) => setBenchScenario(e.target.value as ScenarioPreset)}
            >
              {Object.entries(SCENARIO_META).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mission plan" className="w-full sm:w-60">
            <select className={INPUT_CLASS} value={plan.id} onChange={(e) => setPlanId(e.target.value)}>
              {workspace.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Button
            variant="primary"
            onClick={() => {
              setOpenSavedId(null);
              runBench(plan);
            }}
          >
            {benchResult ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {benchResult ? 'Rerun checks' : 'Run checks'}
          </Button>
          <Button
            disabled={!shown}
            onClick={() => {
              setOpenSavedId(null);
              resetBench();
            }}
          >
            Reset
          </Button>
        </div>
        <p className="mt-3 text-xs text-slate-400">{SCENARIO_META[benchScenario].shortDesc}</p>
      </Panel>

      {shown ? (
        <Results
          bench={shown}
          stale={stale}
          actions={
            <>
              <Button disabled={isLogged} onClick={() => saveBenchRun(shown)}>
                <Save className="h-3.5 w-3.5" />
                {isLogged ? 'In bench log' : 'Save to bench log'}
              </Button>
              {!savedOpen && benchResult && (
                <Button disabled={inHistory} onClick={() => saveRunRecord(benchResult.scenarioRun)}>
                  {inHistory ? 'In mission history' : 'Copy run to mission history'}
                </Button>
              )}
              <Button onClick={() => downloadJson(`astralab-${shown.id}.json`, serializeBenchExport(shown))}>
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </Button>
            </>
          }
        />
      ) : (
        <EmptyState title="No results yet">
          Pick a scenario and run the checks. Results stay on this page until you save them.
        </EmptyState>
      )}

      <Panel title="Bench log" description="Saved check results. These are separate from mission history.">
        {workspace.benchRuns.length === 0 ? (
          <p className="text-xs text-slate-400">Nothing saved yet.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {workspace.benchRuns.map((b) => {
              const c = countChecks(b.checks);
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div>
                    <div className="font-medium text-slate-100">
                      {SCENARIO_META[b.scenario].label}, {b.planName}
                    </div>
                    <div className="text-slate-400">
                      {formatIsoShort(b.startedAtIso)}. {c.pass} passed, {c.fail} failed, {c.skipped} skipped.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button aria-pressed={openSavedId === b.id} onClick={() => setOpenSavedId(b.id)}>
                      View
                    </Button>
                    <Button
                      variant="danger"
                      aria-label={`Delete bench result from ${formatIsoShort(b.startedAtIso)}`}
                      onClick={() => deleteBenchRun(b.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
};

const Results: React.FC<{ bench: BenchRun; stale: boolean; actions: React.ReactNode }> = ({
  bench,
  stale,
  actions,
}) => {
  const [onlyProblems, setOnlyProblems] = useState(false);
  const counts = countChecks(bench.checks);
  const checks = onlyProblems ? bench.checks.filter((c) => c.status !== 'pass') : bench.checks;
  const groups = (Object.keys(CHECK_GROUP_LABELS) as CheckGroup[])
    .map((group) => ({ group, items: checks.filter((c) => c.group === group) }))
    .filter((g) => g.items.length > 0);
  return (
    <Panel
      title={`Results: ${SCENARIO_META[bench.scenario].label}`}
      description={`${bench.planName}, ${formatIsoShort(bench.startedAtIso)}`}
      actions={actions}
    >
      {stale && (
        <p role="status" className="mb-4 text-xs text-amber-200">
          These results are from the previous setup. Rerun to check the current selection.
        </p>
      )}
      <div className="mb-4 grid grid-cols-3 gap-3" role="status">
        <Stat label="Passed" value={counts.pass} />
        <Stat label="Failed" value={counts.fail} />
        <Stat label="Skipped" value={counts.skipped} />
      </div>
      <label className="mb-4 flex items-center gap-2 text-xs text-slate-200">
        <input
          type="checkbox"
          className="h-4 w-4 accent-cyan-400"
          checked={onlyProblems}
          onChange={(e) => setOnlyProblems(e.target.checked)}
        />
        Show only failed and skipped checks
      </label>
      {groups.length === 0 && <p className="text-xs text-slate-300">Every check passed.</p>}
      <div className="space-y-6">
        {groups.map(({ group, items }) => (
          <section key={group}>
            <h3 className="mb-1 text-sm font-semibold text-white">{CHECK_GROUP_LABELS[group]}</h3>
            <ul className="divide-y divide-slate-800">
              {items.map((c) => (
                <CheckRow key={c.id} check={c} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Panel>
  );
};

const CheckRow: React.FC<{ check: VerificationCheck }> = ({ check: c }) => {
  const view = STATUS_VIEW[c.status];
  const Icon = view.icon;
  return (
    <li className="grid gap-x-5 gap-y-2 py-3 text-xs md:grid-cols-[5rem_1.2fr_1fr_1fr]">
      <span className={`flex items-center gap-1.5 self-start font-semibold ${view.color}`}>
        <Icon className="h-4 w-4" />
        {view.label}
      </span>
      <div>
        <div className="text-sm text-slate-100">{c.title}</div>
        <div className="mt-0.5 text-slate-400">{c.procedure}</div>
      </div>
      <div>
        <div className="text-slate-400">Expected</div>
        <div className="text-slate-200">{c.expected}</div>
      </div>
      <div>
        <div className="text-slate-400">Observed</div>
        <div className="text-slate-100">{c.observed}</div>
      </div>
    </li>
  );
};
