import { describe, expect, it } from 'vitest';
import { STORAGE_KEY } from '../domain/constants';
import { BACKUP_STORAGE_KEY, createDefaultWorkspace, loadWorkspace, saveWorkspace, type StorageLike } from '../storage/persistence';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Workspace persistence & corruption recovery', () => {
  it('initializes default workspace when storage is empty', () => {
    const store = createMemoryStorage();
    const loaded = loadWorkspace(store);
    expect(loaded.recoveredFromError).toBeNull();
    expect(loaded.workspace.plans.length).toBeGreaterThanOrEqual(2);
    expect(store.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it('persists and reloads custom team metadata', () => {
    const store = createMemoryStorage();
    const ws = createDefaultWorkspace();
    ws.settings.team.teamName = 'Orbital Builders';
    expect(saveWorkspace(ws, store)).toBe(true);

    const reloaded = loadWorkspace(store);
    expect(reloaded.recoveredFromError).toBeNull();
    expect(reloaded.workspace.settings.team.teamName).toBe('Orbital Builders');
  });

  it('safely recovers from corrupted JSON in storage', () => {
    const store = createMemoryStorage();
    store.setItem(STORAGE_KEY, '{corrupted_json');
    const loaded = loadWorkspace(store);
    expect(loaded.recoveredFromError).not.toBeNull();
    expect(loaded.workspace.plans.length).toBeGreaterThanOrEqual(1);
  });

  it('safely recovers when saved schema version is invalid', () => {
    const store = createMemoryStorage();
    store.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 999, plans: [] }));
    const loaded = loadWorkspace(store);
    expect(loaded.recoveredFromError).not.toBeNull();
    expect(loaded.workspace.schemaVersion).toBe(2);
  });

  it('migrates a version 1 workspace without losing plans or runs', () => {
    const store = createMemoryStorage();
    const strip = (item: object, keys: string[]) =>
      Object.fromEntries(Object.entries(item).filter(([k]) => !keys.includes(k)));
    const current = createDefaultWorkspace();
    const v1 = {
      schemaVersion: 1,
      activePlanId: current.plans[1]!.id,
      settings: current.settings,
      plans: current.plans.map((p) => strip(p, ['payloadIds', 'hazards'])),
      runs: current.runs.map((r) => ({
        ...strip(r, ['observations', 'origin']),
        planSnapshot: strip(r.planSnapshot, ['payloadIds', 'hazards']),
      })),
    };
    store.setItem(STORAGE_KEY, JSON.stringify(v1));
    const { workspace, recoveredFromError } = loadWorkspace(store);
    expect(recoveredFromError).toBeNull();
    expect(workspace).toEqual({ ...current, activePlanId: current.plans[1]!.id });
  });

  it('keeps valid records and backs up the original when one record is damaged', () => {
    const store = createMemoryStorage();
    const ws = createDefaultWorkspace();
    ws.settings.team.teamName = 'Orbital Builders';
    const raw = JSON.stringify({ ...ws, runs: [...ws.runs, { id: 'broken' }] });
    store.setItem(STORAGE_KEY, raw);
    const { workspace, recoveredFromError } = loadWorkspace(store);
    expect(recoveredFromError).toContain('kept 4');
    expect(workspace.runs).toHaveLength(2);
    expect(workspace.settings.team.teamName).toBe('Orbital Builders');
    expect(store.getItem(BACKUP_STORAGE_KEY)).toBe(raw);
  });

  it('reports failure when storage is full', () => {
    const store = createMemoryStorage();
    store.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(saveWorkspace(createDefaultWorkspace(), store)).toBe(false);
  });
});
