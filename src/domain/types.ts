export type NavRoute =
  | 'overview'
  | 'planner'
  | 'simulation'
  | 'subsystems'
  | 'hardware'
  | 'reports'
  | 'settings';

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

export interface MissionPlan {
  id: string;
  name: string;
  objective: string;
  terrainZone: string;
  seed: number;
  createdAt: string;
  updatedAt: string;
  waypoints: Waypoint[];
}

export interface MissionEstimate {
  totalDistanceM: number;
  transitDurationSec: number;
  actionDurationSec: number;
  totalDurationSec: number;
  estimatedEnergyWh: number;
  estimatedBatteryDropPct: number;
  estimatedDataMb: number;
  solarRecoveryWh: number;
  netEnergyWh: number;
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
  isDemoSeed?: boolean;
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

