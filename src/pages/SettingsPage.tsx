import React, { useState } from 'react';
import { AlertTriangle, Info, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useMission } from '../state/MissionContext';
import { SCENARIO_META } from '../domain/constants';
import type { ScenarioPreset } from '../domain/types';

export const SettingsPage: React.FC = () => {
  const { workspace, updateSettings, clearHistory, factoryReset } = useMission();
  const s = workspace.settings;

  const [teamDraft, setTeamDraft] = useState(s.team);
  const [hwUrl, setHwUrl] = useState(s.hardwareEndpointUrl);
  const [hwProtocol, setHwProtocol] = useState(s.hardwareProtocol);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<'none' | 'history' | 'factory'>('none');

  const handleSaveMeta = () => {
    updateSettings({
      team: teamDraft,
      hardwareEndpointUrl: hwUrl,
      hardwareProtocol: hwProtocol,
    });
    setSavedMsg('Saved team metadata and hardware adapter settings to browser storage.');
  };

  return (
    <div className="space-y-5">
      {/* Simulation & Display Preferences */}
      <section className="panel space-y-4 p-5">
        <h2 className="text-sm font-semibold text-white">Simulation & Display Settings</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="units-select" className="mb-1 block text-xs text-slate-400">
              Display Units
            </label>
            <select
              id="units-select"
              value={s.unitSystem}
              onChange={(e) =>
                updateSettings({ unitSystem: e.target.value as 'metric' | 'imperial' })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="metric">Metric (m, m/s, °C)</option>
              <option value="imperial">Imperial (ft, ft/s, °F)</option>
            </select>
          </div>

          <div>
            <label htmlFor="speed-select" className="mb-1 block text-xs text-slate-400">
              Default Simulation Speed
            </label>
            <select
              id="speed-select"
              value={s.simulationSpeed}
              onChange={(e) =>
                updateSettings({ simulationSpeed: Number(e.target.value) as 1 | 2 | 4 })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value={1}>1× (Real-time Demo)</option>
              <option value={2}>2× (Fast Walkthrough)</option>
              <option value={4}>4× (Rapid Verification)</option>
            </select>
          </div>

          <div>
            <label htmlFor="scenario-select" className="mb-1 block text-xs text-slate-400">
              Default Scenario Preset
            </label>
            <select
              id="scenario-select"
              value={s.defaultScenario}
              onChange={(e) =>
                updateSettings({ defaultScenario: e.target.value as ScenarioPreset })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              {Object.entries(SCENARIO_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Team Metadata & Hardware Adapter Endpoint */}
      <section className="panel space-y-4 p-5">
        <h2 className="text-sm font-semibold text-white">
          Team Metadata & Future Hardware Adapter
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="team-name" className="mb-1 block text-xs text-slate-400">
              Team Name
            </label>
            <input
              id="team-name"
              type="text"
              value={teamDraft.teamName}
              onChange={(e) => setTeamDraft({ ...teamDraft, teamName: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="institution" className="mb-1 block text-xs text-slate-400">
              Institution / Label
            </label>
            <input
              id="institution"
              type="text"
              value={teamDraft.institution}
              onChange={(e) => setTeamDraft({ ...teamDraft, institution: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="proto-name" className="mb-1 block text-xs text-slate-400">
              Prototype Title
            </label>
            <input
              id="proto-name"
              type="text"
              value={teamDraft.prototypeName}
              onChange={(e) => setTeamDraft({ ...teamDraft, prototypeName: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="ps-id" className="mb-1 block text-xs text-slate-400">
              SIH Problem Statement ID
            </label>
            <input
              id="ps-id"
              type="text"
              value={teamDraft.problemStatementId}
              onChange={(e) =>
                setTeamDraft({ ...teamDraft, problemStatementId: e.target.value })
              }
              className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="contact-note" className="mb-1 block text-xs text-slate-400">
              Presentation / Attribution Note
            </label>
            <input
              id="contact-note"
              type="text"
              value={teamDraft.contactNote}
              onChange={(e) => setTeamDraft({ ...teamDraft, contactNote: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="hw-proto" className="mb-1 block text-xs text-slate-400">
              Planned Hardware Protocol (Not Connected)
            </label>
            <select
              id="hw-proto"
              value={hwProtocol}
              onChange={(e) =>
                setHwProtocol(
                  e.target.value as 'serial_ndjson' | 'websocket_json' | 'http_poll',
                )
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            >
              <option value="websocket_json">WebSocket JSON Bridge</option>
              <option value="serial_ndjson">USB Serial NDJSON (Web Serial / Bridge)</option>
              <option value="http_poll">Local HTTP JSON Polling</option>
            </select>
          </div>
          <div>
            <label htmlFor="hw-url" className="mb-1 block text-xs text-slate-400">
              Planned Local Endpoint URL
            </label>
            <input
              id="hw-url"
              type="text"
              value={hwUrl}
              onChange={(e) => setHwUrl(e.target.value)}
              className="metric-value w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveMeta}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Save className="h-3.5 w-3.5" />
            Save Metadata
          </button>
          {savedMsg && <span className="text-xs text-emerald-300">{savedMsg}</span>}
        </div>
      </section>

      {/* About & Architecture Summary */}
      <section className="panel space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Info className="h-5 w-5 text-cyan-300" />
          <h2 className="text-sm font-semibold text-white">About AstraLab (SIH PS 26226)</h2>
        </div>
        <p className="text-xs leading-relaxed text-slate-300">
          AstraLab is an educational space-exploration demonstrator built for Smart India Hackathon
          Problem Statement <strong>26226</strong> (“Student Innovation — Space technology”). It
          combines a realistic, buildable rover subsystem concept with a deterministic mission-control
          web app so student teams can plan waypoints, simulate telemetry, practice fault response,
          and later connect an ESP32 / Arduino / Raspberry Pi hardware prototype via a documented
          JSON interface contract.
        </p>
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="panel-subtle p-3">
            <div className="mb-1 font-semibold text-white">Software Architecture</div>
            <ul className="space-y-1 text-slate-400">
              <li>• Domain models & Zod runtime validation (`src/domain/`)</li>
              <li>• Pure deterministic seeded simulation engine (`src/sim/engine.ts`)</li>
              <li>• Hardware adapter contract (`src/sim/hardwareAdapter.ts`)</li>
              <li>• Safe localStorage persistence with recovery (`src/storage/`)</li>
            </ul>
          </div>
          <div className="panel-subtle p-3">
            <div className="mb-1 font-semibold text-white">Safety & Limitations</div>
            <ul className="space-y-1 text-slate-400">
              <li>• Not affiliated with ISRO or any space agency.</li>
              <li>• All telemetry shown without hardware is simulated demo data.</li>
              <li>• Zero cloud dependencies, accounts, or embedded secrets.</li>
              <li>• Hardware BOM and build stages are proposed estimates only.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Deliberate Reset Actions */}
      <section className="panel space-y-3 border-rose-500/25 p-5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-300" />
          <h2 className="text-sm font-semibold text-white">Data Management & Reset Actions</h2>
        </div>
        <p className="text-xs text-slate-400">
          All plans, settings, and mission run history are stored locally in your browser via{' '}
          <code className="text-slate-300">localStorage</code>.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setConfirmReset('history')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Run History ({workspace.runs.length})
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset('factory')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-500/12 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/22"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Entire Demo Workspace
          </button>
        </div>

        {confirmReset !== 'none' && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-100">
            <p className="mb-2.5">
              {confirmReset === 'history'
                ? 'This permanently deletes all saved mission run records and telemetry logs from local storage. Your mission plans, bench log, and settings will be kept.'
                : 'This permanently clears all custom mission plans, run history, the bench log, and settings, restoring the original default SIH 26226 demo workspace.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (confirmReset === 'history') clearHistory();
                  else factoryReset();
                  setConfirmReset('none');
                }}
                className="rounded-lg bg-rose-500 px-3 py-1.5 font-semibold text-white hover:bg-rose-400"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset('none')}
                className="rounded-lg border border-slate-600 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

