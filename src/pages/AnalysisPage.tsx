import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { TerrainGrid } from '../components/TerrainGrid';
import { StatusBadge } from '../components/StatusBadge';
import { Button, EmptyState, Field, Panel, Stat } from '../components/ui';
import { COMPARE_COLORS, INPUT_CLASS } from '../components/controls';
import { DEMO_ASSUMPTIONS as A, SCENARIO_META, SIM_DEMO_SCALES } from '../domain/constants';
import {
  analyzeSensitivity,
  ASSUMPTION_RANGES,
  comparePlans,
  DEFAULT_ASSUMPTIONS,
  estimateMissionResources,
  explainEstimate,
  routeLengthInHazardM,
  type AnalysisAssumptions,
} from '../domain/estimates';
import { HazardSchema } from '../domain/validation';
import { formatDistance, formatDuration } from '../domain/units';
import { dryRunMission } from '../sim/verification';
import type { Hazard, HazardKind, MissionEstimate, MissionPlan, ScenarioPreset } from '../domain/types';

const HAZARD_LABELS: Record<HazardKind, string> = {
  rough_ground: 'Rough ground',
  steep_slope: 'Steep slope',
  comms_shadow: 'Comms shadow',
  keep_out: 'Keep-out zone',
};

const ASSUMPTION_KEYS = Object.keys(ASSUMPTION_RANGES) as Array<keyof AnalysisAssumptions>;

const signed = (value: number, digits: number, unit: string) =>
  `${value > 0 ? '+' : value < 0 ? '−' : '±'}${Math.abs(value).toFixed(digits)} ${unit}`;

export const AnalysisPage: React.FC = () => {
  const { workspace, activePlan, selectPlan } = useMission();
  const [mode, setMode] = useState<'single' | 'compare'>('single');
  const [assumptions, setAssumptions] = useState<AnalysisAssumptions>(DEFAULT_ASSUMPTIONS);
  const isBaseline = ASSUMPTION_KEYS.every((k) => assumptions[k] === DEFAULT_ASSUMPTIONS[k]);

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <StatusBadge status="warning" label="Prototype estimates" />
          <p className="max-w-2xl text-sm text-slate-300">
            These figures come from a simple classroom model. They have not been checked against a real
            rover, so use them to compare plans, not to predict performance.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {mode === 'single' && (
            <Field label="Mission plan" className="w-64">
              <select
                className={INPUT_CLASS}
                value={activePlan.id}
                onChange={(e) => selectPlan(e.target.value)}
              >
                {workspace.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div role="group" aria-label="Analysis mode" className="flex gap-1">
            {(['single', 'compare'] as const).map((m) => (
              <Button
                key={m}
                variant={mode === m ? 'primary' : 'secondary'}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m === 'single' ? 'One plan' : 'Compare plans'}
              </Button>
            ))}
          </div>
        </div>
      </section>

      {mode === 'single' ? (
        <SinglePlan plan={activePlan} assumptions={assumptions} isBaseline={isBaseline} />
      ) : (
        <ComparePlans plans={workspace.plans} activeId={activePlan.id} assumptions={assumptions} />
      )}

      <Panel
        title="Assumptions"
        description="Changing these updates every estimate on this page, in both modes. It does not change the saved plan or the live simulator."
        actions={
          <Button onClick={() => setAssumptions(DEFAULT_ASSUMPTIONS)} disabled={isBaseline}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to planner values
          </Button>
        }
      >
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {ASSUMPTION_KEYS.map((key) => {
            const range = ASSUMPTION_RANGES[key];
            return (
              <label key={key} className="block text-xs text-slate-300">
                <span className="flex justify-between gap-2">
                  <span className="font-medium text-slate-100">{range.label}</span>
                  <span className="metric-value text-cyan-200">
                    {assumptions[key]} {range.unit}
                  </span>
                </span>
                <input
                  type="range"
                  min={range.min}
                  max={range.max}
                  step={range.step}
                  value={assumptions[key]}
                  onChange={(e) =>
                    setAssumptions((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="my-2 w-full accent-cyan-400"
                />
                <span className="text-slate-400">{range.help}</span>
              </label>
            );
          })}
        </div>
      </Panel>

      {mode === 'single' && (
        <>
          <SensitivityPanel plan={activePlan} assumptions={assumptions} />
          <Panel
            title="How each estimate is calculated"
            description="Every line uses the plan and assumptions shown above."
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-slate-400">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Estimate</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Result</th>
                    <th scope="col" className="py-2 font-medium">Working</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {explainEstimate(activePlan, assumptions).map((row) => (
                    <tr key={row.metric} className="align-top">
                      <th scope="row" className="py-2.5 pr-4 font-medium text-slate-100">{row.metric}</th>
                      <td className="metric-value whitespace-nowrap py-2.5 pr-4 text-cyan-200">{row.result}</td>
                      <td className="py-2.5 text-slate-300">{row.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <DryRunPanel plan={activePlan} />
        </>
      )}
    </div>
  );
};

const SinglePlan: React.FC<{
  plan: MissionPlan;
  assumptions: AnalysisAssumptions;
  isBaseline: boolean;
}> = ({ plan, assumptions, isBaseline }) => {
  const { workspace, savePlan } = useMission();
  const units = workspace.settings.unitSystem;
  const estimate = estimateMissionResources(plan, assumptions);
  const base = estimateMissionResources(plan);
  const vsBaseline = (now: number, then: number, digits: number, unit: string) =>
    isBaseline ? undefined : `${signed(now - then, digits, unit)} vs planner values`;

  return (
    <>
      <section aria-label="Estimates" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Route distance" value={formatDistance(estimate.totalDistanceM, units)} />
        <Stat
          label="Duration"
          value={formatDuration(estimate.totalDurationSec)}
          note={vsBaseline(estimate.totalDurationSec, base.totalDurationSec, 0, 's')}
        />
        <Stat label="Waypoints" value={plan.waypoints.length} />
        <Stat
          label="Net energy"
          value={`${estimate.netEnergyWh} Wh`}
          note={
            vsBaseline(estimate.netEnergyWh, base.netEnergyWh, 2, 'Wh') ??
            `${estimate.estimatedBatteryDropPct}% of the pack, ${estimate.feasible ? 'reserve kept' : 'reserve broken'}`
          }
        />
        <Stat
          label="Data volume"
          value={`${estimate.estimatedDataMb} MB`}
          note={estimate.payloadDataMb > 0 ? `${estimate.payloadDataMb} MB from payloads` : undefined}
        />
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <TerrainGrid
            waypoints={plan.waypoints}
            hazards={plan.hazards}
            units={units}
            caption="Numbers show visit order"
          />
          <p className="mt-2 text-xs text-slate-400">
            The faint contour shapes are decoration. The model has no elevation data.
          </p>
        </div>
        <HazardPanel key={plan.id} plan={plan} onSave={savePlan} />
      </div>
    </>
  );
};

const HazardPanel: React.FC<{ plan: MissionPlan; onSave: (plan: MissionPlan) => void }> = ({
  plan,
  onSave,
}) => {
  const [form, setForm] = useState({ label: '', kind: 'rough_ground' as HazardKind, x: '50', y: '50', radiusM: '8' });
  const [error, setError] = useState<string | null>(null);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = {
      id: `hz-${Date.now().toString(36)}`,
      label: form.label.trim() || HAZARD_LABELS[form.kind],
      kind: form.kind,
      x: form.x === '' ? NaN : Number(form.x),
      y: form.y === '' ? NaN : Number(form.y),
      radiusM: form.radiusM === '' ? NaN : Number(form.radiusM),
    };
    const parsed = HazardSchema.safeParse(candidate);
    if (!parsed.success) {
      setError('Use X and Y from 0 to 100 m, a radius from 1 to 40 m, and a name of up to 48 characters.');
      return;
    }
    if (plan.hazards.length >= 12) {
      setError('A plan can hold 12 hazard zones. Remove one first.');
      return;
    }
    setError(null);
    setForm((f) => ({ ...f, label: '' }));
    onSave({ ...plan, hazards: [...plan.hazards, parsed.data] });
  };

  const describe = (h: Hazard) => {
    const inside = routeLengthInHazardM(plan.waypoints, h);
    return inside > 0 ? `${inside} m of the route is inside` : 'Route stays outside';
  };

  return (
    <Panel
      title="Hazard zones"
      description="Zones are saved with the plan so you can see where the route crosses them. They do not change the estimates or the simulator."
    >
      {plan.hazards.length === 0 ? (
        <p className="mb-4 text-xs text-slate-300">No hazards marked on this plan.</p>
      ) : (
        <ul className="mb-4 space-y-2">
          {plan.hazards.map((h) => (
            <li key={h.id} className="panel-subtle flex items-center justify-between gap-3 p-2.5 text-xs">
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-100">{h.label}</div>
                <div className="text-slate-400">
                  {HAZARD_LABELS[h.kind]} at ({h.x}, {h.y}), {h.radiusM} m radius. {describe(h)}.
                </div>
              </div>
              <Button
                variant="danger"
                aria-label={`Remove ${h.label}`}
                onClick={() => onSave({ ...plan, hazards: plan.hazards.filter((x) => x.id !== h.id) })}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} noValidate className="grid grid-cols-3 gap-3">
        <Field label="Name (optional)" className="col-span-3 sm:col-span-2">
          <input
            className={INPUT_CLASS}
            value={form.label}
            maxLength={48}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
        </Field>
        <Field label="Type" className="col-span-3 sm:col-span-1">
          <select
            className={INPUT_CLASS}
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value as HazardKind })}
          >
            {Object.entries(HAZARD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {(['x', 'y', 'radiusM'] as const).map((k) => (
          <Field key={k} label={k === 'radiusM' ? 'Radius (m)' : `${k.toUpperCase()} (m)`}>
            <input
              type="number"
              className={INPUT_CLASS}
              value={form[k]}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })}
            />
          </Field>
        ))}
        <div className="col-span-3 flex flex-wrap items-center gap-3">
          <Button type="submit">
            <Plus className="h-3.5 w-3.5" />
            Add hazard
          </Button>
          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}
        </div>
      </form>
    </Panel>
  );
};

const SensitivityPanel: React.FC<{ plan: MissionPlan; assumptions: AnalysisAssumptions }> = ({
  plan,
  assumptions,
}) => {
  const rows = analyzeSensitivity(plan, assumptions);
  const current = estimateMissionResources(plan, assumptions).netEnergyWh;
  const max = Math.max(current, ...rows.flatMap((r) => [r.low.netEnergyWh, r.high.netEnergyWh]), 0.01);
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <Panel
      title="What matters most"
      description="Net energy and duration when one assumption moves across its full range and the others stay as set. The white line marks the current estimate."
    >
      <div className="space-y-4">
        {rows.map((r) => {
          const range = ASSUMPTION_RANGES[r.key];
          const lo = Math.min(r.low.netEnergyWh, r.high.netEnergyWh);
          const hi = Math.max(r.low.netEnergyWh, r.high.netEnergyWh);
          return (
            <div key={r.key} className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[11rem_1fr_15rem] sm:items-center">
              <span className="font-medium text-slate-100">{range.label}</span>
              <div className="relative h-5 rounded bg-slate-900" aria-hidden="true">
                <div
                  className="absolute top-1.5 h-2 min-w-1 rounded bg-[#3987e5]"
                  style={{ left: pct(lo), width: pct(hi - lo) }}
                />
                <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `calc(${pct(current)} - 1px)` }} />
              </div>
              <span className="metric-value text-slate-300">
                {range.min} {range.unit}: {r.low.netEnergyWh} Wh, {formatDuration(r.low.totalDurationSec)}
                <br />
                {range.max} {range.unit}: {r.high.netEnergyWh} Wh, {formatDuration(r.high.totalDurationSec)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-slate-400">
        Speed and comms delay mostly change duration. The assumed solar input ({A.averageSolarOffsetW} W)
        matches the rover’s base draw ({A.basePowerW} W), so extra time costs almost no net energy in this model.
      </p>
    </Panel>
  );
};

const DryRunPanel: React.FC<{ plan: MissionPlan }> = ({ plan }) => {
  const { simulation } = useMission();
  const [scenario, setScenario] = useState<ScenarioPreset>(simulation.scenario);
  const estimate = estimateMissionResources(plan);
  const run = useMemo(() => dryRunMission(plan, scenario), [plan, scenario]);
  const startPct = run.telemetryHistory[0]!.batteryPct;
  const raised = run.events.filter((e) => e.code.startsWith('FLT_'));
  const outcome =
    run.status === 'complete' ? 'Completed' : run.status === 'aborted' ? 'Battery empty' : 'Not finished in 30 min';
  return (
    <Panel
      title="Planner model vs. live simulator"
      description={`The simulator is sped up for live demos: ground coverage ${SIM_DEMO_SCALES.traverse}× and battery change ${SIM_DEMO_SCALES.battery}×. Its numbers will not match the estimates above.`}
      actions={
        <select
          aria-label="Scenario for the simulator dry run"
          className={`${INPUT_CLASS} w-auto`}
          value={scenario}
          onChange={(e) => setScenario(e.target.value as ScenarioPreset)}
        >
          {Object.entries(SCENARIO_META).map(([k, m]) => (
            <option key={k} value={k}>
              {m.label}
            </option>
          ))}
        </select>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Planner duration" value={formatDuration(estimate.totalDurationSec)} note="Planner values" />
        <Stat label="Simulator duration" value={formatDuration(run.elapsedSec)} note={`${outcome}, no operator input`} />
        <Stat label="Planner battery drop" value={`${estimate.estimatedBatteryDropPct}%`} note="From a full charge" />
        <Stat
          label="Simulator battery"
          value={`${startPct}% → ${run.telemetry.batteryPct.toFixed(1)}%`}
          note={raised.length > 0 ? `${raised.length} warning or fault raised` : 'No faults raised'}
        />
      </div>
    </Panel>
  );
};

const COMPARE_ROWS: Array<{
  label: string;
  unit: string;
  get: (e: MissionEstimate) => number;
}> = [
  { label: 'Distance', unit: 'm', get: (e) => e.totalDistanceM },
  { label: 'Duration', unit: 's', get: (e) => e.totalDurationSec },
  { label: 'Net energy', unit: 'Wh', get: (e) => e.netEnergyWh },
  { label: 'Battery drop', unit: '%', get: (e) => e.estimatedBatteryDropPct },
  { label: 'Data volume', unit: 'MB', get: (e) => e.estimatedDataMb },
  { label: 'Payload mass', unit: 'kg', get: (e) => e.payloadMassKg },
];

const ComparePlans: React.FC<{
  plans: MissionPlan[];
  activeId: string;
  assumptions: AnalysisAssumptions;
}> = ({ plans, activeId, assumptions }) => {
  const { workspace, setRoute } = useMission();
  // One slot per color, so removing a plan never recolors the others.
  const [slots, setSlots] = useState<Array<string | null>>(() => {
    const other = plans.find((p) => p.id !== activeId);
    return [activeId, other?.id ?? null, null];
  });
  const chosen = slots.flatMap((id, i) => {
    const plan = plans.find((p) => p.id === id);
    return plan ? [{ plan, color: COMPARE_COLORS[i]! }] : [];
  });
  const rows = comparePlans(chosen.map((c) => c.plan), assumptions);

  const toggle = (id: string) =>
    setSlots((prev) => {
      if (prev.includes(id)) return prev.map((s) => (s === id ? null : s));
      const free = prev.findIndex((s) => s === null || !plans.some((p) => p.id === s));
      return free < 0 ? prev : prev.map((s, i) => (i === free ? id : s));
    });

  if (plans.length < 2) {
    return (
      <EmptyState
        title="You need two saved plans to compare"
        action={<Button onClick={() => setRoute('portfolio')}>Open Mission Portfolio</Button>}
      >
        Duplicate this plan in Mission Portfolio, change it, then come back.
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <TerrainGrid
        waypoints={[]}
        routes={chosen.map(({ plan, color }) => ({
          id: plan.id,
          label: plan.name,
          color,
          waypoints: plan.waypoints,
        }))}
        units={workspace.settings.unitSystem}
        caption="Numbers show visit order"
      />
      <Panel title="Compare plans" description="Choose two or three. All use the assumptions below.">
        <fieldset className="mb-5">
          <legend className="sr-only">Plans to compare</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {plans.map((p) => {
              const entry = chosen.find((c) => c.plan.id === p.id);
              return (
                <label key={p.id} className="panel-subtle flex items-center gap-2.5 p-2.5 text-xs text-slate-100">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-cyan-400"
                    checked={!!entry}
                    disabled={!entry && chosen.length >= COMPARE_COLORS.length}
                    onChange={() => toggle(p.id)}
                  />
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-500"
                    style={{ backgroundColor: entry?.color ?? 'transparent' }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{p.name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {rows.length < 2 ? (
          <p className="text-xs text-slate-300">Select at least two plans.</p>
        ) : (
          <div className="space-y-4">
            {COMPARE_ROWS.map((metric) => {
              const max = Math.max(...rows.map((r) => metric.get(r.estimate)));
              return (
                <div key={metric.label}>
                  <h3 className="mb-1 text-xs font-medium text-slate-300">{metric.label}</h3>
                  <ul className="space-y-1.5">
                    {rows.map((r, i) => {
                      const value = metric.get(r.estimate);
                      return (
                        <li key={r.plan.id} className="grid grid-cols-[8rem_1fr_5.5rem] items-center gap-2 text-xs">
                          <span className="break-words text-slate-300">{r.plan.name}</span>
                          <span className="h-2.5">
                            <span
                              className="block h-full rounded-r"
                              style={{
                                width: max > 0 ? `${(value / max) * 100}%` : 0,
                                backgroundColor: chosen[i]!.color,
                              }}
                            />
                          </span>
                          <span className="metric-value text-right text-slate-100">
                            {value} {metric.unit}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            <p className="text-xs text-slate-300">
              {rows
                .map((r) => `${r.plan.name}: ${r.estimate.feasible ? 'keeps' : 'breaks'} the battery reserve`)
                .join('. ')}
              .
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
};
