import { describe, expect, it } from 'vitest';
import { STORAGE_KEY } from '../domain/constants';
import { createDefaultWorkspace, loadWorkspace, saveWorkspace, type StorageLike } from '../storage/persistence';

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
    expect(loaded.workspace.schemaVersion).toBe(1);
  });
});

