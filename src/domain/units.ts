import type { UnitSystem } from './types';

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTemperature(tempC: number, units: UnitSystem): string {
  if (units === 'imperial') {
    const f = tempC * (9 / 5) + 32;
    return `${f.toFixed(1)} °F`;
  }
  return `${tempC.toFixed(1)} °C`;
}

export function formatDistance(meters: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${(meters * 3.28084).toFixed(1)} ft`;
  }
  return `${meters.toFixed(1)} m`;
}

export function formatSpeed(mps: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${(mps * 3.28084).toFixed(2)} ft/s`;
  }
  return `${mps.toFixed(2)} m/s`;
}

export function formatCoord(meters: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${(meters * 3.28084).toFixed(0)} ft`;
  }
  return `${meters.toFixed(0)} m`;
}

export function formatIsoShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

