import React, { useMemo, useState } from 'react';
import { formatDuration } from '../domain/units';

export interface ChartSeries {
  id: string;
  label: string;
  unit: string;
  color: string;
  values: number[];
}

interface TelemetryChartProps {
  title: string;
  subtitle?: string;
  timestamps: number[];
  series: ChartSeries[];
  height?: number;
  yMin?: number;
  yMax?: number;
  emptyMessage?: string;
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  title,
  subtitle,
  timestamps,
  series,
  height = 190,
  yMin,
  yMax,
  emptyMessage = 'Start the simulation to capture telemetry timeline samples.',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 620;
  const padLeft = 46;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const { computedMin, computedMax } = useMemo(() => {
    const allValues = series.flatMap((s) => s.values);
    if (allValues.length === 0) {
      return { computedMin: yMin ?? 0, computedMax: yMax ?? 100 };
    }
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const span = Math.max(1, maxVal - minVal);
    return {
      computedMin: yMin !== undefined ? yMin : Math.floor(minVal - span * 0.1),
      computedMax: yMax !== undefined ? yMax : Math.ceil(maxVal + span * 0.1),
    };
  }, [series, yMin, yMax]);

  const count = timestamps.length;
  // Samples can be unevenly spaced (speed changes, sparse records), so plot against time.
  const startSec = timestamps[0] ?? 0;
  const spanSec = Math.max(1, (timestamps[count - 1] ?? 0) - startSec);
  const getX = (i: number) => padLeft + (((timestamps[i] ?? startSec) - startSec) / spanSec) * innerW;
  const getY = (val: number) => {
    const range = Math.max(0.0001, computedMax - computedMin);
    const norm = (val - computedMin) / range;
    return padTop + innerH - Math.min(1, Math.max(0, norm)) * innerH;
  };

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const inspectedIdx = hoverIdx !== null && hoverIdx < count ? hoverIdx : null;

  return (
    <div className="panel p-4 print-surface">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => {
            const val =
              inspectedIdx !== null
                ? s.values[inspectedIdx]
                : s.values[s.values.length - 1];
            return (
              <span key={s.id} className="inline-flex items-center gap-1.5 text-slate-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                <span>{s.label}:</span>
                <span className="metric-value font-medium text-slate-100">
                  {val !== undefined ? `${val.toFixed(1)} ${s.unit}` : '—'}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {count < 2 ? (
        <div
          className="flex items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-slate-900/40 px-4 text-center text-xs text-slate-400"
          style={{ height }}
        >
          {emptyMessage}
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full overflow-visible"
            role="img"
            aria-label={`${title} telemetry chart`}
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * width;
              const clamped = Math.max(0, Math.min(innerW, relX - padLeft));
              const hoverSec = startSec + (clamped / innerW) * spanSec;
              let nearest = 0;
              timestamps.forEach((sec, i) => {
                if (Math.abs(sec - hoverSec) < Math.abs(timestamps[nearest]! - hoverSec)) nearest = i;
              });
              setHoverIdx(nearest);
            }}
          >
            {gridTicks.map((t) => {
              const y = padTop + innerH * (1 - t);
              const val = computedMin + (computedMax - computedMin) * t;
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="rgba(148, 163, 184, 0.14)"
                    strokeDasharray={t === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {val.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {/* X-axis labels */}
            {[0, Math.floor((count - 1) / 2), count - 1]
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .map((idx) => (
                <text
                  key={idx}
                  x={getX(idx)}
                  y={height - 8}
                  textAnchor={idx === 0 ? 'start' : idx === count - 1 ? 'end' : 'middle'}
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  T+{formatDuration(timestamps[idx] ?? 0)}
                </text>
              ))}

            {series.map((s) => {
              const points = s.values
                .map((v, i) => `${getX(i).toFixed(1)},${getY(v).toFixed(1)}`)
                .join(' ');
              const areaPoints = `${getX(0).toFixed(1)},${(padTop + innerH).toFixed(1)} ${points} ${getX(s.values.length - 1).toFixed(1)},${(padTop + innerH).toFixed(1)}`;
              return (
                <g key={s.id}>
                  <polygon points={areaPoints} fill={s.color} fillOpacity={0.07} />
                  <polyline
                    points={points}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}

            {inspectedIdx !== null && (
              <g>
                <line
                  x1={getX(inspectedIdx)}
                  y1={padTop}
                  x2={getX(inspectedIdx)}
                  y2={padTop + innerH}
                  stroke="rgba(226, 232, 240, 0.35)"
                  strokeWidth={1}
                  strokeDasharray="3 2"
                />
                {series.map((s) => {
                  const val = s.values[inspectedIdx];
                  if (val === undefined) return null;
                  return (
                    <circle
                      key={s.id}
                      cx={getX(inspectedIdx)}
                      cy={getY(val)}
                      r={4}
                      fill={s.color}
                      stroke="#090d16"
                      strokeWidth={1.5}
                    />
                  );
                })}
              </g>
            )}
          </svg>
          {inspectedIdx !== null && (
            <div className="mt-1 text-right text-[11px] text-slate-400">
              Inspecting sample at{' '}
              <span className="metric-value text-slate-200">
                T+{formatDuration(timestamps[inspectedIdx] ?? 0)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

