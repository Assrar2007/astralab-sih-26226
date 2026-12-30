import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { ObservationList } from '../components/ObservationList';
import { Button, EmptyState, Field, Panel } from '../components/ui';
import { INPUT_CLASS } from '../components/controls';
import { DEMO_ASSUMPTIONS, WAYPOINT_ACTION_META } from '../domain/constants';
import { estimateMissionResources } from '../domain/estimates';
import { isPayloadActive, PAYLOAD_CATALOG, PAYLOAD_IDS, PAYLOAD_VALUE_BASIS } from '../domain/payloads';
import { formatDuration, formatIsoShort } from '../domain/units';
import { validateMissionPlan } from '../domain/validation';
import type { MissionEstimate, PayloadId } from '../domain/types';

const SUBSYSTEM_NAMES = {
  power: 'Power',
  mobility: 'Mobility',
  sensors: 'Sensors',
  comms: 'Comms',
  computing: 'Computing',
} as const;

const IMPACT_ROWS: Array<{ label: string; unit: string; digits: number; get: (e: MissionEstimate) => number }> = [
  { label: 'Payload mass', unit: 'kg', digits: 2, get: (e) => e.payloadMassKg },
  { label: 'Driving energy', unit: 'Wh', digits: 3, get: (e) => e.transitEnergyWh },
  { label: 'Payload energy', unit: 'Wh', digits: 3, get: (e) => e.payloadEnergyWh },
  { label: 'Net energy', unit: 'Wh', digits: 2, get: (e) => e.netEnergyWh },
  { label: 'Battery drop', unit: '%', digits: 1, get: (e) => e.estimatedBatteryDropPct },
  { label: 'Data volume', unit: 'MB', digits: 2, get: (e) => e.estimatedDataMb },
];

export const PayloadPage: React.FC = () => {
  const { workspace, activePlan, selectPlan, savePlan, setRoute, startPlan, simulation } = useMission();
  const runActive = simulation.status === 'running' || simulation.status === 'paused';
  const bare = estimateMissionResources({ ...activePlan, payloadIds: [] });
  const validation = validateMissionPlan(activePlan);
  const fitted = validation.estimate;
  const payloadIssues = validation.issues.filter((i) => i.field === 'payloadIds');
  const massPct = Math.min(100, (fitted.payloadMassKg / DEMO_ASSUMPTIONS.payloadCapacityKg) * 100);

  const toggle = (id: PayloadId) =>
    savePlan({
      ...activePlan,
      payloadIds: activePlan.payloadIds.includes(id)
        ? activePlan.payloadIds.filter((p) => p !== id)
        : [...activePlan.payloadIds, id],
    });

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <StatusBadge status="simulated" label="Simulated payloads" />
          <p className="max-w-2xl text-sm text-slate-300">
            Fit a payload, check what it costs the mission, then run the plan to fill its observation log.
          </p>
        </div>
        <Field label="Mission plan" className="w-64">
          <select className={INPUT_CLASS} value={activePlan.id} onChange={(e) => selectPlan(e.target.value)}>
            {workspace.plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </section>

      <section aria-label="Payload catalogue" className="grid gap-4 lg:grid-cols-3">
        {PAYLOAD_IDS.map((id) => {
          const spec = PAYLOAD_CATALOG[id];
          const isFitted = activePlan.payloadIds.includes(id);
          const stops = activePlan.waypoints.filter((w) => isPayloadActive(id, w.action));
          return (
            <article key={id} className={`panel flex flex-col p-4 ${isFitted ? 'border-cyan-400/60!' : ''}`}>
              <h2 className="text-base font-semibold text-white">{spec.label}</h2>
              <p className="mt-1 text-xs text-slate-300">{spec.description}</p>
              <dl className="my-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  ['Mass', `${spec.massKg} kg`],
                  ['Data rate', `${spec.dataMbPerMin} MB/min`],
                  ['Standby power', `${spec.standbyPowerW} W`],
                  ['Extra when active', `${spec.activePowerW} W`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-slate-400">{k}</dt>
                    <dd className="metric-value text-slate-100">{v}</dd>
                  </div>
                ))}
                <div className="col-span-2">
                  <dt className="text-slate-400">Depends on</dt>
                  <dd className="text-slate-100">{spec.dependsOn.map((s) => SUBSYSTEM_NAMES[s]).join(', ')}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-400">Records during</dt>
                  <dd className="text-slate-100">
                    {spec.activatedBy.map((a) => WAYPOINT_ACTION_META[a].label).join(', ')}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-400">On this plan</dt>
                  <dd className={stops.length > 0 ? 'text-slate-100' : 'text-amber-300'}>
                    {stops.length > 0 ? stops.map((s) => s.label).join(', ') : 'No matching waypoint'}
                  </dd>
                </div>
              </dl>
              <Button
                className="mt-auto"
                variant={isFitted ? 'secondary' : 'primary'}
                aria-pressed={isFitted}
                aria-label={`${isFitted ? 'Remove' : 'Add'} ${spec.label}`}
                onClick={() => toggle(id)}
              >
                {isFitted ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {isFitted ? 'Fitted. Remove' : 'Add to plan'}
              </Button>
            </article>
          );
        })}
      </section>
      <p className="text-xs text-slate-400">{PAYLOAD_VALUE_BASIS}</p>

      <Panel
        title={`Budget change for ${activePlan.name}`}
        description="Prototype estimates at planner values, with and without the fitted payloads. Extra mass raises drive power in proportion to total rover mass."
        actions={
          <>
            <Button onClick={() => setRoute('analysis')}>Open in Mission Analysis</Button>
            <Button
              variant="primary"
              disabled={runActive || !validation.valid}
              onClick={() => {
                startPlan(activePlan);
                setRoute('simulation');
              }}
            >
              {runActive ? 'Run in progress' : 'Run this plan'}
            </Button>
          </>
        }
      >
        <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400">
                <tr>
                  <th scope="col" className="py-2 font-medium">Resource</th>
                  <th scope="col" className="py-2 text-right font-medium">No payload</th>
                  <th scope="col" className="py-2 text-right font-medium">As fitted</th>
                  <th scope="col" className="py-2 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody className="metric-value divide-y divide-slate-800">
                {IMPACT_ROWS.map((row) => {
                  const before = row.get(bare);
                  const after = row.get(fitted);
                  const delta = after - before;
                  return (
                    <tr key={row.label}>
                      <th scope="row" className="py-2 font-sans font-medium text-slate-100">
                        {row.label} ({row.unit})
                      </th>
                      <td className="py-2 text-right text-slate-300">{before.toFixed(row.digits)}</td>
                      <td className="py-2 text-right text-white">{after.toFixed(row.digits)}</td>
                      <td className="py-2 text-right text-cyan-200">
                        {delta === 0 ? '0' : `+${delta.toFixed(row.digits)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div>
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-slate-300">Deck load</span>
              <span className="metric-value text-slate-100">
                {fitted.payloadMassKg.toFixed(2)} / {DEMO_ASSUMPTIONS.payloadCapacityKg.toFixed(1)} kg
              </span>
            </div>
            <div className="h-2 rounded bg-slate-800" aria-hidden="true">
              <div
                className={`h-full rounded ${fitted.payloadMassKg > DEMO_ASSUMPTIONS.payloadCapacityKg ? 'bg-rose-400' : 'bg-[#3987e5]'}`}
                style={{ width: `${massPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-400">
              The {DEMO_ASSUMPTIONS.payloadCapacityKg.toFixed(1)} kg limit is an assumption for the demo.
            </p>
            {payloadIssues.length > 0 && (
              <ul role="status" className="mt-3 space-y-2 text-xs">
                {payloadIssues.map((i) => (
                  <li key={i.message} className={i.severity === 'error' ? 'text-rose-300' : 'text-amber-300'}>
                    {i.severity === 'error' ? 'Error: ' : 'Warning: '}
                    {i.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {runActive && (
          <p className="mt-4 text-xs text-amber-200">
            A run is in progress. Payload changes apply from the next run.
          </p>
        )}
      </Panel>

      <ObservationLog />
    </div>
  );
};

const ObservationLog: React.FC = () => {
  const { workspace, simulation, addObservationNote, setRoute } = useMission();
  const liveId = simulation.runId;
  const savedRuns = workspace.runs.filter((r) => r.id !== liveId);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [noteSec, setNoteSec] = useState('');

  const runId =
    [liveId, ...savedRuns.map((r) => r.id)].find((id) => id !== null && id === chosenId) ??
    liveId ??
    savedRuns[0]?.id ??
    null;
  const saved = savedRuns.find((r) => r.id === runId);
  const run = saved ?? (runId === liveId && liveId ? simulation : null);

  if (!run || !runId) {
    return (
      <Panel title="Observation log">
        <EmptyState title="No runs yet" action={<Button onClick={() => setRoute('simulation')}>Open Simulation</Button>}>
          Run a plan with a payload fitted. Each matching waypoint adds an entry here.
        </EmptyState>
      </Panel>
    );
  }

  const endSec = Math.floor(run.elapsedSec);
  const parsedSec = noteSec === '' ? endSec : Number(noteSec);
  const secValid = Number.isFinite(parsedSec) && parsedSec >= 0 && parsedSec <= endSec;

  return (
    <Panel
      title="Observation log"
      description="Payload entries copy values from the simulator at the end of each matching waypoint. Notes are typed by people."
      actions={
        <select
          aria-label="Run"
          className={`${INPUT_CLASS} w-auto max-w-72`}
          value={runId}
          onChange={(e) => setChosenId(e.target.value)}
        >
          {liveId && <option value={liveId}>Current run: {simulation.planName}</option>}
          {savedRuns.map((r) => (
            <option key={r.id} value={r.id}>
              {r.planName}, {formatIsoShort(r.startedAtIso)}
              {r.isDemoSeed ? ' (sample)' : ''}
            </option>
          ))}
        </select>
      }
    >
      <ObservationList observations={run.observations} />
      <form
        className="mt-5 grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim() || !secValid) return;
          addObservationNote(runId, parsedSec, note);
          setNote('');
          setNoteSec('');
        }}
      >
        <Field label="Add a note to this run">
          <input
            className={INPUT_CLASS}
            value={note}
            maxLength={400}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Field label={`Time (0–${endSec} s)`}>
          <input
            type="number"
            min={0}
            max={endSec}
            className={INPUT_CLASS}
            value={noteSec}
            placeholder={String(endSec)}
            aria-invalid={!secValid}
            onChange={(e) => setNoteSec(e.target.value)}
          />
        </Field>
        <Button type="submit" disabled={!note.trim() || !secValid}>
          Add note
        </Button>
      </form>
      <p className="mt-2 text-xs text-slate-400">
        {secValid ? `Leave the time empty to use the latest point, T+${formatDuration(endSec)}.` : `Enter a time from 0 to ${endSec} seconds.`}
      </p>
    </Panel>
  );
};
