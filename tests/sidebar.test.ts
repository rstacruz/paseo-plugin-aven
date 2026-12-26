import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  cachedSnapshot,
  rememberSnapshot,
  snapshotCacheKey,
  subscribeSnapshotCache,
} from "../client/snapshot-cache";
import { build } from "../shared/payload";
import { countTasks } from "../shared/views";
import { exportFileSchema } from "../server/aven/run";

const NOW = Math.floor(Date.parse("2026-12-20T12:00:00Z") / 1000);
const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const snapshot = build(fixture.tables, 7, new Date(NOW * 1000));

describe("sidebar snapshot cache", () => {
  it("keys snapshots by workspace and closed-days window", () => {
    assert.equal(
      snapshotCacheKey({ workspace: " work ", closedDays: 14 }),
      snapshotCacheKey({ workspace: "work", closedDays: 14 }),
    );
    assert.notEqual(
      snapshotCacheKey({ workspace: "work", closedDays: 7 }),
      snapshotCacheKey({ workspace: "home", closedDays: 7 }),
    );
    assert.notEqual(
      snapshotCacheKey({ closedDays: 7 }),
      snapshotCacheKey({ closedDays: 14 }),
    );
  });

  it("notifies listeners and ignores stale snapshots", () => {
    const key = "sidebar-test\u00007";
    const newer = { ...snapshot, generatedAt: "2026-12-20T12:00:00Z" };
    const older = { ...snapshot, generatedAt: "2026-12-20T11:00:00Z" };
    const latest = { ...snapshot, generatedAt: "2026-12-20T13:00:00Z" };
    let changes = 0;
    const unsubscribe = subscribeSnapshotCache(() => {
      changes++;
    });
    rememberSnapshot(key, newer);
    rememberSnapshot(key, newer);
    rememberSnapshot(key, older);
    assert.equal(cachedSnapshot(key), newer);
    assert.equal(changes, 1);
    rememberSnapshot(key, latest);
    assert.equal(cachedSnapshot(key), latest);
    assert.equal(changes, 2);
    unsubscribe();
  });

  it("computes the sidebar open-task count with hidden projects", () => {
    assert.equal(countTasks(snapshot.tasks, "open", { nowSeconds: NOW }), 14);
    assert.equal(
      countTasks(snapshot.tasks, "open", { nowSeconds: NOW, hiddenProjects: ["home"] }),
      6,
    );
  });
});
