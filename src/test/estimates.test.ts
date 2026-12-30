import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS } from '../domain/constants';
import {
  analyzeSensitivity,
  comparePlans,
  DEFAULT_ASSUMPTIONS,
  estimateMissionResources,
  routeLengthInHazardM,
} from '../domain/estimates';
import { payloadDrawW, PAYLOAD_CATALOG } from '../domain/payloads';
import { parseMissionPlanImport, validateMissionPlan } from '../domain/validation';
import { dryRunMission } from '../sim/verification';
import type { Hazard, MissionPlan } from '../domain/types';

const [crater, short] = DEFAULT_PLANS as [MissionPlan, MissionPlan];

describe('Estimates and plan comparison', () => {
  it('computes distance and duration from first principles', () => {
    const plan: MissionPlan = {
      ...short,
      waypoints: [
        { ...short.waypoints[0]!, x: 0, y: 0, durationSec: 10 },
        { ...short.waypoints[1]!, x: 30, y: 40, durationSec: 20 },
      ],
    };
    const e = estimateMissionResources(plan, { ...DEFAULT_ASSUMPTIONS, speedMps: 0.5, commsDelaySec: 3 });
    expect(e.totalDistanceM).toBe(50);
    expect(e.transitDurationSec).toBe(100);
    expect(e.holdDurationSec).toBe(12);
    expect(e.totalDurationSec).toBe(142);
  });

  it('compares plans in order on the same assumptions', () => {
    const assumptions = { ...DEFAULT_ASSUMPTIONS, slopeDeg: 5 };
    const rows = comparePlans([crater, short], assumptions);
    expect(rows.map((r) => r.plan.id)).toEqual([crater.id, short.id]);
    expect(rows[0]!.estimate).toEqual(estimateMissionResources(crater, assumptions));
    expect(rows[0]!.estimate.totalDistanceM).toBeGreaterThan(rows[1]!.estimate.totalDistanceM);
  });

  it('raises net energy with slope, mass, and comms delay', () => {
    // Comms holds are solar neutral in this model (4.2 W base vs 4.2 W solar), so check gross energy there.
    for (const row of analyzeSensitivity(crater)) {
      if (row.key === 'slopeDeg' || row.key === 'extraMassKg') {
        expect(row.high.netEnergyWh).toBeGreaterThan(row.low.netEnergyWh);
      }
      if (row.key === 'commsDelaySec') {
        expect(row.high.estimatedEnergyWh).toBeGreaterThan(row.low.estimatedEnergyWh);
        expect(row.high.totalDurationSec).toBeGreaterThan(row.low.totalDurationSec);
      }
    }
  });

  it('measures how much of a route crosses a hazard', () => {
    const waypoints = [
      { ...short.waypoints[0]!, x: 0, y: 50 },
      { ...short.waypoints[1]!, x: 100, y: 50 },
    ];
    const hazard: Hazard = { id: 'h', label: 'Rocks', kind: 'rough_ground', x: 50, y: 50, radiusM: 10 };
    expect(routeLengthInHazardM(waypoints, hazard)).toBe(20);
    expect(routeLengthInHazardM(waypoints, { ...hazard, y: 80 })).toBe(0);
    expect(routeLengthInHazardM(waypoints, { ...hazard, x: 0 })).toBe(10);
  });
});

describe('Payload budget', () => {
  it('adds mass, energy, and data when a payload is fitted', () => {
    const before = estimateMissionResources(crater);
    const after = estimateMissionResources({ ...crater, payloadIds: ['terrain_camera'] });
    expect(after.payloadMassKg).toBe(0.35);
    expect(after.netEnergyWh).toBeGreaterThan(before.netEnergyWh);
    // 12 MB/min during the 16 s survey and 14 s panorama
    expect(after.payloadDataMb).toBe(6);
    expect(after.estimatedDataMb).toBeCloseTo(before.estimatedDataMb + 6, 2);
  });

  it('only draws active power during matching actions outside Low-Power Mode', () => {
    const { standbyPowerW, activePowerW } = PAYLOAD_CATALOG.terrain_camera;
    expect(payloadDrawW(['terrain_camera'], 'navigate', false)).toBe(standbyPowerW);
    expect(payloadDrawW(['terrain_camera'], 'photo_panorama', false)).toBe(standbyPowerW + activePowerW);
    expect(payloadDrawW(['terrain_camera'], 'photo_panorama', true)).toBe(standbyPowerW);
  });

  it('rejects an overweight deck and warns about a payload that never records', () => {
    const heavy = validateMissionPlan({
      ...crater,
      payloadIds: ['env_sensor_pack', 'terrain_camera', 'sample_observation_log'],
    });
    expect(heavy.valid).toBe(false);
    const idle = validateMissionPlan({ ...short, payloadIds: ['sample_observation_log'] });
    expect(idle.valid).toBe(true);
    expect(idle.issues.some((i) => i.field === 'payloadIds' && i.severity === 'warning')).toBe(true);
  });

  it('logs one simulated observation per matching waypoint and lowers simulated battery', () => {
    const fitted: MissionPlan = { ...crater, payloadIds: ['env_sensor_pack'] };
    const run = dryRunMission(fitted, 'nominal_traverse');
    expect(run.status).toBe('complete');
    expect(run.observations.map((o) => o.waypointLabel)).toEqual(['Ridge Outcrop', 'Basalt Trench']);
    expect(run.observations.every((o) => o.source === 'simulator')).toBe(true);
    expect(run.telemetry.batteryPct).toBeLessThan(
      dryRunMission(crater, 'nominal_traverse').telemetry.batteryPct,
    );
  });

  it('marks observations as held while the sensor bus is faulted', () => {
    const run = dryRunMission({ ...crater, payloadIds: ['env_sensor_pack'] }, 'sensor_dropout');
    expect(run.observations.at(-1)?.quality).toBe('held');
  });

  it('imports plan files written before payloads and hazards existed', () => {
    const legacy: Record<string, unknown> = { ...crater };
    delete legacy.payloadIds;
    delete legacy.hazards;
    const result = parseMissionPlanImport(JSON.stringify(legacy));
    expect(result.ok && result.plan.payloadIds).toEqual([]);
    const bad = parseMissionPlanImport(JSON.stringify({ ...crater, payloadIds: ['laser'] }));
    expect(bad.ok).toBe(false);
  });
});
