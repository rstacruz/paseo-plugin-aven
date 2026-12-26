import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  avenSnapshot,
  avenSnapshotInputSchema,
  avenSnapshotSchema,
  type AvenSnapshot,
  type AvenSnapshotInput,
} from "../shared/contract";
import { build } from "../shared/payload";
import type { ExportTables } from "../shared/types";
import { AvenError, exportFileSchema, type ExportTablesResult } from "../server/aven/run";
import { AvenSnapshotService } from "../server/aven/snapshot";
import { contributeServer } from "../server/register";

const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const tables = fixture.tables;
const BASE_TIME = Date.parse("2026-12-20T12:00:00Z");

describe("snapshot cache", () => {
  it("caches per workspace for 10s, supports force and workspace passthrough", async () => {
    let clock = BASE_TIME;
    const calls: (string | undefined)[] = [];
    const service = new AvenSnapshotService({
      ttlMs: 10_000,
      closedDays: 7,
      now: () => new Date(clock),
      loadTables: async (workspace) => {
        calls.push(workspace);
        return { ok: true, tables };
      },
    });

    const first = await service.snapshot();
    assert.equal(calls.length, 1);
    assert.equal(first.generatedAt, "2026-12-20T12:00:00Z");
    assert.equal(first.closedDays, 7);
    assert.equal(first.projects.length, 2);
    assert.equal(first.tasks.length, 17);

    clock += 9_999;
    const cached = await service.snapshot();
    assert.equal(cached, first);
    assert.equal(calls.length, 1);

    clock = BASE_TIME + 10_000;
    const expired = await service.snapshot();
    assert.equal(calls.length, 2);
    assert.equal(expired.generatedAt, "2026-12-20T12:00:10Z");

    clock += 1_000;
    const forced = await service.snapshot({ force: true });
    assert.equal(calls.length, 3);
    assert.equal(forced.generatedAt, "2026-12-20T12:00:11Z");
    await service.snapshot();
    assert.equal(calls.length, 3, "forced result refreshes the cache");

    const work = await service.snapshot({ workspace: " work " });
    assert.equal(calls.length, 4);
    assert.equal(calls[3], "work");
    await service.snapshot({ workspace: "work" });
    await service.snapshot();
    assert.equal(calls.length, 4, "workspace cache keys are separate from the default");
    assert.equal(work.tasks.length, 17);

    await service.snapshot({ workspace: "home" });
    assert.equal(calls.length, 5);
    assert.equal(calls[4], "home");
  });

  it("respects a configured closed-days window", async () => {
    const service = new AvenSnapshotService({
      closedDays: 2,
      now: () => new Date(BASE_TIME),
      loadTables: async () => ({ ok: true, tables }),
    });
    const snapshot = await service.snapshot();
    assert.equal(snapshot.closedDays, 2);
    assert.equal(snapshot.tasks.length, 16);
    assert.equal(
      snapshot.tasks.some((task) => task.id === "M9R1B6K3W7F2P8D5"),
      false,
    );
  });

  it("single-flights concurrent loads for the same workspace", async () => {
    const gate = Promise.withResolvers<ExportTablesResult>();
    let calls = 0;
    const service = new AvenSnapshotService({
      now: () => new Date(BASE_TIME),
      loadTables: () => {
        calls++;
        return gate.promise;
      },
    });

    const first = service.snapshot();
    const second = service.snapshot();
    assert.equal(calls, 1);
    gate.resolve({ ok: true, tables });
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a, b);
    assert.equal(calls, 1);
  });

  it("does not single-flight across different workspaces", async () => {
    const releases: (() => void)[] = [];
    let calls = 0;
    const service = new AvenSnapshotService({
      now: () => new Date(BASE_TIME),
      loadTables: () => {
        calls++;
        const gate = Promise.withResolvers<ExportTablesResult>();
        releases.push(() => gate.resolve({ ok: true, tables }));
        return gate.promise;
      },
    });

    const first = service.snapshot({ workspace: "home" });
    const second = service.snapshot({ workspace: "work" });
    assert.equal(calls, 2);
    for (const release of releases) release();
    const [home, work] = await Promise.all([first, second]);
    assert.equal(home.tasks.length, 17);
    assert.equal(work.tasks.length, 17);
  });

  it("does not cache failures and surfaces typed errors", async () => {
    let calls = 0;
    const service = new AvenSnapshotService({
      now: () => new Date(BASE_TIME),
      loadTables: async () => {
        calls++;
        if (calls === 1) {
          return {
            ok: false,
            error: new AvenError({
              code: "exit",
              message: "aven export failed (exit 3): boom",
              stderr: "boom",
              exitCode: 3,
            }),
          };
        }
        return { ok: true, tables };
      },
    });

    await assert.rejects(
      service.snapshot(),
      (error: Error) => error instanceof AvenError && error.code === "exit" && error.stderr === "boom",
    );
    const recovered = await service.snapshot();
    assert.equal(calls, 2);
    assert.equal(recovered.tasks.length, 17);
  });
});

describe("snapshot RPC contract", () => {
  it("validates input and output and builds a schema-valid snapshot", () => {
    assert.equal(avenSnapshot.name, "aven.snapshot");
    assert.deepEqual(avenSnapshotInputSchema.parse({}), { force: false, closedDays: 7 });
    assert.deepEqual(avenSnapshotInputSchema.parse({ workspace: " work ", force: true }), {
      workspace: "work",
      force: true,
      closedDays: 7,
    });
    assert.throws(() => avenSnapshotInputSchema.parse({ workspace: "   " }));

    const payload = build(tables, 7, new Date(BASE_TIME));
    const parsed = avenSnapshotSchema.parse(payload);
    assert.equal(parsed.generatedAt, "2026-12-20T12:00:00Z");
    assert.equal(parsed.tasks.length, 17);
  });

  it("registers the aven.snapshot handler in the plugin server entry", () => {
    const settings: string[] = [];
    const handlers = new Map<string, (input: AvenSnapshotInput) => Promise<AvenSnapshot>>();
    const fakeServer = {
      registerSettings: (definition: { id: string }) => {
        settings.push(definition.id);
        return {
          read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
          subscribe: () => () => undefined,
        };
      },
      handle: (
        contract: { name: string },
        handler: (input: AvenSnapshotInput) => Promise<AvenSnapshot>,
      ) => {
        handlers.set(contract.name, handler);
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    try {
      assert.deepEqual(settings, ["display", "prompts", "launch"]);
      assert.equal(handlers.has("aven.snapshot"), true);
      assert.equal(handlers.has("aven.workspaces"), true);
      assert.equal(handlers.has("aven.watch"), true);
    } finally {
      cleanup();
    }
  });
});

describe("fixture tables", () => {
  it("stays parseable as export tables", () => {
    const typed: ExportTables = tables;
    assert.equal(typed.projects.length, 3);
    assert.equal(typed.tasks.length, 19);
  });
});
