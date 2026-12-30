import React, { useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  LayoutDashboard,
  Map,
  Menu,
  PlayCircle,
  Radio,
  Settings,
  X,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { StatusBadge } from './StatusBadge';
import { formatDuration } from '../domain/units';
import type { NavRoute } from '../domain/types';

interface NavItem {
  id: NavRoute;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Mission Overview', shortDesc: 'Status & KPIs', icon: LayoutDashboard },
  { id: 'planner', label: 'Mission Planner', shortDesc: 'Waypoints & JSON', icon: Map },
  { id: 'simulation', label: 'Simulation', shortDesc: 'Run & fault demo', icon: PlayCircle },
  { id: 'subsystems', label: 'Subsystems', shortDesc: '5 rover panels', icon: Activity },
  { id: 'hardware', label: 'Hardware Lab', shortDesc: 'BOM & adapter', icon: Cpu },
  { id: 'reports', label: 'Data & Reports', shortDesc: 'History & export', icon: Database },
  { id: 'settings', label: 'Settings & About', shortDesc: 'Units & scope', icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    simulation,
    storageNotice,
    dismissStorageNotice,
    hardwareStatus,
    workspace,
  } = useMission();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0]!;
  const activeFaultCount = simulation.activeFaults.length;

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Primary mission control navigation" className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = route === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setRoute(item.id);
              onNavigate?.();
            }}
            aria-current={isActive ? 'page' : undefined}
            className={`group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
              isActive
                ? 'border-cyan-400/35 bg-cyan-500/12 text-cyan-100'
                : 'border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-800/50 hover:text-white'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                isActive ? 'text-cyan-300' : 'text-slate-400 group-hover:text-slate-200'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-sm font-medium leading-tight">
                <span className="truncate">{item.label}</span>
                {item.id === 'simulation' && activeFaultCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    {activeFaultCount}
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] text-slate-400">{item.shortDesc}</div>
            </div>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#1c273d] lg:bg-[#0b101b]">
        <div className="border-b border-[#1c273d] px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
              <Radio className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">
                AstraLab
              </div>
              <div className="text-[11px] text-slate-400">
                SIH PS {workspace.settings.team.problemStatementId} · Concept
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavLinks()}</div>

        <div className="border-t border-[#1c273d] p-3 text-xs">
          <div className="panel-subtle p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Telemetry Source
              </span>
              <StatusBadge status="simulated" compact label="SIM" />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {hardwareStatus.label}. Values shown are deterministic demo telemetry for education.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#1f2b42] bg-[#0b101b]">
            <div className="flex items-center justify-between border-b border-[#1c273d] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-cyan-300" aria-hidden="true" />
                <span className="font-display text-base font-bold text-white">AstraLab</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {renderNavLinks(() => setMobileOpen(false))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Status Header */}
        <header className="no-print sticky top-0 z-30 border-b border-[#1c273d] bg-[#090d16]/92 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-200 hover:border-cyan-500/40 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-base font-semibold text-white sm:text-lg">
                  {activeNav.label}
                </h1>
                <p className="hidden text-xs text-slate-400 sm:block">
                  {simulation.planName} · Phase:{' '}
                  <span className="metric-value text-slate-200">{simulation.phase}</span> · Elapsed:{' '}
                  <span className="metric-value text-slate-200">
                    {formatDuration(simulation.elapsedSec)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="simulated" label="Simulator Mode · No Physical HW" />
              <StatusBadge status={simulation.status} />
            </div>
          </div>

          {storageNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 border-t border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200 lg:px-6"
            >
              <span>{storageNotice}</span>
              <button
                type="button"
                onClick={dismissStorageNotice}
                className="rounded px-2 py-0.5 text-amber-100 hover:bg-amber-500/20"
              >
                Dismiss
              </button>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 lg:px-6 lg:py-6">
          {children}
        </main>

        <footer className="no-print border-t border-[#182235] px-4 py-3 text-[11px] text-slate-400 lg:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>
              {workspace.settings.team.prototypeName} · Student Innovation Demonstrator (SIH PS{' '}
              {workspace.settings.team.problemStatementId})
            </span>
            <span>Not affiliated with ISRO or any space agency · Demo telemetry only</span>
          </div>
        </footer>
      </div>
    </div>
  );
};

