import { z } from 'zod';
import { DEMO_ASSUMPTIONS, WAYPOINT_ACTION_META } from './constants';
import type {
  MissionEstimate,
  MissionPlan,
  MissionRunRecord,
  MissionValidationResult,
  ValidationIssue,
  Waypoint,
} from './types';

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

export const MissionPlanSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2, 'Mission name must be at least 2 characters').max(64),
  objective: z.string().trim().max(280),
  terrainZone: z.string().trim().max(80),
  seed: z.number().int().min(1).max(999999999),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  waypoints: z.array(WaypointSchema).min(1).max(DEMO_ASSUMPTIONS.maxWaypoints),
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

export const PersistedWorkspaceSchema = z.object({
  schemaVersion: z.literal(1),
  plans: z.array(MissionPlanSchema).min(1),
  activePlanId: z.string().min(1),
  runs: z.array(MissionRunRecordSchema),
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

export function calculateDistanceM(a: Pick<Waypoint, 'x' | 'y'>, b: Pick<Waypoint, 'x' | 'y'>): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

export function estimateMissionResources(plan: MissionPlan): MissionEstimate {
  let totalDistanceM = 0;
  let actionDurationSec = 0;
  let actionEnergyWh = 0;
  let solarRecoveryWh = 0;
  let estimatedDataMb = 0;

  for (let i = 0; i < plan.waypoints.length; i += 1) {
    const wp = plan.waypoints[i]!;
    if (i > 0) {
      totalDistanceM += calculateDistanceM(plan.waypoints[i - 1]!, wp);
    }
    const meta = WAYPOINT_ACTION_META[wp.action];
    const hours = wp.durationSec / 3600;
    actionDurationSec += wp.durationSec;
    actionEnergyWh += meta.powerW * hours;
    estimatedDataMb += (meta.dataMbPerMin * wp.durationSec) / 60;
    // Assume moderate average daylight input (~5.5 W) during stationary actions, higher on recharge
    const effectiveSolarW = wp.action === 'solar_recharge' ? DEMO_ASSUMPTIONS.solarMaxInputW * 0.8 : 4.2;
    solarRecoveryWh += effectiveSolarW * hours;
  }

  const transitDurationSec = totalDistanceM / DEMO_ASSUMPTIONS.cruiseSpeedMps;
  const transitHours = transitDurationSec / 3600;
  const transitEnergyWh = DEMO_ASSUMPTIONS.drivePowerW * transitHours;
  solarRecoveryWh += 4.2 * transitHours;

  const estimatedEnergyWh = transitEnergyWh + actionEnergyWh;
  const netEnergyWh = Math.max(0, estimatedEnergyWh - solarRecoveryWh);
  const estimatedBatteryDropPct = Math.min(100, (netEnergyWh / DEMO_ASSUMPTIONS.batteryCapacityWh) * 100);
  const totalDurationSec = transitDurationSec + actionDurationSec;

  const feasible = estimatedBatteryDropPct <= 100 - DEMO_ASSUMPTIONS.recommendedMinBatteryMarginPct;

  return {
    totalDistanceM: Number(totalDistanceM.toFixed(1)),
    transitDurationSec: Math.round(transitDurationSec),
    actionDurationSec: Math.round(actionDurationSec),
    totalDurationSec: Math.round(totalDurationSec),
    estimatedEnergyWh: Number(estimatedEnergyWh.toFixed(2)),
    solarRecoveryWh: Number(solarRecoveryWh.toFixed(2)),
    netEnergyWh: Number(netEnergyWh.toFixed(2)),
    estimatedBatteryDropPct: Number(estimatedBatteryDropPct.toFixed(1)),
    estimatedDataMb: Number(estimatedDataMb.toFixed(2)),
    feasible,
  };
}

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

