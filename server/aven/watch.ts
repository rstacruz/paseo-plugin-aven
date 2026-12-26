import type { AvenSnapshot } from "../../shared/contract";

export const WATCH_INTERVAL_MS = 20_000;

export type SnapshotWatcherPush = (snapshot: AvenSnapshot) => Promise<void>;

export function snapshotFingerprint(snapshot: AvenSnapshot) {
  return JSON.stringify({
    closedDays: snapshot.closedDays,
    projects: snapshot.projects,
    tasks: snapshot.tasks,
  });
}

export class AvenSnapshotWatcher {
  private lastFingerprint: string | null = null;
  private started = false;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly load: () => Promise<AvenSnapshot>,
    private readonly push: SnapshotWatcherPush,
    private readonly intervalMs = WATCH_INTERVAL_MS,
  ) {}

  async poll() {
    if (this.stopped) return false;
    const snapshot = await this.load();
    if (this.stopped) return false;
    const fingerprint = snapshotFingerprint(snapshot);
    if (fingerprint === this.lastFingerprint) return false;
    await this.push(snapshot);
    this.lastFingerprint = fingerprint;
    return true;
  }

  start() {
    if (this.started || this.stopped) return;
    this.started = true;
    void this.tick();
  }

  stop() {
    this.stopped = true;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async tick() {
    if (this.stopped) return;
    try {
      await this.poll();
    } catch {}
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.tick();
    }, this.intervalMs);
    this.timer.unref?.();
  }
}
