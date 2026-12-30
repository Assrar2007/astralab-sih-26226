import { DEMO_ASSUMPTIONS as A, DEFAULT_PLANS, SCENARIO_META } from '../domain/constants';
import { validateMissionPlan } from '../domain/validation';
import {
  createInitialSimulation,
  injectFault,
  respondToFault,
  startSimulation,
  stepSimulation,
  toMissionRunRecord,
} from './engine';
import type {
  BenchRun,
  CheckGroup,
  CheckStatus,
  FaultType,
  MissionPlan,
  MissionRunRecord,
  ScenarioPreset,
  SimulationState,
  SubsystemId,
  VerificationCheck,
} from '../domain/types';

/** Fault procedures always use this plan so results repeat whatever plan is selected. */
export const BENCH_REFERENCE_PLAN: MissionPlan = {
  ...DEFAULT_PLANS[1]!,
  id: 'bench-reference',
  name: 'Bench Reference Plan',
  objective: 'Fixed route for repeatable software checks.',
  seed: 26226,
};

const BENCH_ISO = '2026-01-01T00:00:00.000Z';
const MAX_BENCH_TICKS = 1800;
const OBSERVE_TICKS = 5;

export const CHECK_GROUP_LABELS: Record<CheckGroup, string> = {
  validation: 'Mission validation',
  resources: 'Resource thresholds',
  detection: 'Fault detection',
  mitigation: 'Mitigation transitions',
};

interface FaultProcedure {
  type: FaultType;
  name: string;
  subsystem: SubsystemId;
  detectedStatus: 'warning' | 'fault';
  effectExpected: string;
  effect: (samples: SimulationState[], atInjection: SimulationState) => { ok: boolean; observed: string };
  recoveryExpected: string;
  recovery: (after: SimulationState) => { ok: boolean; observed: string };
}

const PROCEDURES: FaultProcedure[] = [
  {
    type: 'low_battery',
    name: 'Low battery',
    subsystem: 'power',
    detectedStatus: 'warning',
    effectExpected: `Battery stays below ${A.minSafeBatteryPct}%`,
    effect: (samples) => {
      const high = Math.max(...samples.map((s) => s.telemetry.batteryPct));
      return { ok: high < A.minSafeBatteryPct, observed: `highest ${high.toFixed(1)}%` };
    },
    recoveryExpected: 'Low-Power Mode on, solar deployed, polling 1 Hz',
    recovery: ({ controls: c }) => ({
      ok: c.lowPowerMode && c.solarPanelDeployed && c.sensorPollingHz === 1,
      observed: `Low-Power ${c.lowPowerMode ? 'on' : 'off'}, solar ${c.solarPanelDeployed ? 'deployed' : 'stowed'}, polling ${c.sensorPollingHz} Hz`,
    }),
  },
  {
    type: 'sensor_unavailable',
    name: 'Sensor dropout',
    subsystem: 'sensors',
    detectedStatus: 'fault',
    effectExpected: 'Ambient, pressure, and humidity stay frozen',
    effect: (samples, start) => {
      const frozen = samples.every(
        (s) =>
          s.telemetry.ambientTempC === start.telemetry.ambientTempC &&
          s.telemetry.pressureHpa === start.telemetry.pressureHpa &&
          s.telemetry.humidityPct === start.telemetry.humidityPct,
      );
      return { ok: frozen, observed: frozen ? 'all three channels frozen' : 'at least one channel changed' };
    },
    recoveryExpected: 'Sensors nominal, polling 1 Hz',
    recovery: (s) => ({
      ok: s.subsystems.sensors.status === 'nominal' && s.controls.sensorPollingHz === 1,
      observed: `Sensors ${s.subsystems.sensors.status}, polling ${s.controls.sensorPollingHz} Hz`,
    }),
  },
  {
    type: 'comms_delay',
    name: 'Communication delay',
    subsystem: 'comms',
    detectedStatus: 'warning',
    effectExpected: 'Latency stays above 350 ms',
    effect: (samples) => {
      const low = Math.min(...samples.map((s) => s.telemetry.commsLatencyMs));
      return { ok: low > 350, observed: `lowest ${low} ms` };
    },
    recoveryExpected: 'Relay Boost on, latency 350 ms or less',
    recovery: (s) => ({
      ok: s.controls.commsRelayBoost && s.telemetry.commsLatencyMs <= 350,
      observed: `Relay Boost ${s.controls.commsRelayBoost ? 'on' : 'off'}, latency ${s.telemetry.commsLatencyMs} ms`,
    }),
  },
  {
    type: 'mobility_fault',
    name: 'Wheel stall',
    subsystem: 'mobility',
    detectedStatus: 'fault',
    effectExpected: 'Rover stops in SAFE_HOLD',
    effect: (samples, start) => {
      const moved = samples.some((s) => s.distanceTraveledM !== start.distanceTraveledM);
      const held = samples.every((s) => s.phase === 'SAFE_HOLD');
      return { ok: !moved && held, observed: `${moved ? 'rover moved' : 'no movement'}, phase ${samples[samples.length - 1]!.phase}` };
    },
    recoveryExpected: 'Drive enabled, speed capped at 60%, rover moving',
    recovery: (s) => ({
      ok: s.controls.driveEnabled && s.controls.speedLimitPct <= 60 && s.telemetry.speedMps > 0,
      observed: `Drive ${s.controls.driveEnabled ? 'enabled' : 'held'}, cap ${s.controls.speedLimitPct}%, ${s.telemetry.speedMps.toFixed(2)} m/s`,
    }),
  },
];

const step = (state: SimulationState, plan: MissionPlan) => stepSimulation(state, plan, 1, BENCH_ISO);

function begin(plan: MissionPlan, scenario: ScenarioPreset): SimulationState {
  return startSimulation(createInitialSimulation(plan, scenario), plan, BENCH_ISO);
}

/** Runs a mission to its end without the live clock and without operator input. */
export function dryRunMission(plan: MissionPlan, scenario: ScenarioPreset): SimulationState {
  let state = begin(plan, scenario);
  for (let i = 0; i < MAX_BENCH_TICKS && state.status === 'running'; i += 1) state = step(state, plan);
  return state;
}

function check(
  id: string,
  group: CheckGroup,
  title: string,
  procedure: string,
  expected: string,
  result: { ok: boolean; observed: string } | { status: CheckStatus; observed: string },
): VerificationCheck {
  const status = 'status' in result ? result.status : result.ok ? 'pass' : 'fail';
  return { id, group, title, procedure, expected, observed: result.observed, status };
}

function planChecks(plan: MissionPlan): VerificationCheck[] {
  const result = validateMissionPlan(plan);
  const errors = result.issues.filter((i) => i.severity === 'error');
  const outside = validateMissionPlan({
    ...BENCH_REFERENCE_PLAN,
    waypoints: [{ ...BENCH_REFERENCE_PLAN.waypoints[0]!, x: 150 }],
  });
  const overweight = validateMissionPlan({
    ...BENCH_REFERENCE_PLAN,
    payloadIds: ['env_sensor_pack', 'terrain_camera', 'sample_observation_log'],
  });
  const flagged = (r: typeof result, field: string) =>
    r.issues.some((i) => i.severity === 'error' && i.field.startsWith(field));
  const dropLimit = 100 - A.recommendedMinBatteryMarginPct;
  const dataLimit = A.storageCapacityMb * 0.8;
  return [
    check('plan-valid', 'validation', 'Selected plan passes validation', `Validate "${plan.name}".`, '0 errors', {
      ok: errors.length === 0,
      observed: errors.length === 0 ? '0 errors' : `${errors.length} error(s): ${errors[0]!.message}`,
    }),
    check('plan-grid', 'validation', 'Waypoint outside the grid is rejected', 'Validate a plan with x = 150 m.', 'Waypoint error', {
      ok: flagged(outside, 'waypoints'),
      observed: flagged(outside, 'waypoints') ? 'Waypoint error' : 'Accepted',
    }),
    check('plan-mass', 'validation', 'Overweight payload is rejected', 'Validate a plan with all three payloads fitted.', `Error above ${A.payloadCapacityKg.toFixed(1)} kg`, {
      ok: flagged(overweight, 'payloadIds'),
      observed: `${overweight.estimate.payloadMassKg.toFixed(2)} kg ${flagged(overweight, 'payloadIds') ? 'rejected' : 'accepted'}`,
    }),
    check('res-battery', 'resources', 'Estimated battery drop keeps the reserve', `Estimate "${plan.name}".`, `At most ${dropLimit}%`, {
      ok: result.estimate.estimatedBatteryDropPct <= dropLimit,
      observed: `${result.estimate.estimatedBatteryDropPct}%`,
    }),
    check('res-data', 'resources', 'Estimated data fits the log allocation', `Estimate "${plan.name}".`, `At most ${dataLimit.toFixed(0)} MB`, {
      ok: result.estimate.estimatedDataMb <= dataLimit,
      observed: `${result.estimate.estimatedDataMb} MB`,
    }),
  ];
}

function thresholdCheck(scenario: ScenarioPreset): VerificationCheck {
  let state = begin(BENCH_REFERENCE_PLAN, scenario);
  for (let i = 0; i < 8; i += 1) state = step(state, BENCH_REFERENCE_PLAN);
  // Place the pack exactly on the limit; the next tick has to cross it.
  state = { ...state, telemetry: { ...state.telemetry, batteryPct: A.minSafeBatteryPct } };
  let ticks = 0;
  while (ticks < 30 && !state.activeFaults.some((f) => f.type === 'low_battery')) {
    state = step(state, BENCH_REFERENCE_PLAN);
    ticks += 1;
  }
  const raised = state.activeFaults.some((f) => f.type === 'low_battery');
  return check(
    'res-low-battery',
    'resources',
    'Crossing the battery reserve raises a warning',
    `Set the battery to exactly ${A.minSafeBatteryPct}% and keep driving.`,
    `Warning once below ${A.minSafeBatteryPct}%`,
    {
      ok: raised && state.telemetry.batteryPct < A.minSafeBatteryPct,
      observed: raised ? `Raised at ${state.telemetry.batteryPct.toFixed(2)}%` : `None at ${state.telemetry.batteryPct.toFixed(2)}%`,
    },
  );
}

function repeatabilityCheck(scenario: ScenarioPreset, first: SimulationState, plan: MissionPlan): VerificationCheck {
  const second = dryRunMission(plan, scenario);
  const same = JSON.stringify(first.telemetryHistory) === JSON.stringify(second.telemetryHistory);
  return check('res-repeat', 'resources', 'Same seed gives the same telemetry', 'Run the scenario twice and compare every sample.', 'Identical samples', {
    ok: same,
    observed: `${first.telemetryHistory.length} samples ${same ? 'identical' : 'differ'}`,
  });
}

function scriptedFaultCheck(scenario: ScenarioPreset, run: SimulationState): VerificationCheck {
  const meta = SCENARIO_META[scenario];
  const procedure = 'Run the selected plan with no operator input.';
  const title = 'Scenario script behaves as documented';
  // Low battery can also come from normal discharge, so it is not evidence of a script.
  const raised = run.events.filter((e) => e.code.startsWith('FLT_')).reverse();
  if (!meta.autoFaultType || meta.autoFaultAtSec === undefined) {
    const others = raised.filter((e) => e.code !== 'FLT_LOW_BATTERY');
    return check('det-script', 'detection', title, procedure, 'No scripted fault', {
      ok: others.length === 0,
      observed: others.length === 0 ? 'None raised' : others.map((e) => e.code).join(', '),
    });
  }
  const code = `FLT_${meta.autoFaultType.toUpperCase()}`;
  const expected = `${code} at T+${meta.autoFaultAtSec} s`;
  if (run.elapsedSec < meta.autoFaultAtSec) {
    return check('det-script', 'detection', title, procedure, expected, {
      status: 'skipped',
      observed: `Mission ended at T+${run.elapsedSec} s, before the script`,
    });
  }
  const event = raised.find((e) => e.code === code);
  return check('det-script', 'detection', title, procedure, expected, {
    ok: event?.timestampSec === meta.autoFaultAtSec,
    observed: event ? `${code} at T+${event.timestampSec} s` : 'Not raised',
  });
}

function faultChecks(p: FaultProcedure, scenario: ScenarioPreset): VerificationCheck[] {
  const plan = BENCH_REFERENCE_PLAN;
  let state = begin(plan, scenario);
  while (state.phase !== 'TRANSIT' && state.status === 'running') state = step(state, plan);

  const injected = injectFault(state, p.type, BENCH_ISO);
  const fault = injected.activeFaults.find((f) => f.type === p.type);
  const logged = injected.events[0]?.code === `FLT_${p.type.toUpperCase()}`;
  const status = injected.subsystems[p.subsystem].status;

  const samples: SimulationState[] = [];
  state = injected;
  for (let i = 0; i < OBSERVE_TICKS; i += 1) {
    state = step(state, plan);
    samples.push(state);
  }
  const effect = p.effect(samples, injected);

  const faultId = fault?.id ?? '';
  const acknowledged = respondToFault(state, faultId, 'acknowledge', BENCH_ISO);
  const ackFault = acknowledged.activeFaults.find((f) => f.id === faultId);
  const ackOk = ackFault?.acknowledged === true && acknowledged.events[0]?.code === 'FLT_ACK';

  state = respondToFault(acknowledged, faultId, 'mitigate', BENCH_ISO);
  const mitigationLogged = state.events[0]?.code === 'FLT_MITIGATED';
  for (let i = 0; i < OBSERVE_TICKS; i += 1) state = step(state, plan);
  const stillActive = state.activeFaults.some((f) => f.type === p.type);
  const recovery = p.recovery(state);

  return [
    check(`det-${p.type}`, 'detection', `${p.name} is detected`, 'Inject the fault while driving and read the next state.', `Subsystem ${p.detectedStatus}, event logged`, {
      ok: !!fault && logged && status === p.detectedStatus,
      observed: `Subsystem ${status}, event ${logged ? 'logged' : 'missing'}`,
    }),
    check(`effect-${p.type}`, 'detection', `${p.name} affects telemetry`, `Run ${OBSERVE_TICKS} s with the fault active.`, p.effectExpected, effect),
    check(`ack-${p.type}`, 'mitigation', `${p.name}: acknowledging does not clear it`, 'Acknowledge the fault.', 'Logged, fault still active', {
      ok: ackOk,
      observed: ackOk ? 'Logged, fault still active' : 'Acknowledgement not recorded',
    }),
    check(`mit-${p.type}`, 'mitigation', `${p.name}: mitigation holds`, `Apply the recommended action and run ${OBSERVE_TICKS} s.`, `Cleared. ${p.recoveryExpected}`, {
      ok: mitigationLogged && !stillActive && recovery.ok,
      observed: `${stillActive ? 'Still active' : 'Cleared'}. ${recovery.observed}`,
    }),
  ];
}

export interface BenchResult {
  bench: BenchRun;
  /** The no-operator scenario run behind the checks, available to copy into mission history. */
  scenarioRun: MissionRunRecord;
}

export function runVerificationBench(
  plan: MissionPlan,
  scenario: ScenarioPreset,
  nowIso: string = new Date().toISOString(),
): BenchResult {
  const id = `bench-${Date.parse(nowIso).toString(36)}`;
  const run = dryRunMission(plan, scenario);
  const order: CheckGroup[] = ['validation', 'resources', 'detection', 'mitigation'];
  const checks = [
    ...planChecks(plan),
    thresholdCheck(scenario),
    repeatabilityCheck(scenario, run, plan),
    scriptedFaultCheck(scenario, run),
    ...PROCEDURES.flatMap((p) => faultChecks(p, scenario)),
  ].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  return {
    bench: { id, scenario, planId: plan.id, planName: plan.name, startedAtIso: nowIso, checks },
    scenarioRun: {
      ...toMissionRunRecord(run, plan, nowIso),
      id: `run-${id}`,
      startedAtIso: nowIso,
      origin: 'bench',
    },
  };
}

export function countChecks(checks: VerificationCheck[]): Record<CheckStatus, number> {
  const counts = { pass: 0, fail: 0, skipped: 0 };
  for (const c of checks) counts[c.status] += 1;
  return counts;
}

export function serializeBenchExport(bench: BenchRun): string {
  return JSON.stringify(
    {
      format: 'astralab.bench.v1',
      classification: 'SOFTWARE SIMULATION CHECK — NOT PHYSICAL ROVER TESTING OR FLIGHT QUALIFICATION',
      exportedAtIso: new Date().toISOString(),
      bench,
    },
    null,
    2,
  );
}
