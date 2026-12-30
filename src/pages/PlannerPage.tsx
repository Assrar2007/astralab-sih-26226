import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { TerrainGrid } from '../components/TerrainGrid';
import { DEMO_ASSUMPTIONS, WAYPOINT_ACTION_META } from '../domain/constants';
import {
  parseMissionPlanImport,
  serializeMissionPlanExport,
  validateMissionPlan,
} from '../domain/validation';
import { PAYLOAD_CATALOG } from '../domain/payloads';
import { formatDistance, formatDuration } from '../domain/units';
import { routeHref } from '../state/routing';
import type { MissionPlan, Waypoint, WaypointAction } from '../domain/types';

export const PlannerPage: React.FC = () => {
  const {
    workspace,
    activePlan,
    selectPlan,
    savePlan,
    createPlan,
    deletePlan,
    setRoute,
    startPlan,
    simulation,
  } = useMission();

  const units = workspace.settings.unitSystem;
  const runActive = simulation.status === 'running' || simulation.status === 'paused';
  const [draft, setDraft] = useState<MissionPlan>(() => structuredClone(activePlan));
  const [selectedWpId, setSelectedWpId] = useState<string | null>(
    activePlan.waypoints[0]?.id ?? null,
  );
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [newPlanName, setNewPlanName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadIntoEditor = (planId: string) => {
    const target = workspace.plans.find((p) => p.id === planId);
    if (!target) return;
    selectPlan(planId);
    setDraft(structuredClone(target));
    setSelectedWpId(target.waypoints[0]?.id ?? null);
    setFeedback({ kind: 'ok', text: `Loaded mission "${target.name}".` });
  };

  const validation = useMemo(() => validateMissionPlan(draft), [draft]);
  const selectedWp = draft.waypoints.find((w) => w.id === selectedWpId) ?? null;

  const updateDraftField = <K extends keyof MissionPlan>(key: K, value: MissionPlan[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setFeedback(null);
  };

  const addWaypointAt = (x: number, y: number) => {
    if (draft.waypoints.length >= DEMO_ASSUMPTIONS.maxWaypoints) {
      setFeedback({
        kind: 'error',
        text: `Maximum ${DEMO_ASSUMPTIONS.maxWaypoints} waypoints allowed for demo missions.`,
      });
      return;
    }
    const id = `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nextIdx = draft.waypoints.length + 1;
    const wp: Waypoint = {
      id,
      label: `Waypoint ${nextIdx}`,
      x,
      y,
      action: 'survey_scan',
      durationSec: WAYPOINT_ACTION_META.survey_scan.defaultDurationSec,
      notes: '',
    };
    setDraft((prev) => ({ ...prev, waypoints: [...prev.waypoints, wp] }));
    setSelectedWpId(id);
    setFeedback(null);
  };

  const updateWaypoint = (id: string, patch: Partial<Waypoint>) => {
    setDraft((prev) => ({
      ...prev,
      waypoints: prev.waypoints.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
    setFeedback(null);
  };

  const moveWaypoint = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.waypoints.length) return;
    setDraft((prev) => {
      const next = [...prev.waypoints];
      const temp = next[index]!;
      next[index] = next[target]!;
      next[target] = temp;
      return { ...prev, waypoints: next };
    });
    setFeedback(null);
  };

  const removeWaypoint = (id: string) => {
    if (draft.waypoints.length <= 1) {
      setFeedback({ kind: 'error', text: 'A mission plan requires at least 1 waypoint.' });
      return;
    }
    const nextList = draft.waypoints.filter((w) => w.id !== id);
    setDraft((prev) => ({ ...prev, waypoints: nextList }));
    if (selectedWpId === id) {
      setSelectedWpId(nextList[0]?.id ?? null);
    }
    setFeedback(null);
  };

  const handleSavePlan = () => {
    if (!validation.valid) {
      setFeedback({
        kind: 'error',
        text: 'Fix validation errors before saving this mission plan.',
      });
      return;
    }
    savePlan(draft);
    setFeedback({ kind: 'ok', text: `Saved "${draft.name}" to browser storage.` });
  };

  const handleCreateNew = () => {
    const created = createPlan(newPlanName || `Mission ${workspace.plans.length + 1}`);
    setDraft(structuredClone(created));
    setSelectedWpId(created.waypoints[0]?.id ?? null);
    setNewPlanName('');
    setFeedback({ kind: 'ok', text: `Created new mission "${created.name}".` });
  };

  const handleExportJson = () => {
    const json = serializeMissionPlanExport(draft);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-plan.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'ok', text: 'Exported mission plan JSON.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseMissionPlanImport(text);
      if (!result.ok) {
        setFeedback({ kind: 'error', text: result.error });
        return;
      }
      const imported: MissionPlan = {
        ...result.plan,
        id: `plan-imp-${Date.now().toString(36)}`,
        updatedAt: new Date().toISOString(),
      };
      savePlan(imported);
      setDraft(structuredClone(imported));
      setSelectedWpId(imported.waypoints[0]?.id ?? null);
      setFeedback({ kind: 'ok', text: `Imported "${imported.name}" successfully.` });
    } catch {
      setFeedback({ kind: 'error', text: 'Failed to read the selected file.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Plan selector & actions bar */}
      <section className="panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="plan-select" className="mb-1 block text-xs text-slate-400">
                Saved Mission Plans
              </label>
              <select
                id="plan-select"
                value={draft.id}
                onChange={(e) => loadIntoEditor(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
              >
                {workspace.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.waypoints.length} pts)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-2">
              <div>
                <label htmlFor="new-plan-name" className="mb-1 block text-xs text-slate-400">
                  New Plan Name
                </label>
                <input
                  id="new-plan-name"
                  type="text"
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  placeholder="e.g., Ridge Return Test"
                  className="w-44 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={handleCreateNew}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 hover:border-cyan-400/50"
              >
                <Plus className="h-4 w-4" />
                New
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            {workspace.plans.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const idToDelete = draft.id;
                  const fallback = workspace.plans.find((p) => p.id !== idToDelete);
                  deletePlan(idToDelete);
                  if (fallback) {
                    setDraft(structuredClone(fallback));
                    setSelectedWpId(fallback.waypoints[0]?.id ?? null);
                  }
                  setFeedback({ kind: 'ok', text: 'Deleted mission plan.' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={handleSavePlan}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Save className="h-3.5 w-3.5" />
              Save Plan
            </button>
            <button
              type="button"
              onClick={() => {
                if (!validation.valid) {
                  setFeedback({ kind: 'error', text: 'Resolve plan errors before starting simulation.' });
                  return;
                }
                startPlan(savePlan(draft));
                setRoute('simulation');
              }}
              disabled={runActive}
              title={runActive ? 'Finish, abort, or reset the current run first' : undefined}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {runActive ? 'Run in progress' : 'Run Plan'}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              feedback.kind === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {/* Main Planner Split */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Terrain Grid + Resource Estimates */}
        <div className="space-y-4 lg:col-span-5">
          <TerrainGrid
            waypoints={draft.waypoints}
            units={units}
            selectedWaypointId={selectedWpId}
            hazards={draft.hazards}
            interactive
            onAddPoint={addWaypointAt}
            onSelectWaypoint={(id) => setSelectedWpId(id)}
          />

          <div className="panel p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-100">
              Estimated Resource Budget (Demo Model)
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Traverse Distance</span>
                <span className="metric-value text-base font-semibold text-white">
                  {formatDistance(validation.estimate.totalDistanceM, units)}
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Est. Duration</span>
                <span className="metric-value text-base font-semibold text-white">
                  {formatDuration(validation.estimate.totalDurationSec)}
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Net Energy / Drop</span>
                <span
                  className={`metric-value text-base font-semibold ${
                    validation.estimate.feasible ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {validation.estimate.netEnergyWh} Wh ({validation.estimate.estimatedBatteryDropPct}%)
                </span>
              </div>
              <div className="panel-subtle p-2.5">
                <span className="block text-slate-400">Est. Data Log</span>
                <span className="metric-value text-base font-semibold text-cyan-200">
                  {validation.estimate.estimatedDataMb} MB
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
              Assumes {DEMO_ASSUMPTIONS.batteryCapacityWh} Wh 3S pack,{' '}
              {DEMO_ASSUMPTIONS.cruiseSpeedMps} m/s demo speed, {DEMO_ASSUMPTIONS.drivePowerW} W
              drive draw, and ~4.2 W average daylight solar offset. Estimates are for education only.
            </p>
            <p className="mt-2 text-xs text-slate-300">
              Payloads:{' '}
              {draft.payloadIds.length === 0
                ? 'none fitted'
                : `${draft.payloadIds.map((id) => PAYLOAD_CATALOG[id].label).join(', ')} (${validation.estimate.payloadMassKg} kg)`}
              . Save changes here first, then edit them in{' '}
              <a href={routeHref('payload')} className="text-cyan-300 underline">
                Science &amp; Payload
              </a>
              .
            </p>
          </div>

          {/* Validation Checklist */}
          <div className="panel p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-100">
              {validation.valid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-400" />
              )}
              Plan Validation
            </div>
            {validation.issues.length === 0 ? (
              <p className="text-xs text-emerald-300">
                All checks passed. Ready to save and run simulation.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {validation.issues.map((issue, idx) => (
                  <li
                    key={`${issue.field}-${idx}`}
                    className={`flex items-start gap-2 rounded-lg border p-2 ${
                      issue.severity === 'error'
                        ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    {issue.severity === 'error' ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right: Metadata + Waypoint List + Editor */}
        <div className="space-y-4 lg:col-span-7">
          <div className="panel space-y-3 p-4">
            <h3 className="text-sm font-semibold text-slate-100">Mission Metadata</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mission-name" className="mb-1 block text-xs text-slate-400">
                  Mission Name
                </label>
                <input
                  id="mission-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) => updateDraftField('name', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="terrain-zone" className="mb-1 block text-xs text-slate-400">
                  Terrain / Demo Zone
                </label>
                <input
                  id="terrain-zone"
                  type="text"
                  value={draft.terrainZone}
                  onChange={(e) => updateDraftField('terrainZone', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-3">
                <label htmlFor="mission-obj" className="mb-1 block text-xs text-slate-400">
                  Objective
                </label>
                <input
                  id="mission-obj"
                  type="text"
                  value={draft.objective}
                  onChange={(e) => updateDraftField('objective', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="mission-seed" className="mb-1 block text-xs text-slate-400">
                  PRNG Seed
                </label>
                <input
                  id="mission-seed"
                  type="number"
                  min={1}
                  value={draft.seed}
                  onChange={(e) =>
                    updateDraftField('seed', Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                Ordered Waypoints ({draft.waypoints.length}/{DEMO_ASSUMPTIONS.maxWaypoints})
              </h3>
              <button
                type="button"
                onClick={() =>
                  addWaypointAt(
                    Math.min(95, 20 + draft.waypoints.length * 10),
                    Math.min(95, 25 + draft.waypoints.length * 8),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Waypoint
              </button>
            </div>

            <div className="space-y-2">
              {draft.waypoints.map((wp, idx) => {
                const meta = WAYPOINT_ACTION_META[wp.action];
                const isSelected = wp.id === selectedWpId;
                return (
                  <div
                    key={wp.id}
                    onClick={() => setSelectedWpId(wp.id)}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition ${
                      isSelected
                        ? 'border-cyan-400/50 bg-cyan-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="metric-value flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold text-white"
                      style={{ borderColor: meta.color, backgroundColor: '#0b1220' }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-100">{wp.label}</div>
                      <div className="metric-value text-[11px] text-slate-400">
                        ({wp.x}m, {wp.y}m) · {meta.shortLabel} · {wp.durationSec}s
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWaypoint(idx, -1);
                        }}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        aria-label={`Move ${wp.label} earlier`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveWaypoint(idx, 1);
                        }}
                        disabled={idx === draft.waypoints.length - 1}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        aria-label={`Move ${wp.label} later`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeWaypoint(wp.id);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                        aria-label={`Remove ${wp.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Waypoint Inspector */}
          {selectedWp && (
            <div className="panel space-y-3 p-4">
              <h3 className="text-sm font-semibold text-slate-100">
                Edit Waypoint: <span className="text-cyan-300">{selectedWp.label}</span>
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="wp-label" className="mb-1 block text-xs text-slate-400">
                    Label
                  </label>
                  <input
                    id="wp-label"
                    type="text"
                    value={selectedWp.label}
                    onChange={(e) => updateWaypoint(selectedWp.id, { label: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="wp-action" className="mb-1 block text-xs text-slate-400">
                    Action Type
                  </label>
                  <select
                    id="wp-action"
                    value={selectedWp.action}
                    onChange={(e) => {
                      const nextAction = e.target.value as WaypointAction;
                      updateWaypoint(selectedWp.id, {
                        action: nextAction,
                        durationSec: WAYPOINT_ACTION_META[nextAction].defaultDurationSec,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  >
                    {Object.entries(WAYPOINT_ACTION_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="wp-x" className="mb-1 block text-xs text-slate-400">
                    X Position (0–100m)
                  </label>
                  <input
                    id="wp-x"
                    type="number"
                    min={0}
                    max={100}
                    value={selectedWp.x}
                    onChange={(e) =>
                      updateWaypoint(selectedWp.id, {
                        x: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="wp-y" className="mb-1 block text-xs text-slate-400">
                    Y Position (0–100m)
                  </label>
                  <input
                    id="wp-y"
                    type="number"
                    min={0}
                    max={100}
                    value={selectedWp.y}
                    onChange={(e) =>
                      updateWaypoint(selectedWp.id, {
                        y: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="wp-dur" className="mb-1 block text-xs text-slate-400">
                    Dwell (sec)
                  </label>
                  <input
                    id="wp-dur"
                    type="number"
                    min={1}
                    max={300}
                    value={selectedWp.durationSec}
                    onChange={(e) =>
                      updateWaypoint(selectedWp.id, {
                        durationSec: Math.max(1, Math.min(300, Number(e.target.value) || 1)),
                      })
                    }
                    className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="wp-notes" className="mb-1 block text-xs text-slate-400">
                  Operator Notes
                </label>
                <input
                  id="wp-notes"
                  type="text"
                  value={selectedWp.notes}
                  onChange={(e) => updateWaypoint(selectedWp.id, { notes: e.target.value })}
                  placeholder="Optional observation or verification note..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Action detail: {WAYPOINT_ACTION_META[selectedWp.action].description}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

