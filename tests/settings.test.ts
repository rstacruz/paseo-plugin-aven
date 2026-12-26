import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  avenSnapshotInputSchema,
  avenWatch,
  avenWatchInputSchema,
  avenWorkspaces,
  avenWorkspacesInputSchema,
  avenWorkspacesSchema,
  type AvenSnapshot,
} from "../shared/contract";
import {
  mergeLaunchSettings,
  previewTaskPrompt,
  renderTaskPrompt,
  resolveLaunchDefaults,
  resolveLaunchProject,
  SAMPLE_TASK_PROMPT_VALUES,
} from "../shared/launch";
import { build } from "../shared/payload";
import {
  CLOSED_DAYS_MAX,
  DEFAULT_AVEN_DISPLAY_SETTINGS,
  DEFAULT_AVEN_LAUNCH_SETTINGS,
  DEFAULT_AVEN_PROMPTS_SETTINGS,
  DEFAULT_TASK_PROMPT,
  MAX_TASK_PROMPT_CHARS,
  TASK_PROMPT_PLACEHOLDERS,
  displaySettingsSchema,
  launchSettingsSchema,
  normalizePromptsSettings,
  normalizeTaskPrompt,
  parseClosedDaysInput,
  promptsSettingsSchema,
} from "../shared/settings";
import { DEFAULT_CLOSED_DAYS } from "../shared/types";
import { exportFileSchema } from "../server/aven/run";
import { AvenSnapshotService } from "../server/aven/snapshot";
import { AvenSnapshotWatcher, snapshotFingerprint } from "../server/aven/watch";
import { listAvenWorkspaces, parseWorkspaceLines } from "../server/aven/workspaces";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const tables = fixture.tables;
const BASE_TIME = Date.parse("2026-12-20T12:00:00Z");

describe("closed-days setting and snapshot window", () => {
  it("defaults closedDays to the snapshot builder default", () => {
    assert.equal(DEFAULT_CLOSED_DAYS, 7);
    assert.equal(DEFAULT_AVEN_DISPLAY_SETTINGS.closedDays, DEFAULT_CLOSED_DAYS);
    assert.equal(displaySettingsSchema.parse({}).closedDays, DEFAULT_CLOSED_DAYS);
    assert.equal(displaySettingsSchema.parse({ closedDays: 30 }).closedDays, 30);
    assert.throws(() => displaySettingsSchema.parse({ closedDays: -1 }));
    assert.throws(() => displaySettingsSchema.parse({ closedDays: 1.5 }));
    assert.throws(() => displaySettingsSchema.parse({ closedDays: CLOSED_DAYS_MAX + 1 }));
  });

  it("validates the closed-days draft input", () => {
    assert.deepEqual(parseClosedDaysInput(" 14 "), { ok: true, value: 14 });
    assert.deepEqual(parseClosedDaysInput("0"), { ok: true, value: 0 });
    assert.deepEqual(parseClosedDaysInput(String(CLOSED_DAYS_MAX)), {
      ok: true,
      value: CLOSED_DAYS_MAX,
    });
    for (const raw of ["", "   ", "1.5", "-2", "abc", String(CLOSED_DAYS_MAX + 1)]) {
      const parsed = parseClosedDaysInput(raw);
      assert.equal(parsed.ok, false, `expected ${JSON.stringify(raw)} to fail`);
      if (!parsed.ok) assert.ok(parsed.error.length > 0);
    }
  });

  it("accepts a closedDays override in snapshot RPC input", () => {
    assert.equal(avenSnapshotInputSchema.parse({}).closedDays, DEFAULT_CLOSED_DAYS);
    assert.equal(avenSnapshotInputSchema.parse({ closedDays: 30 }).closedDays, 30);
    assert.throws(() => avenSnapshotInputSchema.parse({ closedDays: -1 }));
    assert.throws(() => avenSnapshotInputSchema.parse({ closedDays: 1.5 }));
  });

  it("applies per-request closedDays and isolates cache entries", async () => {
    const calls: (string | undefined)[] = [];
    const service = new AvenSnapshotService({
      ttlMs: 10_000,
      now: () => new Date(BASE_TIME),
      loadTables: async (workspace) => {
        calls.push(workspace);
        return { ok: true, tables };
      },
    });

    const seven = await service.snapshot({ closedDays: 7 });
    assert.equal(seven.closedDays, 7);
    assert.equal(seven.tasks.length, 17);
    assert.equal(calls.length, 1);

    const two = await service.snapshot({ closedDays: 2 });
    assert.equal(two.closedDays, 2);
    assert.equal(two.tasks.length, 16);
    assert.equal(calls.length, 2);

    assert.equal(await service.snapshot({ closedDays: 2 }), two);
    assert.equal(calls.length, 2);

    assert.equal(await service.snapshot({ closedDays: 7 }), seven);
    assert.equal(calls.length, 2);

    const fallback = await service.snapshot();
    assert.equal(fallback.closedDays, 7);
    assert.equal(calls.length, 2);
  });
});

describe("default Paseo project and launch helpers", () => {
  it("defaults the default project to unset and validates the id", () => {
    assert.equal(DEFAULT_AVEN_LAUNCH_SETTINGS.defaultProjectId, null);
    assert.equal(
      launchSettingsSchema.parse({ defaultProjectId: " p-home " }).defaultProjectId,
      "p-home",
    );
    assert.throws(() => launchSettingsSchema.parse({ defaultProjectId: "   " }));
  });

  it("merges launch settings without dropping the default project", () => {
    const current = {
      ...DEFAULT_AVEN_LAUNCH_SETTINGS,
      provider: "claude",
      model: "sonnet",
      defaultProjectId: "p-home",
    };
    const saved = mergeLaunchSettings(current, {
      provider: "codex",
      model: "gpt-5",
      modeId: "auto",
      thinkingOptionId: "high",
      isolation: "worktree",
    });
    assert.deepEqual(saved, {
      provider: "codex",
      model: "gpt-5",
      modeId: "auto",
      thinkingOptionId: "high",
      isolation: "worktree",
      defaultProjectId: "p-home",
    });
    assert.equal(current.provider, "claude");
    assert.equal(
      mergeLaunchSettings(null, {
        provider: "codex",
        model: "gpt-5",
        modeId: null,
        thinkingOptionId: null,
        isolation: "current_checkout",
      }).defaultProjectId,
      null,
    );
  });

  it("keeps the default project in resolved launch defaults", () => {
    assert.equal(
      resolveLaunchDefaults(
        { ...DEFAULT_AVEN_LAUNCH_SETTINGS, defaultProjectId: "p-home" },
        { supportsWorktree: false },
      ).defaultProjectId,
      "p-home",
    );
  });

  it("uses the default project only when no Aven path matched", () => {
    const projects = [{ id: "p-rlab" }, { id: "p-home" }, { id: "p-cc" }];
    assert.equal(
      resolveLaunchProject(projects, {
        matchCount: 1,
        pickedId: null,
        defaultProjectId: "p-home",
      })?.id,
      "p-rlab",
    );
    assert.equal(
      resolveLaunchProject(projects, {
        matchCount: 0,
        pickedId: null,
        defaultProjectId: "p-home",
      })?.id,
      "p-home",
    );
    assert.equal(
      resolveLaunchProject(projects, {
        matchCount: 0,
        pickedId: null,
        defaultProjectId: "p-missing",
      })?.id,
      "p-rlab",
    );
    assert.equal(
      resolveLaunchProject(projects, {
        matchCount: 0,
        pickedId: "p-cc",
        defaultProjectId: "p-home",
      })?.id,
      "p-cc",
    );
    assert.equal(
      resolveLaunchProject([], { matchCount: 0, pickedId: null, defaultProjectId: "p-home" }),
      null,
    );
  });
});

describe("prompt template editor helpers", () => {
  it("publishes the placeholder legend", () => {
    assert.deepEqual(
      TASK_PROMPT_PLACEHOLDERS.map((placeholder) => placeholder.token),
      ["{ref}", "{title}", "{project}"],
    );
  });

  it("normalizes blank templates back to the default", () => {
    assert.equal(DEFAULT_AVEN_PROMPTS_SETTINGS.taskPrompt, DEFAULT_TASK_PROMPT);
    assert.equal(normalizeTaskPrompt("  \n\t "), DEFAULT_TASK_PROMPT);
    assert.equal(normalizeTaskPrompt("Custom {ref}"), "Custom {ref}");
    assert.deepEqual(normalizePromptsSettings({ taskPrompt: "" }), {
      taskPrompt: DEFAULT_TASK_PROMPT,
    });
    assert.deepEqual(normalizePromptsSettings({ taskPrompt: "Keep {title}" }), {
      taskPrompt: "Keep {title}",
    });
  });

  it("validates prompt template length and rejects blank stored templates", () => {
    assert.equal(
      promptsSettingsSchema.safeParse({ taskPrompt: "x".repeat(MAX_TASK_PROMPT_CHARS) }).success,
      true,
    );
    assert.equal(
      promptsSettingsSchema.safeParse({ taskPrompt: "x".repeat(MAX_TASK_PROMPT_CHARS + 1) }).success,
      false,
    );
    assert.equal(promptsSettingsSchema.safeParse({ taskPrompt: "   " }).success, false);
    assert.equal(promptsSettingsSchema.safeParse({ taskPrompt: "" }).success, false);
    assert.equal(
      promptsSettingsSchema.safeParse(normalizePromptsSettings({ taskPrompt: "" })).success,
      true,
    );
    assert.equal(promptsSettingsSchema.parse({}).taskPrompt, DEFAULT_TASK_PROMPT);
  });

  it("renders a live preview with sample values and keeps unknown placeholders literal", () => {
    assert.equal(
      previewTaskPrompt(""),
      renderTaskPrompt(DEFAULT_TASK_PROMPT, SAMPLE_TASK_PROMPT_VALUES),
    );
    assert.match(previewTaskPrompt("   "), /Work on HOM-A3F9 Plan layout\./);
    assert.equal(
      previewTaskPrompt("Task {ref}: {title} in {project}; keep {unknown}"),
      "Task HOM-A3F9: Plan layout in Home; keep {unknown}",
    );
  });
});

describe("workspace list RPC", () => {
  it("parses workspace list lines and deduplicates keys", () => {
    assert.deepEqual(
      parseWorkspaceLines(
        'default name="default"\nwork name="Work"\nwork name="Duplicate"\nnoise\nother name=""\n',
      ),
      [
        { key: "default", name: "default" },
        { key: "work", name: "Work" },
        { key: "other", name: "other" },
      ],
    );
  });

  it("defines the aven.workspaces contract", () => {
    assert.equal(avenWorkspaces.name, "aven.workspaces");
    assert.deepEqual(avenWorkspacesInputSchema.parse({}), {});
    assert.deepEqual(
      avenWorkspacesSchema.parse({
        workspaces: [{ key: "work", name: "Work" }],
      }).workspaces,
      [{ key: "work", name: "Work" }],
    );
  });

  it("lists workspaces through the aven CLI and surfaces failures", async () => {
    const result = await listAvenWorkspaces({
      env: {
        ...process.env,
        AVEN_BIN: fakeBin,
        FAKE_AVEN_WORKSPACES: JSON.stringify([
          'default name="default"',
          'work name="Work"',
        ]),
      },
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.workspaces, [
        { key: "default", name: "default" },
        { key: "work", name: "Work" },
      ]);
    }

    const failed = await listAvenWorkspaces({
      env: {
        ...process.env,
        AVEN_BIN: fakeBin,
        FAKE_AVEN_WORKSPACES_MODE: "fail",
      },
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.match(failed.error.message, /workspace-list-failed/);
    }

    const drifted = await listAvenWorkspaces({
      env: {
        ...process.env,
        AVEN_BIN: fakeBin,
        FAKE_AVEN_WORKSPACES: JSON.stringify(["unexpected format"]),
      },
    });
    assert.equal(drifted.ok, false);
    if (!drifted.ok) {
      assert.equal(drifted.error.code, "invalid-output");
    }
  });
});

describe("aven.watch subscription", () => {
  it("defines the watch contract with closedDays defaults", () => {
    assert.equal(avenWatch.name, "aven.watch");
    assert.deepEqual(avenWatchInputSchema.parse({}), {
      closedDays: DEFAULT_CLOSED_DAYS,
    });
    assert.equal(avenWatchInputSchema.parse({ workspace: " work " }).workspace, "work");
    assert.equal(
      avenWatch.event.parse(build(tables, 7, new Date(BASE_TIME))).tasks.length,
      17,
    );
  });

  it("fingerprints task data while ignoring generatedAt", () => {
    const snapshot = build(tables, 7, new Date(BASE_TIME));
    const reexported = { ...snapshot, generatedAt: "2026-12-20T12:05:00Z" };
    assert.equal(snapshotFingerprint(snapshot), snapshotFingerprint(reexported));
    assert.notEqual(
      snapshotFingerprint(snapshot),
      snapshotFingerprint({ ...snapshot, tasks: snapshot.tasks.slice(1) }),
    );
    assert.notEqual(
      snapshotFingerprint(snapshot),
      snapshotFingerprint({ ...snapshot, closedDays: 2 }),
    );
  });

  it("emits on the first poll and only when the snapshot data changes", async () => {
    const initial = build(tables, 7, new Date(BASE_TIME));
    let current: AvenSnapshot = initial;
    let loads = 0;
    const pushed: AvenSnapshot[] = [];
    const watcher = new AvenSnapshotWatcher(
      async () => {
        loads++;
        return current;
      },
      async (snapshot) => {
        pushed.push(snapshot);
      },
      60_000,
    );

    assert.equal(await watcher.poll(), true);
    assert.equal(await watcher.poll(), false);
    assert.equal(pushed.length, 1);

    current = { ...initial, generatedAt: "2026-12-20T12:10:00Z" };
    assert.equal(await watcher.poll(), false);

    current = { ...initial, tasks: initial.tasks.slice(1) };
    assert.equal(await watcher.poll(), true);
    assert.equal(pushed.length, 2);
    assert.equal(loads, 4);
    assert.equal(pushed[1], current);

    watcher.stop();
    assert.equal(await watcher.poll(), false);
    assert.equal(pushed.length, 2);
  });

  it("retries a failed push on the next poll", async () => {
    const snapshot = build(tables, 7, new Date(BASE_TIME));
    let attempts = 0;
    let failing = true;
    const watcher = new AvenSnapshotWatcher(
      async () => snapshot,
      async () => {
        attempts++;
        if (failing) throw new Error("push failed");
      },
      60_000,
    );

    await assert.rejects(watcher.poll(), /push failed/);
    failing = false;
    assert.equal(await watcher.poll(), true);
    assert.equal(await watcher.poll(), false);
    assert.equal(attempts, 2);
  });

  it("polls immediately on start and stops on cleanup", async () => {
    const snapshot = build(tables, 7, new Date(BASE_TIME));
    const pushed: AvenSnapshot[] = [];
    const gate = Promise.withResolvers<void>();
    const watcher = new AvenSnapshotWatcher(
      async () => snapshot,
      async (next) => {
        pushed.push(next);
        gate.resolve();
      },
      60_000,
    );

    watcher.start();
    await gate.promise;
    watcher.stop();
    assert.equal(await watcher.poll(), false);
    assert.equal(pushed.length, 1);
  });
});
