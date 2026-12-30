import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Cpu,
  Database,
  FlaskConical,
  FolderKanban,
  LayoutDashboard,
  LineChart,
  ListTree,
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
import { ROUTES, routeHref, routeMeta } from '../state/routing';
import type { NavRoute } from '../domain/types';

const NAV_ICONS: Record<NavRoute, React.FC<{ className?: string }>> = {
  overview: LayoutDashboard,
  portfolio: FolderKanban,
  planner: Map,
  analysis: LineChart,
  payload: FlaskConical,
  simulation: PlayCircle,
  subsystems: Activity,
  timeline: ListTree,
  reports: Database,
  bench: ClipboardCheck,
  hardware: Cpu,
  settings: Settings,
};

const NAV_GROUPS = ['Mission', 'Operate', 'Verify', 'Workspace'] as const;

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { route, simulation, storageNotice, dismissStorageNotice, hardwareStatus, workspace } =
    useMission();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const current = routeMeta(route);
  const activeFaultCount = simulation.activeFaults.length;

  useEffect(() => {
    document.title = `${current.label} — AstraLab`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [current.label]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Primary" className="space-y-4">
      {NAV_GROUPS.map((group) => (
        <div key={group}>
          <div className="mb-1 px-3 text-xs font-medium text-slate-400">{group}</div>
          <ul className="space-y-0.5">
            {ROUTES.filter((r) => r.group === group).map((item) => {
              const Icon = NAV_ICONS[item.id];
              const isActive = route === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={routeHref(item.id)}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                      isActive
                        ? 'bg-cyan-500/15 font-semibold text-cyan-100'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`} />
                    <span className="flex-1">{item.label}</span>
                    {item.id === 'simulation' && activeFaultCount > 0 && (
                      <span className="rounded-full bg-amber-500/20 px-1.5 text-xs font-semibold text-amber-300">
                        {activeFaultCount}
                        <span className="sr-only"> active alerts</span>
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="app-shell min-h-screen bg-[#090d16] text-slate-100 lg:flex">
      <button
        type="button"
        onClick={() => mainRef.current?.focus()}
        className="no-print sr-only z-50 rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-slate-950 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </button>
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#1c273d] lg:bg-[#0b101b]">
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
              <span className="text-xs text-slate-300">Telemetry source</span>
              <StatusBadge status="simulated" compact label="SIM" />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {hardwareStatus.label}. All telemetry is simulated.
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
                <nav aria-label="Breadcrumb" className="text-xs text-slate-400">
                  <ol className="flex items-center gap-1.5">
                    <li>
                      <a href={routeHref('overview')} className="hover:text-white">
                        AstraLab
                      </a>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li>{current.group}</li>
                    <li aria-hidden="true">/</li>
                    <li aria-current="page" className="text-slate-200">
                      {current.label}
                    </li>
                  </ol>
                </nav>
                <h1 className="text-lg font-semibold text-white sm:text-xl">{current.label}</h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="simulated" label="Simulator · No physical hardware" />
              <a
                href={routeHref('simulation')}
                className="rounded-full"
                aria-label={`Simulation ${simulation.status}, open simulation`}
              >
                <StatusBadge
                  status={simulation.status}
                  label={
                    simulation.status === 'idle'
                      ? undefined
                      : `${simulation.status[0]!.toUpperCase()}${simulation.status.slice(1)} · T+${formatDuration(simulation.elapsedSec)}`
                  }
                />
              </a>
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

        <main
          ref={mainRef}
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 outline-none focus-visible:outline-none lg:px-6 lg:py-6"
        >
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

