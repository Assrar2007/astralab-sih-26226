import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultWorkspace, loadWorkspace, saveWorkspace, clearWorkspace } from '../storage/persistence';
import {
  abortSimulation,
  createInitialSimulation,
  injectFault,
  pauseSimulation,
  respondToFault,
  resumeSimulation,
  startSimulation,
  stepSimulation,
  toMissionRunRecord,
  updateSubsystemControl,
} from '../sim/engine';
import { createPrototypeHardwareAdapter } from '../sim/hardwareAdapter';
import type {
  AppSettings,
  FaultType,
  HardwareAdapterStatus,
  MissionPlan,
  MissionRunRecord,
  NavRoute,
  PersistedWorkspace,
  ScenarioPreset,
  SimulationState,
  SubsystemControlsState,
} from '../domain/types';

interface MissionContextValue {
  route: NavRoute;
  setRoute: (route: NavRoute) => void;
  workspace: PersistedWorkspace;
  activePlan: MissionPlan;
  storageNotice: string | null;
  dismissStorageNotice: () => void;
  simulation: SimulationState;
  hardwareStatus: HardwareAdapterStatus;
  selectedRunId: string | null;
  setSelectedRunId: (id: string | null) => void;

  // Plan management
  selectPlan: (planId: string) => void;
  savePlan: (plan: MissionPlan) => void;
  createPlan: (name: string) => MissionPlan;
  deletePlan: (planId: string) => void;

  // Simulation actions
  handleStart: () => void;
  handlePause: () => void;
  handleResume: () => void;
  handleReset: () => void;
  handleAbort: () => void;
  handleSetScenario: (scenario: ScenarioPreset) => void;
  handleInjectFault: (fault: FaultType) => void;
  handleRespondFault: (faultId: string, action: 'acknowledge' | 'mitigate') => void;
  handleUpdateControl: (patch: Partial<SubsystemControlsState>) => void;
  handleSaveCurrentRun: () => void;

  // Settings & history
  updateSettings: (patch: Partial<AppSettings>) => void;
  deleteRun: (runId: string) => void;
  clearHistory: () => void;
  factoryReset: () => void;
}

const MissionContext = createContext<MissionContextValue | null>(null);

export const MissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLoad = useMemo(() => loadWorkspace(), []);
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(initialLoad.workspace);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialLoad.recoveredFromError);
  const [route, setRoute] = useState<NavRoute>('overview');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialLoad.workspace.runs[0]?.id ?? null,
  );

  const activePlan = useMemo(() => {
    return (
      workspace.plans.find((p) => p.id === workspace.activePlanId) ??
      workspace.plans[0]!
    );
  }, [workspace.plans, workspace.activePlanId]);

  const [simulation, setSimulation] = useState<SimulationState>(() =>
    createInitialSimulation(activePlan, workspace.settings.defaultScenario),
  );

  const hardwareStatus = useMemo(() => {
    const adapter = createPrototypeHardwareAdapter(
      workspace.settings.hardwareEndpointUrl,
      workspace.settings.hardwareProtocol,
    );
    return adapter.getStatus();
  }, [workspace.settings.hardwareEndpointUrl, workspace.settings.hardwareProtocol]);

  // Persist workspace whenever it changes
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  const activePlanRef = useRef(activePlan);
  activePlanRef.current = activePlan;

  const prevStatusRef = useRef(simulation.status);

  const recordRunInWorkspace = useCallback((state: SimulationState, plan: MissionPlan) => {
    const record = toMissionRunRecord(state, plan);
    setWorkspace((prev) => {
      const existingIdx = prev.runs.findIndex((r) => r.id === record.id);
      const nextRuns =
        existingIdx >= 0
          ? prev.runs.map((r, i) => (i === existingIdx ? record : r))
          : [record, ...prev.runs];
      return { ...prev, runs: nextRuns.slice(0, 50) };
    });
    setSelectedRunId(record.id);
  }, []);

  // Deterministic simulation tick loop
  useEffect(() => {
    if (simulation.status !== 'running') return;
    const speed = workspace.settings.simulationSpeed;
    const intervalMs = 1000;
    const timer = window.setInterval(() => {
      setSimulation((prev) => stepSimulation(prev, activePlanRef.current, speed));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simulation.status, workspace.settings.simulationSpeed]);

  // Auto-save run record when simulation finishes or aborts
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = simulation.status;
    if (prev === 'running' && (simulation.status === 'complete' || simulation.status === 'aborted')) {
      recordRunInWorkspace(simulation, activePlanRef.current);
    }
  }, [simulation, recordRunInWorkspace]);

  const selectPlan = useCallback(
    (planId: string) => {
      const target = workspace.plans.find((p) => p.id === planId);
      if (!target) return;
      setWorkspace((prev) => ({ ...prev, activePlanId: planId }));
      setSimulation((prev) => createInitialSimulation(target, prev.scenario));
    },
    [workspace.plans],
  );

  const savePlan = useCallback((plan: MissionPlan) => {
    const updated: MissionPlan = { ...plan, updatedAt: new Date().toISOString() };
    setWorkspace((prev) => {
      const exists = prev.plans.some((p) => p.id === updated.id);
      const plans = exists
        ? prev.plans.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev.plans];
      return { ...prev, plans, activePlanId: updated.id };
    });
    setSimulation((prev) =>
      prev.status === 'idle' ? createInitialSimulation(updated, prev.scenario) : prev,
    );
  }, []);

  const createPlan = useCallback((name: string): MissionPlan => {
    const now = new Date().toISOString();
    const id = `plan-${Date.now().toString(36)}`;
    const newPlan: MissionPlan = {
      id,
      name: name.trim() || 'Untitled Mission',
      objective: 'Student rover demonstration traverse with environmental telemetry capture.',
      terrainZone: 'Simulated Test Grid — Sector B',
      seed: Math.floor(1000 + Math.random() * 89999),
      createdAt: now,
      updatedAt: now,
      waypoints: [
        {
          id: `wp-${Date.now().toString(36)}-1`,
          label: 'Launch Pad',
          x: 15,
          y: 20,
          action: 'navigate',
          durationSec: 5,
          notes: 'Baseline checkout.',
        },
        {
          id: `wp-${Date.now().toString(36)}-2`,
          label: 'Survey Zone',
          x: 50,
          y: 45,
          action: 'survey_scan',
          durationSec: 15,
          notes: 'Capture ambient readings.',
        },
      ],
    };
    setWorkspace((prev) => ({
      ...prev,
      plans: [newPlan, ...prev.plans],
      activePlanId: newPlan.id,
    }));
    setSimulation((prev) => createInitialSimulation(newPlan, prev.scenario));
    return newPlan;
  }, []);

  const deletePlan = useCallback((planId: string) => {
    setWorkspace((prev) => {
      if (prev.plans.length <= 1) return prev;
      const nextPlans = prev.plans.filter((p) => p.id !== planId);
      const nextActive =
        prev.activePlanId === planId ? nextPlans[0]!.id : prev.activePlanId;
      return { ...prev, plans: nextPlans, activePlanId: nextActive };
    });
  }, []);

  const handleStart = useCallback(() => {
    setSimulation((prev) => startSimulation(prev, activePlanRef.current));
  }, []);

  const handlePause = useCallback(() => {
    setSimulation((prev) => pauseSimulation(prev));
  }, []);

  const handleResume = useCallback(() => {
    setSimulation((prev) => resumeSimulation(prev));
  }, []);

  const handleReset = useCallback(() => {
    setSimulation((prev) => createInitialSimulation(activePlanRef.current, prev.scenario));
  }, []);

  const handleAbort = useCallback(() => {
    setSimulation((prev) => abortSimulation(prev));
  }, []);

  const handleSetScenario = useCallback((scenario: ScenarioPreset) => {
    setSimulation((prev) => {
      if (prev.status === 'idle' || prev.status === 'complete' || prev.status === 'aborted') {
        return createInitialSimulation(activePlanRef.current, scenario);
      }
      return { ...prev, scenario };
    });
  }, []);

  const handleInjectFault = useCallback((fault: FaultType) => {
    setSimulation((prev) => injectFault(prev, fault));
  }, []);

  const handleRespondFault = useCallback(
    (faultId: string, action: 'acknowledge' | 'mitigate') => {
      setSimulation((prev) => respondToFault(prev, faultId, action));
    },
    [],
  );

  const handleUpdateControl = useCallback((patch: Partial<SubsystemControlsState>) => {
    setSimulation((prev) => updateSubsystemControl(prev, patch));
  }, []);

  const handleSaveCurrentRun = useCallback(() => {
    recordRunInWorkspace(simulation, activePlanRef.current);
  }, [simulation, recordRunInWorkspace]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setWorkspace((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        team: patch.team ? { ...prev.settings.team, ...patch.team } : prev.settings.team,
      },
    }));
  }, []);

  const deleteRun = useCallback((runId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      runs: prev.runs.filter((r) => r.id !== runId),
    }));
    setSelectedRunId((prev) => (prev === runId ? null : prev));
  }, []);

  const clearHistory = useCallback(() => {
    setWorkspace((prev) => ({ ...prev, runs: [] }));
    setSelectedRunId(null);
  }, []);

  const factoryReset = useCallback(() => {
    clearWorkspace();
    const fresh = createDefaultWorkspace();
    setWorkspace(fresh);
    setSimulation(createInitialSimulation(fresh.plans[0]!, fresh.settings.defaultScenario));
    setSelectedRunId(fresh.runs[0]?.id ?? null);
    setStorageNotice('Workspace reset to default SIH 26226 demo plans and sample history.');
  }, []);

  const value: MissionContextValue = {
    route,
    setRoute,
    workspace,
    activePlan,
    storageNotice,
    dismissStorageNotice: () => setStorageNotice(null),
    simulation,
    hardwareStatus,
    selectedRunId,
    setSelectedRunId,
    selectPlan,
    savePlan,
    createPlan,
    deletePlan,
    handleStart,
    handlePause,
    handleResume,
    handleReset,
    handleAbort,
    handleSetScenario,
    handleInjectFault,
    handleRespondFault,
    handleUpdateControl,
    handleSaveCurrentRun,
    updateSettings,
    deleteRun,
    clearHistory,
    factoryReset,
  };

  return <MissionContext.Provider value={value}>{children}</MissionContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useMission(): MissionContextValue {
  const ctx = useContext(MissionContext);
  if (!ctx) throw new Error('useMission must be used inside MissionProvider');
  return ctx;
}

export type { MissionRunRecord };

