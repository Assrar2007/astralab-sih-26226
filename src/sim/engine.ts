import {
  DEMO_ASSUMPTIONS,
  SCENARIO_META,
  SIM_DEMO_SCALES,
  WAYPOINT_ACTION_META,
} from '../domain/constants';
import { calculateDistanceM, driveMassFactor } from '../domain/estimates';
import {
  createPayloadObservation,
  PAYLOAD_CATALOG,
  isPayloadActive,
  payloadDataMbPerMin,
  payloadDrawW,
  totalPayloadMassKg,
} from '../domain/payloads';
import { sampleNoise } from './prng';
import type {
  ActiveFault,
  FaultType,
  HealthStatus,
  MissionEvent,
  MissionPhase,
  MissionPlan,
  MissionRunRecord,
  ScenarioPreset,
  SimulationState,
  SubsystemControlsState,
  SubsystemId,
  SubsystemState,
  TelemetrySample,
  Waypoint,
} from '../domain/types';

const MAX_HISTORY_POINTS = 180;
const MAX_EVENTS = 120;

const FAULT_DEFINITIONS: Record<
  FaultType,
  {
    subsystem: SubsystemId;
    severity: 'warning' | 'fault';
    title: string;
    triggerReason: string;
    operatorGuidance: string;
    recommendedActionLabel: string;
  }
> = {
  low_battery: {
    subsystem: 'power',
    severity: 'warning',
    title: 'Low Battery Reserve',
    triggerReason:
      'State of charge crossed the simulated safety margin (below 20%) or high discharge was injected.',
    operatorGuidance:
      'Enable Low-Power Mode, deploy solar array, pause non-essential polling, or hold at a recharge waypoint.',
    recommendedActionLabel: 'Enable Safe Power Mode',
  },
  sensor_unavailable: {
    subsystem: 'sensors',
    severity: 'fault',
    title: 'Environmental Sensor Bus Timeout',
    triggerReason:
      'Simulated I2C sensor node (BME280 @ 0x76) stopped acknowledging polls during traverse.',
    operatorGuidance:
      'Switch to fallback polling cadence, verify I2C bus wiring on hardware, and run a soft bus reset.',
    recommendedActionLabel: 'Reset Sensor Bus',
  },
  comms_delay: {
    subsystem: 'comms',
    severity: 'warning',
    title: 'High Communications Latency',
    triggerReason:
      'Simulated terrain occlusion increased round-trip delay above 600 ms with elevated packet loss.',
    operatorGuidance:
      'Enable Relay Boost, buffer telemetry packets locally on onboard SD storage, and retry downlink.',
    recommendedActionLabel: 'Enable Relay Boost',
  },
  mobility_fault: {
    subsystem: 'mobility',
    severity: 'fault',
    title: 'Wheel Drive Stall / Torque Spike',
    triggerReason:
      'Front-right wheel encoder reported mismatch against commanded PWM (simulated wheel slip or obstruction).',
    operatorGuidance:
      'Halt drive motors automatically, inspect clearance, reset motor driver, and resume at capped speed.',
    recommendedActionLabel: 'Clear & Resume @ 60%',
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function makeEventId(tick: number, code: string, count: number): string {
  return `ev-${tick}-${code.toLowerCase()}-${count}`;
}

function createDefaultControls(): SubsystemControlsState {
  return {
    lowPowerMode: false,
    solarPanelDeployed: true,
    driveEnabled: true,
    speedLimitPct: 100,
    sensorPollingHz: 2,
    heaterEnabled: false,
    commsRelayBoost: false,
    dataFlushRequested: false,
  };
}

function computeSubsystemStatuses(
  telemetry: TelemetrySample,
  activeFaults: ActiveFault[],
  controls: SubsystemControlsState,
): Record<SubsystemId, SubsystemState> {
  const statusFor = (id: SubsystemId): HealthStatus => {
    const faults = activeFaults.filter((f) => f.subsystem === id);
    if (faults.some((f) => f.severity === 'fault')) return 'fault';
    if (faults.length > 0) return 'warning';
    return 'nominal';
  };

  let powerStatus = statusFor('power');
  if (powerStatus === 'nominal' && telemetry.batteryPct < 30) powerStatus = 'warning';

  let mobilityStatus = statusFor('mobility');
  if (mobilityStatus === 'nominal' && !controls.driveEnabled) mobilityStatus = 'warning';

  let commsStatus = statusFor('comms');
  if (commsStatus === 'nominal' && telemetry.commsLatencyMs > 350) commsStatus = 'warning';

  let computingStatus = statusFor('computing');
  if (computingStatus === 'nominal' && telemetry.cpuLoadPct > 85) computingStatus = 'warning';

  const sensorStatus = statusFor('sensors');

  return {
    power: {
      id: 'power',
      name: 'Power & Battery',
      status: powerStatus,
      summary: `${telemetry.batteryPct.toFixed(1)}% SoC · ${telemetry.batteryVoltageV.toFixed(2)} V · ${controls.lowPowerMode ? 'Low-Power' : 'Standard'}`,
    },
    mobility: {
      id: 'mobility',
      name: 'Mobility / Rover Drive',
      status: mobilityStatus,
      summary: controls.driveEnabled
        ? `${telemetry.speedMps.toFixed(2)} m/s · Cap ${controls.speedLimitPct}%`
        : 'Drive Inhibited (Safe Hold)',
    },
    sensors: {
      id: 'sensors',
      name: 'Environmental Sensors',
      status: sensorStatus,
      summary:
        sensorStatus === 'fault'
          ? 'I2C Bus Timeout (Fallback Active)'
          : `${telemetry.ambientTempC.toFixed(1)} °C · ${telemetry.pressureHpa.toFixed(0)} hPa · ${controls.sensorPollingHz} Hz`,
    },
    comms: {
      id: 'comms',
      name: 'Communications',
      status: commsStatus,
      summary: `${telemetry.signalStrengthDbm.toFixed(0)} dBm · ${telemetry.commsLatencyMs.toFixed(0)} ms RTT`,
    },
    computing: {
      id: 'computing',
      name: 'Onboard Computing',
      status: computingStatus,
      summary: `CPU ${telemetry.cpuLoadPct.toFixed(0)}% · Queue ${telemetry.queueDepth} pkts`,
    },
  };
}

function createBaselineTelemetry(
  plan: MissionPlan,
  scenario: ScenarioPreset,
): TelemetrySample {
  const start = plan.waypoints[0] ?? { x: 10, y: 10 };
  const sMeta = SCENARIO_META[scenario];
  const startBattery = scenario === 'dusty_ridge_power' ? 42 : 94;
  return {
    timestampSec: 0,
    source: 'simulator',
    phase: 'STANDBY',
    positionX: start.x,
    positionY: start.y,
    headingDeg: 0,
    speedMps: 0,
    pitchDeg: 0.3,
    rollDeg: -0.2,
    batteryPct: startBattery,
    batteryVoltageV: 10.2 + (startBattery / 100) * 1.9,
    currentDrawA: 0.36,
    solarInputW: Number((DEMO_ASSUMPTIONS.solarMaxInputW * 0.72 * sMeta.solarMultiplier).toFixed(2)),
    internalTempC: 24.5,
    ambientTempC: 22.0,
    pressureHpa: 1012.4,
    radiationUsvH: 0.14,
    humidityPct: 44.0,
    signalStrengthDbm: -57 + sMeta.signalOffsetDbm,
    packetLossPct: scenario === 'comms_shadow' ? 4.8 : 0.4,
    commsLatencyMs: scenario === 'comms_shadow' ? 240 : 62,
    uplinkKbps: 18.0,
    downlinkKbps: 42.0,
    cpuLoadPct: 18,
    memoryUsedPct: 34,
    storageUsedMb: 42.0,
    queueDepth: 0,
    wheelRpm: [0, 0, 0, 0],
    wheelTempC: 22.8,
    motorTorqueNm: 0,
  };
}

export function createInitialSimulation(
  plan: MissionPlan,
  scenario: ScenarioPreset = 'nominal_traverse',
): SimulationState {
  const controls = createDefaultControls();
  const telemetry = createBaselineTelemetry(plan, scenario);
  return {
    status: 'idle',
    phase: 'STANDBY',
    dataSource: 'simulator',
    planId: plan.id,
    planName: plan.name,
    seed: plan.seed,
    scenario,
    elapsedSec: 0,
    tickCount: 0,
    activeWaypointIndex: 0,
    waypointActionElapsedSec: 0,
    distanceTraveledM: 0,
    runStartedAtIso: null,
    runId: null,
    telemetry,
    telemetryHistory: [telemetry],
    activeFaults: [],
    events: [
      {
        id: 'ev-init',
        timestampSec: 0,
        wallTimeIso: new Date().toISOString(),
        severity: 'info',
        subsystem: 'mission',
        code: 'READY',
        message: `Loaded "${plan.name}" (${SCENARIO_META[scenario].label}) in Simulator Mode.`,
        detail: 'Physical hardware is disconnected. All telemetry values are deterministic demo data.',
      },
    ],
    observations: [],
    subsystems: computeSubsystemStatuses(telemetry, [], controls),
    controls,
    lastError: null,
  };
}

function appendEvent(
  events: MissionEvent[],
  tick: number,
  timestampSec: number,
  wallTimeIso: string,
  severity: MissionEvent['severity'],
  subsystem: MissionEvent['subsystem'],
  code: string,
  message: string,
  detail?: string,
): MissionEvent[] {
  const next: MissionEvent = {
    id: makeEventId(tick, code, events.length),
    timestampSec: Math.round(timestampSec),
    wallTimeIso,
    severity,
    subsystem,
    code,
    message,
    detail,
  };
  return [next, ...events].slice(0, MAX_EVENTS);
}

export function startSimulation(
  state: SimulationState,
  plan: MissionPlan,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  const base = state.status === 'idle' || state.status === 'complete' || state.status === 'aborted'
    ? createInitialSimulation(plan, state.scenario)
    : state;

  const runId = `run-${base.seed}-${Date.now().toString(36)}`;
  const telemetry: TelemetrySample = { ...base.telemetry, phase: 'PRECHECK' };

  return {
    ...base,
    status: 'running',
    phase: 'PRECHECK',
    runId,
    runStartedAtIso: nowIso,
    telemetry,
    telemetryHistory: [telemetry],
    events: appendEvent(
      base.events,
      base.tickCount,
      0,
      nowIso,
      'action',
      'mission',
      'SIM_START',
      `Started simulated mission "${plan.name}" (${SCENARIO_META[base.scenario].label}).`,
      `Deterministic seed: ${base.seed}. Source: Simulator.`,
    ),
    subsystems: computeSubsystemStatuses(telemetry, base.activeFaults, base.controls),
  };
}

export function pauseSimulation(
  state: SimulationState,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  if (state.status !== 'running') return state;
  return {
    ...state,
    status: 'paused',
    events: appendEvent(
      state.events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'action',
      'mission',
      'SIM_PAUSE',
      'Simulation paused by operator.',
    ),
  };
}

export function resumeSimulation(
  state: SimulationState,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  if (state.status !== 'paused') return state;
  return {
    ...state,
    status: 'running',
    events: appendEvent(
      state.events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'action',
      'mission',
      'SIM_RESUME',
      'Simulation resumed by operator.',
    ),
  };
}

export function abortSimulation(
  state: SimulationState,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  if (state.status === 'idle' || state.status === 'complete' || state.status === 'aborted') {
    return state;
  }
  const telemetry: TelemetrySample = {
    ...state.telemetry,
    phase: 'ABORTED',
    speedMps: 0,
    wheelRpm: [0, 0, 0, 0],
    motorTorqueNm: 0,
  };
  return {
    ...state,
    status: 'aborted',
    phase: 'ABORTED',
    telemetry,
    telemetryHistory: [...state.telemetryHistory, telemetry].slice(-MAX_HISTORY_POINTS),
    events: appendEvent(
      state.events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'fault',
      'mission',
      'SIM_ABORT',
      'Mission aborted by operator. Rover placed into safe stop.',
    ),
    subsystems: computeSubsystemStatuses(telemetry, state.activeFaults, state.controls),
  };
}

export function injectFault(
  state: SimulationState,
  type: FaultType,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  const existing = state.activeFaults.find((f) => f.type === type);
  if (existing) return state;

  const def = FAULT_DEFINITIONS[type];
  const fault: ActiveFault = {
    id: `fault-${type}-${state.tickCount}`,
    type,
    subsystem: def.subsystem,
    severity: def.severity,
    title: def.title,
    triggerReason: def.triggerReason,
    operatorGuidance: def.operatorGuidance,
    triggeredAtSec: Math.round(state.elapsedSec),
    acknowledged: false,
    recommendedActionLabel: def.recommendedActionLabel,
  };

  let controls = { ...state.controls };
  let phase: MissionPhase = state.phase;
  const telemetry = { ...state.telemetry };

  if (type === 'low_battery') {
    telemetry.batteryPct = Math.min(telemetry.batteryPct, 17.4);
    telemetry.batteryVoltageV = 10.2 + (telemetry.batteryPct / 100) * 1.9;
  } else if (type === 'mobility_fault') {
    controls = { ...controls, driveEnabled: false };
    telemetry.speedMps = 0;
    telemetry.wheelRpm = [0, 0, 0, 0];
    telemetry.motorTorqueNm = 0;
    if (state.status === 'running') phase = 'SAFE_HOLD';
  } else if (type === 'comms_delay') {
    telemetry.commsLatencyMs = Math.max(telemetry.commsLatencyMs, 680);
    telemetry.packetLossPct = Math.max(telemetry.packetLossPct, 18.5);
    telemetry.signalStrengthDbm = Math.min(telemetry.signalStrengthDbm, -89);
  }

  const activeFaults = [fault, ...state.activeFaults];
  const events = appendEvent(
    state.events,
    state.tickCount,
    state.elapsedSec,
    nowIso,
    def.severity,
    def.subsystem,
    `FLT_${type.toUpperCase()}`,
    `Warning triggered: ${def.title}`,
    def.triggerReason,
  );

  return {
    ...state,
    phase,
    controls,
    telemetry,
    activeFaults,
    events,
    subsystems: computeSubsystemStatuses(telemetry, activeFaults, controls),
  };
}

export function respondToFault(
  state: SimulationState,
  faultId: string,
  action: 'acknowledge' | 'mitigate',
  nowIso: string = new Date().toISOString(),
): SimulationState {
  const target = state.activeFaults.find((f) => f.id === faultId);
  if (!target) return state;

  if (action === 'acknowledge') {
    const activeFaults = state.activeFaults.map((f) =>
      f.id === faultId ? { ...f, acknowledged: true } : f,
    );
    return {
      ...state,
      activeFaults,
      events: appendEvent(
        state.events,
        state.tickCount,
        state.elapsedSec,
        nowIso,
        'action',
        target.subsystem,
        'FLT_ACK',
        `Operator acknowledged "${target.title}".`,
      ),
    };
  }

  // Mitigate: apply a real state remediation and clear the fault
  const controls = { ...state.controls };
  const telemetry = { ...state.telemetry };
  let phase: MissionPhase = state.phase;
  let note = '';

  switch (target.type) {
    case 'low_battery':
      controls.lowPowerMode = true;
      controls.solarPanelDeployed = true;
      controls.heaterEnabled = false;
      controls.sensorPollingHz = 1;
      note = 'Enabled Low-Power Mode, deployed solar array, reduced polling to 1 Hz.';
      break;
    case 'sensor_unavailable':
      controls.sensorPollingHz = 1;
      note = 'Executed soft I2C bus reset and switched polling to 1 Hz fallback.';
      break;
    case 'comms_delay':
      controls.commsRelayBoost = true;
      telemetry.commsLatencyMs = 125;
      telemetry.packetLossPct = 2.1;
      telemetry.signalStrengthDbm = Math.max(telemetry.signalStrengthDbm, -70);
      note = 'Enabled Relay Boost and resumed buffered telemetry downlink.';
      break;
    case 'mobility_fault':
      controls.driveEnabled = true;
      controls.speedLimitPct = Math.min(controls.speedLimitPct, 60);
      if (phase === 'SAFE_HOLD') phase = 'TRANSIT';
      note = 'Cleared motor driver fault and capped rover speed at 60%.';
      break;
  }

  const activeFaults = state.activeFaults.filter((f) => f.id !== faultId);
  return {
    ...state,
    phase,
    controls,
    telemetry,
    activeFaults,
    events: appendEvent(
      state.events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'action',
      target.subsystem,
      'FLT_MITIGATED',
      `Operator resolved "${target.title}".`,
      note,
    ),
    subsystems: computeSubsystemStatuses(telemetry, activeFaults, controls),
  };
}

export function updateSubsystemControl(
  state: SimulationState,
  patch: Partial<SubsystemControlsState>,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  const controls: SubsystemControlsState = {
    ...state.controls,
    ...patch,
    speedLimitPct: clamp(patch.speedLimitPct ?? state.controls.speedLimitPct, 25, 100),
    sensorPollingHz: clamp(patch.sensorPollingHz ?? state.controls.sensorPollingHz, 0.5, 5),
  };

  let telemetry = { ...state.telemetry };
  let events = state.events;

  if (patch.dataFlushRequested) {
    telemetry.queueDepth = 0;
    controls.dataFlushRequested = false;
    events = appendEvent(
      events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'action',
      'computing',
      'QUEUE_FLUSH',
      'Buffered telemetry packet queue flushed to simulated downlink.',
    );
  } else {
    const summary = Object.entries(patch)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(', ');
    events = appendEvent(
      events,
      state.tickCount,
      state.elapsedSec,
      nowIso,
      'action',
      'mission',
      'CTRL_UPDATE',
      `Subsystem control updated (${summary}).`,
    );
  }

  if (!controls.driveEnabled) {
    telemetry = { ...telemetry, speedMps: 0, wheelRpm: [0, 0, 0, 0], motorTorqueNm: 0 };
  }

  return {
    ...state,
    controls,
    telemetry,
    events,
    subsystems: computeSubsystemStatuses(telemetry, state.activeFaults, controls),
  };
}

export function stepSimulation(
  state: SimulationState,
  plan: MissionPlan,
  dtSec: number,
  nowIso: string = new Date().toISOString(),
): SimulationState {
  if (state.status !== 'running' || dtSec <= 0) return state;

  const sMeta = SCENARIO_META[state.scenario];
  const tickCount = state.tickCount + 1;
  const elapsedSec = state.elapsedSec + dtSec;
  let activeWaypointIndex = state.activeWaypointIndex;
  let waypointActionElapsedSec = state.waypointActionElapsedSec;
  let distanceTraveledM = state.distanceTraveledM;
  let posX = state.telemetry.positionX;
  let posY = state.telemetry.positionY;
  let headingDeg = state.telemetry.headingDeg;
  let speedMps = 0;
  let phase: MissionPhase = state.phase;
  let status: SimulationState['status'] = state.status;
  let events = state.events;
  let activeFaults = state.activeFaults;
  let controls = state.controls;
  let completedWaypoint: Waypoint | null = null;

  const hasMobilityFault = activeFaults.some((f) => f.type === 'mobility_fault');
  const hasSensorFault = activeFaults.some((f) => f.type === 'sensor_unavailable');
  const hasCommsFault = activeFaults.some((f) => f.type === 'comms_delay');

  // Automated scenario fault trigger (once per mission)
  if (
    sMeta.autoFaultAtSec !== undefined &&
    sMeta.autoFaultType &&
    elapsedSec >= sMeta.autoFaultAtSec &&
    state.elapsedSec < sMeta.autoFaultAtSec &&
    !activeFaults.some((f) => f.type === sMeta.autoFaultType)
  ) {
    const withFault = injectFault(
      { ...state, elapsedSec, tickCount },
      sMeta.autoFaultType,
      nowIso,
    );
    activeFaults = withFault.activeFaults;
    events = withFault.events;
    controls = withFault.controls;
    if (sMeta.autoFaultType === 'low_battery') {
      state = {
        ...state,
        telemetry: { ...state.telemetry, batteryPct: withFault.telemetry.batteryPct },
      };
    }
  }

  const targetWp = plan.waypoints[activeWaypointIndex];
  const isMovingAllowed = controls.driveEnabled && !hasMobilityFault;

  if (elapsedSec <= 3 && activeWaypointIndex === 0) {
    phase = 'PRECHECK';
  } else if (!targetWp) {
    phase = 'COMPLETE';
    status = 'complete';
  } else {
    const distToWp = calculateDistanceM({ x: posX, y: posY }, targetWp);
    if (distToWp > 0.6) {
      if (isMovingAllowed) {
        phase = 'TRANSIT';
        const effectiveSpeed =
          DEMO_ASSUMPTIONS.cruiseSpeedMps *
          (controls.speedLimitPct / 100) *
          (controls.lowPowerMode ? 0.72 : 1.0);
        const stepDist = Math.min(distToWp, effectiveSpeed * SIM_DEMO_SCALES.traverse * dtSec);
        const dx = targetWp.x - posX;
        const dy = targetWp.y - posY;
        const ratio = stepDist / distToWp;
        posX += dx * ratio;
        posY += dy * ratio;
        distanceTraveledM += stepDist;
        headingDeg = (Math.atan2(dy, dx) * (180 / Math.PI) + 360) % 360;
        speedMps = effectiveSpeed;

        if (distToWp - stepDist <= 0.6) {
          posX = targetWp.x;
          posY = targetWp.y;
          waypointActionElapsedSec = 0;
          events = appendEvent(
            events,
            tickCount,
            elapsedSec,
            nowIso,
            'info',
            'mobility',
            'WP_ARRIVED',
            `Arrived at waypoint ${activeWaypointIndex + 1}/${plan.waypoints.length}: ${targetWp.label}.`,
            `Starting action: ${WAYPOINT_ACTION_META[targetWp.action].label}.`,
          );
        }
      } else {
        phase = 'SAFE_HOLD';
        speedMps = 0;
      }
    } else {
      // Executing waypoint action
      waypointActionElapsedSec += dtSec;
      phase = targetWp.action === 'relay_comms' ? 'TRANSMIT' : 'SAMPLING';
      if (waypointActionElapsedSec >= targetWp.durationSec) {
        events = appendEvent(
          events,
          tickCount,
          elapsedSec,
          nowIso,
          'info',
          targetWp.action === 'relay_comms' ? 'comms' : 'sensors',
          'WP_DONE',
          `Completed ${WAYPOINT_ACTION_META[targetWp.action].label} at ${targetWp.label}.`,
        );
        completedWaypoint = targetWp;
        waypointActionElapsedSec = 0;
        activeWaypointIndex += 1;
        if (activeWaypointIndex >= plan.waypoints.length) {
          phase = 'COMPLETE';
          status = 'complete';
        }
      }
    }
  }

  // Deterministic noise channels
  const n1 = sampleNoise(state.seed, tickCount, 1);
  const n2 = sampleNoise(state.seed, tickCount, 2);
  const n3 = sampleNoise(state.seed, tickCount, 3);
  const n4 = sampleNoise(state.seed, tickCount, 4);

  // Power model
  const activeActionPower =
    phase === 'SAMPLING' || phase === 'TRANSMIT'
      ? WAYPOINT_ACTION_META[targetWp?.action ?? 'navigate'].powerW
      : DEMO_ASSUMPTIONS.basePowerW;
  const payloadAction =
    phase === 'SAMPLING' || phase === 'TRANSMIT' ? (targetWp?.action ?? null) : null;
  const payloadPowerW = payloadDrawW(plan.payloadIds, payloadAction, controls.lowPowerMode);
  const movePowerW =
    speedMps > 0
      ? DEMO_ASSUMPTIONS.drivePowerW *
        (speedMps / DEMO_ASSUMPTIONS.cruiseSpeedMps) *
        driveMassFactor(totalPayloadMassKg(plan.payloadIds))
      : 0;
  const heaterPowerW = controls.heaterEnabled ? 3.5 : 0;
  const relayPowerW = controls.commsRelayBoost ? 1.8 : 0;
  const pollFactor = controls.sensorPollingHz / 2;
  const totalDrawW =
    (activeActionPower * (controls.lowPowerMode ? 0.65 : 1.0) +
      movePowerW +
      heaterPowerW +
      relayPowerW +
      payloadPowerW +
      0.4 * pollFactor) *
    sMeta.drainMultiplier;

  const solarInputW = controls.solarPanelDeployed
    ? Math.max(
        0,
        DEMO_ASSUMPTIONS.solarMaxInputW * sMeta.solarMultiplier * (0.76 + 0.08 * Math.sin(elapsedSec / 25) + n1 * 0.03),
      )
    : 0;

  // Accelerate battery delta modestly for live demo readability (still grounded in ratio)
  const netPowerW = totalDrawW - solarInputW;
  const batteryDeltaPct = (netPowerW * (dtSec / 3600)) / DEMO_ASSUMPTIONS.batteryCapacityWh * 100 * SIM_DEMO_SCALES.battery;
  const batteryPct = clamp(state.telemetry.batteryPct - batteryDeltaPct, 0, 100);
  const batteryVoltageV = 10.0 + (batteryPct / 100) * 2.1 - (totalDrawW > 12 ? 0.14 : 0);
  const currentDrawA = Math.max(0.18, totalDrawW / Math.max(batteryVoltageV, 9.5));

  // Warn when a threshold is crossed, not on every tick below it. Otherwise a mitigated
  // warning would return one tick later while the pack is still recovering.
  const crossedBelow = (limitPct: number) =>
    state.telemetry.batteryPct >= limitPct && batteryPct < limitPct;
  if (
    (crossedBelow(DEMO_ASSUMPTIONS.minSafeBatteryPct) ||
      crossedBelow(DEMO_ASSUMPTIONS.criticalBatteryPct)) &&
    !activeFaults.some((f) => f.type === 'low_battery')
  ) {
    const withBattFault = injectFault(
      {
        ...state,
        elapsedSec,
        tickCount,
        phase,
        activeFaults,
        events,
        controls,
        telemetry: { ...state.telemetry, batteryPct, batteryVoltageV },
      },
      'low_battery',
      nowIso,
    );
    activeFaults = withBattFault.activeFaults;
    events = withBattFault.events;
  }

  // Orientation & mobility
  const pitchDeg = speedMps > 0 ? Number((1.4 + Math.sin(elapsedSec / 9) * 1.8 + n2 * 0.6).toFixed(1)) : Number((0.2 + n2 * 0.15).toFixed(1));
  const rollDeg = speedMps > 0 ? Number((Math.cos(elapsedSec / 11) * 1.3 + n3 * 0.5).toFixed(1)) : Number((0.0 + n3 * 0.12).toFixed(1));
  const baseRpm = speedMps > 0 ? Math.round((speedMps / DEMO_ASSUMPTIONS.cruiseSpeedMps) * 44) : 0;
  const wheelRpm: [number, number, number, number] =
    baseRpm > 0
      ? [
          Math.max(0, baseRpm + Math.round(n1 * 2)),
          Math.max(0, baseRpm + Math.round(n2 * 2)),
          Math.max(0, baseRpm + Math.round(n3 * 2)),
          Math.max(0, baseRpm + Math.round(n4 * 2)),
        ]
      : [0, 0, 0, 0];
  const motorTorqueNm = speedMps > 0 ? Number((0.64 + Math.abs(pitchDeg) * 0.08 + n2 * 0.04).toFixed(2)) : 0;

  // Environmental
  const ambientTempC = Number((22.0 + Math.sin(elapsedSec / 45) * 1.1 + n1 * 0.15).toFixed(1));
  const targetInternalC =
    ambientTempC + 2.4 + (speedMps > 0 ? 2.6 : 0.4) + (controls.heaterEnabled ? 4.2 : 0) + (controls.lowPowerMode ? -1.0 : 0);
  const internalTempC = Number((state.telemetry.internalTempC + (targetInternalC - state.telemetry.internalTempC) * 0.12).toFixed(1));
  const targetWheelTempC = ambientTempC + (speedMps > 0 ? 7.5 : 1.0);
  const wheelTempC = Number((state.telemetry.wheelTempC + (targetWheelTempC - state.telemetry.wheelTempC) * 0.1).toFixed(1));
  const pressureHpa = Number((1012.4 + n3 * 0.6).toFixed(1));
  const humidityPct = Number(clamp(44 + Math.cos(elapsedSec / 60) * 3 + n4 * 0.8, 10, 95).toFixed(1));
  const radiationUsvH = Number(clamp(0.14 + Math.abs(n2) * 0.03, 0.08, 0.35).toFixed(2));

  // Communications
  const origin = plan.waypoints[0] ?? { x: 12, y: 16 };
  const rangeFromBaseM = calculateDistanceM(origin, { x: posX, y: posY });
  const relayGain = controls.commsRelayBoost ? 10 : 0;
  const faultPenaltyDbm = hasCommsFault ? -18 : 0;
  const signalStrengthDbm = Number(
    clamp(-56 - rangeFromBaseM * 0.24 + sMeta.signalOffsetDbm + relayGain + faultPenaltyDbm + n1 * 1.5, -105, -40).toFixed(1),
  );
  const commsLatencyMs = Math.round(
    clamp(55 + rangeFromBaseM * 1.1 + (hasCommsFault ? 540 : 0) + (controls.commsRelayBoost ? -25 : 0) + n2 * 14, 38, 1400),
  );
  const packetLossPct = Number(
    clamp((signalStrengthDbm < -82 ? 12 : 0.6) + (hasCommsFault ? 11 : 0) + Math.abs(n3) * 0.7, 0.1, 45).toFixed(1),
  );
  const linkScale = clamp((signalStrengthDbm + 105) / 55, 0.15, 1.0);
  const uplinkKbps = Number((19.5 * linkScale).toFixed(1));
  const downlinkKbps = Number((44.0 * linkScale).toFixed(1));

  // Computing & storage
  const cpuLoadPct = Number(
    clamp(
      18 +
        (phase === 'TRANSIT' ? 14 : 0) +
        (phase === 'SAMPLING' ? 22 : 0) +
        (phase === 'TRANSMIT' ? 18 : 0) +
        controls.sensorPollingHz * 2.5 +
        (hasSensorFault ? 10 : 0) +
        n4 * 3,
      8,
      98,
    ).toFixed(0),
  );
  const memoryUsedPct = Number(clamp(34 + (phase === 'SAMPLING' ? 8 : 3) + n1 * 1.8, 20, 88).toFixed(0));
  const storageRateMbPerSec =
    (phase === 'SAMPLING' ? 0.08 : 0.02) +
    payloadDataMbPerMin(plan.payloadIds, payloadAction, controls.lowPowerMode) / 60;
  const storageUsedMb = Number(
    clamp(state.telemetry.storageUsedMb + storageRateMbPerSec * dtSec, 0, DEMO_ASSUMPTIONS.storageCapacityMb).toFixed(2),
  );
  let queueDepth = state.telemetry.queueDepth + (hasCommsFault || packetLossPct > 8 ? 1 : 0);
  if (phase === 'TRANSMIT') {
    queueDepth = Math.max(0, queueDepth - 2);
  } else if (queueDepth > 0 && tickCount % 4 === 0 && !hasCommsFault) {
    queueDepth = Math.max(0, queueDepth - 1);
  }

  const telemetry: TelemetrySample = {
    timestampSec: Math.round(elapsedSec),
    source: 'simulator',
    phase,
    positionX: Number(posX.toFixed(1)),
    positionY: Number(posY.toFixed(1)),
    headingDeg: Number(headingDeg.toFixed(1)),
    speedMps: Number(speedMps.toFixed(2)),
    pitchDeg,
    rollDeg,
    // This value is also the running total, so rounding it to 0.1 would drop small loads.
    batteryPct: Number(batteryPct.toFixed(4)),
    batteryVoltageV: Number(batteryVoltageV.toFixed(2)),
    currentDrawA: Number(currentDrawA.toFixed(2)),
    solarInputW: Number(solarInputW.toFixed(2)),
    internalTempC,
    ambientTempC: hasSensorFault ? state.telemetry.ambientTempC : ambientTempC,
    pressureHpa: hasSensorFault ? state.telemetry.pressureHpa : pressureHpa,
    radiationUsvH,
    humidityPct: hasSensorFault ? state.telemetry.humidityPct : humidityPct,
    signalStrengthDbm,
    packetLossPct,
    commsLatencyMs,
    uplinkKbps,
    downlinkKbps,
    cpuLoadPct,
    memoryUsedPct,
    storageUsedMb,
    queueDepth,
    wheelRpm,
    wheelTempC,
    motorTorqueNm,
  };

  if (batteryPct <= 0 && status === 'running') {
    status = 'aborted';
    phase = 'ABORTED';
    Object.assign(telemetry, { phase, speedMps: 0, wheelRpm: [0, 0, 0, 0], motorTorqueNm: 0 });
    events = appendEvent(
      events, tickCount, elapsedSec, nowIso, 'fault', 'power', 'BATT_DEPLETED',
      'Battery reached 0%. The simulated run ended.',
      'Apply the low-battery response earlier or shorten the route.',
    );
  }

  let observations = state.observations;
  if (completedWaypoint) {
    for (const id of plan.payloadIds) {
      if (!isPayloadActive(id, completedWaypoint.action)) continue;
      const label = PAYLOAD_CATALOG[id].label;
      if (controls.lowPowerMode) {
        events = appendEvent(
          events, tickCount, elapsedSec, nowIso, 'info', 'mission', 'PAYLOAD_SKIPPED',
          `${label} did not record at ${completedWaypoint.label}.`,
          'Low-Power Mode inhibits active payload capture.',
        );
        continue;
      }
      const obs = createPayloadObservation(id, completedWaypoint, telemetry, elapsedSec, hasSensorFault);
      observations = [...observations, obs];
      events = appendEvent(
        events, tickCount, elapsedSec, nowIso, 'info', 'sensors', 'PAYLOAD_OBS',
        `${label} logged a simulated observation at ${completedWaypoint.label}.`,
        obs.note || obs.readings.map((r) => `${r.label}: ${r.value}`).join(' · '),
      );
    }
    if (status === 'complete') {
      events = appendEvent(
        events, tickCount, elapsedSec, nowIso, 'info', 'mission', 'MISSION_COMPLETE',
        `Mission "${plan.name}" completed all ${plan.waypoints.length} waypoints.`,
        'All telemetry recorded in simulator mode.',
      );
    }
  }

  return {
    ...state,
    status,
    phase,
    elapsedSec,
    tickCount,
    activeWaypointIndex,
    waypointActionElapsedSec,
    distanceTraveledM: Number(distanceTraveledM.toFixed(1)),
    telemetry,
    telemetryHistory: [...state.telemetryHistory, telemetry].slice(-MAX_HISTORY_POINTS),
    activeFaults,
    events,
    observations,
    controls,
    subsystems: computeSubsystemStatuses(telemetry, activeFaults, controls),
  };
}

export function toMissionRunRecord(
  state: SimulationState,
  plan: MissionPlan,
  nowIso: string = new Date().toISOString(),
): MissionRunRecord {
  const warningCount = state.events.filter((e) => e.severity === 'warning').length;
  const faultCount = state.events.filter((e) => e.severity === 'fault').length;
  return {
    id: state.runId ?? `run-${plan.seed}-${Date.now().toString(36)}`,
    planId: plan.id,
    planName: plan.name,
    objective: plan.objective,
    scenario: state.scenario,
    dataSource: state.dataSource,
    status:
      state.status === 'complete'
        ? 'complete'
        : state.status === 'aborted'
          ? 'aborted'
          : 'in_progress',
    startedAtIso: state.runStartedAtIso ?? nowIso,
    endedAtIso: nowIso,
    elapsedSec: Math.round(state.elapsedSec),
    distanceTraveledM: state.distanceTraveledM,
    finalBatteryPct: state.telemetry.batteryPct,
    warningCount,
    faultCount,
    planSnapshot: {
      ...plan,
      waypoints: plan.waypoints.map((w) => ({ ...w })),
      payloadIds: [...plan.payloadIds],
      hazards: plan.hazards.map((h) => ({ ...h })),
    },
    telemetryHistory: [...state.telemetryHistory],
    events: [...state.events],
    observations: [...state.observations],
    origin: 'mission',
  };
}
