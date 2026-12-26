import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import {
  avenAttachment,
  avenAttachmentInputSchema,
  avenAttachmentPayloadSchema,
  type AvenAttachmentInput,
  type AvenAttachmentPayload,
} from "../shared/contract";
import {
  attachmentAspectRatio,
  attachmentDataUri,
  attachmentDimensionsLabel,
  attachmentDisplayName,
  attachmentPreviewKey,
  formatAttachmentMeta,
  isImageAttachment,
} from "../client/detail/format";
import { AvenError, type RunAvenResult } from "../server/aven/run";
import {
  AvenAttachmentService,
  MAX_ATTACHMENT_BYTES,
  fetchAttachmentImage,
  type AttachmentRunner,
} from "../server/aven/attachments";
import { contributeServer } from "../server/register";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const pngFixture = fileURLToPath(new URL("./fixtures/attachment.png", import.meta.url));
const metaFixture = fileURLToPath(new URL("./fixtures/attachment.json", import.meta.url));
const pngBytes = readFileSync(pngFixture);
const pngBase64 = pngBytes.toString("base64");
const pngSha = "c414cd0e204de974f73753c7e28d7638e7b3691bb8b1a2bab6b25bb7fed7ce77";

interface TestMetadata {
  readonly attachment_id: string;
  readonly task_id: string;
  readonly sha256: string;
  readonly byte_size: number;
  readonly media_type: string;
  readonly filename: string | null;
  readonly alt_text: string | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly deleted: boolean;
  readonly has_blob: boolean;
}

function metadataJson(overrides: Partial<TestMetadata> = {}) {
  const value: TestMetadata = {
    attachment_id: "ATT0000000000001",
    task_id: "A3F9D2L7P4W8N6C1",
    sha256: pngSha,
    byte_size: pngBytes.length,
    media_type: "image/png",
    filename: "layout.png",
    alt_text: "Kitchen layout sketch",
    width: 640,
    height: 420,
    deleted: false,
    has_blob: true,
    ...overrides,
  };
  return JSON.stringify(value);
}

let scratchRoot = "";
let argsCounter = 0;
let metaCounter = 0;

before(async () => {
  scratchRoot = await mkdtemp(join(tmpdir(), "paseo-aven-attachment-test-"));
});

after(async () => {
  await rm(scratchRoot, { recursive: true, force: true });
});

function envForAttachment(mode: string, extra: NodeJS.ProcessEnv = {}) {
  const argsPath = join(scratchRoot, `args-${argsCounter++}.json`);
  return {
    argsPath,
    env: {
      ...process.env,
      AVEN_BIN: fakeBin,
      FAKE_AVEN_ATTACHMENT_MODE: mode,
      FAKE_AVEN_ARGS_FILE: argsPath,
      ...extra,
    },
  };
}

async function metaFile(overrides: Partial<TestMetadata> = {}) {
  const path = join(scratchRoot, `meta-${metaCounter++}.json`);
  await writeFile(path, metadataJson(overrides), "utf8");
  return path;
}

function runnerResult(stdout: string, ok = true): RunAvenResult {
  if (ok) return { ok: true, stdout, stderr: "" };
  return {
    ok: false,
    error: new AvenError({ code: "exit", message: "aven attachment get failed", exitCode: 1 }),
  };
}

function writeRunner(options: {
  readonly meta: string;
  readonly bytes?: Buffer;
  readonly write?: boolean;
  readonly onCall?: () => void;
}): AttachmentRunner {
  return async ({ outputPath }) => {
    options.onCall?.();
    if (options.write !== false) {
      await writeFile(outputPath, options.bytes ?? pngBytes);
    }
    return runnerResult(readFileSync(options.meta, "utf8"));
  };
}

describe("attachment RPC contract", () => {
  it("names the RPC aven.attachment and validates its input and payload", () => {
    assert.equal(avenAttachment.name, "aven.attachment");
    assert.deepEqual(
      avenAttachmentInputSchema.parse({ attachmentId: " ATT0000000000001 " }),
      { attachmentId: "ATT0000000000001" },
    );
    assert.deepEqual(
      avenAttachmentInputSchema.parse({
        attachmentId: "ATT0000000000001",
        workspace: " work ",
        allowNonImage: true,
      }),
      {
        attachmentId: "ATT0000000000001",
        workspace: "work",
        allowNonImage: true,
      },
    );
    assert.throws(() => avenAttachmentInputSchema.parse({ attachmentId: "   " }));
    assert.throws(() =>
      avenAttachmentInputSchema.parse({ attachmentId: "ATT0000000000001", workspace: " " }),
    );
    const payload = avenAttachmentPayloadSchema.parse({
      encoding: "base64",
      mimeType: "image/png",
      content: "abc",
      filename: "layout.png",
      altText: null,
      width: 640,
      height: 420,
    });
    assert.equal(payload.encoding, "base64");
  });
});

describe("attachment helpers", () => {
  it("detects image media types and formats display metadata", () => {
    assert.equal(isImageAttachment("image/png"), true);
    assert.equal(isImageAttachment("IMAGE/JPEG"), true);
    assert.equal(isImageAttachment("application/pdf"), false);
    assert.equal(isImageAttachment("image/"), false);
    assert.equal(isImageAttachment("image/png; charset=utf-8"), false);

    assert.equal(
      attachmentDisplayName({ filename: " layout.png ", mediaType: "image/png" }),
      "layout.png",
    );
    assert.equal(attachmentDisplayName({ filename: null, mediaType: "image/png" }), "Untitled image");
    assert.equal(
      attachmentDisplayName({ filename: "", mediaType: "application/pdf" }),
      "Untitled attachment",
    );
    assert.equal(attachmentDimensionsLabel(640, 420), "640×420");
    assert.equal(attachmentDimensionsLabel(0, 420), null);
    assert.equal(attachmentDimensionsLabel(null, 420), null);
    assert.equal(attachmentAspectRatio(640, 420), 640 / 420);
    assert.equal(attachmentAspectRatio(null, 420), 16 / 10);
    assert.equal(attachmentAspectRatio(0, 0), 16 / 10);
    assert.equal(
      attachmentDataUri({ mimeType: "image/png", content: "abc" }),
      "data:image/png;base64,abc",
    );
    assert.equal(attachmentPreviewKey("ATT0000000000001"), "ATT0000000000001");
    assert.equal(
      attachmentPreviewKey("ATT0000000000001", "work"),
      "work\u0000ATT0000000000001",
    );
    assert.notEqual(
      attachmentPreviewKey("ATT0000000000001", "work"),
      attachmentPreviewKey("ATT0000000000001", "home"),
    );
    assert.equal(
      formatAttachmentMeta({ mediaType: "application/pdf", byteSize: 248000, width: null, height: null }),
      "application/pdf · 242.2 KiB",
    );
    assert.equal(
      formatAttachmentMeta({ mediaType: "image/png", byteSize: 12345, width: 640, height: 420 }),
      "image/png · 640×420 · 12.1 KiB",
    );
  });
});

describe("attachment fetch", () => {
  it("returns base64 image bytes with metadata and removes temp files", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "success-"));
    const meta = await metaFile();
    const result = await fetchAttachmentImage(" ATT0000000000001 ", {
      runner: writeRunner({ meta }),
      tempRoot,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.sha256, pngSha);
    assert.deepEqual(result.attachment, {
      encoding: "base64",
      mimeType: "image/png",
      content: pngBase64,
      filename: "layout.png",
      altText: "Kitchen layout sketch",
      width: 640,
      height: 420,
    });
    assert.equal(avenAttachmentPayloadSchema.parse(result.attachment).mimeType, "image/png");
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("derives the sha256 when the CLI omits it", async () => {
    const meta = await metaFile({ sha256: "" });
    const result = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta }),
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.sha256, pngSha);
  });

  it("rejects non-image media types unless allowNonImage is set", async () => {
    let calls = 0;
    const meta = await metaFile({ media_type: "application/pdf", filename: "quote.pdf" });
    const result = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta, onCall: () => calls++ }),
    });
    assert.equal(calls, 1);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.error instanceof AvenError);
    assert.equal(result.error.code, "unsupported-media");
    assert.match(result.error.message, /not an image/);

    const file = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta, onCall: () => calls++ }),
      allowNonImage: true,
    });
    assert.equal(calls, 2);
    assert.equal(file.ok, true);
    if (!file.ok) return;
    assert.equal(file.attachment.mimeType, "application/pdf");
    assert.equal(file.attachment.content, pngBase64);
    assert.equal(file.attachment.filename, "quote.pdf");
  });

  it("enforces the size cap from metadata and from the written file", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "size-"));
    const bigMeta = await metaFile({ byte_size: MAX_ATTACHMENT_BYTES + 1 });
    const overMeta = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta: bigMeta }),
      tempRoot,
    });
    assert.equal(overMeta.ok, false);
    if (!overMeta.ok) {
      assert.equal(overMeta.error.code, "too-large");
      assert.match(overMeta.error.message, /over the/);
    }
    assert.deepEqual(await readdir(tempRoot), []);

    const smallMeta = await metaFile({ byte_size: 10 });
    const overFile = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta: smallMeta }),
      tempRoot,
      maxBytes: 32,
    });
    assert.equal(overFile.ok, false);
    if (!overFile.ok) assert.equal(overFile.error.code, "too-large");
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("reports a missing blob as a typed error", async () => {
    const meta = await metaFile();
    const noFile = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta, write: false }),
    });
    assert.equal(noFile.ok, false);
    if (!noFile.ok) {
      assert.equal(noFile.error.code, "missing-blob");
      assert.match(noFile.error.message, /no image bytes/);
    }

    const hasBlobFalse = await metaFile({ has_blob: false });
    const flagged = await fetchAttachmentImage("ATT0000000000001", {
      runner: writeRunner({ meta: hasBlobFalse }),
    });
    assert.equal(flagged.ok, false);
    if (!flagged.ok) assert.equal(flagged.error.code, "missing-blob");
  });

  it("classifies CLI not-found, deleted and blob-missing errors", async () => {
    const cases = [
      {
        stderr: "Error: error attachment-not-found id=ATT0000000000001",
        code: "not-found",
        message: /was not found/,
      },
      {
        stderr: "Error: error attachment-deleted id=ATT0000000000001",
        code: "not-found",
        message: /was deleted/,
      },
      {
        stderr: "Error: error attachment-blob-missing attachment_id=ATT0000000000001",
        code: "missing-blob",
        message: /missing its stored image bytes/,
      },
    ] as const;
    for (const entry of cases) {
      const result = await fetchAttachmentImage("ATT0000000000001", {
        runner: async () => ({
          ok: false,
          error: new AvenError({
            code: "exit",
            message: `aven attachment get failed (exit 1): ${entry.stderr}`,
            stderr: entry.stderr,
            exitCode: 1,
          }),
        }),
      });
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.error.code, entry.code);
      assert.match(result.error.message, entry.message);
      assert.equal(result.error.stderr, entry.stderr);
      assert.equal(result.error.exitCode, 1);
    }
  });

  it("preserves other failures and rejects invalid metadata and empty ids", async () => {
    const empty = await fetchAttachmentImage("   ", {
      runner: async () => {
        throw new Error("runner should not be called");
      },
    });
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.error.code, "invalid-attachment");

    const failed = await fetchAttachmentImage("ATT0000000000001", {
      runner: async () => ({
        ok: false,
        error: new AvenError({ code: "timeout", message: "aven attachment get timed out" }),
      }),
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) assert.equal(failed.error.code, "timeout");

    const invalidJson = await fetchAttachmentImage("ATT0000000000001", {
      runner: async () => runnerResult("not json"),
    });
    assert.equal(invalidJson.ok, false);
    if (!invalidJson.ok) {
      assert.equal(invalidJson.error.code, "parse");
      assert.match(invalidJson.error.message, /invalid JSON/);
    }

    const invalidPayload = await fetchAttachmentImage("ATT0000000000001", {
      runner: async () => runnerResult(JSON.stringify({ attachment_id: "ATT0000000000001" })),
    });
    assert.equal(invalidPayload.ok, false);
    if (!invalidPayload.ok) {
      assert.equal(invalidPayload.error.code, "invalid-output");
      assert.match(invalidPayload.error.message, /unexpected output/);
    }
  });

  it("runs aven attachment get with a temp output file and cleans up", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "cli-"));
    const { argsPath, env } = envForAttachment("success");
    const result = await fetchAttachmentImage("ATT0000000000001", { env, tempRoot });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.attachment.content, pngBase64);
    assert.equal(result.attachment.filename, "layout.png");

    const args = JSON.parse(await readFileSync(argsPath, "utf8")) as string[];
    assert.deepEqual(args.slice(0, 2), ["attachment", "get"]);
    assert.equal(args[2], "ATT0000000000001");
    assert.equal(args[3], "--output");
    assert.match(args[4] ?? "", /attachment\.bin$/);
    assert.equal(args[5], "--json");
    assert.equal(args.length, 6);
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("passes the selected workspace to aven attachment get", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "cli-workspace-"));
    const { argsPath, env } = envForAttachment("success", {
      FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE: "work",
    });
    const result = await fetchAttachmentImage("ATT0000000000001", {
      env,
      tempRoot,
      workspace: " work ",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const args = JSON.parse(await readFileSync(argsPath, "utf8")) as string[];
    assert.deepEqual(args.slice(6), ["--workspace", "work"]);
    assert.deepEqual(await readdir(tempRoot), []);
  });
});

describe("attachment cache", () => {
  it("caches repeated and concurrent requests by sha256", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "cache-"));
    let calls = 0;
    const meta = await metaFile();
    const service = new AvenAttachmentService({
      tempRoot,
      runner: writeRunner({ meta, onCall: () => calls++ }),
    });

    const [first, second] = await Promise.all([
      service.fetch("ATT0000000000001"),
      service.fetch("ATT0000000000001"),
    ]);
    assert.equal(calls, 1);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.deepEqual(second.attachment, first.attachment);

    const third = await service.fetch(" ATT0000000000001 ");
    assert.equal(calls, 1);
    assert.equal(third.ok, true);
    if (third.ok) assert.equal(third.sha256, pngSha);

    service.clear();
    const afterClear = await service.fetch("ATT0000000000001");
    assert.equal(afterClear.ok, true);
    assert.equal(calls, 2);
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("reuses cached bytes for another attachment with the same sha256", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "sha-cache-"));
    let calls = 0;
    const service = new AvenAttachmentService({
      tempRoot,
      runner: async ({ attachmentId, outputPath }) => {
        calls++;
        if (calls === 1) await writeFile(outputPath, pngBytes);
        return runnerResult(metadataJson({ attachment_id: attachmentId, filename: `${attachmentId}.png` }));
      },
    });
    const first = await service.fetch("ATT0000000000001");
    const second = await service.fetch("ATT0000000000002");
    assert.equal(calls, 2);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.attachment.content, pngBase64);
    assert.equal(second.attachment.content, pngBase64);
    assert.equal(second.attachment.filename, "ATT0000000000002.png");
    assert.equal(first.attachment.filename, "ATT0000000000001.png");
    assert.equal(second.sha256, pngSha);
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("keeps caches separate per workspace and forwards workspace to the runner", async () => {
    const tempRoot = await mkdtemp(join(scratchRoot, "workspace-cache-"));
    const seen: (string | undefined)[] = [];
    const service = new AvenAttachmentService({
      tempRoot,
      runner: async ({ attachmentId, outputPath, workspace }) => {
        seen.push(workspace);
        await writeFile(outputPath, pngBytes);
        return runnerResult(
          metadataJson({
            attachment_id: attachmentId,
            filename: `${workspace ?? "default"}.png`,
          }),
        );
      },
    });
    const work = await service.fetch("ATT0000000000001", { workspace: "work" });
    const home = await service.fetch("ATT0000000000001", { workspace: "home" });
    const workAgain = await service.fetch("ATT0000000000001", { workspace: "work" });
    assert.deepEqual(seen, ["work", "home"]);
    assert.equal(work.ok, true);
    assert.equal(home.ok, true);
    assert.equal(workAgain.ok, true);
    if (!work.ok || !home.ok || !workAgain.ok) return;
    assert.equal(work.attachment.filename, "work.png");
    assert.equal(home.attachment.filename, "home.png");
    assert.equal(workAgain.attachment.filename, "work.png");
    assert.deepEqual(await readdir(tempRoot), []);
  });

  it("does not cache failures and retries on the next request", async () => {
    let calls = 0;
    const meta = await metaFile();
    const service = new AvenAttachmentService({
      runner: writeRunner({ meta, write: false, onCall: () => calls++ }),
    });
    const first = await service.fetch("ATT0000000000001");
    assert.equal(first.ok, false);
    if (!first.ok) assert.equal(first.error.code, "missing-blob");
    const second = await service.fetch("ATT0000000000001");
    assert.equal(second.ok, false);
    assert.equal(calls, 2);
  });
});

describe("aven attachment handler", () => {
  it("registers and serves aven.attachment and throws typed errors", async () => {
    const handlers = new Map<
      string,
      (input: AvenAttachmentInput) => Promise<AvenAttachmentPayload>
    >();
    const fakeServer = {
      registerSettings: () => ({
        read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
        subscribe: () => () => undefined,
      }),
      handle(
        contract: { name: string },
        handler: (input: AvenAttachmentInput) => Promise<AvenAttachmentPayload>,
      ) {
        if (contract.name === "aven.attachment") {
          handlers.set(contract.name, handler);
        }
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    const previous = {
      AVEN_BIN: process.env.AVEN_BIN,
      FAKE_AVEN_ATTACHMENT_MODE: process.env.FAKE_AVEN_ATTACHMENT_MODE,
      FAKE_AVEN_ATTACHMENT_META: process.env.FAKE_AVEN_ATTACHMENT_META,
      FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE: process.env.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE,
    };
    process.env.AVEN_BIN = fakeBin;
    process.env.FAKE_AVEN_ATTACHMENT_MODE = "success";
    delete process.env.FAKE_AVEN_ATTACHMENT_META;
    try {
      assert.equal(handlers.has("aven.attachment"), true);
      const handler = handlers.get("aven.attachment");
      assert.ok(handler);
      const payload = await handler({ attachmentId: "ATT0000000000001" });
      assert.equal(payload.encoding, "base64");
      assert.equal(payload.mimeType, "image/png");
      assert.equal(payload.content, pngBase64);
      assert.equal(payload.width, 640);

      const meta = await metaFile({ media_type: "application/pdf", filename: "quote.pdf" });
      process.env.FAKE_AVEN_ATTACHMENT_META = meta;
      await assert.rejects(
        handler({ attachmentId: "ATT0000000000002" }),
        (error: Error) =>
          error instanceof AvenError && error.code === "unsupported-media",
      );
      process.env.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE = "work";
      const file = await handler({
        attachmentId: "ATT0000000000002",
        workspace: "work",
        allowNonImage: true,
      });
      assert.equal(file.mimeType, "application/pdf");
      assert.equal(file.filename, "quote.pdf");
      assert.equal(file.content, pngBase64);
    } finally {
      cleanup();
      if (previous.AVEN_BIN === undefined) delete process.env.AVEN_BIN;
      else process.env.AVEN_BIN = previous.AVEN_BIN;
      if (previous.FAKE_AVEN_ATTACHMENT_MODE === undefined) {
        delete process.env.FAKE_AVEN_ATTACHMENT_MODE;
      } else {
        process.env.FAKE_AVEN_ATTACHMENT_MODE = previous.FAKE_AVEN_ATTACHMENT_MODE;
      }
      if (previous.FAKE_AVEN_ATTACHMENT_META === undefined) {
        delete process.env.FAKE_AVEN_ATTACHMENT_META;
      } else {
        process.env.FAKE_AVEN_ATTACHMENT_META = previous.FAKE_AVEN_ATTACHMENT_META;
      }
      if (previous.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE === undefined) {
        delete process.env.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE;
      } else {
        process.env.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE =
          previous.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE;
      }
    }
  });

  it("maps fake CLI failures through the default runner", async () => {
    const missing = await fetchAttachmentImage("ATT0000000000001", {
      env: envForAttachment("blob-missing").env,
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.error.code, "missing-blob");

    const notFound = await fetchAttachmentImage("ATT0000000000001", {
      env: envForAttachment("not-found").env,
    });
    assert.equal(notFound.ok, false);
    if (!notFound.ok) assert.equal(notFound.error.code, "not-found");

    const failed = await fetchAttachmentImage("ATT0000000000001", {
      env: envForAttachment("fail").env,
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.equal(failed.error.exitCode, 3);
    }

    const noFile = await fetchAttachmentImage("ATT0000000000001", {
      env: envForAttachment("no-file").env,
    });
    assert.equal(noFile.ok, false);
    if (!noFile.ok) assert.equal(noFile.error.code, "missing-blob");

    const smallMeta = await metaFile({ byte_size: 10 });
    const overFile = await fetchAttachmentImage("ATT0000000000001", {
      env: envForAttachment("oversize-file", {
        FAKE_AVEN_ATTACHMENT_BYTES: "128",
        FAKE_AVEN_ATTACHMENT_META: smallMeta,
      }).env,
      maxBytes: 32,
    });
    assert.equal(overFile.ok, false);
    if (!overFile.ok) assert.equal(overFile.error.code, "too-large");
  });
});
