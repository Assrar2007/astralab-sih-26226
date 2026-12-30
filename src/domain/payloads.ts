import type {
  MissionPlan,
  Observation,
  PayloadId,
  SubsystemId,
  TelemetrySample,
  Waypoint,
  WaypointAction,
} from './types';

export interface PayloadSpec {
  id: PayloadId;
  label: string;
  description: string;
  massKg: number;
  /** Drawn for the whole mission once fitted */
  standbyPowerW: number;
  /** Drawn on top of standby while an activating waypoint action runs */
  activePowerW: number;
  dataMbPerMin: number;
  dependsOn: SubsystemId[];
  activatedBy: WaypointAction[];
  produces: string;
}

/** Where every number below comes from. Shown in the UI next to the catalogue. */
export const PAYLOAD_VALUE_BASIS =
  'Classroom demo values chosen by the AstraLab team in December 2026. They are not taken from a datasheet, and no payload has been built, weighed, or calibrated.';

export const PAYLOAD_CATALOG: Record<PayloadId, PayloadSpec> = {
  env_sensor_pack: {
    id: 'env_sensor_pack',
    label: 'Environmental Sensor Pack',
    description: 'Logs the simulated temperature, pressure, and humidity channels at survey stops.',
    massKg: 0.25,
    standbyPowerW: 0.15,
    activePowerW: 0.9,
    dataMbPerMin: 0.4,
    dependsOn: ['sensors', 'computing'],
    activatedBy: ['survey_scan', 'soil_sample'],
    produces: 'Temperature, pressure, humidity copied from simulator telemetry',
  },
  terrain_camera: {
    id: 'terrain_camera',
    label: 'Terrain Camera',
    description: 'Records capture metadata only. No image is generated.',
    massKg: 0.35,
    standbyPowerW: 0.3,
    activePowerW: 2.8,
    dataMbPerMin: 12,
    dependsOn: ['computing', 'comms'],
    activatedBy: ['photo_panorama', 'survey_scan'],
    produces: 'Heading, tilt, and modeled data volume for each capture',
  },
  sample_observation_log: {
    id: 'sample_observation_log',
    label: 'Sample-Observation Log',
    description: 'Logs that a sample stop happened and the rover state during it. No sample is analysed.',
    massKg: 0.6,
    standbyPowerW: 0.1,
    activePowerW: 1.6,
    dataMbPerMin: 0.6,
    dependsOn: ['sensors', 'mobility'],
    activatedBy: ['soil_sample'],
    produces: 'Contact duration and rover tilt at each sample stop',
  },
};

export const PAYLOAD_IDS = Object.keys(PAYLOAD_CATALOG) as PayloadId[];

export function totalPayloadMassKg(ids: PayloadId[]): number {
  return ids.reduce((sum, id) => sum + PAYLOAD_CATALOG[id].massKg, 0);
}

export function isPayloadActive(id: PayloadId, action: WaypointAction): boolean {
  return PAYLOAD_CATALOG[id].activatedBy.includes(action);
}

/** Payloads that are fitted but would never record anything on this plan. */
export function findIdlePayloads(plan: MissionPlan): PayloadId[] {
  return plan.payloadIds.filter((id) => !plan.waypoints.some((w) => isPayloadActive(id, w.action)));
}

/** Payload draw at one instant. Low-Power Mode inhibits active capture. */
export function payloadDrawW(
  ids: PayloadId[],
  action: WaypointAction | null,
  lowPowerMode: boolean,
): number {
  return ids.reduce((sum, id) => {
    const spec = PAYLOAD_CATALOG[id];
    const active = action !== null && !lowPowerMode && isPayloadActive(id, action);
    return sum + spec.standbyPowerW + (active ? spec.activePowerW : 0);
  }, 0);
}

export function payloadDataMbPerMin(
  ids: PayloadId[],
  action: WaypointAction | null,
  lowPowerMode: boolean,
): number {
  if (action === null || lowPowerMode) return 0;
  return ids
    .filter((id) => isPayloadActive(id, action))
    .reduce((sum, id) => sum + PAYLOAD_CATALOG[id].dataMbPerMin, 0);
}

/** Builds a log entry from simulator state. It never adds values the simulator did not produce. */
export function createPayloadObservation(
  id: PayloadId,
  waypoint: Waypoint,
  telemetry: TelemetrySample,
  timestampSec: number,
  sensorFaulted: boolean,
): Observation {
  const held = sensorFaulted && PAYLOAD_CATALOG[id].dependsOn.includes('sensors');
  const tilt = {
    label: 'Tilt',
    value: `pitch ${telemetry.pitchDeg.toFixed(1)}°, roll ${telemetry.rollDeg.toFixed(1)}°`,
  };
  const readings: Record<PayloadId, Observation['readings']> = {
    env_sensor_pack: [
      { label: 'Ambient', value: `${telemetry.ambientTempC.toFixed(1)} °C` },
      { label: 'Pressure', value: `${telemetry.pressureHpa.toFixed(1)} hPa` },
      { label: 'Humidity', value: `${telemetry.humidityPct.toFixed(1)} %` },
    ],
    terrain_camera: [
      { label: 'Heading', value: `${telemetry.headingDeg.toFixed(0)}°` },
      tilt,
      {
        label: 'Modeled data',
        value: `${((PAYLOAD_CATALOG.terrain_camera.dataMbPerMin * waypoint.durationSec) / 60).toFixed(1)} MB`,
      },
    ],
    sample_observation_log: [{ label: 'Contact time', value: `${waypoint.durationSec} s` }, tilt],
  };
  return {
    id: `obs-${Math.round(timestampSec)}-${id}`,
    kind: 'payload',
    source: 'simulator',
    payloadId: id,
    timestampSec: Math.round(timestampSec),
    waypointLabel: waypoint.label,
    positionX: telemetry.positionX,
    positionY: telemetry.positionY,
    quality: held ? 'held' : 'simulated',
    readings: readings[id],
    note: held ? 'Sensor bus was faulted. Environmental values are the last good ones, not new readings.' : '',
  };
}
