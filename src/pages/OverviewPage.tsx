import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  Compass,
  Gauge,
  Play,
  Radio,
  Thermometer,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { RoverSchematic } from '../components/RoverSchematic';
import { TelemetryChart } from '../components/TelemetryChart';
import { SCENARIO_META } from '../domain/constants';
import { formatDuration, formatSpeed, formatTemperature } from '../domain/units';

export const OverviewPage: React.FC = () => {
  const {
    simulation,
    activePlan,
    workspace,
    hardwareStatus,
    setRoute,
    handleStart,
    handleResume,
    handlePause,
    handleReset,
    handleRespondFault,
  } = useMission();

  const t = simulation.telemetry;
  const units = workspace.settings.unitSystem;
  const recentEvents = simulation.events.slice(0, 6);
  const timestamps = simulation.telemetryHistory.map((s) => s.timestampSec);

  const batteryStatus = t.batteryPct < 20 ? 'fault' : t.batteryPct < 35 ? 'warning' : 'nominal';
  const commsStatus = t.commsLatencyMs > 400 ? 'warning' : 'nominal';

  return (
    <div className="space-y-5">
      {/* Mission Hero Banner */}
      <section className="panel grid-bg p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="simulated" label="SIMULATOR DATA (DEMO)" />
              <StatusBadge status={simulation.status} />
              <span className="rounded border border-slate-700 bg-slate-900/70 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {SCENARIO_META[simulation.scenario].label}
              </span>
            </div>
            <h2 className="text-2xl font-bold text-white sm:text-[26px]">
              {activePlan.name}
            </h2>
            <p className="max-w-2xl text-sm text-slate-300">{activePlan.objective}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
              <span>
                Phase: <strong className="metric-value text-cyan-200">{simulation.phase}</strong>
              </span>
              <span>
                Elapsed:{' '}
                <strong className="metric-value text-slate-100">
                  {formatDuration(simulation.elapsedSec)}
                </strong>
              </span>
              <span>
                Waypoint:{' '}
                <strong className="metric-value text-slate-100">
                  {Math.min(simulation.activeWaypointIndex + 1, activePlan.waypoints.length)}/
                  {activePlan.waypoints.length}
                </strong>
              </span>
              <span>
                Hardware: <strong className="text-amber-300">Disconnected</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {simulation.status === 'idle' || simulation.status === 'complete' || simulation.status === 'aborted' ? (
              <button
                type="button"
                onClick={() => {
                  handleStart();
                  setRoute('simulation');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                {simulation.status === 'idle' ? 'Start Mission Simulation' : 'Re-run Simulation'}
              </button>
            ) : simulation.status === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                <Pause className="h-4 w-4" />
                Pause Simulation
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handleResume();
                  setRoute('simulation');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume Simulation
              </button>
            )}

            <button
              type="button"
              onClick={() => setRoute('planner')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/80 px-3.5 py-2.5 text-sm font-medium text-slate-100 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              Open Planner
              <ArrowRight className="h-4 w-4" />
            </button>

            {simulation.status !== 'idle' && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2.5 text-sm text-slate-300 transition hover:border-slate-500 hover:text-white"
                aria-label="Reset simulation"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Warnings Banner */}
      {simulation.activeFaults.length > 0 && (
        <section className="space-y-2.5" aria-label="Active warnings and faults">
          {simulation.activeFaults.map((fault) => (
            <div
              key={fault.id}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                fault.severity === 'fault'
                  ? 'border-rose-500/45 bg-rose-500/10'
                  : 'border-amber-500/40 bg-amber-500/10'
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    fault.severity === 'fault' ? 'text-rose-300' : 'text-amber-300'
                  }`}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{fault.title}</span>
                    <StatusBadge status={fault.severity} compact />
                    <span className="metric-value text-[11px] text-slate-300">
                      T+{formatDuration(fault.triggeredAtSec)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-200">{fault.operatorGuidance}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRespondFault(fault.id, 'mitigate')}
                  className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white"
                >
                  {fault.recommendedActionLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('simulation')}
                  className="rounded-lg border border-slate-500/60 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800/70"
                >
                  Inspect
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Telemetry KPI Cards */}
      <section aria-label="Key telemetry indicators" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="panel p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <BatteryCharging className="h-4 w-4 text-emerald-400" />
              Battery
            </span>
            <StatusBadge status={batteryStatus} compact label={batteryStatus === 'nominal' ? 'OK' : batteryStatus.toUpperCase()} />
          </div>
          <div className="metric-value text-2xl font-semibold text-white">
            {t.batteryPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            <span className="metric-value text-slate-300">{t.batteryVoltageV.toFixed(2)} V</span> ·{' '}
            Solar <span className="metric-value text-emerald-300">{t.solarInputW.toFixed(1)} W</span>
          </div>
        </div>

        <div className="panel p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Thermometer className="h-4 w-4 text-amber-300" />
              Temperature
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">Sim</span>
          </div>
          <div className="metric-value text-2xl font-semibold text-white">
            {formatTemperature(t.internalTempC, units)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Ambient:{' '}
            <span className="metric-value text-slate-300">
              {formatTemperature(t.ambientTempC, units)}
            </span>
          </div>
        </div>

        <div className="panel p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-4 w-4 text-cyan-300" />
              Comms Link
            </span>
            <StatusBadge status={commsStatus} compact label={commsStatus === 'nominal' ? 'OK' : 'DELAY'} />
          </div>
          <div className="metric-value text-2xl font-semibold text-white">
            {t.signalStrengthDbm.toFixed(0)} dBm
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            RTT <span className="metric-value text-slate-300">{t.commsLatencyMs} ms</span> · Loss{' '}
            <span className="metric-value text-slate-300">{t.packetLossPct.toFixed(1)}%</span>
          </div>
        </div>

        <div className="panel p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-indigo-300" />
              Orientation
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">IMU</span>
          </div>
          <div className="metric-value text-2xl font-semibold text-white">
            {t.headingDeg.toFixed(0)}°
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Pitch <span className="metric-value text-slate-300">{t.pitchDeg.toFixed(1)}°</span> · Roll{' '}
            <span className="metric-value text-slate-300">{t.rollDeg.toFixed(1)}°</span>
          </div>
        </div>

        <div className="panel p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Gauge className="h-4 w-4 text-teal-300" />
              Mobility
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-500">4WD</span>
          </div>
          <div className="metric-value text-2xl font-semibold text-white">
            {formatSpeed(t.speedMps, units)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Torque{' '}
            <span className="metric-value text-slate-300">{t.motorTorqueNm.toFixed(2)} Nm</span> ·{' '}
            {simulation.controls.driveEnabled ? 'Enabled' : 'Held'}
          </div>
        </div>
      </section>

      {/* Schematic + Events */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RoverSchematic
            subsystems={simulation.subsystems}
            solarDeployed={simulation.controls.solarPanelDeployed}
            onSelectSubsystem={() => setRoute('subsystems')}
          />
        </div>

        <div className="panel flex flex-col p-4 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Recent Events & Warnings</h3>
              <p className="text-xs text-slate-400">Derived from current simulation state</p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('simulation')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              View log →
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto">
            {recentEvents.map((ev) => (
              <div key={ev.id} className="panel-subtle flex items-start gap-2.5 p-2.5">
                <StatusBadge status={ev.severity} compact label={ev.code} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs leading-snug text-slate-200">{ev.message}</div>
                  <div className="metric-value mt-0.5 text-[10px] text-slate-400">
                    T+{formatDuration(ev.timestampSec)} · {ev.subsystem}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400">
            <strong className="text-slate-200">Adapter Status:</strong> {hardwareStatus.detail}
          </div>
        </div>
      </section>

      {/* Live Telemetry Trend */}
      <TelemetryChart
        title="Power & Signal Trend (Simulated)"
        subtitle="Hover chart to inspect historical samples captured during the current run."
        timestamps={timestamps}
        series={[
          {
            id: 'batt',
            label: 'Battery',
            unit: '%',
            color: '#34d399',
            values: simulation.telemetryHistory.map((s) => s.batteryPct),
          },
          {
            id: 'cpu',
            label: 'CPU Load',
            unit: '%',
            color: '#38bdf8',
            values: simulation.telemetryHistory.map((s) => s.cpuLoadPct),
          },
        ]}
        yMin={0}
        yMax={100}
      />

      {/* SIH Demo Sequence Guide */}
      <section className="panel p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-100">
          Recommended 3-Minute SIH Evaluation Walkthrough
        </h3>
        <div className="grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {[
            { step: '1', label: 'Review Overview', detail: 'Confirm simulator label & disconnected HW badge.', target: 'overview' as const },
            { step: '2', label: 'Plan Waypoints', detail: 'Add a waypoint on the grid and inspect validation.', target: 'planner' as const },
            { step: '3', label: 'Run Simulation', detail: 'Start mission and watch telemetry curves update.', target: 'simulation' as const },
            { step: '4', label: 'Inject a Fault', detail: 'Trigger low-battery or sensor fault & mitigate it.', target: 'simulation' as const },
            { step: '5', label: 'Inspect & Export', detail: 'Open Data & Reports to export JSON/print report.', target: 'reports' as const },
            { step: '6', label: 'Explain Hardware', detail: 'Show BOM, block diagram & v1 telemetry contract.', target: 'hardware' as const },
          ].map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => setRoute(item.target)}
              className="panel-subtle flex items-start gap-2.5 p-3 text-left transition hover:border-cyan-500/40"
            >
              <span className="metric-value flex h-5 w-5 shrink-0 items-center justify-center rounded bg-cyan-500/15 text-[11px] font-semibold text-cyan-300">
                {item.step}
              </span>
              <span>
                <span className="block font-medium text-slate-100">{item.label}</span>
                <span className="block text-slate-400">{item.detail}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

