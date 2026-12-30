import { HardwareTelemetryPacketSchema } from '../domain/validation';
import type {
  HardwareAdapterStatus,
  HardwareTelemetryPacket,
  TelemetrySample,
} from '../domain/types';

/**
 * Clean hardware abstraction contract so a future ESP32, Arduino, or Raspberry Pi
 * prototype can stream validated telemetry into AstraLab without rewriting the UI.
 */
export interface TelemetryHardwareAdapter {
  getStatus(): HardwareAdapterStatus;
  parseRawPacket(rawJson: string): { ok: true; packet: HardwareTelemetryPacket } | { ok: false; error: string };
  toTelemetrySample(
    packet: HardwareTelemetryPacket,
    fallback?: Partial<TelemetrySample>,
  ): TelemetrySample;
}

/**
 * Converts a validated `astralab.telemetry.v1` JSON packet into the UI's normalized TelemetrySample.
 */
export function normalizeHardwarePacket(
  packet: HardwareTelemetryPacket,
  fallback: Partial<TelemetrySample> = {},
): TelemetrySample {
  return {
    timestampSec: Math.round(packet.timestampMs / 1000),
    source: 'simulator', // UI displays real hardware mode only when live transport is wired in
    phase: fallback.phase ?? 'PRECHECK',
    positionX: packet.positionX ?? fallback.positionX ?? 0,
    positionY: packet.positionY ?? fallback.positionY ?? 0,
    headingDeg: packet.headingDeg ?? fallback.headingDeg ?? 0,
    speedMps: fallback.speedMps ?? 0,
    pitchDeg: packet.pitchDeg ?? fallback.pitchDeg ?? 0,
    rollDeg: packet.rollDeg ?? fallback.rollDeg ?? 0,
    batteryPct: packet.batteryPct,
    batteryVoltageV: packet.batteryVoltageV,
    currentDrawA: packet.currentDrawA,
    solarInputW: fallback.solarInputW ?? 0,
    internalTempC: packet.internalTempC,
    ambientTempC: packet.ambientTempC,
    pressureHpa: packet.pressureHpa ?? fallback.pressureHpa ?? 1013.25,
    radiationUsvH: fallback.radiationUsvH ?? 0.14,
    humidityPct: packet.humidityPct ?? fallback.humidityPct ?? 0,
    signalStrengthDbm: packet.signalStrengthDbm ?? fallback.signalStrengthDbm ?? -70,
    packetLossPct: fallback.packetLossPct ?? 0,
    commsLatencyMs: fallback.commsLatencyMs ?? 0,
    uplinkKbps: fallback.uplinkKbps ?? 0,
    downlinkKbps: fallback.downlinkKbps ?? 0,
    cpuLoadPct: fallback.cpuLoadPct ?? 0,
    memoryUsedPct: fallback.memoryUsedPct ?? 0,
    storageUsedMb: fallback.storageUsedMb ?? 0,
    queueDepth: fallback.queueDepth ?? 0,
    wheelRpm: packet.wheelRpm ?? fallback.wheelRpm ?? [0, 0, 0, 0],
    wheelTempC: fallback.wheelTempC ?? packet.internalTempC,
    motorTorqueNm: fallback.motorTorqueNm ?? 0,
  };
}

/**
 * Default adapter used when physical hardware is not connected.
 * Documents the exact expected WebSocket/Serial NDJSON packet validation path.
 */
export function createPrototypeHardwareAdapter(
  endpointUrl: string,
  protocol: 'serial_ndjson' | 'websocket_json' | 'http_poll',
): TelemetryHardwareAdapter {
  const status: HardwareAdapterStatus = {
    mode: 'hardware_disconnected',
    connected: false,
    label: 'Physical Hardware Disconnected',
    detail: `Ready for future ${protocol.replace('_', ' ').toUpperCase()} bridge at ${endpointUrl || 'unconfigured endpoint'}. Using labeled simulator data instead.`,
    lastPacketAtIso: null,
  };

  return {
    getStatus: () => status,
    parseRawPacket(rawJson: string) {
      let json: unknown;
      try {
        json = JSON.parse(rawJson);
      } catch {
        return { ok: false, error: 'Malformed JSON telemetry frame.' };
      }
      const result = HardwareTelemetryPacketSchema.safeParse(json);
      if (!result.success) {
        const first = result.error.issues[0];
        return {
          ok: false,
          error: `Schema validation failed (${first?.path.join('.') ?? 'root'}): ${first?.message ?? 'invalid packet'}.`,
        };
      }
      return { ok: true, packet: result.data };
    },
    toTelemetrySample: normalizeHardwarePacket,
  };
}

