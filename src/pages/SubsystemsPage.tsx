import React from 'react';
import {
  BatteryCharging,
  Cpu,
  Gauge,
  Radio,
  Thermometer,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from '../components/StatusBadge';
import { formatSpeed, formatTemperature } from '../domain/units';
import { DEMO_ASSUMPTIONS } from '../domain/constants';

export const SubsystemsPage: React.FC = () => {
  const { simulation, workspace, handleUpdateControl, handleInjectFault } = useMission();
  const t = simulation.telemetry;
  const c = simulation.controls;
  const units = workspace.settings.unitSystem;

  return (
    <div className="space-y-5">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-base font-semibold text-white">Rover Subsystem Operations</h2>
          <p className="text-xs text-slate-400">
            Every toggle and slider below directly modifies the active AstraLab simulation model.
          </p>
        </div>
        <StatusBadge status="simulated" label="Simulated Subsystems" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 1. Power & Battery */}
        <section className="panel flex flex-col justify-between gap-4 p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-emerald-500/12 p-2 text-emerald-300">
                  <BatteryCharging className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Power & Battery</h3>
                  <p className="text-xs text-slate-400">
                    Manages 3S Li-ion pack budget, regulated rails, and solar trickle input.
                  </p>
                </div>
              </div>
              <StatusBadge status={simulation.subsystems.power.status} compact />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">State of Charge</span>
                <span className="metric-value text-sm font-semibold text-emerald-300">
                  {t.batteryPct.toFixed(1)}%
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Bus Voltage</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.batteryVoltageV.toFixed(2)} V
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Load Current</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.currentDrawA.toFixed(2)} A
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Solar Input</span>
                <span className="metric-value text-sm font-semibold text-amber-300">
                  {t.solarInputW.toFixed(2)} W
                </span>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-300">Limitations:</strong> Demo battery curve is a
              linearized {DEMO_ASSUMPTIONS.batteryCapacityWh} Wh approximation without temperature-dependent
              internal resistance or cell balancing telemetry.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => handleUpdateControl({ lowPowerMode: !c.lowPowerMode })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                c.lowPowerMode
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
              }`}
            >
              Low-Power Mode: {c.lowPowerMode ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => handleUpdateControl({ solarPanelDeployed: !c.solarPanelDeployed })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                c.solarPanelDeployed
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
              }`}
            >
              Solar Array: {c.solarPanelDeployed ? 'Deployed' : 'Stowed'}
            </button>
            <button
              type="button"
              onClick={() => handleInjectFault('low_battery')}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              Simulate Low Battery
            </button>
          </div>
        </section>

        {/* 2. Mobility / Rover Drive */}
        <section className="panel flex flex-col justify-between gap-4 p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-indigo-500/15 p-2 text-indigo-300">
                  <Gauge className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Mobility / Rover Drive</h3>
                  <p className="text-xs text-slate-400">
                    Controls 4WD geared DC motors, PWM speed cap, and encoder feedback.
                  </p>
                </div>
              </div>
              <StatusBadge status={simulation.subsystems.mobility.status} compact />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Ground Speed</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {formatSpeed(t.speedMps, units)}
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Torque (est.)</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.motorTorqueNm.toFixed(2)} Nm
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Motor Temp</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {formatTemperature(t.wheelTempC, units)}
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Wheel RPM</span>
                <span className="metric-value text-xs font-semibold text-cyan-200">
                  {t.wheelRpm.join(' / ')}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <label htmlFor="speed-cap">Drive Speed Limit Cap</label>
                <span className="metric-value text-cyan-200">{c.speedLimitPct}%</span>
              </div>
              <input
                id="speed-cap"
                type="range"
                min={25}
                max={100}
                step={5}
                value={c.speedLimitPct}
                onChange={(e) => handleUpdateControl({ speedLimitPct: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-300">Limitations:</strong> Wheel slip, rock obstacles,
              and closed-loop PID tuning are not physically modeled here; RPMs are simulated from speed.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => handleUpdateControl({ driveEnabled: !c.driveEnabled })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                c.driveEnabled
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
              }`}
            >
              Drive Motors: {c.driveEnabled ? 'Enabled' : 'Inhibited'}
            </button>
            <button
              type="button"
              onClick={() => handleInjectFault('mobility_fault')}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              Simulate Wheel Stall
            </button>
          </div>
        </section>

        {/* 3. Environmental Sensors */}
        <section className="panel flex flex-col justify-between gap-4 p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-teal-500/15 p-2 text-teal-300">
                  <Thermometer className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Environmental Sensors</h3>
                  <p className="text-xs text-slate-400">
                    Samples ambient temperature, pressure, humidity, and simulated radiation proxy.
                  </p>
                </div>
              </div>
              <StatusBadge status={simulation.subsystems.sensors.status} compact />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Ambient</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {formatTemperature(t.ambientTempC, units)}
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Pressure</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.pressureHpa.toFixed(1)} hPa
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Humidity</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.humidityPct.toFixed(1)}%
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Rad. Proxy</span>
                <span className="metric-value text-sm font-semibold text-teal-200">
                  {t.radiationUsvH.toFixed(2)} µSv/h
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <label htmlFor="poll-hz">Sensor Polling Rate</label>
                <span className="metric-value text-cyan-200">{c.sensorPollingHz} Hz</span>
              </div>
              <input
                id="poll-hz"
                type="range"
                min={0.5}
                max={5}
                step={0.5}
                value={c.sensorPollingHz}
                onChange={(e) => handleUpdateControl({ sensorPollingHz: Number(e.target.value) })}
                className="w-full accent-teal-400"
              />
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-300">Limitations:</strong> Earth-ambient baseline values
              used for classroom demonstration; sensors are not vacuum- or radiation-hardened.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => handleUpdateControl({ heaterEnabled: !c.heaterEnabled })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                c.heaterEnabled
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
              }`}
            >
              Bay Heater (Sim): {c.heaterEnabled ? 'ON (+3.5W)' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => handleInjectFault('sensor_unavailable')}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              Simulate I2C Dropout
            </button>
          </div>
        </section>

        {/* 4. Communications */}
        <section className="panel flex flex-col justify-between gap-4 p-5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-cyan-500/15 p-2 text-cyan-300">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Communications</h3>
                  <p className="text-xs text-slate-400">
                    Telemetry radio link budget, latency estimation, and packet loss monitoring.
                  </p>
                </div>
              </div>
              <StatusBadge status={simulation.subsystems.comms.status} compact />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">RSSI</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.signalStrengthDbm.toFixed(1)} dBm
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Latency</span>
                <span className="metric-value text-sm font-semibold text-cyan-200">
                  {t.commsLatencyMs} ms
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Packet Loss</span>
                <span className="metric-value text-sm font-semibold text-white">
                  {t.packetLossPct.toFixed(1)}%
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Down / Up</span>
                <span className="metric-value text-xs font-semibold text-white">
                  {t.downlinkKbps} / {t.uplinkKbps} kbps
                </span>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-300">Limitations:</strong> Short-range Wi-Fi/LoRa ISM
              classroom link concept; does not model deep-space S/X-band propagation delay or DSN links.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => handleUpdateControl({ commsRelayBoost: !c.commsRelayBoost })}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                c.commsRelayBoost
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
              }`}
            >
              Relay Boost: {c.commsRelayBoost ? 'ON (+1.8W)' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => handleInjectFault('comms_delay')}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              Simulate Comms Delay
            </button>
          </div>
        </section>

        {/* 5. Onboard Computing & Data Handling */}
        <section className="panel flex flex-col justify-between gap-4 p-5 lg:col-span-2">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-sky-500/15 p-2 text-sky-300">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Onboard Computing & Data Handling
                  </h3>
                  <p className="text-xs text-slate-400">
                    Represents ESP32-S3 / companion controller utilization, MicroSD logging, and downlink queue.
                  </p>
                </div>
              </div>
              <StatusBadge status={simulation.subsystems.computing.status} compact />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="panel-subtle p-3">
                <span className="block text-slate-400">CPU Load (Sim)</span>
                <span className="metric-value text-base font-semibold text-white">
                  {t.cpuLoadPct}%
                </span>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-cyan-400 transition-all"
                    style={{ width: `${Math.min(100, t.cpuLoadPct)}%` }}
                  />
                </div>
              </div>
              <div className="panel-subtle p-3">
                <span className="block text-slate-400">RAM Usage (Sim)</span>
                <span className="metric-value text-base font-semibold text-white">
                  {t.memoryUsedPct}%
                </span>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-indigo-400 transition-all"
                    style={{ width: `${Math.min(100, t.memoryUsedPct)}%` }}
                  />
                </div>
              </div>
              <div className="panel-subtle p-3">
                <span className="block text-slate-400">SD Log Storage</span>
                <span className="metric-value text-base font-semibold text-white">
                  {t.storageUsedMb.toFixed(1)} / {DEMO_ASSUMPTIONS.storageCapacityMb} MB
                </span>
              </div>
              <div className="panel-subtle p-3">
                <span className="block text-slate-400">Telemetry Queue</span>
                <span className="metric-value text-base font-semibold text-sky-200">
                  {t.queueDepth} buffered pkts
                </span>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              <strong className="text-slate-300">Limitations:</strong> Uses consumer-grade
              microcontrollers for affordability and learning; no radiation-tolerant triple-modular
              redundancy or RTOS flight certification is claimed.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            <span className="text-xs text-slate-400">
              Flushing clears buffered packets simulated during communication dropouts.
            </span>
            <button
              type="button"
              onClick={() => handleUpdateControl({ dataFlushRequested: true })}
              className="rounded-lg border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            >
              Flush Packet Queue ({t.queueDepth})
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

