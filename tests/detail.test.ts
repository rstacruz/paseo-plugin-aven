import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import {
  avenIssue,
  avenIssueInputSchema,
  avenIssueSchema,
  type AvenIssue,
  type AvenIssueInput,
} from "../shared/contract";
import { AvenError } from "../server/aven/run";
import {
  fetchIssueDetail,
  mapIssueDetail,
  showResultSchema,
} from "../server/aven/detail";
import { contributeServer } from "../server/register";
import { formatByteSize, formatDateLabel, partitionMetadata } from "../client/detail/format";
import {
  parseInline,
  parseMarkdown,
  safeMarkdownUrl,
} from "../client/detail/markdown-parse";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const showFixture = fileURLToPath(new URL("./fixtures/show.json", import.meta.url));
const showJson = JSON.parse(readFileSync(showFixture, "utf8"));
const rawShow = showResultSchema.parse(showJson);

let scratchRoot = "";
let argsCounter = 0;

before(async () => {
  scratchRoot = await mkdtemp(join(tmpdir(), "paseo-aven-show-"));
});

after(async () => {
  await rm(scratchRoot, { recursive: true, force: true });
});

function envForShow(mode: string) {
  const argsPath = join(scratchRoot, `args-${argsCounter++}.json`);
  return {
    argsPath,
    env: {
      ...process.env,
      AVEN_BIN: fakeBin,
      FAKE_AVEN_SHOW_MODE: mode,
      FAKE_AVEN_SHOW_FIXTURE: showFixture,
      FAKE_AVEN_ARGS_FILE: argsPath,
    },
  };
}

describe("aven show detail mapping", () => {
  it("maps task fields, tags, labels, metadata, dates, notes, dependencies and attachments", () => {
    const issue = mapIssueDetail(rawShow);
    assert.equal(issue.id, "A3F9D2L7P4W8N6C1");
    assert.equal(issue.ref, "HOM-A3F9");
    assert.equal(issue.title, "Plan layout");
    assert.deepEqual(issue.tags, ["26HOM"]);
    assert.equal(issue.projectKey, "home");
    assert.equal(issue.projectPrefix, "HOM");
    assert.equal(issue.status, "todo");
    assert.equal(issue.priority, "high");
    assert.equal(issue.isEpic, false);
    assert.deepEqual(issue.labels, ["contractor", "renovation"]);
    assert.deepEqual(Object.keys(issue.metadata), ["budget", "doc"]);
    assert.equal(issue.metadata.budget, "A$18,000");
    assert.match(issue.description, /^## Layout/);
    assert.equal(issue.availableAt, null);
    assert.equal(issue.dueOn, "2026-12-22");
    assert.equal(issue.createdAt, "2026-12-01T10:00:00Z");
    assert.equal(issue.updatedAt, "2026-12-18T10:00:00Z");
    assert.equal(issue.blockedBy, 1);
    assert.equal(issue.blocks, 1);
    assert.equal(issue.hasConflict, true);
    assert.deepEqual(issue.conflicts, [
      { field: "status", localValue: "todo", remoteValue: "active" },
    ]);
    assert.deepEqual(
      issue.notes.map((note) => note.id),
      ["NOTE0000000000002", "NOTE0000000000001"],
    );
    assert.equal(
      issue.attachments.some((attachment) => attachment.attachmentId === "ATT0000000000003"),
      false,
    );
    assert.deepEqual(
      issue.attachments.map((attachment) => [
        attachment.attachmentId,
        attachment.mediaType,
        attachment.filename,
        attachment.width,
        attachment.height,
        attachment.hasBlob,
      ]),
      [
        ["ATT0000000000001", "image/png", "layout.png", 640, 420, true],
        ["ATT0000000000002", "application/pdf", "quote.pdf", null, null, true],
      ],
    );
  });

  it("maps epic parent and epic children with split title tags", () => {
    const issue = mapIssueDetail(rawShow);
    assert.deepEqual(issue.epicParent, {
      id: "E7K2Q9M4R1T8X3P6",
      ref: "HOM-E7K2",
      title: "Kitchen renovation",
      tags: ["26KML"],
      status: "active",
      priority: "high",
      open: true,
    });
    assert.deepEqual(issue.epicChildren, []);

    const epicRaw = showResultSchema.parse({
      ...showJson,
      task: {
        ...rawShow.task,
        is_epic: true,
        epic_parent: null,
        epic_children: [
          {
            ref: "HOM-1234",
            id: "1234CHILD0000000",
            title: "[26HOM] Child task",
            status: "done",
            priority: "low",
            open: false,
          },
        ],
      },
    });
    const epic = mapIssueDetail(epicRaw);
    assert.equal(epic.isEpic, true);
    assert.equal(epic.epicParent, null);
    assert.deepEqual(epic.epicChildren, [
      {
        id: "1234CHILD0000000",
        ref: "HOM-1234",
        title: "Child task",
        tags: ["26HOM"],
        status: "done",
        priority: "low",
        open: false,
      },
    ]);
  });

  it("maps dependencies and related tasks, stripping leading title tags", () => {
    const issue = mapIssueDetail(rawShow);
    assert.equal(issue.dependencies.dependsOnOpen, 1);
    assert.equal(issue.dependencies.dependsOnTotal, 2);
    assert.equal(issue.dependencies.blocksOpen, 0);
    assert.equal(issue.dependencies.blocksTotal, 1);
    assert.deepEqual(
      issue.dependencies.dependsOn.map((item) => [
        item.ref,
        item.title,
        item.unresolved,
        item.deleted,
      ]),
      [
        ["HOM-K4T8", "Order cabinets", false, false],
        ["HOM-N5X8", "Confirm electrician", true, false],
      ],
    );
    assert.deepEqual(
      issue.dependencies.blocks.map((item) => [item.ref, item.title, item.unresolved]),
      [["HOM-B8H4", "Get quote", true]],
    );
    assert.deepEqual(
      issue.related.map((item) => [item.ref, item.title, item.status, item.linkedAt]),
      [
        ["HOM-B8H4", "Get quote", "todo", "2026-12-06T09:00:00Z"],
        ["HOM-C2N7", "Ask neighbour about builder", "inbox", "2026-12-07T09:00:00Z"],
      ],
    );
  });

  it("validates the issue contract and parses the mapped payload", () => {
    assert.equal(avenIssue.name, "aven.issue");
    assert.deepEqual(avenIssueInputSchema.parse({ ref: " HOM-A3F9 " }), { ref: "HOM-A3F9" });
    assert.deepEqual(avenIssueInputSchema.parse({ ref: "HOM-A3F9", workspace: " work " }), {
      ref: "HOM-A3F9",
      workspace: "work",
    });
    assert.throws(() => avenIssueInputSchema.parse({ ref: "   " }));
    assert.throws(() => avenIssueInputSchema.parse({ ref: "HOM-A3F9", workspace: " " }));
    const issue = avenIssueSchema.parse(mapIssueDetail(rawShow));
    assert.equal(issue.ref, "HOM-A3F9");
  });
});

describe("aven issue runner", () => {
  it("runs aven show --full --json and passes workspace as one argv entry", async () => {
    const withWorkspace = envForShow("success");
    const result = await fetchIssueDetail(" HOM-A3F9 ", {
      env: withWorkspace.env,
      workspace: "work; touch /tmp/nope",
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.issue.ref, "HOM-A3F9");
    assert.equal(avenIssueSchema.parse(result.issue).ref, "HOM-A3F9");
    const args = JSON.parse(await readFile(withWorkspace.argsPath, "utf8")) as string[];
    assert.deepEqual(args, [
      "show",
      "HOM-A3F9",
      "--full",
      "--json",
      "--workspace",
      "work; touch /tmp/nope",
    ]);

    const plain = envForShow("success");
    const resultPlain = await fetchIssueDetail("HOM-A3F9", { env: plain.env });
    assert.equal(resultPlain.ok, true);
    const plainArgs = JSON.parse(await readFile(plain.argsPath, "utf8")) as string[];
    assert.deepEqual(plainArgs, ["show", "HOM-A3F9", "--full", "--json"]);
  });

  it("maps unknown refs and too-short refs to typed, serializable errors", async () => {
    const notFound = await fetchIssueDetail("NOPE-XXXX", { env: envForShow("not-found").env });
    assert.equal(notFound.ok, false);
    if (notFound.ok) return;
    assert.ok(notFound.error instanceof AvenError);
    assert.equal(notFound.error.code, "not-found");
    assert.match(notFound.error.message, /NOPE-XXXX was not found/);
    assert.equal(notFound.error.exitCode, 1);
    assert.match(notFound.error.stderr ?? "", /unknown-ref/);
    assert.deepEqual(JSON.parse(JSON.stringify(notFound.error)), {
      code: "not-found",
      message: notFound.error.message,
      stderr: notFound.error.stderr,
      exitCode: 1,
    });

    const invalid = await fetchIssueDetail("x", { env: envForShow("invalid-ref").env });
    assert.equal(invalid.ok, false);
    if (invalid.ok) return;
    assert.equal(invalid.error.code, "invalid-ref");
    assert.match(invalid.error.message, /not valid/);
    assert.match(invalid.error.stderr ?? "", /ref-too-short/);

    const ambiguous = await fetchIssueDetail("HOM-A3", { env: envForShow("ambiguous-ref").env });
    assert.equal(ambiguous.ok, false);
    if (ambiguous.ok) return;
    assert.equal(ambiguous.error.code, "invalid-ref");
    assert.match(ambiguous.error.message, /ambiguous/);
    assert.match(ambiguous.error.stderr ?? "", /ambiguous-ref/);
  });

  it("rejects an empty ref without running aven", async () => {
    const empty = envForShow("success");
    const result = await fetchIssueDetail("   ", { env: empty.env });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.code, "invalid-ref");
    assert.match(result.error.message, /required/);
    await assert.rejects(readFile(empty.argsPath, "utf8"));
  });

  it("preserves CLI failures and maps invalid output and timeouts", async () => {
    const failed = await fetchIssueDetail("HOM-A3F9", { env: envForShow("fail").env });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.error.code, "exit");
      assert.equal(failed.error.exitCode, 4);
      assert.equal(failed.error.stderr, "error show-failed: cannot read task");
    }

    const invalidJson = await fetchIssueDetail("HOM-A3F9", {
      env: envForShow("invalid-json").env,
    });
    assert.equal(invalidJson.ok, false);
    if (!invalidJson.ok) assert.equal(invalidJson.error.code, "parse");

    const malformed = await fetchIssueDetail("HOM-A3F9", { env: envForShow("bad-shape").env });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) {
      assert.equal(malformed.error.code, "invalid-output");
      assert.match(malformed.error.message, /unexpected output/);
    }

    const started = Date.now();
    const timedOut = await fetchIssueDetail("HOM-A3F9", {
      env: envForShow("timeout").env,
      timeoutMs: 150,
    });
    assert.equal(timedOut.ok, false);
    if (!timedOut.ok) {
      assert.equal(timedOut.error.code, "timeout");
      assert.match(timedOut.error.message, /timed out after 150ms/);
    }
    assert.ok(Date.now() - started < 5000, "timed out promptly");
  });

  it("registers and serves the aven.issue handler", async () => {
    const handlers = new Map<string, (input: AvenIssueInput) => Promise<AvenIssue>>();
    const fakeServer = {
      registerSettings: () => ({
        read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
        subscribe: () => () => undefined,
      }),
      handle: (
        contract: { name: string },
        handler: (input: AvenIssueInput) => Promise<AvenIssue>,
      ) => {
        handlers.set(contract.name, handler);
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    const previousBin = process.env.AVEN_BIN;
    const previousMode = process.env.FAKE_AVEN_SHOW_MODE;
    const previousFixture = process.env.FAKE_AVEN_SHOW_FIXTURE;
    process.env.AVEN_BIN = fakeBin;
    process.env.FAKE_AVEN_SHOW_MODE = "success";
    process.env.FAKE_AVEN_SHOW_FIXTURE = showFixture;
    try {
      assert.equal(handlers.has("aven.snapshot"), true);
      assert.equal(handlers.has("aven.issue"), true);
      const handler = handlers.get("aven.issue");
      assert.ok(handler);
      const result = await handler({ ref: "HOM-A3F9" });
      assert.equal(result.ref, "HOM-A3F9");
      assert.equal(result.epicParent?.ref, "HOM-E7K2");
    } finally {
      cleanup();
      if (previousBin === undefined) delete process.env.AVEN_BIN;
      else process.env.AVEN_BIN = previousBin;
      if (previousMode === undefined) delete process.env.FAKE_AVEN_SHOW_MODE;
      else process.env.FAKE_AVEN_SHOW_MODE = previousMode;
      if (previousFixture === undefined) delete process.env.FAKE_AVEN_SHOW_FIXTURE;
      else process.env.FAKE_AVEN_SHOW_FIXTURE = previousFixture;
    }
  });
});

describe("detail markdown safety", () => {
  it("allows only http(s) and mailto links", () => {
    assert.equal(safeMarkdownUrl("https://example.com/a"), "https://example.com/a");
    assert.equal(safeMarkdownUrl("http://example.com"), "http://example.com");
    assert.equal(safeMarkdownUrl("mailto:hi@example.com"), "mailto:hi@example.com");
    assert.equal(safeMarkdownUrl(" <https://example.com> "), "https://example.com");
    assert.equal(safeMarkdownUrl("javascript:alert(1)"), null);
    assert.equal(safeMarkdownUrl("JavaScript:alert(1)"), null);
    assert.equal(safeMarkdownUrl("data:text/html,<script>"), null);
    assert.equal(safeMarkdownUrl("vbscript:msgbox(1)"), null);
    assert.equal(safeMarkdownUrl("file:///etc/passwd"), null);
    assert.equal(safeMarkdownUrl("//evil.example.com"), null);
    assert.equal(safeMarkdownUrl("mailto:not-an-address"), null);
    assert.equal(safeMarkdownUrl("https://example.com/\nnext"), null);
  });

  it("renders unsafe Markdown link targets as plain text tokens", () => {
    const tokens = parseInline("see [click](javascript:alert(1)) now");
    const link = tokens.find((token) => token.kind === "link");
    assert.ok(link);
    if (link.kind !== "link") return;
    assert.equal(link.url, null);
    assert.equal(link.image, false);
    assert.equal(
      link.children.map((child) => (child.kind === "text" ? child.text : "")).join(""),
      "click",
    );

    const safe = parseInline("[docs](https://example.com/docs)");
    const safeLink = safe.find((token) => token.kind === "link");
    assert.ok(safeLink);
    if (safeLink.kind === "link") assert.equal(safeLink.url, "https://example.com/docs");
  });

  it("keeps raw HTML as literal text", () => {
    const blocks = parseMarkdown(
      "<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(2))",
    );
    assert.equal(blocks.length, 3);
    const first = blocks[0];
    const second = blocks[1];
    assert.equal(first?.kind, "paragraph");
    assert.equal(second?.kind, "paragraph");
    if (first?.kind !== "paragraph" || second?.kind !== "paragraph") return;
    assert.equal(first.text, "<script>alert(1)</script>");
    assert.equal(second.text, "<img src=x onerror=alert(1)>");
    const bad = parseInline("[bad](javascript:alert(2))").find((token) => token.kind === "link");
    assert.ok(bad);
    if (bad.kind === "link") assert.equal(bad.url, null);
  });

  it("parses headings, task lists, fenced code and quotes", () => {
    const blocks = parseMarkdown(
      "# Title\n\n- [ ] todo\n- [x] done\n\n```js\nconst x = 1 < 2;\n```\n\n> quoted\n> line",
    );
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["heading", "list", "code", "quote"],
    );
    const heading = blocks[0];
    if (heading?.kind === "heading") {
      assert.equal(heading.level, 1);
      assert.equal(heading.text, "Title");
    }
    const list = blocks[1];
    if (list?.kind !== "list") return;
    assert.deepEqual(
      list.items.map((item) => [item.marker, item.text]),
      [
        ["☐", "todo"],
        ["☑", "done"],
      ],
    );
    const code = blocks[2];
    if (code?.kind === "code") assert.equal(code.text, "const x = 1 < 2;");
    const quote = blocks[3];
    if (quote?.kind === "quote") {
      assert.equal(quote.blocks[0]?.kind, "paragraph");
    }
  });

  it("handles images as safe labelled links and never as remote embeds", () => {
    const tokens = parseInline("![sketch](https://example.com/sketch.png)");
    const image = tokens.find((token) => token.kind === "link");
    assert.ok(image);
    if (image.kind !== "link") return;
    assert.equal(image.image, true);
    assert.equal(image.url, "https://example.com/sketch.png");
    const unsafe = parseInline("![x](javascript:alert(1))").find((token) => token.kind === "link");
    assert.ok(unsafe);
    if (unsafe.kind === "link") assert.equal(unsafe.url, null);
  });
});

describe("detail formatting helpers", () => {
  it("splits metadata and HTTP links", () => {
    const parts = partitionMetadata({
      budget: "A$18,000",
      doc: "https://example.com/kitchen-layout",
      bad: "javascript:alert(1)",
      mail: "mailto:hi@example.com",
    });
    assert.deepEqual(parts.rows, [
      ["budget", "A$18,000"],
      ["bad", "javascript:alert(1)"],
      ["mail", "mailto:hi@example.com"],
    ]);
    assert.deepEqual(parts.links, [["doc", "https://example.com/kitchen-layout"]]);
  });

  it("formats byte sizes and calendar dates", () => {
    assert.equal(formatByteSize(999), "999 B");
    assert.equal(formatByteSize(1024), "1.0 KiB");
    assert.equal(formatByteSize(12345), "12.1 KiB");
    assert.equal(formatByteSize(1024 * 1024), "1.0 MiB");
    assert.equal(formatDateLabel(""), "");
    assert.equal(formatDateLabel("2026-12-22").includes("2026"), true);
    assert.equal(formatDateLabel("not a date"), "not a date");
    assert.equal(formatDateLabel("2026-12-18T10:00:00Z").includes("2026"), true);
  });
});
