import { DEFAULT_CLOSED_DAYS, type Payload } from "../../shared/types";
import { build } from "../../shared/payload";
import { DEFAULT_AVEN_TIMEOUT_MS, exportTables, type ExportTablesResult } from "./run";

/** How long a snapshot stays fresh before the next request re-runs `aven export`. */
export const SNAPSHOT_TTL_MS = 10_000;

export type SnapshotLoader = (workspace: string | undefined) => Promise<ExportTablesResult>;

export interface AvenSnapshotOptions {
  readonly ttlMs?: number;
  readonly closedDays?: number;
  readonly timeoutMs?: number;
  readonly now?: () => Date;
  readonly loadTables?: SnapshotLoader;
}

export interface SnapshotInput {
  readonly workspace?: string | null;
  readonly force?: boolean;
  readonly closedDays?: number | null;
}

/** Caches export -> payload per workspace with a short TTL and single-flight refresh. */
export class AvenSnapshotService {
  private readonly ttlMs: number;
  private readonly closedDays: number;
  private readonly now: () => Date;
  private readonly loadTables: SnapshotLoader;
  private readonly cache = new Map<string, { loadedAt: number; payload: Payload }>();
  private readonly inFlight = new Map<string, Promise<Payload>>();

  constructor(options: AvenSnapshotOptions = {}) {
    this.ttlMs = options.ttlMs ?? SNAPSHOT_TTL_MS;
    this.closedDays = options.closedDays ?? DEFAULT_CLOSED_DAYS;
    this.now = options.now ?? (() => new Date());
    const timeoutMs = options.timeoutMs ?? DEFAULT_AVEN_TIMEOUT_MS;
    this.loadTables = options.loadTables ?? ((workspace) => exportTables({ workspace, timeoutMs }));
  }

  async snapshot(input: SnapshotInput = {}) {
    const workspace = input.workspace?.trim() || undefined;
    const closedDays = input.closedDays ?? this.closedDays;
    const key = `${workspace ?? ""}\u0000${closedDays}`;
    const checkedAt = this.now().getTime();
    if (!input.force) {
      const cached = this.cache.get(key);
      if (cached !== undefined && checkedAt - cached.loadedAt < this.ttlMs) return cached.payload;
    }

    const pending = this.inFlight.get(key);
    if (pending !== undefined) return pending;

    const load = this.loadSnapshot(key, workspace, closedDays);
    this.inFlight.set(key, load);
    try {
      return await load;
    } finally {
      if (this.inFlight.get(key) === load) this.inFlight.delete(key);
    }
  }

  private async loadSnapshot(
    key: string,
    workspace: string | undefined,
    closedDays: number,
  ) {
    const result = await this.loadTables(workspace);
    if (!result.ok) throw result.error;
    const loadedAt = this.now().getTime();
    const payload = build(result.tables, closedDays, new Date(loadedAt));
    this.cache.set(key, { loadedAt, payload });
    return payload;
  }

  clear() {
    this.cache.clear();
  }
}
