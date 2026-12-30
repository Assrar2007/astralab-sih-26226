import React, { useMemo, useState } from 'react';
import {
  Download,
  ListTree,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { TelemetryChart } from '../components/TelemetryChart';
import { SCENARIO_META } from '../domain/constants';
import { serializeMissionReportExport } from '../domain/validation';
import { PAYLOAD_CATALOG } from '../domain/payloads';
import { ObservationList } from '../components/ObservationList';
import { formatDistance, formatDuration, formatIsoShort } from '../domain/units';

export const ReportsPage: React.FC = () => {
  const { workspace, selectedRunId, setSelectedRunId, deleteRun, openTimeline } = useMission();
  const units = workspace.settings.unitSystem;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'complete' | 'aborted' | 'in_progress'>('all');
  const [eventQuery, setEventQuery] = useState('');

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspace.runs.filter((run) => {
      if (statusFilter !== 'all' && run.status !== statusFilter) return false;
      if (!q) return true;
      return (
        run.planName.toLowerCase().includes(q) ||
        run.objective.toLowerCase().includes(q) ||
        SCENARIO_META[run.scenario].label.toLowerCase().includes(q) ||
        run.events.some((e) => e.message.toLowerCase().includes(q))
      );
    });
  }, [workspace.runs, query, statusFilter]);

  const activeRun =
    filteredRuns.find((r) => r.id === selectedRunId) ??
    workspace.runs.find((r) => r.id === selectedRunId) ??
    filteredRuns[0] ??
    null;

  const filteredEvents = useMemo(() => {
    if (!activeRun) return [];
    const eq = eventQuery.trim().toLowerCase();
    if (!eq) return activeRun.events;
    return activeRun.events.filter(
      (ev) =>
        ev.message.toLowerCase().includes(eq) ||
        ev.code.toLowerCase().includes(eq) ||
        ev.subsystem.toLowerCase().includes(eq),
    );
  }, [activeRun, eventQuery]);

  const handleExportRunJson = () => {
    if (!activeRun) return;
    const json = serializeMissionReportExport(activeRun);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astralab-report-${activeRun.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Search & Filter Toolbar */}
      <section className="no-print panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search mission runs or events..."
                aria-label="Search mission runs"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <select
              aria-label="Filter runs by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'complete' | 'aborted' | 'in_progress')
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="all">All Statuses</option>
              <option value="complete">Complete</option>
              <option value="aborted">Aborted</option>
              <option value="in_progress">Snapshot / In Progress</option>
            </select>
          </div>
          <div className="text-xs text-slate-400">
            Showing <span className="metric-value text-slate-200">{filteredRuns.length}</span> of{' '}
            <span className="metric-value text-slate-200">{workspace.runs.length}</span> saved runs
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Run List */}
        <aside className="no-print space-y-2.5 lg:col-span-4">
          {filteredRuns.length === 0 ? (
            <div className="panel p-6 text-center text-xs text-slate-400">
              No mission runs match the current search filter. Run a simulation or save a snapshot
              to create a record.
            </div>
          ) : (
            filteredRuns.map((run) => {
              const isSelected = activeRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-cyan-400/50 bg-cyan-500/12'
                      : 'border-[#1f2b42] bg-[#0f1523] hover:border-slate-600'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-white">
                      {run.planName}
                    </span>
                    <StatusBadge
                      status={run.status === 'in_progress' ? 'running' : run.status}
                      compact
                      label={run.status === 'in_progress' ? 'SNAPSHOT' : run.status.toUpperCase()}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span>{SCENARIO_META[run.scenario].label}</span>
                    <span className="metric-value">{formatDuration(run.elapsedSec)}</span>
                    <span className="metric-value">{run.finalBatteryPct.toFixed(1)}% SoC</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{formatIsoShort(run.startedAtIso)}</span>
                    <span className="text-cyan-300">
                      {run.isDemoSeed ? 'Bundled sample' : run.origin === 'bench' ? 'From bench' : 'Saved run'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Run Detail & Printable Report */}
        <section className="lg:col-span-8">
          {!activeRun ? (
            <div className="panel p-8 text-center text-sm text-slate-400">
              Select a mission run to inspect its plan, telemetry timeline, warnings, and export options.
            </div>
          ) : (
            <div className="panel print-surface space-y-5 p-5">
              {/* Header */}
              <div className="flex flex-col justify-between gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status="simulated" label="PROTOTYPE / SIMULATION RECORD" />
                    <StatusBadge
                      status={activeRun.status === 'in_progress' ? 'running' : activeRun.status}
                      label={activeRun.status === 'in_progress' ? 'SNAPSHOT' : undefined}
                    />
                  </div>
                  <h2 className="text-xl font-bold text-white">{activeRun.planName}</h2>
                  <p className="text-xs text-slate-300">{activeRun.objective}</p>
                  <p className="text-[11px] text-slate-400">
                    Run ID: <span className="metric-value text-slate-300">{activeRun.id}</span> ·
                    Started: {formatIsoShort(activeRun.startedAtIso)} · Data Source:{' '}
                    <strong className="text-cyan-200">{activeRun.dataSource}</strong>
                  </p>
                </div>

                <div className="no-print flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportRunJson}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:border-cyan-400/40"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Report
                  </button>
                  <button
                    type="button"
                    onClick={() => openTimeline(activeRun.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:border-cyan-400/40"
                  >
                    <ListTree className="h-3.5 w-3.5" />
                    Timeline
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRun(activeRun.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-200 hover:bg-rose-500/20"
                    aria-label={`Delete run ${activeRun.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* KPI Summary */}
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="panel-subtle p-3">
                  <span className="block text-slate-400">Elapsed Time</span>
                  <span className="metric-value text-base font-semibold text-white">
                    {formatDuration(activeRun.elapsedSec)}
                  </span>
                </div>
                <div className="panel-subtle p-3">
                  <span className="block text-slate-400">Distance</span>
                  <span className="metric-value text-base font-semibold text-white">
                    {formatDistance(activeRun.distanceTraveledM, units)}
                  </span>
                </div>
                <div className="panel-subtle p-3">
                  <span className="block text-slate-400">Final Battery</span>
                  <span className="metric-value text-base font-semibold text-emerald-300">
                    {activeRun.finalBatteryPct.toFixed(1)}%
                  </span>
                </div>
                <div className="panel-subtle p-3">
                  <span className="block text-slate-400">Warnings / Faults</span>
                  <span className="metric-value text-base font-semibold text-amber-300">
                    {activeRun.warningCount} / {activeRun.faultCount}
                  </span>
                </div>
              </div>

              {/* Telemetry Timeline */}
              <TelemetryChart
                title="Recorded Telemetry Timeline (Simulated)"
                timestamps={activeRun.telemetryHistory.map((s) => s.timestampSec)}
                series={[
                  {
                    id: 'batt',
                    label: 'Battery',
                    unit: '%',
                    color: '#34d399',
                    values: activeRun.telemetryHistory.map((s) => s.batteryPct),
                  },
                  {
                    id: 'temp',
                    label: 'Internal Temp',
                    unit: '°C',
                    color: '#fbbf24',
                    values: activeRun.telemetryHistory.map((s) => s.internalTempC),
                  },
                ]}
                height={175}
              />

              {/* Plan Snapshot */}
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white">
                  Mission Plan Snapshot ({activeRun.planSnapshot.waypoints.length} waypoints)
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Label</th>
                        <th className="px-3 py-2">Grid (m)</th>
                        <th className="px-3 py-2">Action</th>
                        <th className="px-3 py-2">Dwell</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {activeRun.planSnapshot.waypoints.map((wp, idx) => (
                        <tr key={wp.id}>
                          <td className="metric-value px-3 py-2 text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-2 text-slate-100">{wp.label}</td>
                          <td className="metric-value px-3 py-2 text-slate-300">
                            ({wp.x}, {wp.y})
                          </td>
                          <td className="px-3 py-2 text-cyan-200">{wp.action}</td>
                          <td className="metric-value px-3 py-2 text-slate-300">
                            {wp.durationSec}s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Observation log */}
              <div>
                <h3 className="mb-2 text-sm font-semibold text-white">
                  Observation Log ({activeRun.observations.length})
                </h3>
                <p className="mb-2 text-xs text-slate-300">
                  Fitted payloads:{' '}
                  {activeRun.planSnapshot.payloadIds.map((id) => PAYLOAD_CATALOG[id].label).join(', ') ||
                    'none'}
                  . Payload entries are simulated.
                </p>
                <ObservationList observations={activeRun.observations} />
              </div>

              {/* Event Log */}
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    Event & Warning Timeline ({filteredEvents.length})
                  </h3>
                  <input
                    type="search"
                    value={eventQuery}
                    onChange={(e) => setEventQuery(e.target.value)}
                    placeholder="Filter events..."
                    aria-label="Filter events in selected run"
                    className="no-print rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-400"
                  />
                </div>
                <div className="space-y-1.5">
                  {filteredEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="panel-subtle flex flex-col gap-1 p-2.5 text-xs sm:flex-row sm:items-center sm:gap-3"
                    >
                      <span className="metric-value w-14 shrink-0 text-[11px] text-slate-400">
                        T+{formatDuration(ev.timestampSec)}
                      </span>
                      <StatusBadge status={ev.severity} compact label={ev.code} />
                      <span className="flex-1 text-slate-200">{ev.message}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                Disclaimer: Generated by AstraLab (SIH PS 26226 student innovation demonstrator).
                Values labeled "simulator" represent deterministic mathematical demo data and are
                not real spacecraft or physical sensor records.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

