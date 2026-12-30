import React from 'react';
import {
  AlertTriangle,
  BatteryWarning,
  BookmarkPlus,
  Pause,
  Play,
  Unplug,
  RotateCcw,
  ShieldAlert,
  Square,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { TerrainGrid } from '../components/TerrainGrid';
import { TelemetryChart } from '../components/TelemetryChart';
import { SCENARIO_META, SIM_DEMO_SCALES } from '../domain/constants';
import { formatDistance, formatDuration, formatSpeed, formatTemperature } from '../domain/units';
import { routeHref } from '../state/routing';
import type { FaultType, ScenarioPreset } from '../domain/types';

export const SimulationPage: React.FC = () => {
  const {
    simulation,
    simulationPlan,
    workspace,
    handleStart,
    handlePause,
    handleResume,
    handleReset,
    handleAbort,
    handleSetScenario,
    handleInjectFault,
    handleRespondFault,
    handleSaveCurrentRun,
    updateSettings,
    setRoute,
  } = useMission();

  const units = workspace.settings.unitSystem;
  const t = simulation.telemetry;
  const timestamps = simulation.telemetryHistory.map((s) => s.timestampSec);

  const faultButtons: Array<{
    type: FaultType;
    label: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { type: 'low_battery', label: 'Low Battery', desc: 'Drops SoC below 20% reserve', icon: BatteryWarning },
    { type: 'sensor_unavailable', label: 'Sensor Dropout', desc: 'Freezes BME280 I2C reading', icon: Unplug },
    { type: 'comms_delay', label: 'Comms Delay', desc: 'Adds latency & packet loss', icon: WifiOff },
    { type: 'mobility_fault', label: 'Wheel Stall', desc: 'Triggers Safe Hold stop', icon: Wrench },
  ];

  return (
    <div className="space-y-5">
      {/* Control Deck */}
      <section className="panel p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="simulated" label="SIMULATOR ONLY" />
              <StatusBadge status={simulation.status} />
              <span className="metric-value rounded bg-slate-800 px-2 py-0.5 text-xs text-cyan-200">
                {simulation.phase}
              </span>
              <span className="metric-value text-xs text-slate-400">
                Seed #{simulation.seed}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Elapsed <span className="metric-value text-slate-200">{formatDuration(simulation.elapsedSec)}</span>{' '}
              · Distance <span className="metric-value text-slate-200">{formatDistance(simulation.distanceTraveledM, units)}</span>{' '}
              · Waypoint{' '}
              <span className="metric-value text-slate-200">
                {Math.min(simulation.activeWaypointIndex + 1, simulationPlan.waypoints.length)}/
                {simulationPlan.waypoints.length}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Simulation scenario preset"
              value={simulation.scenario}
              onChange={(e) => handleSetScenario(e.target.value as ScenarioPreset)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
            >
              {Object.entries(SCENARIO_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>

            <div className="flex overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => updateSettings({ simulationSpeed: spd })}
                  aria-pressed={workspace.settings.simulationSpeed === spd}
                  className={`metric-value px-2.5 py-2 text-xs font-medium transition ${
                    workspace.settings.simulationSpeed === spd
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>

            {simulation.status === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            ) : simulation.status === 'paused' ? (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Resume
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStart}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Start
              </button>
            )}

            {(simulation.status === 'running' || simulation.status === 'paused') && (
              <button
                type="button"
                onClick={handleAbort}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
              >
                <Square className="h-3 w-3 fill-current" />
                Abort
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={() => {
                handleSaveCurrentRun();
                setRoute('reports');
              }}
              disabled={simulation.status === 'idle'}
              title={simulation.status === 'idle' ? 'Start a run first' : undefined}
              className="disabled:cursor-not-allowed disabled:opacity-50 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save Snapshot
            </button>
          </div>
        </div>
        <p className="mt-2.5 text-xs text-slate-400">
          {SCENARIO_META[simulation.scenario].shortDesc} The simulator covers ground{' '}
          {SIM_DEMO_SCALES.traverse}× and drains the battery {SIM_DEMO_SCALES.battery}× faster than
          the planner model so a mission fits a live demo.
        </p>
      </section>

      {/* Safe Fault Injection Panel */}
      <section className="panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-300" />
            <h2 className="text-sm font-semibold text-slate-100">
              Safe Fault Scenarios (Demo Controls)
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Inject simulated warnings to demonstrate operator response procedures
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {faultButtons.map((fb) => {
            const Icon = fb.icon;
            const active = simulation.activeFaults.some((f) => f.type === fb.type);
            return (
              <button
                key={fb.type}
                type="button"
                onClick={() => handleInjectFault(fb.type)}
                disabled={active}
                className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition ${
                  active
                    ? 'border-amber-500/40 bg-amber-500/12 text-amber-200 opacity-80'
                    : 'border-slate-700/90 bg-slate-900/70 text-slate-200 hover:border-amber-400/50 hover:bg-slate-800/80'
                }`}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <span className="block text-xs font-semibold">
                    {active ? `${fb.label} (Active)` : `Trigger ${fb.label}`}
                  </span>
                  <span className="block text-[11px] text-slate-400">{fb.desc}</span>
                </span>
              </button>
            );
          })}
        </div>

        {simulation.activeFaults.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {simulation.activeFaults.map((fault) => (
              <div
                key={fault.id}
                className={`rounded-lg border p-3.5 ${
                  fault.severity === 'fault'
                    ? 'border-rose-500/45 bg-rose-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-300" />
                      <span className="text-sm font-semibold text-white">{fault.title}</span>
                      <StatusBadge status={fault.severity} compact />
                      {fault.acknowledged && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
                          ACK
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-200">
                      <strong>Trigger:</strong> {fault.triggerReason}
                    </p>
                    <p className="text-xs text-slate-300">
                      <strong>Operator Response:</strong> {fault.operatorGuidance}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {!fault.acknowledged && (
                      <button
                        type="button"
                        onClick={() => handleRespondFault(fault.id, 'acknowledge')}
                        className="rounded-lg border border-slate-500 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRespondFault(fault.id, 'mitigate')}
                      className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-white"
                    >
                      {fault.recommendedActionLabel}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Map + Live Charts */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <TerrainGrid
            waypoints={simulationPlan.waypoints}
            hazards={simulationPlan.hazards}
            units={units}
            activeWaypointIndex={
              simulation.activeWaypointIndex < simulationPlan.waypoints.length
                ? simulation.activeWaypointIndex
                : undefined
            }
            roverPos={{ x: t.positionX, y: t.positionY, headingDeg: t.headingDeg }}
          />
          <div className="panel grid grid-cols-2 gap-2.5 p-4 text-xs sm:grid-cols-3">
            <div>
              <span className="text-slate-400">Position</span>
              <div className="metric-value font-semibold text-white">
                ({t.positionX}, {t.positionY}) m
              </div>
            </div>
            <div>
              <span className="text-slate-400">Speed</span>
              <div className="metric-value font-semibold text-white">
                {formatSpeed(t.speedMps, units)}
              </div>
            </div>
            <div>
              <span className="text-slate-400">Internal Temp</span>
              <div className="metric-value font-semibold text-white">
                {formatTemperature(t.internalTempC, units)}
              </div>
            </div>
            <div>
              <span className="text-slate-400">Battery</span>
              <div className="metric-value font-semibold text-emerald-300">
                {t.batteryPct.toFixed(1)}% ({t.batteryVoltageV.toFixed(2)}V)
              </div>
            </div>
            <div>
              <span className="text-slate-400">RTT Latency</span>
              <div className="metric-value font-semibold text-cyan-200">
                {t.commsLatencyMs} ms
              </div>
            </div>
            <div>
              <span className="text-slate-400">Packet Queue</span>
              <div className="metric-value font-semibold text-white">{t.queueDepth} pkts</div>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <TelemetryChart
            title="Power Balance Timeline (Simulated)"
            timestamps={timestamps}
            series={[
              {
                id: 'batt',
                label: 'Battery SoC',
                unit: '%',
                color: '#34d399',
                values: simulation.telemetryHistory.map((s) => s.batteryPct),
              },
              {
                id: 'solar',
                label: 'Solar Input',
                unit: 'W',
                color: '#fbbf24',
                values: simulation.telemetryHistory.map((s) => s.solarInputW),
              },
            ]}
            yMin={0}
            yMax={100}
            height={175}
          />
          <TelemetryChart
            title="Comms Latency Timeline (Simulated)"
            timestamps={timestamps}
            series={[
              {
                id: 'rtt',
                label: 'Latency',
                unit: 'ms',
                color: '#38bdf8',
                values: simulation.telemetryHistory.map((s) => s.commsLatencyMs),
              },
            ]}
            yMin={0}
            height={175}
          />
          <TelemetryChart
            title="Packet Loss Timeline (Simulated)"
            timestamps={timestamps}
            series={[
              {
                id: 'loss',
                label: 'Packet Loss',
                unit: '%',
                color: '#fb7185',
                values: simulation.telemetryHistory.map((s) => s.packetLossPct),
              },
            ]}
            yMin={0}
            height={140}
          />
        </div>
      </div>

      {/* Live Event History */}
      <section className="panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            Mission Event Log ({simulation.events.length})
          </h3>
          <a href={routeHref('timeline')} className="text-xs font-medium text-cyan-300 hover:text-cyan-200">
            Open Operations Timeline
          </a>
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {simulation.events.map((ev) => (
            <div
              key={ev.id}
              className="panel-subtle flex flex-col gap-1 p-2.5 sm:flex-row sm:items-center sm:gap-3"
            >
              <div className="flex shrink-0 items-center gap-2">
                <span className="metric-value w-14 text-[11px] text-slate-400">
                  T+{formatDuration(ev.timestampSec)}
                </span>
                <StatusBadge status={ev.severity} compact label={ev.code} />
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <span className="text-slate-100">{ev.message}</span>
                {ev.detail && <span className="ml-2 text-slate-400">{ev.detail}</span>}
              </div>
              <span className="text-[11px] uppercase tracking-wider text-slate-400">
                {ev.subsystem}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
