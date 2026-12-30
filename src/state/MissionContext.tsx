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
import { runVerificationBench, type BenchResult } from '../sim/verification';
import { snapshotAt } from '../domain/timeline';
import { duplicatePlan as clonePlan } from '../domain/portfolio';
import { parseRoute, routeHref } from './routing';
import type {
  AppSettings,
  BenchRun,
  FaultType,
  HardwareAdapterStatus,
  MissionPlan,
  MissionRunRecord,
  NavRoute,
  Observation,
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
  /** Plan behind the current simulation. Stays fixed while a run exists, even if plans are edited. */
  simulationPlan: MissionPlan;
  storageNotice: string | null;
  dismissStorageNotice: () => void;
  simulation: SimulationState;
  hardwareStatus: HardwareAdapterStatus;
  selectedRunId: string | null;
  setSelectedRunId: (id: string | null) => void;

  // Plan management
  selectPlan: (planId: string) => void;
  savePlan: (plan: MissionPlan) => MissionPlan;
  createPlan: (name: string) => MissionPlan;
  duplicatePlan: (planId: string) => MissionPlan | null;
  deletePlan: (planId: string) => void;

  // Simulation actions
  handleStart: () => void;
  startPlan: (plan: MissionPlan) => void;
  handlePause: () => void;
  handleResume: () => void;
  handleReset: () => void;
  handleAbort: () => void;
  handleSetScenario: (scenario: ScenarioPreset) => void;
  handleInjectFault: (fault: FaultType) => void;
  handleRespondFault: (faultId: string, action: 'acknowledge' | 'mitigate') => void;
  handleUpdateControl: (patch: Partial<SubsystemControlsState>) => void;
  handleSaveCurrentRun: () => void;

  /** Which run the timeline shows: 'live', a saved run id, or null for the best default. */
  timelineRunId: string | null;
  setTimelineRunId: (id: string | null) => void;
  openTimeline: (runId: string) => void;

  // Observation log
  addObservationNote: (runId: string, timestampSec: number, note: string) => void;

  // Verification bench. The latest result stays in memory until the user saves it.
  benchResult: BenchResult | null;
  benchScenario: ScenarioPreset;
  setBenchScenario: (scenario: ScenarioPreset) => void;
  runBench: (plan: MissionPlan) => void;
  resetBench: () => void;
  saveBenchRun: (bench: BenchRun) => void;
  deleteBenchRun: (benchId: string) => void;
  saveRunRecord: (run: MissionRunRecord) => void;

  // Settings & history
  updateSettings: (patch: Partial<AppSettings>) => void;
  deleteRun: (runId: string) => void;
  clearHistory: () => void;
  factoryReset: () => void;
}

const isRunActive = (state: SimulationState) =>
  state.status === 'running' || state.status === 'paused';

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const MissionContext = createContext<MissionContextValue | null>(null);

export const MissionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLoad = useMemo(() => loadWorkspace(), []);
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(initialLoad.workspace);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialLoad.recoveredFromError);
  const [route, setRouteState] = useState<NavRoute>(
    () => parseRoute(window.location.hash) ?? 'overview',
  );
  const [timelineRunId, setTimelineRunId] = useState<string | null>(null);
  const [benchResult, setBenchResult] = useState<BenchResult | null>(null);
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

  const [benchScenario, setBenchScenario] = useState<ScenarioPreset>(
    workspace.settings.defaultScenario,
  );

  // The URL hash is the source of truth, so back, forward, and reload all work.
  const setRoute = useCallback((next: NavRoute) => {
    window.location.hash = routeHref(next);
  }, []);
  useEffect(() => {
    const syncRoute = () => {
      const next = parseRoute(window.location.hash);
      if (next === null) window.history.replaceState(null, '', routeHref('overview'));
      setRouteState(next ?? 'overview');
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  // Persist workspace whenever it changes
  useEffect(() => {
    if (!saveWorkspace(workspace)) {
      setStorageNotice(
        'Browser storage is full or blocked, so recent changes will be lost on reload. Export what you need, then delete old runs.',
      );
    }
  }, [workspace]);

  const activePlanRef = useRef(activePlan);
  activePlanRef.current = activePlan;
  const [runPlan, setRunPlan] = useState<MissionPlan | null>(null);
  const simulationPlan = simulation.status !== 'idle' && runPlan ? runPlan : activePlan;
  const simulationPlanRef = useRef(simulationPlan);
  simulationPlanRef.current = simulationPlan;

  const simulationRef = useRef(simulation);
  simulationRef.current = simulation;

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
      setSimulation((prev) => stepSimulation(prev, simulationPlanRef.current, speed));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simulation.status, workspace.settings.simulationSpeed]);

  // Auto-save run record when simulation finishes or aborts
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = simulation.status;
    if ((prev === 'running' || prev === 'paused') && (simulation.status === 'complete' || simulation.status === 'aborted')) {
      recordRunInWorkspace(simulation, simulationPlanRef.current);
    }
  }, [simulation, recordRunInWorkspace]);

  const selectPlan = useCallback(
    (planId: string) => {
      const target = workspace.plans.find((p) => p.id === planId);
      if (!target) return;
      setWorkspace((prev) => ({ ...prev, activePlanId: planId }));
      setSimulation((prev) =>
        isRunActive(prev) ? prev : createInitialSimulation(target, prev.scenario),
      );
    },
    [workspace.plans],
  );

  const savePlan = useCallback((plan: MissionPlan): MissionPlan => {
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
    return updated;
  }, []);

  const duplicatePlan = useCallback(
    (planId: string): MissionPlan | null => {
      const source = workspace.plans.find((p) => p.id === planId);
      if (!source) return null;
      const copy = clonePlan(source, newId('plan'), new Date().toISOString());
      setWorkspace((prev) => ({ ...prev, plans: [copy, ...prev.plans] }));
      return copy;
    },
    [workspace.plans],
  );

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
      payloadIds: [],
      hazards: [],
    };
    setWorkspace((prev) => ({
      ...prev,
      plans: [newPlan, ...prev.plans],
      activePlanId: newPlan.id,
    }));
    setSimulation((prev) =>
      isRunActive(prev) ? prev : createInitialSimulation(newPlan, prev.scenario),
    );
    return newPlan;
  }, []);

  const deletePlan = useCallback((planId: string) => {
    if (planId === activePlanRef.current.id) {
      const next = workspace.plans.find((p) => p.id !== planId);
      if (next) {
        setSimulation((prev) =>
          isRunActive(prev) ? prev : createInitialSimulation(next, prev.scenario),
        );
      }
    }
    setWorkspace((prev) => {
      if (prev.plans.length <= 1) return prev;
      const nextPlans = prev.plans.filter((p) => p.id !== planId);
      const nextActive =
        prev.activePlanId === planId ? nextPlans[0]!.id : prev.activePlanId;
      return { ...prev, plans: nextPlans, activePlanId: nextActive };
    });
  }, [workspace.plans]);

  /** Takes the plan explicitly because a plan saved in the same click is not in state yet. */
  const startPlan = useCallback((plan: MissionPlan) => {
    if (isRunActive(simulationRef.current)) return;
    setRunPlan(plan);
    setTimelineRunId(null);
    setSimulation((prev) => startSimulation(prev, plan));
  }, []);

  const handleStart = useCallback(() => startPlan(activePlanRef.current), [startPlan]);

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
    recordRunInWorkspace(simulation, simulationPlanRef.current);
  }, [simulation, recordRunInWorkspace]);

  const addObservationNote = useCallback((runId: string, timestampSec: number, note: string) => {
    const text = note.trim().slice(0, 400);
    if (!text) return;
    const build = (sample: { positionX: number; positionY: number } | null): Observation => ({
      id: newId('note'),
      kind: 'operator_note',
      source: 'operator',
      payloadId: null,
      timestampSec: Math.max(0, Math.round(timestampSec)),
      waypointLabel: null,
      positionX: sample?.positionX ?? 0,
      positionY: sample?.positionY ?? 0,
      quality: 'note',
      readings: [],
      note: text,
    });
    const live = simulationRef.current;
    if (live.runId === runId) {
      const entry = build(snapshotAt(live.telemetryHistory, timestampSec));
      setSimulation((prev) => ({ ...prev, observations: [...prev.observations, entry] }));
      setWorkspace((prev) => ({
        ...prev,
        runs: prev.runs.map((r) =>
          r.id === runId ? { ...r, observations: [...r.observations, entry] } : r,
        ),
      }));
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      runs: prev.runs.map((r) =>
        r.id === runId
          ? {
              ...r,
              observations: [...r.observations, build(snapshotAt(r.telemetryHistory, timestampSec))],
            }
          : r,
      ),
    }));
  }, []);

  const openTimeline = useCallback(
    (runId: string) => {
      setTimelineRunId(runId);
      setRoute('timeline');
    },
    [setRoute],
  );

  const runBench = useCallback(
    (plan: MissionPlan) => setBenchResult(runVerificationBench(plan, benchScenario)),
    [benchScenario],
  );
  const resetBench = useCallback(() => setBenchResult(null), []);

  const saveBenchRun = useCallback((bench: BenchRun) => {
    setWorkspace((prev) => ({
      ...prev,
      benchRuns: [bench, ...prev.benchRuns.filter((b) => b.id !== bench.id)].slice(0, 30),
    }));
  }, []);

  const deleteBenchRun = useCallback((benchId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      benchRuns: prev.benchRuns.filter((b) => b.id !== benchId),
    }));
  }, []);

  const saveRunRecord = useCallback((run: MissionRunRecord) => {
    setWorkspace((prev) => ({
      ...prev,
      runs: [run, ...prev.runs.filter((r) => r.id !== run.id)].slice(0, 50),
    }));
    setSelectedRunId(run.id);
  }, []);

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
    setBenchResult(null);
    setStorageNotice('Workspace reset to default SIH 26226 demo plans and sample history.');
  }, []);

  const value: MissionContextValue = {
    route,
    setRoute,
    workspace,
    activePlan,
    simulationPlan,
    storageNotice,
    dismissStorageNotice: () => setStorageNotice(null),
    simulation,
    hardwareStatus,
    selectedRunId,
    setSelectedRunId,
    selectPlan,
    savePlan,
    createPlan,
    duplicatePlan,
    deletePlan,
    handleStart,
    startPlan,
    handlePause,
    handleResume,
    handleReset,
    handleAbort,
    handleSetScenario,
    handleInjectFault,
    handleRespondFault,
    handleUpdateControl,
    handleSaveCurrentRun,
    timelineRunId,
    setTimelineRunId,
    openTimeline,
    addObservationNote,
    benchResult,
    benchScenario,
    setBenchScenario,
    runBench,
    resetBench,
    saveBenchRun,
    deleteBenchRun,
    saveRunRecord,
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

