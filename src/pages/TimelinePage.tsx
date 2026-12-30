import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download, Pause, Play, Printer } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { TerrainGrid } from '../components/TerrainGrid';
import { Button, EmptyState, Field, Panel, Stat } from '../components/ui';
import { downloadJson, INPUT_CLASS } from '../components/controls';
import { SCENARIO_META } from '../domain/constants';
import {
  assessReplay,
  buildTimeline,
  EMPTY_TIMELINE_FILTER,
  filterTimeline,
  serializeTimelineExport,
  snapshotAt,
  TIMELINE_KIND_LABELS,
  type TimelineEntry,
  type TimelineFilter,
  type TimelineKind,
  type TimelineSource,
} from '../domain/timeline';
import { formatDuration, formatIsoShort, formatSpeed, formatTemperature } from '../domain/units';
import type { MissionEvent, SubsystemId, TelemetrySample, UnitSystem } from '../domain/types';

const SEVERITY_COLORS: Record<MissionEvent['severity'], string> = {
  info: '#7dd3fc',
  action: '#a5b4fc',
  warning: '#fbbf24',
  fault: '#fb7185',
};

const SUBSYSTEMS: Array<SubsystemId | 'mission'> = ['mission', 'power', 'mobility', 'sensors', 'comms', 'computing'];

export const TimelinePage: React.FC = () => {
  const {
    workspace,
    simulation,
    simulationPlan,
    selectedRunId,
    timelineRunId,
    setTimelineRunId,
    setBenchScenario,
    setRoute,
  } = useMission();
  const liveActive = simulation.status === 'running' || simulation.status === 'paused';
  const useLive = liveActive && (timelineRunId === null || timelineRunId === 'live');
  const run = useLive
    ? null
    : (workspace.runs.find((r) => r.id === timelineRunId) ??
      workspace.runs.find((r) => r.id === selectedRunId) ??
      workspace.runs[0] ??
      null);

  const source = useMemo((): TimelineSource | null => {
    if (useLive) {
      return {
        runId: simulation.runId ?? 'live',
        planName: simulation.planName,
        scenario: simulation.scenario,
        elapsedSec: simulation.elapsedSec,
        plan: simulationPlan,
        events: simulation.events,
        observations: simulation.observations,
        telemetryHistory: simulation.telemetryHistory,
      };
    }
    if (!run) return null;
    return {
      runId: run.id,
      planName: run.planName,
      scenario: run.scenario,
      elapsedSec: run.elapsedSec,
      plan: run.planSnapshot,
      events: run.events,
      observations: run.observations,
      telemetryHistory: run.telemetryHistory,
    };
  }, [useLive, simulation, simulationPlan, run]);

  if (!source) {
    return (
      <EmptyState
        title="No runs to show"
        action={
          <Button variant="primary" onClick={() => setRoute('simulation')}>
            Open Simulation
          </Button>
        }
      >
        Start a simulation. Its events appear here while it runs and after it is saved.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-5">
      <section className="no-print flex flex-wrap items-end justify-between gap-4">
        <Field label="Run" className="w-full max-w-md">
          <select
            className={INPUT_CLASS}
            value={useLive ? 'live' : source.runId}
            onChange={(e) => setTimelineRunId(e.target.value)}
          >
            {liveActive && <option value="live">Current run: {simulation.planName}</option>}
            {workspace.runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.planName}, {SCENARIO_META[r.scenario].label}, {formatIsoShort(r.startedAtIso)}
                {r.isDemoSeed ? ' (sample)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Button
          onClick={() => {
            setBenchScenario(source.scenario);
            setRoute('bench');
          }}
        >
          Check {SCENARIO_META[source.scenario].label} on the bench
        </Button>
      </section>
      {run?.isDemoSeed && (
        <p className="text-xs text-amber-200">
          This is a hand-written sample bundled with the app. It was not produced by a run on this device.
        </p>
      )}
      <TimelineView key={source.runId} source={source} live={useLive} />
    </div>
  );
};

const TimelineView: React.FC<{ source: TimelineSource; live: boolean }> = ({ source, live }) => {
  const { workspace } = useMission();
  const units = workspace.settings.unitSystem;
  const [filter, setFilter] = useState<TimelineFilter>(EMPTY_TIMELINE_FILTER);
  const [openId, setOpenId] = useState<string | null>(null);

  const entries = useMemo(() => buildTimeline(source), [source]);
  const visible = useMemo(() => filterTimeline(entries, filter), [entries, filter]);
  const count = (kind: TimelineKind) => entries.filter((e) => e.kind === kind).length;
  const presentKinds = (Object.keys(TIMELINE_KIND_LABELS) as TimelineKind[]).filter((k) => count(k) > 0);
  const filtered = JSON.stringify(filter) !== JSON.stringify(EMPTY_TIMELINE_FILTER);

  const toggleKind = (kind: TimelineKind) =>
    setFilter((f) => ({
      ...f,
      kinds: f.kinds.includes(kind) ? f.kinds.filter((k) => k !== kind) : [...f.kinds, kind],
    }));
  const parseSec = (value: string) => (value === '' ? null : Math.max(0, Number(value)));

  return (
    <>
      <section className="print-surface border-0! grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Run totals">
        <Stat label="Elapsed" value={formatDuration(source.elapsedSec)} note={live ? 'Still running' : undefined} />
        <Stat label="Faults and warnings" value={count('fault')} />
        <Stat label="Acknowledged" value={count('acknowledgement')} />
        <Stat label="Mitigated" value={count('mitigation')} />
      </section>

      {live ? (
        <p className="text-xs text-slate-300">Replay becomes available when this run ends.</p>
      ) : (
        <ReplayPanel source={source} entries={entries} units={units} />
      )}

      <section className="panel print-surface p-4 sm:p-5">
        <div className="print-only mb-4">
          <h1 className="text-xl font-bold">AstraLab mission log: {source.planName}</h1>
          <p>Prototype simulation record. Not real spacecraft or sensor data.</p>
          <p>
            Run {source.runId}. Scenario: {SCENARIO_META[source.scenario].label}. Printed{' '}
            {formatIsoShort(new Date().toISOString())}.
          </p>
        </div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Events</h2>
            <p className="text-xs text-slate-400">
              Showing {visible.length} of {entries.length}, oldest first. “Derived” entries are calculated from
              recorded telemetry.
            </p>
          </div>
          <div className="no-print flex gap-2">
            <Button
              disabled={visible.length === 0}
              onClick={() =>
                downloadJson(`astralab-timeline-${source.runId}.json`, serializeTimelineExport(source, visible, filter))
              }
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            <Button disabled={visible.length === 0} onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print log
            </Button>
          </div>
        </div>

        <div className="no-print mb-4 space-y-3">
          <div role="group" aria-label="Event types" className="flex flex-wrap gap-1.5">
            {presentKinds.map((kind) => {
              const on = filter.kinds.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleKind(kind)}
                  className={`min-h-8 rounded-full border px-3 text-xs transition ${
                    on
                      ? 'border-cyan-400 bg-cyan-400 font-semibold text-slate-950'
                      : 'border-slate-600 text-slate-200 hover:border-cyan-400/60'
                  }`}
                >
                  {TIMELINE_KIND_LABELS[kind]} ({count(kind)})
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_7rem_7rem_auto] sm:items-end">
            <Field label="Subsystem">
              <select
                className={INPUT_CLASS}
                value={filter.subsystem}
                onChange={(e) => setFilter({ ...filter, subsystem: e.target.value as TimelineFilter['subsystem'] })}
              >
                <option value="all">All subsystems</option>
                {SUBSYSTEMS.map((s) => (
                  <option key={s} value={s}>
                    {s[0]!.toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Severity">
              <select
                className={INPUT_CLASS}
                value={filter.severity}
                onChange={(e) => setFilter({ ...filter, severity: e.target.value as TimelineFilter['severity'] })}
              >
                <option value="all">All severities</option>
                <option value="info">Info</option>
                <option value="action">Operator action</option>
                <option value="warning">Warning</option>
                <option value="fault">Fault</option>
              </select>
            </Field>
            <Field label="From (s)">
              <input
                type="number"
                min={0}
                className={INPUT_CLASS}
                value={filter.fromSec ?? ''}
                onChange={(e) => setFilter({ ...filter, fromSec: parseSec(e.target.value) })}
              />
            </Field>
            <Field label="To (s)">
              <input
                type="number"
                min={0}
                className={INPUT_CLASS}
                value={filter.toSec ?? ''}
                onChange={(e) => setFilter({ ...filter, toSec: parseSec(e.target.value) })}
              />
            </Field>
            <Button disabled={!filtered} onClick={() => setFilter(EMPTY_TIMELINE_FILTER)}>
              Clear filters
            </Button>
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState title="No events match these filters">Clear a filter or widen the time range.</EmptyState>
        ) : (
          <ol className="divide-y divide-slate-800">
            {visible.map((entry) => (
              <TimelineRow
                key={entry.id}
                entry={entry}
                open={openId === entry.id}
                onToggle={() => setOpenId(openId === entry.id ? null : entry.id)}
                snapshot={openId === entry.id ? snapshotAt(source.telemetryHistory, entry.timestampSec) : null}
                units={units}
              />
            ))}
          </ol>
        )}
      </section>
    </>
  );
};

const TimelineRow: React.FC<{
  entry: TimelineEntry;
  open: boolean;
  onToggle: () => void;
  snapshot: TelemetrySample | null;
  units: UnitSystem;
}> = ({ entry, open, onToggle, snapshot, units }) => (
  <li>
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex w-full items-start gap-3 rounded py-2.5 text-left text-xs hover:bg-slate-800/40"
    >
      <span className="metric-value w-14 shrink-0 pt-0.5 text-slate-300">T+{formatDuration(entry.timestampSec)}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-slate-100">{entry.message}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400">
          <StatusBadge status={entry.severity} compact />
          {TIMELINE_KIND_LABELS[entry.kind]}, {entry.subsystem}
          {entry.origin === 'derived' && ', derived'}
        </span>
      </span>
      <ChevronDown
        className={`no-print mt-1 h-4 w-4 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
        aria-hidden="true"
      />
    </button>
    {open && (
      <div className="mb-3 ml-0 space-y-3 rounded-lg bg-slate-900/70 p-3 text-xs sm:ml-17">
        <p className="text-slate-200">{entry.explanation}</p>
        {entry.detail && <p className="text-slate-300">{entry.detail}</p>}
        {snapshot ? (
          <>
            <p className="font-medium text-slate-100">
              Simulated telemetry at T+{formatDuration(snapshot.timestampSec)}
              {snapshot.timestampSec !== entry.timestampSec &&
                ` (latest sample, ${entry.timestampSec - snapshot.timestampSec} s before this event)`}
            </p>
            <Snapshot sample={snapshot} units={units} />
          </>
        ) : (
          <p className="text-slate-400">No telemetry was kept for this time. Long runs keep only the latest 180 samples.</p>
        )}
      </div>
    )}
  </li>
);

const Snapshot: React.FC<{ sample: TelemetrySample; units: UnitSystem }> = ({ sample: s, units }) => (
  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
    {[
      ['Phase', s.phase],
      ['Battery', `${s.batteryPct.toFixed(1)}%`],
      ['Position', `${s.positionX}, ${s.positionY} m`],
      ['Speed', formatSpeed(s.speedMps, units)],
      ['Latency', `${s.commsLatencyMs} ms`],
      ['Packet loss', `${s.packetLossPct}%`],
      ['Ambient', formatTemperature(s.ambientTempC, units)],
      ['CPU', `${s.cpuLoadPct}%`],
    ].map(([k, v]) => (
      <div key={k}>
        <dt className="text-slate-400">{k}</dt>
        <dd className="metric-value text-slate-100">{v}</dd>
      </div>
    ))}
  </dl>
);

const ReplayPanel: React.FC<{ source: TimelineSource; entries: TimelineEntry[]; units: UnitSystem }> = ({
  source,
  entries,
  units,
}) => {
  const samples = source.telemetryHistory;
  const replay = useMemo(() => assessReplay(samples), [samples]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = samples.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((i) => Math.min(last, i + 1)), 200);
    return () => window.clearInterval(timer);
  }, [playing, last]);
  useEffect(() => {
    if (index >= last) setPlaying(false);
  }, [index, last]);

  const sample = samples[Math.min(index, last)];
  const cursorSec = replay.available && sample ? sample.timestampSec : null;
  const recent = cursorSec === null ? [] : entries.filter((e) => e.timestampSec <= cursorSec).slice(-3).reverse();

  return (
    <Panel
      title="Replay"
      className="no-print"
      description={
        replay.available
          ? `Steps through ${samples.length} recorded samples. Nothing between samples is filled in.${
              replay.truncated ? ` Recording starts at T+${formatDuration(replay.fromSec)} because long runs keep only the latest samples.` : ''
            }`
          : `Not available for this run. ${replay.reason}`
      }
    >
      <LaneChart entries={entries} endSec={Math.max(source.elapsedSec, 1)} cursorSec={cursorSec} />
      {replay.available && sample && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <Button
              variant="primary"
              onClick={() => {
                if (!playing && index >= last) setIndex(0);
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </Button>
            <input
              type="range"
              min={0}
              max={last}
              value={index}
              onChange={(e) => {
                setPlaying(false);
                setIndex(Number(e.target.value));
              }}
              aria-label="Replay position"
              aria-valuetext={`T+${formatDuration(sample.timestampSec)}, ${sample.phase}`}
              className="min-w-0 flex-1 accent-cyan-400"
            />
            <span className="metric-value text-sm text-slate-100">T+{formatDuration(sample.timestampSec)}</span>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <TerrainGrid
              waypoints={source.plan.waypoints}
              hazards={source.plan.hazards}
              units={units}
              caption="Recorded simulated position"
              roverPos={{ x: sample.positionX, y: sample.positionY, headingDeg: sample.headingDeg }}
            />
            <div className="space-y-5">
              <Snapshot sample={sample} units={units} />
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white">Latest events at this point</h3>
                <ul className="space-y-2 text-xs">
                  {recent.map((e) => (
                    <li key={e.id} className="flex gap-3">
                      <span className="metric-value text-slate-400">T+{formatDuration(e.timestampSec)}</span>
                      <span className="text-slate-100">{e.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      )}
    </Panel>
  );
};

/** One lane per event type. The event list below is the text equivalent. */
const LaneChart: React.FC<{ entries: TimelineEntry[]; endSec: number; cursorSec: number | null }> = ({
  entries,
  endSec,
  cursorSec,
}) => {
  const kinds = (Object.keys(TIMELINE_KIND_LABELS) as TimelineKind[]).filter((k) => entries.some((e) => e.kind === k));
  const laneH = 24;
  const left = 130;
  const width = 800;
  const right = 24;
  const height = kinds.length * laneH + 22;
  const x = (sec: number) => left + (Math.min(sec, endSec) / endSec) * (width - left - right);
  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[600px]"
        role="img"
        aria-label="Events by type over mission time"
      >
        {kinds.map((kind, i) => {
          const y = i * laneH + laneH / 2;
          return (
            <g key={kind}>
              <text x={0} y={y + 4} fill="#cbd5e1" fontSize="12">
                {TIMELINE_KIND_LABELS[kind]}
              </text>
              <line x1={left} x2={width - right} y1={y} y2={y} stroke="rgba(148,163,184,0.22)" />
              {entries
                .filter((e) => e.kind === kind)
                .map((e) => {
                  const cx = x(e.timestampSec);
                  const alert = e.severity === 'warning' || e.severity === 'fault';
                  return (
                    <g key={e.id}>
                      <title>{`T+${formatDuration(e.timestampSec)} ${e.message}`}</title>
                      <circle cx={cx} cy={y} r="11" fill="transparent" />
                      {alert ? (
                        <polygon
                          points={`${cx},${y - 7} ${cx + 7},${y + 5} ${cx - 7},${y + 5}`}
                          fill={SEVERITY_COLORS[e.severity]}
                          stroke="#0c121e"
                          strokeWidth="1.5"
                        />
                      ) : (
                        <circle cx={cx} cy={y} r="5" fill={SEVERITY_COLORS[e.severity]} stroke="#0c121e" strokeWidth="1.5" />
                      )}
                    </g>
                  );
                })}
            </g>
          );
        })}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <text key={f} x={x(endSec * f)} y={height - 4} textAnchor="middle" fill="#94a3b8" fontSize="11">
            {formatDuration(endSec * f)}
          </text>
        ))}
        {cursorSec !== null && (
          <line x1={x(cursorSec)} x2={x(cursorSec)} y1={0} y2={height - 18} stroke="#ffffff" strokeWidth="1.5" />
        )}
      </svg>
      <p className="mt-1 text-xs text-slate-400">Triangles are warnings and faults. Circles are everything else.</p>
    </div>
  );
};
