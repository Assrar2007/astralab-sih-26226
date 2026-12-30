import { z } from 'zod';
import { DEMO_ASSUMPTIONS } from './constants';
import { calculateDistanceM, estimateMissionResources } from './estimates';
import { findIdlePayloads, PAYLOAD_CATALOG, totalPayloadMassKg } from './payloads';
import type {
  MissionPlan,
  MissionRunRecord,
  MissionValidationResult,
  ValidationIssue,
} from './types';

export { calculateDistanceM, estimateMissionResources };

export const WaypointActionSchema = z.enum([
  'navigate',
  'survey_scan',
  'soil_sample',
  'photo_panorama',
  'relay_comms',
  'solar_recharge',
]);

export const WaypointSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1, 'Waypoint label is required').max(48),
  x: z.number().finite().min(0).max(DEMO_ASSUMPTIONS.gridSizeM),
  y: z.number().finite().min(0).max(DEMO_ASSUMPTIONS.gridSizeM),
  action: WaypointActionSchema,
  durationSec: z.number().finite().min(1).max(300),
  notes: z.string().max(240),
});

export const PayloadIdSchema = z.enum([
  'env_sensor_pack',
  'terrain_camera',
  'sample_observation_log',
]);

export const HazardSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1, 'Hazard label is required').max(48),
  kind: z.enum(['rough_ground', 'steep_slope', 'comms_shadow', 'keep_out']),
  x: z.number().finite().min(0).max(DEMO_ASSUMPTIONS.gridSizeM),
  y: z.number().finite().min(0).max(DEMO_ASSUMPTIONS.gridSizeM),
  radiusM: z.number().finite().min(1).max(40),
});

export const ObservationSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['payload', 'operator_note']),
  source: z.enum(['simulator', 'operator']),
  payloadId: PayloadIdSchema.nullable(),
  timestampSec: z.number().finite().min(0),
  waypointLabel: z.string().nullable(),
  positionX: z.number().finite(),
  positionY: z.number().finite(),
  quality: z.enum(['simulated', 'held', 'note']),
  readings: z.array(z.object({ label: z.string(), value: z.string() })),
  note: z.string().max(400),
});

export const MissionPlanSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2, 'Mission name must be at least 2 characters').max(64),
  objective: z.string().trim().max(280),
  terrainZone: z.string().trim().max(80),
  seed: z.number().int().min(1).max(999999999),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  waypoints: z.array(WaypointSchema).min(1).max(DEMO_ASSUMPTIONS.maxWaypoints),
  // Defaults keep plan files and workspaces from before payloads/hazards importable.
  payloadIds: z
    .array(PayloadIdSchema)
    .refine((ids) => new Set(ids).size === ids.length, 'Each payload can be fitted once')
    .default([]),
  hazards: z.array(HazardSchema).max(12).default([]),
});

export const ScenarioPresetSchema = z.enum([
  'nominal_traverse',
  'dusty_ridge_power',
  'comms_shadow',
  'sensor_dropout',
]);

export const TelemetrySampleSchema = z.object({
  timestampSec: z.number().finite(),
  source: z.enum(['simulator', 'hardware_disconnected']),
  phase: z.enum([
    'STANDBY',
    'PRECHECK',
    'TRANSIT',
    'SAMPLING',
    'TRANSMIT',
    'SAFE_HOLD',
    'COMPLETE',
    'ABORTED',
  ]),
  positionX: z.number().finite(),
  positionY: z.number().finite(),
  headingDeg: z.number().finite(),
  speedMps: z.number().finite(),
  pitchDeg: z.number().finite(),
  rollDeg: z.number().finite(),
  batteryPct: z.number().finite(),
  batteryVoltageV: z.number().finite(),
  currentDrawA: z.number().finite(),
  solarInputW: z.number().finite(),
  internalTempC: z.number().finite(),
  ambientTempC: z.number().finite(),
  pressureHpa: z.number().finite(),
  radiationUsvH: z.number().finite(),
  humidityPct: z.number().finite(),
  signalStrengthDbm: z.number().finite(),
  packetLossPct: z.number().finite(),
  commsLatencyMs: z.number().finite(),
  uplinkKbps: z.number().finite(),
  downlinkKbps: z.number().finite(),
  cpuLoadPct: z.number().finite(),
  memoryUsedPct: z.number().finite(),
  storageUsedMb: z.number().finite(),
  queueDepth: z.number().finite(),
  wheelRpm: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  wheelTempC: z.number().finite(),
  motorTorqueNm: z.number().finite(),
});

export const MissionEventSchema = z.object({
  id: z.string(),
  timestampSec: z.number().finite(),
  wallTimeIso: z.string(),
  severity: z.enum(['info', 'warning', 'fault', 'action']),
  subsystem: z.enum(['power', 'mobility', 'sensors', 'comms', 'computing', 'mission']),
  code: z.string(),
  message: z.string(),
  detail: z.string().optional(),
});

export const MissionRunRecordSchema = z.object({
  id: z.string().min(1),
  planId: z.string().min(1),
  planName: z.string().min(1),
  objective: z.string(),
  scenario: ScenarioPresetSchema,
  dataSource: z.enum(['simulator', 'hardware_disconnected']),
  status: z.enum(['complete', 'aborted', 'in_progress']),
  startedAtIso: z.string(),
  endedAtIso: z.string(),
  elapsedSec: z.number().finite().min(0),
  distanceTraveledM: z.number().finite().min(0),
  finalBatteryPct: z.number().finite().min(0).max(100),
  warningCount: z.number().int().min(0),
  faultCount: z.number().int().min(0),
  planSnapshot: MissionPlanSchema,
  telemetryHistory: z.array(TelemetrySampleSchema),
  events: z.array(MissionEventSchema),
  observations: z.array(ObservationSchema).default([]),
  origin: z.enum(['mission', 'bench']).default('mission'),
  isDemoSeed: z.boolean().optional(),
});

export const AppSettingsSchema = z.object({
  unitSystem: z.enum(['metric', 'imperial']),
  simulationSpeed: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  defaultScenario: ScenarioPresetSchema,
  hardwareEndpointUrl: z.string().max(200),
  hardwareProtocol: z.enum(['serial_ndjson', 'websocket_json', 'http_poll']),
  team: z.object({
    teamName: z.string().min(1).max(80),
    institution: z.string().max(120),
    problemStatementId: z.string().max(32),
    prototypeName: z.string().max(100),
    contactNote: z.string().max(240),
  }),
});

export const VerificationCheckSchema = z.object({
  id: z.string().min(1),
  group: z.enum(['validation', 'resources', 'detection', 'mitigation']),
  title: z.string(),
  procedure: z.string(),
  expected: z.string(),
  observed: z.string(),
  status: z.enum(['pass', 'fail', 'skipped']),
});

export const BenchRunSchema = z.object({
  id: z.string().min(1),
  scenario: ScenarioPresetSchema,
  planId: z.string().min(1),
  planName: z.string(),
  startedAtIso: z.string(),
  checks: z.array(VerificationCheckSchema),
});

export const PersistedWorkspaceSchema = z.object({
  schemaVersion: z.literal(2),
  plans: z.array(MissionPlanSchema).min(1),
  activePlanId: z.string().min(1),
  runs: z.array(MissionRunRecordSchema),
  benchRuns: z.array(BenchRunSchema),
  settings: AppSettingsSchema,
});

export const HardwareTelemetryPacketSchema = z.object({
  schema: z.literal('astralab.telemetry.v1'),
  deviceId: z.string().min(1).max(64),
  sequence: z.number().int().min(0),
  timestampMs: z.number().int().positive(),
  batteryVoltageV: z.number().finite().min(0).max(30),
  batteryPct: z.number().finite().min(0).max(100),
  currentDrawA: z.number().finite().min(-5).max(30),
  internalTempC: z.number().finite().min(-60).max(120),
  ambientTempC: z.number().finite().min(-100).max(120),
  pressureHpa: z.number().finite().min(0).max(1500).optional(),
  humidityPct: z.number().finite().min(0).max(100).optional(),
  headingDeg: z.number().finite().min(0).max(360).optional(),
  pitchDeg: z.number().finite().min(-90).max(90).optional(),
  rollDeg: z.number().finite().min(-90).max(90).optional(),
  signalStrengthDbm: z.number().finite().min(-140).max(10).optional(),
  wheelRpm: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  positionX: z.number().finite().optional(),
  positionY: z.number().finite().optional(),
  faultCodes: z.array(z.string()).optional(),
});

export const MissionPlanExportSchema = z.object({
  format: z.literal('astralab.mission-plan.v1'),
  exportedAtIso: z.string(),
  simulatedModelNote: z.string(),
  plan: MissionPlanSchema,
});

export function validateMissionPlan(plan: MissionPlan): MissionValidationResult {
  const issues: ValidationIssue[] = [];
  const parsed = MissionPlanSchema.safeParse(plan);

  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        severity: 'error',
        field: err.path.join('.') || 'plan',
        message: err.message,
      });
    }
  }

  if (plan.waypoints.length < 2) {
    issues.push({
      severity: 'warning',
      field: 'waypoints',
      message: 'Add at least 2 waypoints to demonstrate rover traverse and odometry.',
    });
  }

  const seenCoords = new Map<string, string>();
  for (let i = 0; i < plan.waypoints.length; i += 1) {
    const wp = plan.waypoints[i]!;
    if (i > 0) {
      const prev = plan.waypoints[i - 1]!;
      const dist = calculateDistanceM(prev, wp);
      if (dist < 1) {
        issues.push({
          severity: 'warning',
          field: `waypoints.${i}`,
          message: `"${wp.label}" is less than 1 m from "${prev.label}" (minimal traverse segment).`,
        });
      }
    }
    const coordKey = `${Math.round(wp.x)},${Math.round(wp.y)}`;
    if (seenCoords.has(coordKey)) {
      issues.push({
        severity: 'warning',
        field: `waypoints.${i}`,
        message: `"${wp.label}" shares grid coordinates with "${seenCoords.get(coordKey)}".`,
      });
    } else {
      seenCoords.set(coordKey, wp.label);
    }
  }

  const payloadMassKg = totalPayloadMassKg(plan.payloadIds);
  if (payloadMassKg > DEMO_ASSUMPTIONS.payloadCapacityKg) {
    issues.push({
      severity: 'error',
      field: 'payloadIds',
      message: `Payload mass (${payloadMassKg.toFixed(2)} kg) exceeds the assumed ${DEMO_ASSUMPTIONS.payloadCapacityKg.toFixed(1)} kg deck limit.`,
    });
  }
  for (const id of findIdlePayloads(plan)) {
    issues.push({
      severity: 'warning',
      field: 'payloadIds',
      message: `${PAYLOAD_CATALOG[id].label} is fitted but no waypoint action activates it.`,
    });
  }

  const estimate = estimateMissionResources(plan);

  if (estimate.estimatedBatteryDropPct > 100 - DEMO_ASSUMPTIONS.recommendedMinBatteryMarginPct) {
    issues.push({
      severity: 'error',
      field: 'energy',
      message: `Estimated net battery drop (${estimate.estimatedBatteryDropPct}%) exceeds the ${100 - DEMO_ASSUMPTIONS.recommendedMinBatteryMarginPct}% safe reserve budget.`,
    });
  } else if (estimate.estimatedBatteryDropPct > 45) {
    issues.push({
      severity: 'warning',
      field: 'energy',
      message: `Estimated net battery drop is high (${estimate.estimatedBatteryDropPct}%). Consider adding a Solar Recharge Hold.`,
    });
  }

  if (estimate.estimatedDataMb > DEMO_ASSUMPTIONS.storageCapacityMb * 0.8) {
    issues.push({
      severity: 'warning',
      field: 'storage',
      message: `Projected data (${estimate.estimatedDataMb} MB) approaches the ${DEMO_ASSUMPTIONS.storageCapacityMb} MB demo log allocation.`,
    });
  }

  if (estimate.totalDistanceM > 220) {
    issues.push({
      severity: 'warning',
      field: 'distance',
      message: `Total traverse (${estimate.totalDistanceM} m) is long for a short student demo. Expect longer simulation runtime.`,
    });
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    estimate,
  };
}

export function serializeMissionPlanExport(plan: MissionPlan): string {
  const payload = {
    format: 'astralab.mission-plan.v1' as const,
    exportedAtIso: new Date().toISOString(),
    simulatedModelNote:
      'AstraLab educational rover mission plan (SIH 26226 prototype). Coordinates are local 0-100m grid units, not real planetary coordinates.',
    plan,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseMissionPlanImport(
  rawJson: string,
): { ok: true; plan: MissionPlan } | { ok: false; error: string } {
  if (!rawJson.trim()) {
    return { ok: false, error: 'The provided JSON content is empty.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please check the file formatting.' };
  }

  const envelope = MissionPlanExportSchema.safeParse(parsed);
  if (envelope.success) {
    return { ok: true, plan: envelope.data.plan };
  }

  const barePlan = MissionPlanSchema.safeParse(parsed);
  if (barePlan.success) {
    return { ok: true, plan: barePlan.data };
  }

  return {
    ok: false,
    error:
      'Unsupported mission plan format. Expected an AstraLab "astralab.mission-plan.v1" export with valid waypoints (0–100 m grid).',
  };
}

export function serializeMissionReportExport(run: MissionRunRecord): string {
  const payload = {
    format: 'astralab.mission-report.v1' as const,
    classification: 'PROTOTYPE / SIMULATION RECORD — NOT REAL SPACECRAFT DATA',
    exportedAtIso: new Date().toISOString(),
    disclaimer:
      'Generated by AstraLab student demonstrator for SIH Problem Statement 26226. All telemetry values marked "simulator" are mathematically modeled for education.',
    run,
  };
  return JSON.stringify(payload, null, 2);
}

