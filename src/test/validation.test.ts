import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../domain/constants';
import {
  estimateMissionResources,
  parseMissionPlanImport,
  serializeMissionPlanExport,
  validateMissionPlan,
} from '../domain/validation';
import type { MissionPlan } from '../domain/types';

describe('Mission validation & import/export', () => {
  it('validates the default demo mission plan with positive resource estimates', () => {
    const plan = DEFAULT_PLANS[0]!;
    const result = validateMissionPlan(plan);
    expect(result.valid).toBe(true);
    expect(result.estimate.totalDistanceM).toBeGreaterThan(50);
    expect(result.estimate.totalDurationSec).toBeGreaterThan(100);
    expect(result.estimate.estimatedDataMb).toBeGreaterThan(0);
  });

  it('flags an invalid mission plan with out-of-range coordinates or short name', () => {
    const badPlan: MissionPlan = {
      ...DEFAULT_PLANS[0]!,
      name: 'X',
      waypoints: [
        {
          id: 'bad-1',
          label: 'Outside Grid',
          x: 150,
          y: -10,
          action: 'navigate',
          durationSec: 5,
          notes: '',
        },
      ],
    };
    const result = validateMissionPlan(badPlan);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('warns on duplicate waypoint coordinates', () => {
    const plan: MissionPlan = {
      ...DEFAULT_PLANS[1]!,
      waypoints: [
        { id: 'w1', label: 'A', x: 20, y: 20, action: 'navigate', durationSec: 5, notes: '' },
        { id: 'w2', label: 'B', x: 20, y: 20, action: 'survey_scan', durationSec: 10, notes: '' },
      ],
    };
    const result = validateMissionPlan(plan);
    expect(result.valid).toBe(true);
    expect(result.issues.some((i) => i.severity === 'warning')).toBe(true);
  });

  it('round-trips mission plan export and import cleanly', () => {
    const plan = DEFAULT_PLANS[0]!;
    const exported = serializeMissionPlanExport(plan);
    const imported = parseMissionPlanImport(exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.plan.name).toBe(plan.name);
      expect(imported.plan.waypoints).toHaveLength(plan.waypoints.length);
    }
  });

  it('safely rejects corrupted or unsupported JSON imports', () => {
    expect(parseMissionPlanImport('{not valid json').ok).toBe(false);
    expect(parseMissionPlanImport('{"hello":"world"}').ok).toBe(false);
    expect(parseMissionPlanImport('').ok).toBe(false);
  });

  it('computes lower net energy when solar recharge hold is included', () => {
    const base = DEFAULT_PLANS[1]!;
    const est = estimateMissionResources(base);
    expect(est.solarRecoveryWh).toBeGreaterThan(0);
    expect(est.netEnergyWh).toBeLessThanOrEqual(est.estimatedEnergyWh);
  });
});

