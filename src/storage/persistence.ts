import {
  DEFAULT_PLANS,
  DEFAULT_SETTINGS,
  SEEDED_DEMO_RUNS,
  STORAGE_KEY,
  WORKSPACE_SCHEMA_VERSION,
} from '../domain/constants';
import { PersistedWorkspaceSchema } from '../domain/validation';
import type { PersistedWorkspace } from '../domain/types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadWorkspaceResult {
  workspace: PersistedWorkspace;
  recoveredFromError: string | null;
}

export function createDefaultWorkspace(): PersistedWorkspace {
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    plans: DEFAULT_PLANS.map((p) => ({
      ...p,
      waypoints: p.waypoints.map((w) => ({ ...w })),
    })),
    activePlanId: DEFAULT_PLANS[0]!.id,
    runs: SEEDED_DEMO_RUNS.map((r) => ({ ...r })),
    settings: {
      ...DEFAULT_SETTINGS,
      team: { ...DEFAULT_SETTINGS.team },
    },
  };
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadWorkspace(storage: StorageLike | null = getBrowserStorage()): LoadWorkspaceResult {
  if (!storage) {
    return { workspace: createDefaultWorkspace(), recoveredFromError: null };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return {
      workspace: createDefaultWorkspace(),
      recoveredFromError: 'Browser storage was inaccessible. Started with default demo workspace.',
    };
  }

  if (!raw) {
    const fresh = createDefaultWorkspace();
    saveWorkspace(fresh, storage);
    return { workspace: fresh, recoveredFromError: null };
  }

  try {
    const json: unknown = JSON.parse(raw);
    const parsed = PersistedWorkspaceSchema.safeParse(json);
    if (!parsed.success) {
      const fresh = createDefaultWorkspace();
      saveWorkspace(fresh, storage);
      return {
        workspace: fresh,
        recoveredFromError:
          'Saved workspace data failed schema validation and was safely restored to defaults.',
      };
    }

    const ws = parsed.data;
    const hasActive = ws.plans.some((p) => p.id === ws.activePlanId);
    if (!hasActive) {
      ws.activePlanId = ws.plans[0]!.id;
    }
    return { workspace: ws, recoveredFromError: null };
  } catch {
    const fresh = createDefaultWorkspace();
    saveWorkspace(fresh, storage);
    return {
      workspace: fresh,
      recoveredFromError:
        'Saved workspace JSON was corrupted and was safely reset to the default demo state.',
    };
  }
}

export function saveWorkspace(
  workspace: PersistedWorkspace,
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    return true;
  } catch {
    return false;
  }
}

export function clearWorkspace(storage: StorageLike | null = getBrowserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

