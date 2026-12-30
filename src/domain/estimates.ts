import { DEMO_ASSUMPTIONS as A, WAYPOINT_ACTION_META } from './constants';
import { PAYLOAD_CATALOG, isPayloadActive, totalPayloadMassKg } from './payloads';
import type { Hazard, MissionEstimate, MissionPlan, Waypoint } from './types';

/** Inputs a student can vary in Mission Analysis. Defaults match the planner. */
export interface AnalysisAssumptions {
  speedMps: number;
  /** Mass carried in addition to the fitted payloads */
  extraMassKg: number;
  /** Uniform uphill grade applied to the whole route */
  slopeDeg: number;
  /** Round-trip comms delay */
  commsDelaySec: number;
}

export const DEFAULT_ASSUMPTIONS: AnalysisAssumptions = {
  speedMps: A.cruiseSpeedMps,
  extraMassKg: 0,
  slopeDeg: 0,
  commsDelaySec: 0,
};

/** Constants that exist only for the analysis model, not in the live simulator. */
export const ANALYSIS_CONSTANTS = {
  gravityMps2: 9.81,
  drivetrainEfficiency: 0.5,
  confirmationsPerWaypoint: 2,
} as const;

export const ASSUMPTION_RANGES: Record<
  keyof AnalysisAssumptions,
  { label: string; unit: string; min: number; max: number; step: number; help: string }
> = {
  speedMps: {
    label: 'Drive speed',
    unit: 'm/s',
    min: 0.15,
    max: 0.75,
    step: 0.05,
    help: 'Drive power scales linearly with speed, as in the simulator.',
  },
  extraMassKg: {
    label: 'Extra payload mass',
    unit: 'kg',
    min: 0,
    max: 2,
    step: 0.1,
    help: 'Added to the fitted payloads. Drive power scales with total mass.',
  },
  slopeDeg: {
    label: 'Uphill slope',
    unit: '°',
    min: 0,
    max: 15,
    step: 1,
    help: 'Treats the whole route as one uniform climb, which is a worst case.',
  },
  commsDelaySec: {
    label: 'Round-trip comms delay',
    unit: 's',
    min: 0,
    max: 60,
    step: 1,
    help: `The rover holds for ${ANALYSIS_CONSTANTS.confirmationsPerWaypoint} confirmations at each waypoint.`,
  },
};

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export function calculateDistanceM(
  a: Pick<Waypoint, 'x' | 'y'>,
  b: Pick<Waypoint, 'x' | 'y'>,
): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function routeDistanceM(waypoints: Waypoint[]): number {
  return waypoints.reduce(
    (sum, wp, i) => (i === 0 ? 0 : sum + calculateDistanceM(waypoints[i - 1]!, wp)),
    0,
  );
}

/** Drive power multiplier for carried mass. Shared by the estimates and the simulator. */
export function driveMassFactor(payloadMassKg: number): number {
  return (A.roverMassKg + payloadMassKg) / A.roverMassKg;
}

function drivePowerW(massKg: number, s: AnalysisAssumptions): number {
  const level = A.drivePowerW * (s.speedMps / A.cruiseSpeedMps) * driveMassFactor(massKg);
  const climb =
    ((A.roverMassKg + massKg) *
      ANALYSIS_CONSTANTS.gravityMps2 *
      Math.sin((s.slopeDeg * Math.PI) / 180) *
      s.speedMps) /
    ANALYSIS_CONSTANTS.drivetrainEfficiency;
  return level + climb;
}

export function estimateMissionResources(
  plan: MissionPlan,
  assumptions: AnalysisAssumptions = DEFAULT_ASSUMPTIONS,
): MissionEstimate {
  const distanceM = routeDistanceM(plan.waypoints);
  const payloadMassKg = totalPayloadMassKg(plan.payloadIds) + assumptions.extraMassKg;

  let actionSec = 0;
  let actionWh = 0;
  let solarWh = 0;
  let dataMb = 0;
  let payloadWh = 0;
  let payloadDataMb = 0;
  for (const wp of plan.waypoints) {
    const meta = WAYPOINT_ACTION_META[wp.action];
    const hours = wp.durationSec / 3600;
    actionSec += wp.durationSec;
    actionWh += meta.powerW * hours;
    dataMb += (meta.dataMbPerMin * wp.durationSec) / 60;
    solarWh +=
      (wp.action === 'solar_recharge' ? A.solarMaxInputW * 0.8 : A.averageSolarOffsetW) * hours;
    for (const id of plan.payloadIds) {
      if (!isPayloadActive(id, wp.action)) continue;
      payloadWh += PAYLOAD_CATALOG[id].activePowerW * hours;
      payloadDataMb += (PAYLOAD_CATALOG[id].dataMbPerMin * wp.durationSec) / 60;
    }
  }

  const transitSec = distanceM / assumptions.speedMps;
  const holdSec =
    plan.waypoints.length * ANALYSIS_CONSTANTS.confirmationsPerWaypoint * assumptions.commsDelaySec;
  const totalSec = transitSec + actionSec + holdSec;

  const transitWh = ((A.basePowerW + drivePowerW(payloadMassKg, assumptions)) * transitSec) / 3600;
  const holdWh = (A.basePowerW * holdSec) / 3600;
  solarWh += (A.averageSolarOffsetW * (transitSec + holdSec)) / 3600;
  for (const id of plan.payloadIds) {
    payloadWh += (PAYLOAD_CATALOG[id].standbyPowerW * totalSec) / 3600;
  }

  const grossWh = transitWh + actionWh + holdWh + payloadWh;
  const netWh = Math.max(0, grossWh - solarWh);
  const dropPct = Math.min(100, (netWh / A.batteryCapacityWh) * 100);

  return {
    totalDistanceM: round(distanceM, 1),
    transitDurationSec: Math.round(transitSec),
    actionDurationSec: Math.round(actionSec),
    holdDurationSec: Math.round(holdSec),
    totalDurationSec: Math.round(totalSec),
    estimatedEnergyWh: round(grossWh, 2),
    transitEnergyWh: round(transitWh, 3),
    actionEnergyWh: round(actionWh, 3),
    holdEnergyWh: round(holdWh, 3),
    payloadEnergyWh: round(payloadWh, 3),
    solarRecoveryWh: round(solarWh, 2),
    netEnergyWh: round(netWh, 2),
    estimatedBatteryDropPct: round(dropPct, 1),
    estimatedDataMb: round(dataMb + payloadDataMb, 2),
    payloadDataMb: round(payloadDataMb, 2),
    payloadMassKg: round(payloadMassKg, 2),
    feasible: dropPct <= 100 - A.recommendedMinBatteryMarginPct,
  };
}

export interface EstimateExplanation {
  metric: string;
  result: string;
  method: string;
}

/** Plain-language working for each estimate, with the current values substituted in. */
export function explainEstimate(
  plan: MissionPlan,
  s: AnalysisAssumptions = DEFAULT_ASSUMPTIONS,
): EstimateExplanation[] {
  const e = estimateMissionResources(plan, s);
  const drive = drivePowerW(e.payloadMassKg, s);
  return [
    {
      metric: 'Route distance',
      result: `${e.totalDistanceM} m`,
      method: `Sum of straight lines between ${plan.waypoints.length} waypoints. Detours around obstacles are not modeled.`,
    },
    {
      metric: 'Duration',
      result: `${e.totalDurationSec} s`,
      method: `${e.transitDurationSec} s driving (${e.totalDistanceM} m ÷ ${s.speedMps.toFixed(2)} m/s) + ${e.actionDurationSec} s waypoint dwell + ${e.holdDurationSec} s comms holds (${plan.waypoints.length} waypoints × ${ANALYSIS_CONSTANTS.confirmationsPerWaypoint} × ${s.commsDelaySec} s).`,
    },
    {
      metric: 'Driving energy',
      result: `${e.transitEnergyWh} Wh`,
      method: `(${A.basePowerW} W base + ${drive.toFixed(1)} W drive) × ${e.transitDurationSec} s. Drive starts from ${A.drivePowerW} W at ${A.cruiseSpeedMps} m/s, scaled for speed and for ${(A.roverMassKg + e.payloadMassKg).toFixed(2)} kg total mass, plus climb power on a ${s.slopeDeg}° slope at ${ANALYSIS_CONSTANTS.drivetrainEfficiency * 100}% drivetrain efficiency.`,
    },
    {
      metric: 'Waypoint energy',
      result: `${e.actionEnergyWh} Wh`,
      method: 'Each action’s demo power draw × its dwell time.',
    },
    {
      metric: 'Payload energy',
      result: `${e.payloadEnergyWh} Wh`,
      method:
        plan.payloadIds.length === 0
          ? 'No payload is fitted.'
          : 'Standby draw for the whole mission + active draw during matching waypoint actions.',
    },
    {
      metric: 'Comms hold energy',
      result: `${e.holdEnergyWh} Wh`,
      method: `${A.basePowerW} W base × ${e.holdDurationSec} s waiting for confirmations.`,
    },
    {
      metric: 'Solar offset',
      result: `−${e.solarRecoveryWh} Wh`,
      method: `Assumed ${A.averageSolarOffsetW} W average, or ${(A.solarMaxInputW * 0.8).toFixed(1)} W during a recharge hold. Dust, shade, and panel angle are not modeled.`,
    },
    {
      metric: 'Battery drop',
      result: `${e.estimatedBatteryDropPct}%`,
      method: `${e.netEnergyWh} Wh net ÷ ${A.batteryCapacityWh} Wh assumed pack. The plan must keep a ${A.recommendedMinBatteryMarginPct}% reserve from a full charge.`,
    },
    {
      metric: 'Data volume',
      result: `${e.estimatedDataMb} MB`,
      method: `Each action’s data rate × dwell, including ${e.payloadDataMb} MB from payloads. Log allocation is ${A.storageCapacityMb} MB.`,
    },
  ];
}

export interface PlanComparisonRow {
  plan: MissionPlan;
  estimate: MissionEstimate;
}

export function comparePlans(
  plans: MissionPlan[],
  assumptions: AnalysisAssumptions = DEFAULT_ASSUMPTIONS,
): PlanComparisonRow[] {
  return plans.map((plan) => ({ plan, estimate: estimateMissionResources(plan, assumptions) }));
}

export interface SensitivityRow {
  key: keyof AnalysisAssumptions;
  low: MissionEstimate;
  high: MissionEstimate;
}

/** Moves one assumption at a time to each end of its range, holding the others as set. */
export function analyzeSensitivity(
  plan: MissionPlan,
  assumptions: AnalysisAssumptions = DEFAULT_ASSUMPTIONS,
): SensitivityRow[] {
  return (Object.keys(ASSUMPTION_RANGES) as Array<keyof AnalysisAssumptions>).map((key) => ({
    key,
    low: estimateMissionResources(plan, { ...assumptions, [key]: ASSUMPTION_RANGES[key].min }),
    high: estimateMissionResources(plan, { ...assumptions, [key]: ASSUMPTION_RANGES[key].max }),
  }));
}

/** Length of the straight-line route that falls inside a hazard circle. */
export function routeLengthInHazardM(waypoints: Waypoint[], hazard: Hazard): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i += 1) {
    const a = waypoints[i - 1]!;
    const b = waypoints[i]!;
    const length = calculateDistanceM(a, b);
    if (length === 0) continue;
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    const along = (hazard.x - a.x) * ux + (hazard.y - a.y) * uy;
    const offsetSq = (hazard.x - a.x) ** 2 + (hazard.y - a.y) ** 2 - along ** 2;
    const halfSq = hazard.radiusM ** 2 - offsetSq;
    if (halfSq <= 0) continue;
    const half = Math.sqrt(halfSq);
    total += Math.max(0, Math.min(length, along + half) - Math.max(0, along - half));
  }
  return round(total, 1);
}
