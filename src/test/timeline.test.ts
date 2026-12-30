import { describe, expect, it } from 'vitest';
import { DEFAULT_PLANS, SEEDED_DEMO_RUNS } from '../domain/constants';
import {
  assessReplay,
  buildTimeline,
  EMPTY_TIMELINE_FILTER,
  filterTimeline,
  serializeTimelineExport,
  snapshotAt,
  type TimelineSource,
} from '../domain/timeline';
import {
  createInitialSimulation,
  injectFault,
  respondToFault,
  startSimulation,
  stepSimulation,
  toMissionRunRecord,
} from '../sim/engine';
import type { MissionRunRecord } from '../domain/types';

const plan = DEFAULT_PLANS[1]!;

function toSource(run: MissionRunRecord): TimelineSource {
  return { ...run, runId: run.id, plan: run.planSnapshot };
}

function faultRun(): MissionRunRecord {
  let s = startSimulation(createInitialSimulation(plan), plan);
  for (let i = 0; i < 12; i += 1) s = stepSimulation(s, plan, 1);
  s = injectFault(s, 'mobility_fault');
  for (let i = 0; i < 4; i += 1) s = stepSimulation(s, plan, 1);
  const id = s.activeFaults[0]!.id;
  s = respondToFault(s, id, 'acknowledge');
  s = respondToFault(s, id, 'mitigate');
  while (s.status === 'running') s = stepSimulation(s, plan, 1);
  return toMissionRunRecord(s, plan);
}

describe('Operations timeline', () => {
  const source = toSource(faultRun());
  const entries = buildTimeline(source);

  it('orders entries by time with fault, acknowledgement, then mitigation', () => {
    const times = entries.map((e) => e.timestampSec);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const response = entries.filter((e) => ['fault', 'acknowledgement', 'mitigation'].includes(e.kind));
    expect(response.map((e) => e.kind)).toEqual(['fault', 'acknowledgement', 'mitigation']);
  });

  it('ends with the phase that closed the run and files typed notes as operator entries', () => {
    expect(entries.at(-1)).toMatchObject({ kind: 'phase', code: 'COMPLETE' });
    const note = {
      id: 'n1', kind: 'operator_note' as const, source: 'operator' as const, payloadId: null,
      timestampSec: 5, waypointLabel: null, positionX: 0, positionY: 0, quality: 'note' as const,
      readings: [], note: 'Checked wiring',
    };
    const withNote = buildTimeline({ ...source, observations: [note] });
    expect(withNote.find((e) => e.id === 'n1')?.kind).toBe('operator');
  });

  it('gives every entry a unique id and derives phase changes from telemetry', () => {
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    expect(entries.some((e) => e.kind === 'phase' && e.code === 'SAFE_HOLD' && e.origin === 'derived')).toBe(true);
  });

  it('filters by type, subsystem, severity, and time together', () => {
    const f = EMPTY_TIMELINE_FILTER;
    expect(filterTimeline(entries, f)).toHaveLength(entries.length);
    expect(filterTimeline(entries, { ...f, kinds: ['waypoint'] }).every((e) => e.kind === 'waypoint')).toBe(true);
    const mobilityFaults = filterTimeline(entries, { ...f, subsystem: 'mobility', severity: 'fault' });
    expect(mobilityFaults.map((e) => e.code)).toEqual(['FLT_MOBILITY_FAULT']);
    expect(filterTimeline(entries, { ...f, severity: 'fault', fromSec: 13 })).toHaveLength(0);
    expect(filterTimeline(entries, { ...f, severity: 'fault', fromSec: 12, toSec: 12 })).toHaveLength(1);
  });

  it('returns the latest snapshot at or before a time', () => {
    const { telemetryHistory } = SEEDED_DEMO_RUNS[0]!;
    expect(snapshotAt(telemetryHistory, 90)?.timestampSec).toBe(70);
    expect(snapshotAt(telemetryHistory.slice(1), 10)).toBeNull();
  });

  it('allows replay for dense runs and refuses it for sparse samples', () => {
    expect(assessReplay(source.telemetryHistory).available).toBe(true);
    expect(assessReplay(SEEDED_DEMO_RUNS[0]!.telemetryHistory).available).toBe(false);
    expect(assessReplay([]).available).toBe(false);
  });

  it('exports only the given entries and labels them as simulation data', () => {
    const only = entries.slice(0, 2);
    const parsed = JSON.parse(serializeTimelineExport(source, only, EMPTY_TIMELINE_FILTER));
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.classification).toContain('SIMULATION');
  });
});
