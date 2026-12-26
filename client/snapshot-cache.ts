import type { AvenSnapshot } from "../shared/contract";
import { DEFAULT_CLOSED_DAYS } from "../shared/types";

export interface SnapshotCacheInput {
  readonly workspace?: string | null;
  readonly closedDays?: number | null;
}

export function snapshotCacheKey(input: SnapshotCacheInput) {
  const workspace = input.workspace?.trim() ?? "";
  const closedDays = input.closedDays ?? DEFAULT_CLOSED_DAYS;
  return `${workspace}\u0000${closedDays}`;
}

const snapshots = new Map<string, AvenSnapshot>();
const listeners = new Set<() => void>();

export function cachedSnapshot(key: string) {
  return snapshots.get(key) ?? null;
}

export function rememberSnapshot(key: string, snapshot: AvenSnapshot) {
  const previous = snapshots.get(key);
  if (previous === snapshot) return;
  if (previous !== undefined && previous.generatedAt > snapshot.generatedAt) return;
  snapshots.set(key, snapshot);
  for (const listener of listeners) listener();
}

export function subscribeSnapshotCache(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
