import React, { useState } from 'react';
import { CheckCircle2, Cpu, ShieldCheck, XCircle } from 'lucide-react';
import { HardwareBlockDiagram } from '../components/HardwareBlockDiagram';
import {
  HARDWARE_BOM,
  HARDWARE_PACKET_EXAMPLE,
  STAGED_BUILD_PATH,
} from '../domain/constants';
import { createPrototypeHardwareAdapter } from '../sim/hardwareAdapter';
import { useMission } from '../state/MissionContext';

export const HardwareLabPage: React.FC = () => {
  const { workspace, hardwareStatus } = useMission();
  const [sampleInput, setSampleInput] = useState(HARDWARE_PACKET_EXAMPLE);
  const [validationOutput, setValidationOutput] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleTestPacket = () => {
    const adapter = createPrototypeHardwareAdapter(
      workspace.settings.hardwareEndpointUrl,
      workspace.settings.hardwareProtocol,
    );
    const result = adapter.parseRawPacket(sampleInput);
    if (result.ok) {
      setValidationOutput({
        ok: true,
        message: `Valid v1 packet from "${result.packet.deviceId}" (seq #${result.packet.sequence}, ${result.packet.batteryPct}% SoC, ${result.packet.batteryVoltageV}V). Ready for UI ingestion once transport bridge is connected.`,
      });
    } else {
      setValidationOutput({
        ok: false,
        message: result.error,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Honest Disclaimer Banner */}
      <section className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
        <strong>Proposed Concept Architecture — Not Tested Hardware:</strong> The diagram, bill of
        materials, power estimates, and INR cost ranges below are planning estimates for a student
        classroom prototype (SIH PS 26226). No physical hardware measurements, certifications, or
        flight qualification are claimed.
      </section>

      <HardwareBlockDiagram />

      {/* Bill of Materials */}
      <section className="panel overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Proposed Student Prototype Bill of Materials (BOM)
              </h2>
              <p className="text-xs text-slate-400">
                Estimated indicative total: ₹7,850 – ₹15,900 (approx., varies by vendor and frame material)
              </p>
            </div>
            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
              Estimates Only
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Component</th>
                <th className="px-4 py-3">Example Part</th>
                <th className="px-4 py-3">Interface</th>
                <th className="px-4 py-3">Est. Power</th>
                <th className="px-4 py-3">Est. Cost</th>
                <th className="px-4 py-3">Selection / Safety Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {HARDWARE_BOM.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/35">
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-slate-100">{item.component}</div>
                    <div className="text-[11px] text-slate-400">{item.role}</div>
                  </td>
                  <td className="px-4 py-3 align-top text-slate-200">{item.examplePart}</td>
                  <td className="metric-value px-4 py-3 align-top text-cyan-200">
                    {item.interfaceBus}
                  </td>
                  <td className="metric-value px-4 py-3 align-top text-amber-200">
                    {item.estimatedPowerW}
                  </td>
                  <td className="metric-value px-4 py-3 align-top text-slate-200">
                    {item.estimatedCostInr}
                  </td>
                  <td className="px-4 py-3 align-top text-slate-400">{item.sourcingNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safe Staged Build Path */}
      <section className="panel p-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">Safe Staged Build Path</h2>
            <p className="text-xs text-slate-400">
              Progress incrementally with a safety gate at each stage before powering motors
            </p>
          </div>
        </div>

        <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-4">
          {STAGED_BUILD_PATH.map((step) => (
            <div key={step.stage} className="panel-subtle flex flex-col justify-between gap-3 p-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="metric-value rounded bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300">
                    STAGE {step.stage}
                  </span>
                  <span className="text-slate-400">{step.durationHint}</span>
                </div>
                <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                <p className="text-xs leading-relaxed text-slate-300">{step.objective}</p>
                <ul className="space-y-1 text-[11px] text-slate-400">
                  {step.deliverables.map((d) => (
                    <li key={d}>• {d}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded border border-emerald-500/25 bg-emerald-500/8 p-2 text-[11px] text-emerald-200">
                <strong>Gate:</strong> {step.safetyGate}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Hardware Interface Contract + Live Packet Validator */}
      <section className="panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-cyan-300" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Hardware Adapter Interface Contract (`astralab.telemetry.v1`)
              </h2>
              <p className="text-xs text-slate-400">
                {hardwareStatus.detail}
              </p>
            </div>
          </div>
          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
            Zod Schema Validated
          </span>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-slate-300">
          Any future ESP32, Arduino (via USB-serial bridge), or Raspberry Pi can feed AstraLab
          without changing React UI code by emitting newline-delimited JSON or WebSocket frames
          matching this schema. Test a sample payload against the live validator below:
        </p>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <label htmlFor="packet-json" className="mb-1 block text-xs text-slate-400">
              Sample `astralab.telemetry.v1` JSON Packet
            </label>
            <textarea
              id="packet-json"
              rows={12}
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
              className="metric-value w-full rounded-lg border border-slate-700 bg-[#070c16] p-3 text-xs text-cyan-100"
              spellCheck={false}
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleTestPacket}
                className="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Validate Packet Schema
              </button>
              <button
                type="button"
                onClick={() => {
                  setSampleInput(HARDWARE_PACKET_EXAMPLE);
                  setValidationOutput(null);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200 hover:border-slate-500"
              >
                Reset Example
              </button>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-5">
            {validationOutput ? (
              <div
                role="status"
                className={`rounded-lg border p-3.5 text-xs ${
                  validationOutput.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  {validationOutput.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-300" />
                  )}
                  {validationOutput.ok ? 'Schema Valid' : 'Validation Rejected'}
                </div>
                <p>{validationOutput.message}</p>
              </div>
            ) : (
              <div className="panel-subtle p-3.5 text-xs text-slate-400">
                Click <strong className="text-slate-200">Validate Packet Schema</strong> to test
                the payload through <code className="text-cyan-200">createPrototypeHardwareAdapter()</code>.
                Try removing a required field or putting an invalid voltage to see safe rejection.
              </div>
            )}

            <div className="panel-subtle space-y-1.5 p-3.5 text-xs text-slate-300">
              <div className="font-semibold text-white">Required Fields</div>
              <ul className="metric-value space-y-0.5 text-[11px] text-slate-400">
                <li>• schema: "astralab.telemetry.v1"</li>
                <li>• deviceId: string (non-empty)</li>
                <li>• sequence: integer ≥ 0</li>
                <li>• timestampMs: unix epoch ms</li>
                <li>• batteryVoltageV: 0–30 V</li>
                <li>• batteryPct: 0–100 %</li>
                <li>• currentDrawA: -5–30 A</li>
                <li>• internalTempC / ambientTempC: °C</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

