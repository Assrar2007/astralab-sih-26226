import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../domain/constants';
import {
  abortSimulation,
  createInitialSimulation,
  injectFault,
  pauseSimulation,
  respondToFault,
  resumeSimulation,
  startSimulation,
  stepSimulation,
  toMissionRunRecord,
  updateSubsystemControl,
} from '../sim/engine';

describe('Deterministic simulation engine', () => {
  const plan = DEFAULT_PLANS[1]!;

  it('transitions cleanly across idle -> running -> paused -> running -> complete/aborted', () => {
    let state = createInitialSimulation(plan, 'nominal_traverse');
    expect(state.status).toBe('idle');

    state = startSimulation(state, plan, '2026-12-30T10:00:00.000Z');
    expect(state.status).toBe('running');
    expect(state.phase).toBe('PRECHECK');

    state = pauseSimulation(state, '2026-12-30T10:00:05.000Z');
    expect(state.status).toBe('paused');

    state = resumeSimulation(state, '2026-12-30T10:00:06.000Z');
    expect(state.status).toBe('running');

    state = abortSimulation(state, '2026-12-30T10:00:10.000Z');
    expect(state.status).toBe('aborted');
    expect(state.phase).toBe('ABORTED');
  });

  it('produces identical telemetry sequences for the same seed and steps', () => {
    const runSequence = () => {
      let s = startSimulation(createInitialSimulation(plan, 'nominal_traverse'), plan, '2026-12-30T10:00:00.000Z');
      for (let i = 0; i < 15; i += 1) {
        s = stepSimulation(s, plan, 2, '2026-12-30T10:00:00.000Z');
      }
      return s;
    };

    const a = runSequence();
    const b = runSequence();
    expect(a.telemetry).toEqual(b.telemetry);
    expect(a.distanceTraveledM).toBe(b.distanceTraveledM);
  });

  it('handles low-battery fault injection and operator mitigation', () => {
    let s = startSimulation(createInitialSimulation(plan, 'nominal_traverse'), plan);
    s = injectFault(s, 'low_battery');
    expect(s.activeFaults).toHaveLength(1);
    expect(s.subsystems.power.status).toBe('warning');
    expect(s.telemetry.batteryPct).toBeLessThan(20);

    const faultId = s.activeFaults[0]!.id;
    s = respondToFault(s, faultId, 'mitigate');
    expect(s.activeFaults).toHaveLength(0);
    expect(s.controls.lowPowerMode).toBe(true);
    expect(s.controls.solarPanelDeployed).toBe(true);
  });

  it('halts drive on mobility fault and restores capped drive after mitigation', () => {
    let s = startSimulation(createInitialSimulation(plan, 'nominal_traverse'), plan);
    s = injectFault(s, 'mobility_fault');
    expect(s.controls.driveEnabled).toBe(false);
    expect(s.phase).toBe('SAFE_HOLD');

    const faultId = s.activeFaults[0]!.id;
    s = respondToFault(s, faultId, 'mitigate');
    expect(s.controls.driveEnabled).toBe(true);
    expect(s.controls.speedLimitPct).toBe(60);
  });

  it('applies subsystem controls and flushes telemetry queue', () => {
    let s = startSimulation(createInitialSimulation(plan, 'nominal_traverse'), plan);
    s = injectFault(s, 'comms_delay');
    s = stepSimulation(s, plan, 2);
    expect(s.telemetry.queueDepth).toBeGreaterThan(0);

    s = updateSubsystemControl(s, { dataFlushRequested: true });
    expect(s.telemetry.queueDepth).toBe(0);
  });

  it('completes a short mission and builds a valid run record', () => {
    let s = startSimulation(createInitialSimulation(plan, 'nominal_traverse'), plan);
    for (let i = 0; i < 80 && s.status === 'running'; i += 1) {
      s = stepSimulation(s, plan, 2);
    }
    expect(s.status).toBe('complete');
    const record = toMissionRunRecord(s, plan);
    expect(record.dataSource).toBe('simulator');
    expect(record.status).toBe('complete');
    expect(record.telemetryHistory.length).toBeGreaterThan(5);
  });
});

