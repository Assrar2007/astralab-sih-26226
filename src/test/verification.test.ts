import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS, SCENARIO_META } from '../domain/constants';
import { BenchRunSchema, MissionRunRecordSchema } from '../domain/validation';
import { createInitialSimulation, injectFault, respondToFault, startSimulation, stepSimulation } from '../sim/engine';
import { countChecks, dryRunMission, runVerificationBench } from '../sim/verification';
import type { MissionPlan, ScenarioPreset } from '../domain/types';

const plan = DEFAULT_PLANS[0]!;
const NOW = '2026-12-30T10:00:00.000Z';

describe('Verification bench', () => {
  it.each(Object.keys(SCENARIO_META) as ScenarioPreset[])('passes every check for %s', (scenario) => {
    const { bench } = runVerificationBench(plan, scenario, NOW);
    expect(bench.checks.filter((c) => c.status !== 'pass')).toEqual([]);
    for (const type of ['low_battery', 'sensor_unavailable', 'comms_delay', 'mobility_fault']) {
      expect(bench.checks.filter((c) => c.id.endsWith(`-${type}`))).toHaveLength(4);
    }
  });

  it('gives identical results on rerun', () => {
    expect(runVerificationBench(plan, 'comms_shadow', NOW).bench).toEqual(
      runVerificationBench(plan, 'comms_shadow', NOW).bench,
    );
  });

  it('reports a failure for a bad plan instead of hiding it', () => {
    const overweight: MissionPlan = {
      ...plan,
      payloadIds: ['env_sensor_pack', 'terrain_camera', 'sample_observation_log'],
    };
    const { bench } = runVerificationBench(overweight, 'nominal_traverse', NOW);
    expect(bench.checks.find((c) => c.id === 'plan-valid')?.status).toBe('fail');
    expect(countChecks(bench.checks).fail).toBe(1);
  });

  it('skips the scripted fault when the mission ends first', () => {
    const tiny: MissionPlan = { ...plan, waypoints: [plan.waypoints[0]!] };
    const { bench } = runVerificationBench(tiny, 'sensor_dropout', NOW);
    expect(bench.checks.find((c) => c.id === 'det-script')?.status).toBe('skipped');
  });

  it('produces records that pass the persistence schemas', () => {
    const { bench, scenarioRun } = runVerificationBench(plan, 'sensor_dropout', NOW);
    expect(BenchRunSchema.safeParse(bench).success).toBe(true);
    expect(MissionRunRecordSchema.safeParse(scenarioRun).success).toBe(true);
    expect(scenarioRun.origin).toBe('bench');
  });
});

describe('Battery fault regressions', () => {
  it('does not re-raise a mitigated low battery warning on the next tick', () => {
    let s = startSimulation(createInitialSimulation(plan), plan);
    s = injectFault(s, 'low_battery');
    s = respondToFault(s, s.activeFaults[0]!.id, 'mitigate');
    for (let i = 0; i < 5; i += 1) s = stepSimulation(s, plan, 1);
    expect(s.activeFaults).toHaveLength(0);
  });

  it('warns again when the battery falls through the critical level', () => {
    let s = startSimulation(createInitialSimulation(plan), plan);
    for (let i = 0; i < 9; i += 1) s = stepSimulation(s, plan, 1);
    s = { ...s, telemetry: { ...s.telemetry, batteryPct: 12 } };
    for (let i = 0; i < 5; i += 1) s = stepSimulation(s, plan, 1);
    expect(s.activeFaults.map((f) => f.type)).toEqual(['low_battery']);
  });

  it('ends the run as aborted when the battery is empty', () => {
    const run = dryRunMission(plan, 'dusty_ridge_power');
    expect(run.status).toBe('aborted');
    expect(run.telemetry.phase).toBe('ABORTED');
    expect(run.events[0]?.code).toBe('BATT_DEPLETED');
  });
});
