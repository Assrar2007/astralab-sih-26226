import React from 'react';
import type { HealthStatus, SubsystemId, SubsystemState } from '../domain/types';

interface RoverSchematicProps {
  subsystems: Record<SubsystemId, SubsystemState>;
  solarDeployed: boolean;
  onSelectSubsystem?: (id: SubsystemId) => void;
}

const STATUS_COLOR: Record<HealthStatus, string> = {
  nominal: '#34d399',
  warning: '#fbbf24',
  fault: '#fb7185',
  offline: '#94a3b8',
};

export const RoverSchematic: React.FC<RoverSchematicProps> = ({
  subsystems,
  solarDeployed,
  onSelectSubsystem,
}) => {
  const hotspots: Array<{
    id: SubsystemId;
    x: number;
    y: number;
    label: string;
    short: string;
  }> = [
    { id: 'comms', x: 356, y: 58, label: 'Communications Mast', short: 'RF/LoRa' },
    { id: 'sensors', x: 312, y: 120, label: 'Environmental Sensor Suite', short: 'BME/IMU' },
    { id: 'computing', x: 245, y: 156, label: 'Onboard Controller Bay', short: 'ESP32' },
    { id: 'power', x: 158, y: 126, label: 'Solar & 3S Li-ion Power', short: 'PWR' },
    { id: 'mobility', x: 190, y: 224, label: '4WD Geared Drive Deck', short: '4WD' },
  ];

  return (
    <div className="panel relative overflow-hidden p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            AstraLab Mark-I Concept Schematic
          </h3>
          <p className="text-xs text-slate-400">
            Original student prototype layout — click a subsystem node to inspect
          </p>
        </div>
        <span className="rounded border border-slate-700 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
          Concept Only
        </span>
      </div>

      <svg
        viewBox="0 0 460 275"
        className="w-full rounded-lg border border-slate-800/80 bg-[#070c16]"
        role="img"
        aria-label="Interactive concept schematic of the AstraLab Mark-I student rover showing subsystem statuses"
      >
        <defs>
          <pattern id="schemGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(56,189,248,0.06)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="460" height="275" fill="url(#schemGrid)" />

        {/* Ground plane */}
        <line x1="28" y1="242" x2="432" y2="242" stroke="#22304a" strokeWidth="2" />
        <line x1="40" y1="248" x2="420" y2="248" stroke="#182236" strokeWidth="1" strokeDasharray="6 6" />

        {/* Solar Panel Array */}
        <g transform={solarDeployed ? 'translate(0,0)' : 'translate(22,16) rotate(-8 158 126)'}>
          <rect
            x="92"
            y="108"
            width="112"
            height="16"
            rx="2"
            fill="#10253f"
            stroke={STATUS_COLOR[subsystems.power.status]}
            strokeWidth="1.5"
          />
          <line x1="114" y1="108" x2="114" y2="124" stroke="#38bdf8" strokeOpacity="0.4" />
          <line x1="136" y1="108" x2="136" y2="124" stroke="#38bdf8" strokeOpacity="0.4" />
          <line x1="158" y1="108" x2="158" y2="124" stroke="#38bdf8" strokeOpacity="0.4" />
          <line x1="180" y1="108" x2="180" y2="124" stroke="#38bdf8" strokeOpacity="0.4" />
          <line x1="148" y1="124" x2="148" y2="142" stroke="#64748b" strokeWidth="3" />
        </g>

        {/* Main Chassis Deck */}
        <rect
          x="128"
          y="142"
          width="196"
          height="50"
          rx="8"
          fill="#111a2d"
          stroke="#3b5175"
          strokeWidth="2"
        />
        {/* Internal Controller & Battery cutaways */}
        <rect
          x="140"
          y="152"
          width="66"
          height="30"
          rx="4"
          fill="#0c1322"
          stroke={STATUS_COLOR[subsystems.power.status]}
          strokeWidth="1.2"
        />
        <text x="173" y="170" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          3S Li-ion
        </text>
        <rect
          x="216"
          y="152"
          width="96"
          height="30"
          rx="4"
          fill="#0c1322"
          stroke={STATUS_COLOR[subsystems.computing.status]}
          strokeWidth="1.2"
        />
        <text x="264" y="170" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="IBM Plex Mono, monospace">
          MCU + SD LOG
        </text>

        {/* Comms Antenna Mast */}
        <line x1="342" y1="142" x2="342" y2="62" stroke="#64748b" strokeWidth="3" />
        <path
          d="M 326 62 Q 342 46 358 62"
          fill="none"
          stroke={STATUS_COLOR[subsystems.comms.status]}
          strokeWidth="2"
        />
        <circle cx="342" cy="58" r="4" fill={STATUS_COLOR[subsystems.comms.status]} />
        {/* Signal wave arcs */}
        <path
          d="M 358 46 Q 370 58 358 70"
          fill="none"
          stroke={STATUS_COLOR[subsystems.comms.status]}
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        <path
          d="M 366 38 Q 384 58 366 78"
          fill="none"
          stroke={STATUS_COLOR[subsystems.comms.status]}
          strokeOpacity="0.3"
          strokeWidth="1.4"
        />

        {/* Forward Sensor Mast */}
        <line x1="302" y1="142" x2="302" y2="112" stroke="#64748b" strokeWidth="4" />
        <rect
          x="290"
          y="102"
          width="36"
          height="18"
          rx="4"
          fill="#0c1322"
          stroke={STATUS_COLOR[subsystems.sensors.status]}
          strokeWidth="1.6"
        />
        <circle cx="315" cy="111" r="4" fill="#38bdf8" />

        {/* Rocker-style suspension arms */}
        <line x1="158" y1="192" x2="128" y2="218" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
        <line x1="226" y1="192" x2="226" y2="218" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
        <line x1="292" y1="192" x2="322" y2="218" stroke="#475569" strokeWidth="4" strokeLinecap="round" />

        {/* Wheels */}
        {[128, 226, 322].map((cx) => (
          <g key={cx}>
            <circle
              cx={cx}
              cy="220"
              r="21"
              fill="#0b1220"
              stroke={STATUS_COLOR[subsystems.mobility.status]}
              strokeWidth="3"
            />
            <circle cx={cx} cy="220" r="9" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
            <circle cx={cx} cy="220" r="3" fill="#94a3b8" />
          </g>
        ))}

        {/* Interactive Hotspot Nodes */}
        {hotspots.map((spot) => {
          const st = subsystems[spot.id].status;
          const color = STATUS_COLOR[st];
          const labelOffsetX = spot.id === 'comms' ? -46 : spot.id === 'power' ? -38 : 14;
          const labelOffsetY = spot.id === 'mobility' ? 4 : -10;
          return (
            <g
              key={spot.id}
              className={onSelectSubsystem ? 'cursor-pointer' : undefined}
              onClick={() => onSelectSubsystem?.(spot.id)}
              role={onSelectSubsystem ? 'button' : undefined}
              tabIndex={onSelectSubsystem ? 0 : undefined}
              aria-label={`Inspect ${spot.label} (${st})`}
              onKeyDown={(e) => {
                if (onSelectSubsystem && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectSubsystem(spot.id);
                }
              }}
            >
              <circle cx={spot.x} cy={spot.y} r="9" fill={color} fillOpacity="0.18" />
              <circle cx={spot.x} cy={spot.y} r="4.5" fill={color} stroke="#070c16" strokeWidth="1.5" />
              <rect
                x={spot.x + labelOffsetX - 2}
                y={spot.y + labelOffsetY - 10}
                width="54"
                height="16"
                rx="4"
                fill="rgba(9,13,22,0.88)"
                stroke={color}
                strokeOpacity="0.5"
                strokeWidth="1"
              />
              <text
                x={spot.x + labelOffsetX + 25}
                y={spot.y + labelOffsetY + 1}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="8.5"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                {spot.short}
              </text>
            </g>
          );
        })}

        {/* Legend Footer */}
        <text x="16" y="22" fill="#94a3b8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          REF: ASTRALAB-MK1 · 4WD EDUCATOR CHASSIS (LOCAL DEMO)
        </text>
      </svg>

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-400">
        {(Object.keys(subsystems) as SubsystemId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelectSubsystem?.(id)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/70 px-2 py-1 text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: STATUS_COLOR[subsystems[id].status] }}
              aria-hidden="true"
            />
            {subsystems[id].name}
          </button>
        ))}
      </div>
    </div>
  );
};

