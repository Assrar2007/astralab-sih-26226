import React from 'react';
import type { HealthStatus } from '../domain/types';

interface StatusBadgeProps {
  status: HealthStatus | 'simulated' | 'info' | 'action' | 'running' | 'paused' | 'complete' | 'aborted' | 'idle';
  label?: string;
  compact?: boolean;
}

const STYLES: Record<StatusBadgeProps['status'], { bg: string; text: string; dot: string; defaultLabel: string }> = {
  nominal: {
    bg: 'bg-emerald-500/12 border-emerald-400/30',
    text: 'text-emerald-300',
    dot: 'bg-emerald-400',
    defaultLabel: 'Nominal',
  },
  complete: {
    bg: 'bg-emerald-500/12 border-emerald-400/30',
    text: 'text-emerald-300',
    dot: 'bg-emerald-400',
    defaultLabel: 'Complete',
  },
  warning: {
    bg: 'bg-amber-500/15 border-amber-400/35',
    text: 'text-amber-300',
    dot: 'bg-amber-400',
    defaultLabel: 'Warning',
  },
  paused: {
    bg: 'bg-amber-500/15 border-amber-400/35',
    text: 'text-amber-300',
    dot: 'bg-amber-400',
    defaultLabel: 'Paused',
  },
  fault: {
    bg: 'bg-rose-500/15 border-rose-400/40',
    text: 'text-rose-300',
    dot: 'bg-rose-400',
    defaultLabel: 'Fault',
  },
  aborted: {
    bg: 'bg-rose-500/15 border-rose-400/40',
    text: 'text-rose-300',
    dot: 'bg-rose-400',
    defaultLabel: 'Aborted',
  },
  offline: {
    bg: 'bg-slate-500/15 border-slate-400/30',
    text: 'text-slate-300',
    dot: 'bg-slate-400',
    defaultLabel: 'Offline',
  },
  idle: {
    bg: 'bg-slate-500/15 border-slate-400/30',
    text: 'text-slate-300',
    dot: 'bg-slate-400',
    defaultLabel: 'Standby',
  },
  simulated: {
    bg: 'bg-cyan-500/12 border-cyan-400/35',
    text: 'text-cyan-200',
    dot: 'bg-cyan-400',
    defaultLabel: 'Simulated Data',
  },
  running: {
    bg: 'bg-cyan-500/15 border-cyan-400/40',
    text: 'text-cyan-200',
    dot: 'bg-cyan-400 animate-pulse',
    defaultLabel: 'Running',
  },
  info: {
    bg: 'bg-sky-500/12 border-sky-400/30',
    text: 'text-sky-200',
    dot: 'bg-sky-400',
    defaultLabel: 'Info',
  },
  action: {
    bg: 'bg-indigo-500/15 border-indigo-400/35',
    text: 'text-indigo-200',
    dot: 'bg-indigo-400',
    defaultLabel: 'Action',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, compact = false }) => {
  const s = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium tracking-wide whitespace-nowrap ${s.bg} ${s.text} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {label ?? s.defaultLabel}
    </span>
  );
};

