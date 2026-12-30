import React from 'react';
import { StatusBadge } from './StatusBadge';
import { PAYLOAD_CATALOG } from '../domain/payloads';
import { formatDuration } from '../domain/units';
import type { Observation } from '../domain/types';

const QUALITY = {
  simulated: { status: 'simulated', label: 'Simulated' },
  held: { status: 'warning', label: 'Simulated, held values' },
  note: { status: 'action', label: 'Operator note' },
} as const;

export const ObservationList: React.FC<{ observations: Observation[] }> = ({ observations }) => {
  if (observations.length === 0) {
    return <p className="text-xs text-slate-400">No observations recorded for this run.</p>;
  }
  const ordered = [...observations].sort((a, b) => a.timestampSec - b.timestampSec);
  return (
    <ol className="space-y-2">
      {ordered.map((o) => (
        <li key={o.id} className="panel-subtle p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="metric-value text-slate-300">T+{formatDuration(o.timestampSec)}</span>
            <strong className="text-slate-100">
              {o.payloadId ? PAYLOAD_CATALOG[o.payloadId].label : 'Note'}
              {o.waypointLabel && ` at ${o.waypointLabel}`}
            </strong>
            <StatusBadge status={QUALITY[o.quality].status} compact label={QUALITY[o.quality].label} />
          </div>
          {o.readings.length > 0 && (
            <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {o.readings.map((r) => (
                <div key={r.label} className="flex gap-1.5">
                  <dt className="text-slate-400">{r.label}</dt>
                  <dd className="metric-value text-slate-100">{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {o.note && <p className="mt-1.5 whitespace-pre-wrap break-words text-slate-200">{o.note}</p>}
        </li>
      ))}
    </ol>
  );
};
