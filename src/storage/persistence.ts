import {
  DEFAULT_PLANS,
  DEFAULT_SETTINGS,
  SEEDED_DEMO_RUNS,
  STORAGE_KEY,
  WORKSPACE_SCHEMA_VERSION,
} from '../domain/constants';
import type { ZodType, ZodTypeDef } from 'zod';
import {
  AppSettingsSchema,
  BenchRunSchema,
  MissionPlanSchema,
  MissionRunRecordSchema,
  PersistedWorkspaceSchema,
} from '../domain/validation';
import type { PersistedWorkspace } from '../domain/types';

export const BACKUP_STORAGE_KEY = `${STORAGE_KEY}.backup`;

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
      payloadIds: [...p.payloadIds],
      hazards: p.hazards.map((h) => ({ ...h })),
    })),
    activePlanId: DEFAULT_PLANS[0]!.id,
    runs: SEEDED_DEMO_RUNS.map((r) => ({ ...r })),
    benchRuns: [],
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

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    const backedUp = backupRaw(raw, storage);
    const fresh = createDefaultWorkspace();
    saveWorkspace(fresh, storage);
    return {
      workspace: fresh,
      recoveredFromError: `Saved workspace data was unreadable, so AstraLab started from the default demo workspace.${backupNote(backedUp)}`,
    };
  }

  const parsed = PersistedWorkspaceSchema.safeParse(migrateWorkspace(json));
  if (parsed.success) {
    return { workspace: withValidActivePlan(parsed.data), recoveredFromError: null };
  }

  const backedUp = backupRaw(raw, storage);
  const { workspace, kept } = salvageWorkspace(json);
  saveWorkspace(workspace, storage);
  return {
    workspace,
    recoveredFromError:
      (kept > 0
        ? `Some saved data was invalid. AstraLab kept ${kept} valid plan and run record${kept === 1 ? '' : 's'} and dropped the rest.`
        : 'Saved workspace data was invalid, so AstraLab started from the default demo workspace.') +
      backupNote(backedUp),
  };
}

/** v1 had no payloads, hazards, observations, or bench log. Schema defaults fill the nested fields. */
export function migrateWorkspace(json: unknown): unknown {
  if (typeof json !== 'object' || json === null) return json;
  const record = json as Record<string, unknown>;
  if (record.schemaVersion !== 1) return json;
  return { ...record, schemaVersion: WORKSPACE_SCHEMA_VERSION, benchRuns: [] };
}

function withValidActivePlan(ws: PersistedWorkspace): PersistedWorkspace {
  return ws.plans.some((p) => p.id === ws.activePlanId)
    ? ws
    : { ...ws, activePlanId: ws.plans[0]!.id };
}

function backupRaw(raw: string, storage: StorageLike): boolean {
  try {
    storage.setItem(BACKUP_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

function backupNote(backedUp: boolean): string {
  return backedUp
    ? ` The original data is kept in browser storage under "${BACKUP_STORAGE_KEY}".`
    : ' The original data could not be backed up.';
}

/** Keeps every record that is valid on its own when the workspace as a whole is not. */
function salvageWorkspace(json: unknown): { workspace: PersistedWorkspace; kept: number } {
  const fresh = createDefaultWorkspace();
  if (typeof json !== 'object' || json === null) return { workspace: fresh, kept: 0 };
  const source = json as Record<string, unknown>;
  const keepValid = <T>(schema: ZodType<T, ZodTypeDef, unknown>, value: unknown): T[] =>
    (Array.isArray(value) ? value : []).flatMap((item) => {
      const result = schema.safeParse(item);
      return result.success ? [result.data] : [];
    });

  const plans = keepValid(MissionPlanSchema, source.plans);
  const runs = keepValid(MissionRunRecordSchema, source.runs);
  const settings = AppSettingsSchema.safeParse(source.settings);
  const kept = plans.length + runs.length;
  return {
    kept,
    workspace: withValidActivePlan({
      ...fresh,
      plans: plans.length > 0 ? plans : fresh.plans,
      activePlanId: typeof source.activePlanId === 'string' ? source.activePlanId : '',
      runs: kept > 0 ? runs : fresh.runs,
      benchRuns: keepValid(BenchRunSchema, source.benchRuns),
      settings: settings.success ? settings.data : fresh.settings,
    }),
  };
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

