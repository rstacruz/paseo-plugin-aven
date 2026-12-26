import { strict as assert } from "node:assert";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import { AvenError, exportTables } from "../server/aven/run";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const fixturePath = fileURLToPath(new URL("./fixtures/export.json", import.meta.url));
let workRoot = "";
let scratchRoot = "";
let argsPath = "";

before(async () => {
  workRoot = await mkdtemp(join(tmpdir(), "paseo-aven-run-work-"));
  scratchRoot = await mkdtemp(join(tmpdir(), "paseo-aven-run-scratch-"));
  argsPath = join(scratchRoot, "args.json");
});

after(async () => {
  await Promise.all([workRoot, scratchRoot].map((dir) => rm(dir, { recursive: true, force: true })));
});

function envFor(mode: string) {
  return {
    ...process.env,
    AVEN_BIN: fakeBin,
    FAKE_AVEN_MODE: mode,
    FAKE_AVEN_FIXTURE: fixturePath,
    FAKE_AVEN_ARGS_FILE: argsPath,
  };
}

describe("aven runner", () => {
  it("runs export with a temp output file, passes workspace as one argv, and cleans up", async () => {
    const workspace = "work; touch /tmp/should-not-run";
    const result = await exportTables({ env: envFor("success"), workspace, tempRoot: workRoot });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.tables.projects.length, 3);
    assert.equal(result.tables.tasks.length, 19);
    assert.deepEqual(await readdir(workRoot), []);

    const args = JSON.parse(await readFile(argsPath, "utf8")) as string[];
    assert.equal(args[0], "export");
    assert.equal(args[1], "--output");
    assert.match(args[2] ?? "", /export\.json$/);
    assert.deepEqual(args.slice(3), ["--workspace", workspace]);
  });

  it("omits --workspace when none is given", async () => {
    const result = await exportTables({ env: envFor("success"), tempRoot: workRoot });
    assert.equal(result.ok, true);
    const args = JSON.parse(await readFile(argsPath, "utf8")) as string[];
    assert.equal(args.length, 3);
    assert.deepEqual(await readdir(workRoot), []);
  });

  it("reports a missing binary as a typed error", async () => {
    const env = { ...envFor("success"), AVEN_BIN: join(scratchRoot, "missing-aven") };
    const result = await exportTables({ env, tempRoot: workRoot });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.error instanceof AvenError);
    assert.equal(result.error.code, "missing-binary");
    assert.match(result.error.message, /ENOENT|not found/);
    assert.deepEqual(await readdir(workRoot), []);
  });

  it("preserves stderr and exit code on non-zero exit", async () => {
    const result = await exportTables({ env: envFor("fail"), tempRoot: workRoot });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, "exit");
    assert.equal(result.error.exitCode, 3);
    assert.equal(result.error.stderr, "error workspace-locked: cannot export");
    assert.match(result.error.message, /error workspace-locked: cannot export/);
    assert.deepEqual(JSON.parse(JSON.stringify(result.error)), {
      code: "exit",
      message: result.error.message,
      stderr: "error workspace-locked: cannot export",
      exitCode: 3,
    });
    assert.deepEqual(await readdir(workRoot), []);
  });

  it("times out a hung export and cleans up", async () => {
    const started = Date.now();
    const result = await exportTables({ env: envFor("timeout"), tempRoot: workRoot, timeoutMs: 150 });
    const elapsed = Date.now() - started;
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, "timeout");
    assert.match(result.error.message, /timed out after 150ms/);
    assert.ok(elapsed < 5000, `timed out promptly (${elapsed}ms)`);
    assert.deepEqual(await readdir(workRoot), []);
  });

  it("reports invalid JSON and invalid export payloads as typed errors", async () => {
    const invalidPayload = await exportTables({ env: envFor("invalid-json"), tempRoot: workRoot });
    assert.equal(invalidPayload.ok, false);
    if (!invalidPayload.ok) {
      assert.equal(invalidPayload.error.code, "parse");
      assert.match(invalidPayload.error.message, /invalid JSON/);
    }

    const badRows = await exportTables({ env: envFor("bad-rows"), tempRoot: workRoot });
    assert.equal(badRows.ok, false);
    if (!badRows.ok) {
      assert.equal(badRows.error.code, "invalid-output");
      assert.match(badRows.error.message, /unexpected output/);
    }

    const noFile = await exportTables({ env: envFor("no-file"), tempRoot: workRoot });
    assert.equal(noFile.ok, false);
    if (!noFile.ok) {
      assert.equal(noFile.error.code, "invalid-output");
      assert.match(noFile.error.message, /did not write/);
    }
    assert.deepEqual(await readdir(workRoot), []);
  });
});
