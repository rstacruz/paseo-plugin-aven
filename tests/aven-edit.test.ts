import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import {
  avenEdit,
  avenEditInputSchema,
  avenEditOutputSchema,
  avenIssueSchema,
  type AvenEditInput,
} from "../shared/contract";
import { mapIssueDetail, showResultSchema } from "../server/aven/detail";
import { editIssue } from "../server/aven/edit";
import { AvenError } from "../server/aven/run";
import { contributeServer } from "../server/register";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const showFixture = fileURLToPath(new URL("./fixtures/show.json", import.meta.url));
const rawShow = showResultSchema.parse(JSON.parse(readFileSync(showFixture, "utf8")));

let scratchRoot = "";
let counter = 0;

before(async () => {
  scratchRoot = await mkdtemp(join(tmpdir(), "paseo-aven-edit-"));
});

after(async () => {
  await rm(scratchRoot, { recursive: true, force: true });
});

function envForEdit(
  options: { mode?: string; showMode?: string; showStatus?: string; showPriority?: string } = {},
) {
  const argsPath = join(scratchRoot, `show-args-${counter++}.json`);
  const editArgsPath = join(scratchRoot, `edit-args-${counter++}.json`);
  return {
    argsPath,
    editArgsPath,
    env: {
      ...process.env,
      AVEN_BIN: fakeBin,
      FAKE_AVEN_EDIT_MODE: options.mode ?? "success",
      FAKE_AVEN_SHOW_MODE: options.showMode ?? "success",
      ...(options.showStatus !== undefined && { FAKE_AVEN_SHOW_STATUS: options.showStatus }),
      ...(options.showPriority !== undefined && {
        FAKE_AVEN_SHOW_PRIORITY: options.showPriority,
      }),
      FAKE_AVEN_SHOW_FIXTURE: showFixture,
      FAKE_AVEN_ARGS_FILE: argsPath,
      FAKE_AVEN_EDIT_ARGS_FILE: editArgsPath,
    },
  };
}

describe("aven edit contract", () => {
  it("validates edit input, trims ref and workspace, and rejects empty patches", () => {
    assert.equal(avenEdit.name, "aven.edit");
    assert.deepEqual(avenEditInputSchema.parse({ ref: " HOM-A3F9 ", patch: { status: "active" } }), {
      ref: "HOM-A3F9",
      patch: { status: "active" },
    });
    assert.deepEqual(
      avenEditInputSchema.parse({
        ref: "HOM-A3F9",
        workspace: " work ",
        patch: { status: "done" },
      }),
      { ref: "HOM-A3F9", workspace: "work", patch: { status: "done" } },
    );
    assert.deepEqual(
      avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: { priority: "urgent" } }),
      { ref: "HOM-A3F9", patch: { priority: "urgent" } },
    );
    assert.deepEqual(
      avenEditInputSchema.parse({
        ref: "HOM-A3F9",
        patch: { labelsAdd: [" Security ", "ready-for-agent"], labelsRemove: ["old"] },
      }),
      {
        ref: "HOM-A3F9",
        patch: { labelsAdd: ["Security", "ready-for-agent"], labelsRemove: ["old"] },
      },
    );
    assert.throws(() => avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: {} }));
    assert.throws(() =>
      avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: { labelsAdd: ["  "] } }),
    );
    assert.throws(() =>
      avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: { labelsRemove: [""] } }),
    );
    assert.throws(() => avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: { status: "bogus" } }));
    assert.throws(() =>
      avenEditInputSchema.parse({ ref: "HOM-A3F9", patch: { priority: "bogus" } }),
    );
    assert.throws(() => avenEditInputSchema.parse({ ref: "   ", patch: { status: "active" } }));
    assert.throws(() =>
      avenEditInputSchema.parse({ ref: "HOM-A3F9", workspace: " ", patch: { status: "active" } }),
    );
  });

  it("validates the output shape with the refreshed issue and applied patch", () => {
    const issue = avenIssueSchema.parse(mapIssueDetail(rawShow));
    const parsed = avenEditOutputSchema.parse({ issue, applied: { status: "active" } });
    assert.equal(parsed.issue?.ref, "HOM-A3F9");
    assert.deepEqual(parsed.applied, { status: "active" });
    assert.deepEqual(
      avenEditOutputSchema.parse({ issue, applied: { priority: "high" } }).applied,
      { priority: "high" },
    );
    assert.deepEqual(
      avenEditOutputSchema.parse({
        issue,
        applied: { labelsAdd: ["security"], labelsRemove: ["old"] },
      }).applied,
      { labelsAdd: ["security"], labelsRemove: ["old"] },
    );
    assert.equal(
      avenEditOutputSchema.parse({ issue: null, applied: { status: "done" } }).issue,
      null,
    );
    assert.throws(() => avenEditOutputSchema.parse({ issue, applied: {} }));
  });
});

describe("aven edit runner", () => {
  it("runs aven edit with --status and --workspace, then returns the refreshed issue", async () => {
    const setup = envForEdit({ showStatus: "active" });
    const result = await editIssue(
      " HOM-A3F9 ",
      { status: "active" },
      { env: setup.env, workspace: "work; touch /tmp/nope" },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.issue?.status, "active");
    assert.deepEqual(result.applied, { status: "active" });

    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, [
      "edit",
      "HOM-A3F9",
      "--status",
      "active",
      "--workspace",
      "work; touch /tmp/nope",
    ]);
    const showArgs = JSON.parse(await readFile(setup.argsPath, "utf8")) as string[];
    assert.deepEqual(showArgs, [
      "show",
      "HOM-A3F9",
      "--full",
      "--json",
      "--workspace",
      "work; touch /tmp/nope",
    ]);
  });

  it("runs aven edit with --priority and returns the refreshed issue", async () => {
    const setup = envForEdit({ showPriority: "urgent" });
    const result = await editIssue(
      "HOM-A3F9",
      { priority: "urgent" },
      { env: setup.env, workspace: "work" },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.issue?.priority, "urgent");
    assert.deepEqual(result.applied, { priority: "urgent" });

    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, [
      "edit",
      "HOM-A3F9",
      "--priority",
      "urgent",
      "--workspace",
      "work",
    ]);
    const showArgs = JSON.parse(await readFile(setup.argsPath, "utf8")) as string[];
    assert.deepEqual(showArgs, [
      "show",
      "HOM-A3F9",
      "--full",
      "--json",
      "--workspace",
      "work",
    ]);
  });

  it("runs aven edit with --status and --priority together", async () => {
    const setup = envForEdit({ showStatus: "active", showPriority: "medium" });
    const result = await editIssue(
      "HOM-A3F9",
      { status: "active", priority: "medium" },
      { env: setup.env },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.issue?.status, "active");
    assert.equal(result.issue?.priority, "medium");
    assert.deepEqual(result.applied, { status: "active", priority: "medium" });
    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, [
      "edit",
      "HOM-A3F9",
      "--status",
      "active",
      "--priority",
      "medium",
    ]);
  });

  it("runs aven edit with repeated --label and --remove-label flags", async () => {
    const setup = envForEdit({ showStatus: "active" });
    const result = await editIssue(
      "HOM-A3F9",
      { labelsAdd: ["ready-for-agent", "backend"], labelsRemove: ["old-label"] },
      { env: setup.env, workspace: "work" },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.applied, {
      labelsAdd: ["ready-for-agent", "backend"],
      labelsRemove: ["old-label"],
    });
    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, [
      "edit",
      "HOM-A3F9",
      "--label",
      "ready-for-agent",
      "--label",
      "backend",
      "--remove-label",
      "old-label",
      "--workspace",
      "work",
    ]);
  });

  it("batches status, priority and label flags in one aven edit", async () => {
    const setup = envForEdit({ showStatus: "active", showPriority: "high" });
    const result = await editIssue(
      "HOM-A3F9",
      {
        status: "active",
        priority: "high",
        labelsAdd: ["security"],
        labelsRemove: ["old"],
      },
      { env: setup.env },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.applied, {
      status: "active",
      priority: "high",
      labelsAdd: ["security"],
      labelsRemove: ["old"],
    });
    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, [
      "edit",
      "HOM-A3F9",
      "--status",
      "active",
      "--priority",
      "high",
      "--label",
      "security",
      "--remove-label",
      "old",
    ]);
  });

  it("omits --workspace when none is given", async () => {
    const setup = envForEdit({ showStatus: "done" });
    const result = await editIssue("HOM-A3F9", { status: "done" }, { env: setup.env });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.issue?.status, "done");
    const editArgs = JSON.parse(await readFile(setup.editArgsPath, "utf8")) as string[];
    assert.deepEqual(editArgs, ["edit", "HOM-A3F9", "--status", "done"]);
    const showArgs = JSON.parse(await readFile(setup.argsPath, "utf8")) as string[];
    assert.deepEqual(showArgs, ["show", "HOM-A3F9", "--full", "--json"]);
  });

  it("rejects an empty patch and an empty ref without running aven", async () => {
    const emptyPatch = envForEdit();
    const patchResult = await editIssue("HOM-A3F9", {}, { env: emptyPatch.env });
    assert.equal(patchResult.ok, false);
    if (!patchResult.ok) {
      assert.equal(patchResult.error.code, "invalid-input");
      assert.match(patchResult.error.message, /No editable fields/);
    }
    await assert.rejects(readFile(emptyPatch.editArgsPath, "utf8"));

    const emptyLabels = envForEdit();
    const labelsResult = await editIssue("HOM-A3F9", { labelsAdd: [] }, { env: emptyLabels.env });
    assert.equal(labelsResult.ok, false);
    if (!labelsResult.ok) assert.equal(labelsResult.error.code, "invalid-input");
    await assert.rejects(readFile(emptyLabels.editArgsPath, "utf8"));

    const emptyRef = envForEdit();
    const refResult = await editIssue("   ", { status: "active" }, { env: emptyRef.env });
    assert.equal(refResult.ok, false);
    if (!refResult.ok) {
      assert.equal(refResult.error.code, "invalid-ref");
      assert.match(refResult.error.message, /required/);
    }
    await assert.rejects(readFile(emptyRef.editArgsPath, "utf8"));
  });

  it("maps CLI validation, missing, conflict and busy errors to typed AvenErrors", async () => {
    const cases: Array<{
      mode: string;
      code: string;
      message: RegExp;
      stderr: RegExp;
    }> = [
      { mode: "invalid-status", code: "invalid-input", message: /rejected/, stderr: /invalid-status/ },
      { mode: "invalid-priority", code: "invalid-input", message: /rejected/, stderr: /invalid-priority/ },
      { mode: "invalid-label", code: "invalid-input", message: /rejected/, stderr: /invalid-label/ },
      { mode: "not-found", code: "not-found", message: /not found/, stderr: /unknown-ref/ },
      { mode: "task-not-found", code: "not-found", message: /not found/, stderr: /task-not-found/ },
      { mode: "conflict", code: "conflict", message: /conflicts/, stderr: /conflicted-field/ },
      { mode: "busy", code: "busy", message: /busy/, stderr: /workspace-busy/ },
    ];
    for (const item of cases) {
      const setup = envForEdit({ mode: item.mode });
      const result = await editIssue("HOM-A3F9", { status: "active" }, { env: setup.env });
      assert.equal(result.ok, false, item.mode);
      if (result.ok) continue;
      assert.ok(result.error instanceof AvenError, item.mode);
      assert.equal(result.error.code, item.code, item.mode);
      assert.match(result.error.message, item.message, item.mode);
      assert.match(result.error.stderr ?? "", item.stderr, item.mode);
      assert.equal(result.error.exitCode, 1, item.mode);
    }
  });

  it("preserves CLI failures, maps timeouts, and keeps the edit when refresh fails", async () => {
    const failed = await editIssue(
      "HOM-A3F9",
      { status: "active" },
      { env: envForEdit({ mode: "fail" }).env },
    );
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.equal(failed.error.exitCode, 3);
      assert.equal(failed.error.stderr, "error edit-failed: cannot update task");
    }

    const started = Date.now();
    const timedOut = await editIssue(
      "HOM-A3F9",
      { status: "active" },
      { env: envForEdit({ mode: "timeout" }).env, timeoutMs: 150 },
    );
    assert.equal(timedOut.ok, false);
    if (!timedOut.ok) {
      assert.equal(timedOut.error.code, "timeout");
      assert.match(timedOut.error.message, /timed out after 150ms/);
    }
    assert.ok(Date.now() - started < 5000, "timed out promptly");

    const unrefreshed = await editIssue(
      "HOM-A3F9",
      { status: "active" },
      { env: envForEdit({ showMode: "fail" }).env },
    );
    assert.equal(unrefreshed.ok, true);
    if (!unrefreshed.ok) return;
    assert.equal(unrefreshed.issue, null);
    assert.deepEqual(unrefreshed.applied, { status: "active" });
  });

  it("registers and serves the aven.edit handler", async () => {
    const handlers = new Map<string, (input: AvenEditInput) => Promise<unknown>>();
    const fakeServer = {
      registerSettings: () => ({
        read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
        subscribe: () => () => undefined,
      }),
      handle: (contract: { name: string }, handler: (input: AvenEditInput) => Promise<unknown>) => {
        handlers.set(contract.name, handler);
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    const keys = [
      "AVEN_BIN",
      "FAKE_AVEN_EDIT_MODE",
      "FAKE_AVEN_EDIT_ARGS_FILE",
      "FAKE_AVEN_SHOW_MODE",
      "FAKE_AVEN_SHOW_STATUS",
      "FAKE_AVEN_SHOW_PRIORITY",
      "FAKE_AVEN_SHOW_FIXTURE",
      "FAKE_AVEN_ARGS_FILE",
    ] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    const setup = envForEdit({ showStatus: "active", showPriority: "urgent" });
    try {
      Object.assign(process.env, {
        AVEN_BIN: setup.env.AVEN_BIN,
        FAKE_AVEN_EDIT_MODE: setup.env.FAKE_AVEN_EDIT_MODE,
        FAKE_AVEN_EDIT_ARGS_FILE: setup.env.FAKE_AVEN_EDIT_ARGS_FILE,
        FAKE_AVEN_SHOW_MODE: setup.env.FAKE_AVEN_SHOW_MODE,
        FAKE_AVEN_SHOW_STATUS: setup.env.FAKE_AVEN_SHOW_STATUS,
        FAKE_AVEN_SHOW_PRIORITY: setup.env.FAKE_AVEN_SHOW_PRIORITY,
        FAKE_AVEN_SHOW_FIXTURE: setup.env.FAKE_AVEN_SHOW_FIXTURE,
        FAKE_AVEN_ARGS_FILE: setup.env.FAKE_AVEN_ARGS_FILE,
      });
      assert.equal(handlers.has("aven.edit"), true);
      const handler = handlers.get("aven.edit");
      assert.ok(handler);
      const result = (await handler({
        ref: "HOM-A3F9",
        patch: { status: "active" },
      })) as { issue: { status: string } | null; applied: { status: string } };
      assert.equal(result.issue?.status, "active");
      assert.equal(result.applied.status, "active");
      const priorityResult = (await handler({
        ref: "HOM-A3F9",
        patch: { priority: "urgent" },
      })) as { issue: { priority: string } | null; applied: { priority?: string } };
      assert.equal(priorityResult.issue?.priority, "urgent");
      assert.equal(priorityResult.applied.priority, "urgent");
      const labelsResult = (await handler({
        ref: "HOM-A3F9",
        patch: { labelsAdd: ["security"] },
      })) as { applied: { labelsAdd?: string[] } };
      assert.deepEqual(labelsResult.applied, { labelsAdd: ["security"] });

      process.env.FAKE_AVEN_EDIT_MODE = "conflict";
      await assert.rejects(handler({ ref: "HOM-A3F9", patch: { status: "active" } }), (error) => {
        assert.ok(error instanceof AvenError);
        assert.equal(error.code, "conflict");
        return true;
      });
    } finally {
      cleanup();
      for (const key of keys) {
        const value = previous[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
