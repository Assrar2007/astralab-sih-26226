import type { NavRoute } from '../domain/types';

export interface RouteMeta {
  id: NavRoute;
  label: string;
  group: 'Mission' | 'Operate' | 'Verify' | 'Workspace';
}

export const ROUTES: RouteMeta[] = [
  { id: 'overview', label: 'Mission Overview', group: 'Mission' },
  { id: 'portfolio', label: 'Mission Portfolio', group: 'Mission' },
  { id: 'planner', label: 'Mission Planner', group: 'Mission' },
  { id: 'analysis', label: 'Mission Analysis', group: 'Mission' },
  { id: 'payload', label: 'Science & Payload', group: 'Mission' },
  { id: 'simulation', label: 'Simulation', group: 'Operate' },
  { id: 'subsystems', label: 'Subsystems', group: 'Operate' },
  { id: 'timeline', label: 'Operations Timeline', group: 'Operate' },
  { id: 'reports', label: 'Data & Reports', group: 'Operate' },
  { id: 'bench', label: 'Verification Bench', group: 'Verify' },
  { id: 'hardware', label: 'Hardware Lab', group: 'Verify' },
  { id: 'settings', label: 'Settings & About', group: 'Workspace' },
];

/** Returns null for an unknown hash so the caller can correct the address bar. */
export function parseRoute(hash: string): NavRoute | null {
  const id = hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (id === '') return 'overview';
  return ROUTES.find((r) => r.id === id)?.id ?? null;
}

export const routeHref = (route: NavRoute): string => `#/${route}`;

export function routeMeta(route: NavRoute): RouteMeta {
  return ROUTES.find((r) => r.id === route)!;
}
