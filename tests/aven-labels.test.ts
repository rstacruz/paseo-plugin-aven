import { strict as assert } from "node:assert";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import {
  avenLabels,
  avenLabelsInputSchema,
  avenLabelsOutputSchema,
  type AvenLabelsInput,
} from "../shared/contract";
import { listLabels, createLabel } from "../server/aven/labels";
import { AvenError } from "../server/aven/run";
import { contributeServer } from "../server/register";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));

let scratchRoot = "";
let counter = 0;

before(async () => {
  scratchRoot = await mkdtemp(join(tmpdir(), "paseo-aven-labels-"));
});

after(async () => {
  await rm(scratchRoot, { recursive: true, force: true });
});

function envForLabels(
  options: {
    listMode?: string;
    createMode?: string;
    labels?: string[];
    created?: string;
  } = {},
) {
  const labelArgsPath = join(scratchRoot, `label-args-${counter++}.json`);
  return {
    labelArgsPath,
    env: {
      ...process.env,
      AVEN_BIN: fakeBin,
      FAKE_AVEN_LABEL_ARGS_FILE: labelArgsPath,
      ...(options.listMode !== undefined && { FAKE_AVEN_LABEL_LIST_MODE: options.listMode }),
      ...(options.createMode !== undefined && {
        FAKE_AVEN_LABEL_CREATE_MODE: options.createMode,
      }),
      ...(options.labels !== undefined && { FAKE_AVEN_LABELS: JSON.stringify(options.labels) }),
      ...(options.created !== undefined && { FAKE_AVEN_LABEL_CREATED: options.created }),
    },
  };
}

describe("aven labels contract", () => {
  it("validates list and create inputs and the output shape", () => {
    assert.equal(avenLabels.name, "aven.labels");
    assert.deepEqual(avenLabelsInputSchema.parse({ action: "list" }), { action: "list" });
    assert.deepEqual(
      avenLabelsInputSchema.parse({
        action: "list",
        workspace: " work ",
        search: " sec ",
        limit: 5,
      }),
      { action: "list", workspace: "work", search: "sec", limit: 5 },
    );
    assert.deepEqual(
      avenLabelsInputSchema.parse({ action: "create", name: " My Label ", workspace: " work " }),
      { action: "create", name: "My Label", workspace: "work" },
    );
    assert.throws(() => avenLabelsInputSchema.parse({ action: "list", limit: 0 }));
    assert.throws(() => avenLabelsInputSchema.parse({ action: "list", limit: 1.5 }));
    assert.throws(() => avenLabelsInputSchema.parse({ action: "list", search: "  " }));
    assert.throws(() => avenLabelsInputSchema.parse({ action: "create", name: "   " }));
    assert.throws(() => avenLabelsInputSchema.parse({ action: "other" }));

    assert.deepEqual(avenLabelsOutputSchema.parse({ labels: ["security"] }), {
      labels: ["security"],
    });
    assert.deepEqual(
      avenLabelsOutputSchema.parse({ labels: ["security", "new"], created: "new" }),
      { labels: ["security", "new"], created: "new" },
    );
    assert.throws(() => avenLabelsOutputSchema.parse({ labels: "security" }));
  });
});

describe("aven label runner", () => {
  it("lists labels from JSON and passes search, limit and workspace args", async () => {
    const plain = envForLabels({ labels: ["frontend-work", "security"] });
    const listed = await listLabels({ env: plain.env });
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    assert.deepEqual(listed.labels, ["frontend-work", "security"]);
    assert.deepEqual(JSON.parse(await readFile(plain.labelArgsPath, "utf8")), [
      "label",
      "list",
      "--json",
    ]);

    const filtered = envForLabels({
      labels: ["frontend-work", "security", "ready-for-agent"],
    });
    const result = await listLabels({
      env: filtered.env,
      search: " work ",
      limit: 2,
      workspace: " work ",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.labels, ["frontend-work"]);
    assert.deepEqual(JSON.parse(await readFile(filtered.labelArgsPath, "utf8")), [
      "label",
      "list",
      "--json",
      "--search",
      "work",
      "--limit",
      "2",
      "--workspace",
      "work",
    ]);
  });

  it("maps label list failures and bad output", async () => {
    const failed = await listLabels({ env: envForLabels({ listMode: "fail" }).env });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.equal(failed.error.exitCode, 2);
      assert.equal(failed.error.stderr, "error label-list-failed");
    }

    const invalid = await listLabels({ env: envForLabels({ listMode: "invalid-json" }).env });
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.equal(invalid.error.code, "parse");
      assert.match(invalid.error.message, /invalid JSON/);
    }

    const unexpected = await listLabels({ env: envForLabels({ listMode: "bad-shape" }).env });
    assert.equal(unexpected.ok, false);
    if (!unexpected.ok) {
      assert.equal(unexpected.error.code, "invalid-output");
      assert.match(unexpected.error.message, /unexpected output/);
    }
  });

  it("creates a label and parses the normalized name", async () => {
    const setup = envForLabels();
    const result = await createLabel(" Frontend Work ", { env: setup.env });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.name, "frontend-work");
    assert.deepEqual(JSON.parse(await readFile(setup.labelArgsPath, "utf8")), [
      "label",
      "create",
      "Frontend Work",
    ]);

    const withWorkspace = envForLabels({ created: "my-new-label" });
    const workspaceResult = await createLabel("My New Label", {
      env: withWorkspace.env,
      workspace: " work ",
    });
    assert.equal(workspaceResult.ok, true);
    if (!workspaceResult.ok) return;
    assert.equal(workspaceResult.name, "my-new-label");
    assert.deepEqual(JSON.parse(await readFile(withWorkspace.labelArgsPath, "utf8")), [
      "label",
      "create",
      "My New Label",
      "--workspace",
      "work",
    ]);
  });

  it("rejects an empty label name and maps create failures", async () => {
    const empty = envForLabels();
    const emptyResult = await createLabel("   ", { env: empty.env });
    assert.equal(emptyResult.ok, false);
    if (!emptyResult.ok) {
      assert.equal(emptyResult.error.code, "invalid-input");
      assert.match(emptyResult.error.message, /required/);
    }
    await assert.rejects(readFile(empty.labelArgsPath, "utf8"));

    const failed = await createLabel("bad", { env: envForLabels({ createMode: "fail" }).env });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.equal(failed.error.exitCode, 3);
    }

    const unexpected = await createLabel("bad", {
      env: envForLabels({ createMode: "bad-shape" }).env,
    });
    assert.equal(unexpected.ok, false);
    if (!unexpected.ok) {
      assert.equal(unexpected.error.code, "invalid-output");
      assert.match(unexpected.error.message, /unexpected output/);
    }
  });

  it("registers and serves the aven.labels handler", async () => {
    const handlers = new Map<string, (input: AvenLabelsInput) => Promise<unknown>>();
    const fakeServer = {
      registerSettings: () => ({
        read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
        subscribe: () => () => undefined,
      }),
      handle: (
        contract: { name: string },
        handler: (input: AvenLabelsInput) => Promise<unknown>,
      ) => {
        handlers.set(contract.name, handler);
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    const keys = [
      "AVEN_BIN",
      "FAKE_AVEN_LABEL_ARGS_FILE",
      "FAKE_AVEN_LABEL_LIST_MODE",
      "FAKE_AVEN_LABEL_CREATE_MODE",
      "FAKE_AVEN_LABEL_CREATED",
      "FAKE_AVEN_LABELS",
    ] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    const setup = envForLabels({
      labels: ["frontend-work", "security"],
      created: "secure",
    });
    try {
      Object.assign(process.env, {
        AVEN_BIN: setup.env.AVEN_BIN,
        FAKE_AVEN_LABEL_ARGS_FILE: setup.env.FAKE_AVEN_LABEL_ARGS_FILE,
        FAKE_AVEN_LABELS: setup.env.FAKE_AVEN_LABELS,
        FAKE_AVEN_LABEL_CREATED: setup.env.FAKE_AVEN_LABEL_CREATED,
      });
      delete process.env.FAKE_AVEN_LABEL_LIST_MODE;
      delete process.env.FAKE_AVEN_LABEL_CREATE_MODE;

      assert.equal(handlers.has("aven.labels"), true);
      const handler = handlers.get("aven.labels");
      assert.ok(handler);
      assert.deepEqual(await handler({ action: "list", search: "sec" }), {
        labels: ["security"],
      });
      assert.deepEqual(await handler({ action: "create", name: "Secure" }), {
        labels: ["frontend-work", "security"],
        created: "secure",
      });

      process.env.FAKE_AVEN_LABEL_LIST_MODE = "fail";
      await assert.rejects(handler({ action: "list" }), (error) => {
        assert.ok(error instanceof AvenError);
        assert.equal(error.code, "exit");
        return true;
      });
      assert.deepEqual(await handler({ action: "create", name: "Secure" }), {
        labels: [],
        created: "secure",
      });
      delete process.env.FAKE_AVEN_LABEL_LIST_MODE;
      process.env.FAKE_AVEN_LABEL_CREATE_MODE = "fail";
      await assert.rejects(handler({ action: "create", name: "Secure" }), (error) => {
        assert.ok(error instanceof AvenError);
        assert.equal(error.code, "exit");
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
