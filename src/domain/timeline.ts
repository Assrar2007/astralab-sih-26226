import type {
  MissionEvent,
  MissionPhase,
  MissionPlan,
  Observation,
  ScenarioPreset,
  SubsystemId,
  TelemetrySample,
} from './types';

export type TimelineKind =
  | 'phase'
  | 'waypoint'
  | 'telemetry'
  | 'fault'
  | 'acknowledgement'
  | 'mitigation'
  | 'operator'
  | 'payload'
  | 'system';

export const TIMELINE_KIND_LABELS: Record<TimelineKind, string> = {
  phase: 'Phase change',
  waypoint: 'Waypoint',
  telemetry: 'Telemetry threshold',
  fault: 'Fault or warning',
  acknowledgement: 'Acknowledgement',
  mitigation: 'Mitigation',
  operator: 'Operator action',
  payload: 'Payload',
  system: 'System',
};

export interface TimelineEntry {
  id: string;
  timestampSec: number;
  kind: TimelineKind;
  severity: MissionEvent['severity'];
  subsystem: SubsystemId | 'mission';
  code: string;
  message: string;
  detail: string;
  explanation: string;
  /** 'logged' = written by the engine. 'derived' = computed from recorded telemetry. */
  origin: 'logged' | 'derived';
}

/** The parts of a saved run or the live simulation that the timeline needs. */
export interface TimelineSource {
  runId: string;
  planName: string;
  scenario: ScenarioPreset;
  elapsedSec: number;
  plan: MissionPlan;
  events: MissionEvent[];
  observations: Observation[];
  telemetryHistory: TelemetrySample[];
}

export interface TimelineFilter {
  kinds: TimelineKind[];
  subsystem: SubsystemId | 'mission' | 'all';
  severity: MissionEvent['severity'] | 'all';
  fromSec: number | null;
  toSec: number | null;
}

export const EMPTY_TIMELINE_FILTER: TimelineFilter = {
  kinds: [],
  subsystem: 'all',
  severity: 'all',
  fromSec: null,
  toSec: null,
};

const PHASE_EXPLANATIONS: Record<MissionPhase, string> = {
  STANDBY: 'The simulator is loaded and has not started.',
  PRECHECK: 'The rover holds still for the first seconds while baseline values are recorded.',
  TRANSIT: 'The rover is driving toward its next waypoint.',
  SAMPLING: 'The rover is stopped at a waypoint and running its planned action.',
  TRANSMIT: 'The rover is stopped and sending its buffered packets.',
  SAFE_HOLD: 'Driving is blocked by a drive fault or an operator inhibit. The rover holds position.',
  COMPLETE: 'Every waypoint action finished.',
  ABORTED: 'The run ended before every waypoint was finished, by operator abort or an empty battery.',
};

function classify(event: MissionEvent): { kind: TimelineKind; explanation: string } {
  const { code } = event;
  if (code === 'FLT_ACK') {
    return {
      kind: 'acknowledgement',
      explanation: 'The operator confirmed seeing the fault. Acknowledging does not clear it.',
    };
  }
  if (code === 'FLT_MITIGATED') {
    return {
      kind: 'mitigation',
      explanation: 'The operator applied the recommended response. The simulator changed the related controls and cleared the fault.',
    };
  }
  if (code === 'WP_ARRIVED') {
    return { kind: 'waypoint', explanation: 'The simulated position reached the planned waypoint coordinates.' };
  }
  if (code.startsWith('WP_')) {
    return { kind: 'waypoint', explanation: 'The waypoint action ran for its full planned dwell time.' };
  }
  if (code.startsWith('PAYLOAD_')) {
    return {
      kind: 'payload',
      explanation: 'Payload entries are built from simulator state. They are not instrument measurements.',
    };
  }
  if (code === 'SIM_ABORT' || code === 'SAFE_ABORT') {
    return { kind: 'operator', explanation: PHASE_EXPLANATIONS.ABORTED };
  }
  if (event.severity === 'action') {
    return { kind: 'operator', explanation: 'An operator used a control during the run.' };
  }
  if (event.severity === 'fault' || event.severity === 'warning') {
    return {
      kind: 'fault',
      explanation: 'The simulator raised this from a scenario script, a manual injection, or a crossed threshold.',
    };
  }
  return { kind: 'system', explanation: 'Recorded by the simulator to mark the run state.' };
}

interface ThresholdRule {
  id: string;
  subsystem: SubsystemId;
  severity: 'info' | 'warning';
  isOver: (s: TelemetrySample) => boolean;
  entered: (s: TelemetrySample) => string;
  cleared: (s: TelemetrySample) => string;
  explanation: string;
}

// Limits match the subsystem status rules in sim/engine.ts.
const THRESHOLDS: ThresholdRule[] = [
  {
    id: 'BATT_30',
    subsystem: 'power',
    severity: 'warning',
    isOver: (s) => s.batteryPct < 30,
    entered: (s) => `Battery fell below 30% (${s.batteryPct.toFixed(2)}%).`,
    cleared: (s) => `Battery recovered to 30% or more (${s.batteryPct.toFixed(2)}%).`,
    explanation: 'Power status changes to warning below 30%.',
  },
  {
    id: 'LATENCY_350',
    subsystem: 'comms',
    severity: 'warning',
    isOver: (s) => s.commsLatencyMs > 350,
    entered: (s) => `Round-trip latency rose above 350 ms (${s.commsLatencyMs} ms).`,
    cleared: (s) => `Round-trip latency returned to 350 ms or less (${s.commsLatencyMs} ms).`,
    explanation: 'Comms status changes to warning above 350 ms.',
  },
];

function deriveFromTelemetry(samples: TelemetrySample[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  samples.forEach((sample, i) => {
    const prev = samples[i - 1];
    if (!prev || prev.phase !== sample.phase) {
      entries.push({
        id: `phase-${i}`,
        timestampSec: sample.timestampSec,
        kind: 'phase',
        severity: 'info',
        subsystem: 'mission',
        code: sample.phase,
        message: prev ? `Phase changed from ${prev.phase} to ${sample.phase}.` : `First recorded phase: ${sample.phase}.`,
        detail: '',
        explanation: PHASE_EXPLANATIONS[sample.phase],
        origin: 'derived',
      });
    }
    for (const rule of THRESHOLDS) {
      const now = rule.isOver(sample);
      const before = prev ? rule.isOver(prev) : false;
      if (now === before) continue;
      entries.push({
        id: `${rule.id}-${i}`,
        timestampSec: sample.timestampSec,
        kind: 'telemetry',
        severity: now ? rule.severity : 'info',
        subsystem: rule.subsystem,
        code: rule.id,
        message: now ? rule.entered(sample) : rule.cleared(sample),
        detail: '',
        explanation: rule.explanation,
        origin: 'derived',
      });
    }
  });
  return entries;
}

/** Merges logged events with telemetry-derived entries, oldest first. */
export function buildTimeline(source: TimelineSource): TimelineEntry[] {
  // The engine keeps its log newest first. Saved sample runs are oldest first.
  const first = source.events[0];
  const last = source.events[source.events.length - 1];
  const newestFirst = !!first && !!last && (first.timestampSec > last.timestampSec || last.id === 'ev-init');
  const ordered = newestFirst ? [...source.events].reverse() : source.events;
  const logged = ordered.map((event, i): TimelineEntry => ({
    id: `log-${i}-${event.id}`,
    timestampSec: event.timestampSec,
    severity: event.severity,
    subsystem: event.subsystem,
    code: event.code,
    message: event.message,
    detail: event.detail ?? '',
    origin: 'logged',
    ...classify(event),
  }));
  const notes = source.observations
    .filter((o) => o.kind === 'operator_note')
    .map((o): TimelineEntry => ({
      id: o.id,
      timestampSec: o.timestampSec,
      kind: 'operator',
      severity: 'action',
      subsystem: 'mission',
      code: 'NOTE',
      message: o.note,
      detail: '',
      explanation: 'A person typed this note into the observation log.',
      origin: 'logged',
    }));
  // Within one second: state changes first, then logged events, then the phase that ended the run.
  const derived = deriveFromTelemetry(source.telemetryHistory);
  const closes = (e: TimelineEntry) =>
    e.kind === 'phase' && (e.id === 'phase-0' || e.code === 'COMPLETE' || e.code === 'ABORTED');
  return [
    ...derived.filter((e) => !closes(e)),
    ...logged,
    ...notes,
    ...derived.filter(closes),
  ].sort((a, b) => a.timestampSec - b.timestampSec);
}

export function filterTimeline(entries: TimelineEntry[], filter: TimelineFilter): TimelineEntry[] {
  return entries.filter(
    (e) =>
      (filter.kinds.length === 0 || filter.kinds.includes(e.kind)) &&
      (filter.subsystem === 'all' || e.subsystem === filter.subsystem) &&
      (filter.severity === 'all' || e.severity === filter.severity) &&
      (filter.fromSec === null || e.timestampSec >= filter.fromSec) &&
      (filter.toSec === null || e.timestampSec <= filter.toSec),
  );
}

/** Latest sample at or before the given time, or null if recording started later. */
export function snapshotAt(samples: TelemetrySample[], timestampSec: number): TelemetrySample | null {
  let match: TelemetrySample | null = null;
  for (const sample of samples) {
    if (sample.timestampSec > timestampSec) break;
    match = sample;
  }
  return match;
}

export const MAX_REPLAY_GAP_SEC = 5;

export type ReplayAssessment =
  | { available: true; fromSec: number; toSec: number; truncated: boolean }
  | { available: false; reason: string };

/** Replay is offered only where recorded samples are dense enough that nothing is interpolated. */
export function assessReplay(samples: TelemetrySample[]): ReplayAssessment {
  if (samples.length < 5) {
    return {
      available: false,
      reason: `This run has ${samples.length} telemetry sample${samples.length === 1 ? '' : 's'}. Replay needs at least 5.`,
    };
  }
  let widest = 0;
  for (let i = 1; i < samples.length; i += 1) {
    widest = Math.max(widest, samples[i]!.timestampSec - samples[i - 1]!.timestampSec);
  }
  if (widest > MAX_REPLAY_GAP_SEC) {
    return {
      available: false,
      reason: `Samples are up to ${widest} s apart. Replay needs gaps of ${MAX_REPLAY_GAP_SEC} s or less to avoid inventing positions.`,
    };
  }
  const fromSec = samples[0]!.timestampSec;
  return {
    available: true,
    fromSec,
    toSec: samples[samples.length - 1]!.timestampSec,
    truncated: fromSec > MAX_REPLAY_GAP_SEC,
  };
}

export function serializeTimelineExport(
  source: TimelineSource,
  entries: TimelineEntry[],
  filter: TimelineFilter,
): string {
  return JSON.stringify(
    {
      format: 'astralab.timeline.v1',
      classification: 'PROTOTYPE / SIMULATION RECORD — NOT REAL SPACECRAFT DATA',
      exportedAtIso: new Date().toISOString(),
      runId: source.runId,
      planName: source.planName,
      scenario: source.scenario,
      dataSource: 'simulator',
      filter,
      entries: entries.map((e) => ({
        ...e,
        telemetrySnapshot: snapshotAt(source.telemetryHistory, e.timestampSec),
      })),
    },
    null,
    2,
  );
}
