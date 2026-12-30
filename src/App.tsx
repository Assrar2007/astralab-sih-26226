import React, { lazy, Suspense } from 'react';
import { MissionProvider, useMission } from './state/MissionContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import type { NavRoute } from './domain/types';

const PlannerPage = lazy(() => import('./pages/PlannerPage').then((m) => ({ default: m.PlannerPage })));
const SimulationPage = lazy(() => import('./pages/SimulationPage').then((m) => ({ default: m.SimulationPage })));
const SubsystemsPage = lazy(() => import('./pages/SubsystemsPage').then((m) => ({ default: m.SubsystemsPage })));
const HardwareLabPage = lazy(() => import('./pages/HardwareLabPage').then((m) => ({ default: m.HardwareLabPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AnalysisPage = lazy(() => import('./pages/AnalysisPage').then((m) => ({ default: m.AnalysisPage })));
const PayloadPage = lazy(() => import('./pages/PayloadPage').then((m) => ({ default: m.PayloadPage })));
const TimelinePage = lazy(() => import('./pages/TimelinePage').then((m) => ({ default: m.TimelinePage })));
const BenchPage = lazy(() => import('./pages/BenchPage').then((m) => ({ default: m.BenchPage })));
const PortfolioPage = lazy(() => import('./pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage })));

const PAGES: Record<NavRoute, React.FC> = {
  overview: OverviewPage,
  portfolio: PortfolioPage,
  planner: PlannerPage,
  analysis: AnalysisPage,
  payload: PayloadPage,
  simulation: SimulationPage,
  subsystems: SubsystemsPage,
  timeline: TimelinePage,
  reports: ReportsPage,
  bench: BenchPage,
  hardware: HardwareLabPage,
  settings: SettingsPage,
};

const MissionRouter: React.FC = () => {
  const { route } = useMission();

  const Page = PAGES[route];
  return (
    <Suspense
      fallback={
        <p role="status" className="py-10 text-center text-sm text-slate-300">
          Loading page…
        </p>
      }
    >
      <Page />
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <MissionProvider>
      <Layout>
        <MissionRouter />
      </Layout>
    </MissionProvider>
  );
};

export default App;

