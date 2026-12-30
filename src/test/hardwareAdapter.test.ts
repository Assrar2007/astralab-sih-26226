import { describe, expect, it } from 'vitest';
import { HARDWARE_PACKET_EXAMPLE } from '../domain/constants';
import { createPrototypeHardwareAdapter } from '../sim/hardwareAdapter';

describe('Hardware telemetry adapter contract', () => {
  const adapter = createPrototypeHardwareAdapter('ws://localhost:8080/astralab', 'websocket_json');

  it('reports hardware as disconnected in prototype mode', () => {
    const status = adapter.getStatus();
    expect(status.connected).toBe(false);
    expect(status.mode).toBe('hardware_disconnected');
  });

  it('validates and normalizes the documented v1 telemetry packet', () => {
    const parsed = adapter.parseRawPacket(HARDWARE_PACKET_EXAMPLE);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const sample = adapter.toTelemetrySample(parsed.packet);
      expect(sample.batteryVoltageV).toBe(parsed.packet.batteryVoltageV);
      expect(sample.batteryPct).toBe(parsed.packet.batteryPct);
      expect(sample.ambientTempC).toBe(parsed.packet.ambientTempC);
    }
  });

  it('rejects malformed or out-of-range packets safely', () => {
    expect(adapter.parseRawPacket('not-json').ok).toBe(false);
    const bad = JSON.stringify({
      schema: 'astralab.telemetry.v1',
      deviceId: 'test',
      sequence: 1,
      timestampMs: 1735550000120,
      batteryVoltageV: 99,
      batteryPct: 140,
      currentDrawA: 1,
      internalTempC: 25,
      ambientTempC: 22,
    });
    expect(adapter.parseRawPacket(bad).ok).toBe(false);
  });
});

