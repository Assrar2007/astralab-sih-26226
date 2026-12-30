import React from 'react';
import { MissionProvider, useMission } from './state/MissionContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { PlannerPage } from './pages/PlannerPage';
import { SimulationPage } from './pages/SimulationPage';
import { SubsystemsPage } from './pages/SubsystemsPage';
import { HardwareLabPage } from './pages/HardwareLabPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const MissionRouter: React.FC = () => {
  const { route } = useMission();

  switch (route) {
    case 'overview':
      return <OverviewPage />;
    case 'planner':
      return <PlannerPage />;
    case 'simulation':
      return <SimulationPage />;
    case 'subsystems':
      return <SubsystemsPage />;
    case 'hardware':
      return <HardwareLabPage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <OverviewPage />;
  }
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

