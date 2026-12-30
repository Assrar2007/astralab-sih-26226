import React from 'react';

export const HardwareBlockDiagram: React.FC = () => {
  return (
    <div className="panel overflow-hidden p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Proposed Hardware Architecture Block Diagram
          </h3>
          <p className="text-xs text-slate-400">
            Modular student build — power, control, sensing, and telemetry separated by standard buses
          </p>
        </div>
        <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-200">
          Proposed Design
        </span>
      </div>

      <svg
        viewBox="0 0 760 320"
        className="w-full rounded-lg border border-slate-800 bg-[#070c16]"
        role="img"
        aria-label="Block diagram showing battery, buck converter, ESP32-S3 controller, I2C sensors, motor drivers, LoRa/Wi-Fi radio, and AstraLab web UI"
      >
        <defs>
          <marker id="arrowCyan" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
          </marker>
          <marker id="arrowAmber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#fbbf24" />
          </marker>
          <marker id="arrowTeal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#2dd4bf" />
          </marker>
        </defs>

        {/* Power Rail Row */}
        <rect x="20" y="24" width="160" height="64" rx="8" fill="#171f33" stroke="#fbbf24" strokeWidth="1.6" />
        <text x="100" y="48" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          3S Li-ion Pack + BMS
        </text>
        <text x="100" y="65" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          11.1V · 5A Fuse · E-Stop
        </text>

        <rect x="220" y="24" width="150" height="64" rx="8" fill="#171f33" stroke="#fbbf24" strokeWidth="1.4" />
        <text x="295" y="48" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          5V Buck + INA219
        </text>
        <text x="295" y="65" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          Logic Rail · I2C 0x40
        </text>

        <rect x="20" y="128" width="160" height="60" rx="8" fill="#111d2f" stroke="#4ade80" strokeWidth="1.4" />
        <text x="100" y="152" textAnchor="middle" fill="#86efac" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          5–10W Solar Panel
        </text>
        <text x="100" y="169" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          MPPT Charge Controller
        </text>

        {/* Central Controller */}
        <rect x="260" y="128" width="210" height="92" rx="10" fill="#132238" stroke="#38bdf8" strokeWidth="2" />
        <text x="365" y="156" textAnchor="middle" fill="#e0f2fe" fontSize="13" fontWeight="700" fontFamily="Space Grotesk, sans-serif">
          ESP32-S3 Controller
        </text>
        <text x="365" y="175" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          PID · Watchdog · JSON Framer
        </text>
        <text x="365" y="195" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          (or Arduino + Pi Zero 2 W)
        </text>

        {/* Sensors */}
        <rect x="260" y="246" width="210" height="54" rx="8" fill="#101f2d" stroke="#2dd4bf" strokeWidth="1.5" />
        <text x="365" y="269" textAnchor="middle" fill="#99f6e4" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          BME280 · IMU · MicroSD
        </text>
        <text x="365" y="286" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          I2C (0x76 / 0x68) · SPI Log
        </text>

        {/* Drive Subsystem */}
        <rect x="20" y="228" width="190" height="72" rx="8" fill="#171f33" stroke="#a78bfa" strokeWidth="1.5" />
        <text x="115" y="253" textAnchor="middle" fill="#ddd6fe" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          Motor Drivers + 4WD
        </text>
        <text x="115" y="270" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          2× TB6612FNG · Encoders
        </text>
        <text x="115" y="286" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          11.1V Motor Bus (Isolated)
        </text>

        {/* Telemetry Radio */}
        <rect x="520" y="128" width="110" height="92" rx="8" fill="#111d2f" stroke="#60a5fa" strokeWidth="1.5" />
        <text x="575" y="160" textAnchor="middle" fill="#bfdbfe" fontSize="11" fontWeight="600" fontFamily="Space Grotesk, sans-serif">
          Comms Link
        </text>
        <text x="575" y="178" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          Wi-Fi / USB
        </text>
        <text x="575" y="193" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          or LoRa 433
        </text>

        {/* AstraLab UI */}
        <rect x="654" y="128" width="88" height="92" rx="8" fill="#0d2233" stroke="#38bdf8" strokeWidth="1.8" />
        <text x="698" y="160" textAnchor="middle" fill="#e0f2fe" fontSize="11" fontWeight="700" fontFamily="Space Grotesk, sans-serif">
          AstraLab
        </text>
        <text x="698" y="178" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          Web UI
        </text>
        <text x="698" y="193" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
          v1 Adapter
        </text>

        {/* Connections */}
        {/* Battery -> Buck */}
        <line x1="180" y1="56" x2="218" y2="56" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#arrowAmber)" />
        {/* Solar -> Battery */}
        <line x1="100" y1="128" x2="100" y2="90" stroke="#4ade80" strokeWidth="2" markerEnd="url(#arrowAmber)" />
        {/* Buck -> MCU */}
        <line x1="335" y1="88" x2="335" y2="126" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#arrowAmber)" />
        <text x="342" y="112" fill="#fde68a" fontSize="9" fontFamily="IBM Plex Mono, monospace">5V + I2C</text>
        {/* Battery -> Motors */}
        <path d="M 180 76 L 200 76 L 200 226" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#arrowAmber)" />
        {/* MCU <-> Sensors */}
        <line x1="365" y1="220" x2="365" y2="244" stroke="#2dd4bf" strokeWidth="2" markerEnd="url(#arrowTeal)" markerStart="url(#arrowTeal)" />
        <text x="374" y="237" fill="#99f6e4" fontSize="9" fontFamily="IBM Plex Mono, monospace">I2C / SPI</text>
        {/* MCU -> Motor Driver */}
        <path d="M 260 198 L 235 198 L 235 264 L 212 264" fill="none" stroke="#a78bfa" strokeWidth="2" markerEnd="url(#arrowCyan)" />
        <text x="218" y="192" fill="#ddd6fe" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">PWM/ENC</text>
        {/* MCU -> Radio */}
        <line x1="470" y1="174" x2="518" y2="174" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arrowCyan)" />
        {/* Radio -> AstraLab */}
        <line x1="630" y1="174" x2="652" y2="174" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arrowCyan)" />

        <text x="20" y="313" fill="#64748b" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          AMBER = Power Rails · CYAN/TEAL = Telemetry & Control Buses · All ratings estimated for classroom prototype
        </text>
      </svg>
    </div>
  );
};

