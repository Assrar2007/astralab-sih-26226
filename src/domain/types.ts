export type NavRoute =
  | 'overview'
  | 'planner'
  | 'simulation'
  | 'subsystems'
  | 'hardware'
  | 'reports'
  | 'settings'
  | 'analysis'
  | 'payload'
  | 'timeline'
  | 'bench'
  | 'portfolio';

export type DataSourceMode = 'simulator' | 'hardware_disconnected';

export type HealthStatus = 'nominal' | 'warning' | 'fault' | 'offline';

export type MissionPhase =
  | 'STANDBY'
  | 'PRECHECK'
  | 'TRANSIT'
  | 'SAMPLING'
  | 'TRANSMIT'
  | 'SAFE_HOLD'
  | 'COMPLETE'
  | 'ABORTED';

export type SimulationStatus = 'idle' | 'running' | 'paused' | 'complete' | 'aborted';

export type WaypointAction =
  | 'navigate'
  | 'survey_scan'
  | 'soil_sample'
  | 'photo_panorama'
  | 'relay_comms'
  | 'solar_recharge';

export type ScenarioPreset =
  | 'nominal_traverse'
  | 'dusty_ridge_power'
  | 'comms_shadow'
  | 'sensor_dropout';

export type FaultType =
  | 'low_battery'
  | 'sensor_unavailable'
  | 'comms_delay'
  | 'mobility_fault';

export type UnitSystem = 'metric' | 'imperial';

export type SubsystemId =
  | 'power'
  | 'mobility'
  | 'sensors'
  | 'comms'
  | 'computing';

export interface Waypoint {
  id: string;
  label: string;
  /** Local rover grid X coordinate in meters (0..100) */
  x: number;
  /** Local rover grid Y coordinate in meters (0..100) */
  y: number;
  action: WaypointAction;
  /** Action dwell duration in seconds */
  durationSec: number;
  notes: string;
}

/** Simulated payload catalogue entries. Values live in domain/payloads.ts. */
export type PayloadId = 'env_sensor_pack' | 'terrain_camera' | 'sample_observation_log';

export type HazardKind = 'rough_ground' | 'steep_slope' | 'comms_shadow' | 'keep_out';

/** A circular zone the planner marks on the grid. Informational: it does not alter the simulator. */
export interface Hazard {
  id: string;
  label: string;
  kind: HazardKind;
  x: number;
  y: number;
  radiusM: number;
}

export interface ObservationReading {
  label: string;
  value: string;
}

/** One entry in a run's observation log. Never a physical measurement in this build. */
export interface Observation {
  id: string;
  kind: 'payload' | 'operator_note';
  source: 'simulator' | 'operator';
  payloadId: PayloadId | null;
  timestampSec: number;
  waypointLabel: string | null;
  positionX: number;
  positionY: number;
  /** 'held' = the backing sensor was faulted, so values are the last good ones. */
  quality: 'simulated' | 'held' | 'note';
  readings: ObservationReading[];
  note: string;
}

export interface MissionPlan {
  id: string;
  name: string;
  objective: string;
  terrainZone: string;
  seed: number;
  createdAt: string;
  updatedAt: string;
  waypoints: Waypoint[];
  payloadIds: PayloadId[];
  hazards: Hazard[];
}

export interface MissionEstimate {
  totalDistanceM: number;
  transitDurationSec: number;
  /** Command-confirmation holds caused by the assumed comms delay */
  holdDurationSec: number;
  actionDurationSec: number;
  totalDurationSec: number;
  estimatedEnergyWh: number;
  estimatedBatteryDropPct: number;
  estimatedDataMb: number;
  solarRecoveryWh: number;
  netEnergyWh: number;
  transitEnergyWh: number;
  actionEnergyWh: number;
  holdEnergyWh: number;
  payloadEnergyWh: number;
  payloadDataMb: number;
  payloadMassKg: number;
  feasible: boolean;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  field: string;
  message: string;
}

export interface MissionValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  estimate: MissionEstimate;
}

export interface TelemetrySample {
  timestampSec: number;
  source: DataSourceMode;
  phase: MissionPhase;
  positionX: number;
  positionY: number;
  headingDeg: number;
  speedMps: number;
  pitchDeg: number;
  rollDeg: number;
  batteryPct: number;
  batteryVoltageV: number;
  currentDrawA: number;
  solarInputW: number;
  internalTempC: number;
  ambientTempC: number;
  pressureHpa: number;
  radiationUsvH: number;
  humidityPct: number;
  signalStrengthDbm: number;
  packetLossPct: number;
  commsLatencyMs: number;
  uplinkKbps: number;
  downlinkKbps: number;
  cpuLoadPct: number;
  memoryUsedPct: number;
  storageUsedMb: number;
  queueDepth: number;
  wheelRpm: [number, number, number, number];
  wheelTempC: number;
  motorTorqueNm: number;
}

export interface ActiveFault {
  id: string;
  type: FaultType;
  subsystem: SubsystemId;
  severity: 'warning' | 'fault';
  title: string;
  triggerReason: string;
  operatorGuidance: string;
  triggeredAtSec: number;
  acknowledged: boolean;
  recommendedActionLabel: string;
}

export interface MissionEvent {
  id: string;
  timestampSec: number;
  wallTimeIso: string;
  severity: 'info' | 'warning' | 'fault' | 'action';
  subsystem: SubsystemId | 'mission';
  code: string;
  message: string;
  detail?: string;
}

export interface SubsystemControlsState {
  lowPowerMode: boolean;
  solarPanelDeployed: boolean;
  driveEnabled: boolean;
  speedLimitPct: number;
  sensorPollingHz: number;
  heaterEnabled: boolean;
  commsRelayBoost: boolean;
  dataFlushRequested: boolean;
}

export interface SubsystemState {
  id: SubsystemId;
  name: string;
  status: HealthStatus;
  summary: string;
}

export interface SimulationState {
  status: SimulationStatus;
  phase: MissionPhase;
  dataSource: DataSourceMode;
  planId: string;
  planName: string;
  seed: number;
  scenario: ScenarioPreset;
  elapsedSec: number;
  tickCount: number;
  activeWaypointIndex: number;
  waypointActionElapsedSec: number;
  distanceTraveledM: number;
  runStartedAtIso: string | null;
  runId: string | null;
  telemetry: TelemetrySample;
  telemetryHistory: TelemetrySample[];
  activeFaults: ActiveFault[];
  events: MissionEvent[];
  observations: Observation[];
  subsystems: Record<SubsystemId, SubsystemState>;
  controls: SubsystemControlsState;
  lastError: string | null;
}

export interface MissionRunRecord {
  id: string;
  planId: string;
  planName: string;
  objective: string;
  scenario: ScenarioPreset;
  dataSource: DataSourceMode;
  status: 'complete' | 'aborted' | 'in_progress';
  startedAtIso: string;
  endedAtIso: string;
  elapsedSec: number;
  distanceTraveledM: number;
  finalBatteryPct: number;
  warningCount: number;
  faultCount: number;
  planSnapshot: MissionPlan;
  telemetryHistory: TelemetrySample[];
  events: MissionEvent[];
  observations: Observation[];
  /** 'bench' = copied from the Verification Bench at the user's request. */
  origin: 'mission' | 'bench';
  isDemoSeed?: boolean;
}

export type CheckGroup = 'validation' | 'resources' | 'detection' | 'mitigation';
export type CheckStatus = 'pass' | 'fail' | 'skipped';

export interface VerificationCheck {
  id: string;
  group: CheckGroup;
  title: string;
  procedure: string;
  expected: string;
  observed: string;
  status: CheckStatus;
}

export interface BenchRun {
  id: string;
  scenario: ScenarioPreset;
  planId: string;
  planName: string;
  startedAtIso: string;
  checks: VerificationCheck[];
}

export interface TeamMetadata {
  teamName: string;
  institution: string;
  problemStatementId: string;
  prototypeName: string;
  contactNote: string;
}

export interface AppSettings {
  unitSystem: UnitSystem;
  simulationSpeed: 1 | 2 | 4;
  defaultScenario: ScenarioPreset;
  hardwareEndpointUrl: string;
  hardwareProtocol: 'serial_ndjson' | 'websocket_json' | 'http_poll';
  team: TeamMetadata;
}

export interface PersistedWorkspace {
  schemaVersion: number;
  plans: MissionPlan[];
  activePlanId: string;
  runs: MissionRunRecord[];
  benchRuns: BenchRun[];
  settings: AppSettings;
}

export interface HardwareTelemetryPacket {
  schema: 'astralab.telemetry.v1';
  deviceId: string;
  sequence: number;
  timestampMs: number;
  batteryVoltageV: number;
  batteryPct: number;
  currentDrawA: number;
  internalTempC: number;
  ambientTempC: number;
  pressureHpa?: number;
  humidityPct?: number;
  headingDeg?: number;
  pitchDeg?: number;
  rollDeg?: number;
  signalStrengthDbm?: number;
  wheelRpm?: [number, number, number, number];
  positionX?: number;
  positionY?: number;
  faultCodes?: string[];
}

export interface HardwareAdapterStatus {
  mode: DataSourceMode;
  connected: boolean;
  label: string;
  detail: string;
  lastPacketAtIso: string | null;
}

export interface HardwareBomItem {
  id: string;
  subsystem: SubsystemId;
  component: string;
  examplePart: string;
  role: string;
  interfaceBus: string;
  estimatedPowerW: string;
  estimatedCostInr: string;
  sourcingNote: string;
}

export interface StagedBuildStep {
  stage: number;
  title: string;
  durationHint: string;
  objective: string;
  deliverables: string[];
  safetyGate: string;
}

