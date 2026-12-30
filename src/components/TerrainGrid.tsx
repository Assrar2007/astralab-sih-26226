import React from 'react';
import { DEMO_ASSUMPTIONS, WAYPOINT_ACTION_META } from '../domain/constants';
import { formatCoord } from '../domain/units';
import type { Hazard, UnitSystem, Waypoint } from '../domain/types';

interface TerrainGridProps {
  waypoints: Waypoint[];
  units: UnitSystem;
  selectedWaypointId?: string | null;
  activeWaypointIndex?: number;
  roverPos?: { x: number; y: number; headingDeg: number };
  interactive?: boolean;
  onAddPoint?: (x: number, y: number) => void;
  onSelectWaypoint?: (id: string) => void;
  hazards?: Hazard[];
  /** Extra routes drawn for comparison. When set, the main path uses the first color. */
  routes?: Array<{ id: string; label: string; color: string; waypoints: Waypoint[] }>;
  caption?: string;
}

export const TerrainGrid: React.FC<TerrainGridProps> = ({
  waypoints,
  units,
  selectedWaypointId,
  activeWaypointIndex,
  roverPos,
  interactive = false,
  onAddPoint,
  onSelectWaypoint,
  hazards = [],
  routes = [],
  caption,
}) => {
  const size = 400;
  const pad = 28;
  const inner = size - pad * 2;
  const maxCoord = DEMO_ASSUMPTIONS.gridSizeM;

  const toSvgX = (x: number) => pad + (x / maxCoord) * inner;
  const toSvgY = (y: number) => pad + inner - (y / maxCoord) * inner;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onAddPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * size;
    const svgY = ((e.clientY - rect.top) / rect.height) * size;
    const rawX = ((svgX - pad) / inner) * maxCoord;
    const rawY = ((pad + inner - svgY) / inner) * maxCoord;
    const x = Math.round(Math.max(0, Math.min(maxCoord, rawX)));
    const y = Math.round(Math.max(0, Math.min(maxCoord, rawY)));
    onAddPoint(x, y);
  };

  const toPath = (points: Waypoint[]) =>
    points
      .map((wp, i) => `${i === 0 ? 'M' : 'L'} ${toSvgX(wp.x).toFixed(1)} ${toSvgY(wp.y).toFixed(1)}`)
      .join(' ');
  const pathD = toPath(waypoints);

  return (
    <div className="panel overflow-hidden p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span className="font-medium text-slate-200">
          Local Traverse Grid ({formatCoord(maxCoord, units)} × {formatCoord(maxCoord, units)})
        </span>
        <span>{caption ?? (interactive ? 'Click grid to place waypoint' : 'Live simulated track')}</span>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={`w-full rounded-lg border border-slate-800 bg-[#070d18] ${interactive ? 'cursor-crosshair' : ''}`}
        role="img"
        aria-label="Simulated rover terrain grid showing planned waypoints and path"
        onClick={handleSvgClick}
      >
        {/* Contour rings (decorative terrain relief clearly subtle) */}
        <ellipse cx="140" cy="130" rx="88" ry="52" fill="rgba(30,41,59,0.22)" stroke="rgba(56,189,248,0.08)" />
        <ellipse cx="290" cy="270" rx="74" ry="48" fill="rgba(30,41,59,0.18)" stroke="rgba(56,189,248,0.08)" />
        <ellipse cx="285" cy="120" rx="46" ry="30" fill="rgba(30,41,59,0.16)" stroke="rgba(56,189,248,0.08)" />

        {/* Grid lines */}
        {[0, 20, 40, 60, 80, 100].map((v) => {
          const x = toSvgX(v);
          const y = toSvgY(v);
          return (
            <g key={v}>
              <line x1={x} y1={pad} x2={x} y2={size - pad} stroke="rgba(148,163,184,0.11)" />
              <line x1={pad} y1={y} x2={size - pad} y2={y} stroke="rgba(148,163,184,0.11)" />
              <text
                x={x}
                y={size - 10}
                textAnchor="middle"
                fill="#64748b"
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
              >
                {formatCoord(v, units)}
              </text>
              <text
                x={pad - 6}
                y={y + 3}
                textAnchor="end"
                fill="#64748b"
                fontSize="9.5"
                fontFamily="IBM Plex Mono, monospace"
              >
                {v}
              </text>
            </g>
          );
        })}

        {/* Hazard zones */}
        {hazards.map((h) => (
          <g key={h.id}>
            <circle
              cx={toSvgX(h.x)}
              cy={toSvgY(h.y)}
              r={(h.radiusM / maxCoord) * inner}
              fill="rgba(251,191,36,0.10)"
              stroke="#fbbf24"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
            <text
              x={toSvgX(h.x)}
              y={toSvgY(h.y) + 3}
              textAnchor="middle"
              fill="#fde68a"
              fontSize="9"
            >
              ⚠ {h.label.length > 16 ? `${h.label.slice(0, 14)}…` : h.label}
            </text>
          </g>
        ))}

        {/* Compared routes. Earlier ones are wider so overlapping routes all stay visible. */}
        {routes.map((r, order) => (
          <g key={r.id}>
            <path d={toPath(r.waypoints)} fill="none" stroke={r.color} strokeWidth={2 + (routes.length - 1 - order) * 3} strokeLinejoin="round" />
            {r.waypoints.map((wp, i) => (
              <g key={wp.id}>
                <circle cx={toSvgX(wp.x)} cy={toSvgY(wp.y)} r={7 + (routes.length - 1 - order) * 3} fill={r.color} stroke="#070d18" strokeWidth="2">
                  <title>{`${r.label}, waypoint ${i + 1}: ${wp.label}`}</title>
                </circle>
                <text
                  x={toSvgX(wp.x)}
                  y={toSvgY(wp.y) + 3}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="8.5"
                  fontWeight="700"
                >
                  {i + 1}
                </text>
              </g>
            ))}
          </g>
        ))}

        {/* Planned Path */}
        {waypoints.length > 1 && (
          <path
            d={pathD}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.2"
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Waypoint markers */}
        {waypoints.map((wp, idx) => {
          const cx = toSvgX(wp.x);
          const cy = toSvgY(wp.y);
          const meta = WAYPOINT_ACTION_META[wp.action];
          const isSelected = wp.id === selectedWaypointId;
          const isActive = activeWaypointIndex === idx;
          return (
            <g
              key={wp.id}
              onClick={(e) => {
                if (onSelectWaypoint) {
                  e.stopPropagation();
                  onSelectWaypoint(wp.id);
                }
              }}
              className={onSelectWaypoint ? 'cursor-pointer' : undefined}
            >
              {(isSelected || isActive) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="14"
                  fill="none"
                  stroke={isActive ? '#38bdf8' : '#fbbf24'}
                  strokeWidth="2"
                  strokeOpacity="0.85"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r="9"
                fill="#0b1220"
                stroke={meta.color}
                strokeWidth="2"
              />
              <text
                x={cx}
                y={cy + 3.2}
                textAnchor="middle"
                fill="#f1f5f9"
                fontSize="9"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
              >
                {idx + 1}
              </text>
              <text
                x={cx}
                y={cy - 14}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="9"
                fontFamily="Inter, sans-serif"
              >
                {wp.label.length > 14 ? `${wp.label.slice(0, 12)}…` : wp.label}
              </text>
            </g>
          );
        })}

        {/* Live Rover Marker */}
        {roverPos && (
          <g
            transform={`translate(${toSvgX(roverPos.x)}, ${toSvgY(roverPos.y)}) rotate(${-roverPos.headingDeg})`}
          >
            <circle r="11" fill="rgba(56,189,248,0.2)" />
            <polygon
              points="9,0 -6,-5.5 -3,0 -6,5.5"
              fill="#38bdf8"
              stroke="#090d16"
              strokeWidth="1.2"
            />
          </g>
        )}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
        {routes.length === 0 && Object.entries(WAYPOINT_ACTION_META).map(([key, meta]) => (
          <span key={key} className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
            {meta.shortLabel}
          </span>
        ))}
      </div>
    </div>
  );
};

