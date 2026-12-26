import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build, buildEpics, splitTitleTags, taskRefs } from "../shared/payload";
import type { ExportTables, Task } from "../shared/types";
import { exportFileSchema } from "../server/aven/run";

const NOW = new Date("2026-12-20T12:00:00Z");
const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const tables = fixture.tables;

function taskById(tasks: Task[], id: string) {
  const task = tasks.find((candidate) => candidate.id === id);
  assert.ok(task, `expected task ${id}`);
  return task;
}

describe("payload build", () => {
  it("returns projects, generatedAt and open tasks and closed tasks inside the window", () => {
    const payload = build(tables, 7, NOW);
    assert.equal(payload.generatedAt, "2026-12-20T12:00:00Z");
    assert.equal(payload.closedDays, 7);
    assert.deepEqual(
      payload.projects.map((project) => project.id),
      ["PRJHOME000000001", "PRJWORK000000002"],
    );
    assert.deepEqual(payload.projects[0], {
      id: "PRJHOME000000001",
      key: "home",
      name: "Home",
      prefix: "HOM",
    });

    const ids = new Set(payload.tasks.map((task) => task.id));
    assert.ok(ids.has("L2Q7V4H1M8S3T6X9"), "recent done task stays");
    assert.ok(ids.has("M9R1B6K3W7F2P8D5"), "recent canceled task stays");
    assert.ok(ids.has("V2H8R4P7C1K9M3D6"), "old open task stays");
    assert.ok(!ids.has("N5X8T2M7Q4L9C1V6"), "closed task before the window is excluded");
    assert.ok(!ids.has("P3D7W1K9B4R6M2X8"), "deleted task is excluded");
  });

  it("honours a configurable closed-days window", () => {
    const short = new Set(build(tables, 2, NOW).tasks.map((task) => task.id));
    assert.ok(short.has("L2Q7V4H1M8S3T6X9"));
    assert.ok(!short.has("M9R1B6K3W7F2P8D5"));

    const wide = new Set(build(tables, 60, NOW).tasks.map((task) => task.id));
    assert.ok(wide.has("N5X8T2M7Q4L9C1V6"));
  });

  it("dates a close by its last status change, then updated_at", () => {
    const payload = build(tables, 7, NOW);
    assert.equal(taskById(payload.tasks, "L2Q7V4H1M8S3T6X9").closedAt, "2026-12-19T08:00:00Z");
    assert.equal(taskById(payload.tasks, "M9R1B6K3W7F2P8D5").closedAt, "2026-12-15T09:00:00Z");
    assert.equal(taskById(payload.tasks, "A3F9D2L7P4W8N6C1").closedAt, null);
  });

  it("generates project-prefixed refs and grows them on collisions", () => {
    const payload = build(tables, 7, NOW);
    assert.equal(taskById(payload.tasks, "A3F9D2L7P4W8N6C1").ref, "HOM-A3F9");
    assert.equal(taskById(payload.tasks, "F4R8T2Q6N1Y7K3W9").ref, "WRK-F4R8");
    assert.equal(taskById(payload.tasks, "E7K2Q9M4R1T8X3P6").ref, "HOM-E7K2");

    const refs = taskRefs(
      [
        { id: "abcd1111", project_id: "p" },
        { id: "abcd2222", project_id: "p" },
        { id: "wxyz0000", project_id: "p" },
      ],
      { p: "RM" },
    );
    assert.deepEqual(refs, {
      abcd1111: "RM-abcd1",
      abcd2222: "RM-abcd2",
      wxyz0000: "RM-wxyz",
    });
  });

  it("splits leading bracket tags off titles", () => {
    assert.deepEqual(splitTitleTags("[ENR-1] [#2] Fix it"), {
      tags: ["ENR-1", "#2"],
      title: "Fix it",
    });
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    assert.deepEqual(layout.tags, ["26HOM"]);
    assert.equal(layout.title, "Plan layout");
  });

  it("joins generic metadata, labels and notes without PR-specific logic", () => {
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    assert.deepEqual(layout.metadata, {
      budget: "A$18,000",
      doc: "https://example.com/kitchen-layout",
    });
    assert.deepEqual(layout.labels, ["renovation"]);
    assert.equal("action" in layout, false);
    assert.equal("needs" in layout, false);
    assert.equal("pr" in layout, false);
    assert.equal("linear" in layout, false);

    const quotes = taskById(payload.tasks, "B8H4S6V2Y9J3Q5M7");
    assert.deepEqual(quotes.labels, ["contractor", "renovation"]);

    assert.deepEqual(
      layout.notes.map((note) => [note.id, note.body]),
      [
        ["NOTE0000000000002", "Newer note: electrician booked."],
        ["NOTE0000000000001", "Older note: measured the cabinets."],
      ],
    );
    assert.equal(taskById(payload.tasks, "D6P1X8M3L9V4H2B7").description, "");
  });

  it("joins epic links and keeps closed epics that still hold a kept child", () => {
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    assert.equal(layout.epicId, "E7K2Q9M4R1T8X3P6");
    assert.equal(taskById(payload.tasks, "E7K2Q9M4R1T8X3P6").isEpic, true);
    assert.equal(taskById(payload.tasks, "B8H4S6V2Y9J3Q5M7").epicId, null);

    const epics = buildEpics(payload.tasks);
    assert.deepEqual(
      epics.map((epic) => [epic.id, epic.childIds, epic.total, epic.open]),
      [
        ["E7K2Q9M4R1T8X3P6", ["A3F9D2L7P4W8N6C1", "D6P1X8M3L9V4H2B7"], 2, 2],
        ["G9V3M7B2S6C8X4L1", ["F4R8T2Q6N1Y7K3W9"], 1, 1],
      ],
    );

    const synthetic: ExportTables = {
      projects: [{ id: "p1", key: "home", name: "Home", prefix: "HOM", deleted: 0 }],
      tasks: [
        {
          id: "EPIC000000000001",
          project_id: "p1",
          title: "Closed epic",
          status: "done",
          priority: "high",
          is_epic: 1,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-02T00:00:00Z",
          deleted: 0,
        },
        {
          id: "CHILD00000000001",
          project_id: "p1",
          title: "Open child",
          status: "active",
          priority: "high",
          is_epic: 0,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-12-19T00:00:00Z",
          queue_activity_at: "2026-12-19T00:00:00Z",
          deleted: 0,
        },
        {
          id: "EMPTYEPIC0000001",
          project_id: "p1",
          title: "Closed empty epic",
          status: "done",
          priority: "none",
          is_epic: 1,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-02T00:00:00Z",
          deleted: 0,
        },
      ],
      task_epic_links: [{ child_task_id: "CHILD00000000001", epic_task_id: "EPIC000000000001" }],
    };
    const keptIds = new Set(build(synthetic, 7, NOW).tasks.map((task) => task.id));
    assert.ok(keptIds.has("EPIC000000000001"));
    assert.ok(keptIds.has("CHILD00000000001"));
    assert.ok(!keptIds.has("EMPTYEPIC0000001"));
  });

  it("derives blocked-by and blocks counts from open dependencies only", () => {
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    const invoice = taskById(payload.tasks, "J7M3X5B9Q2V6C1F8");
    const budget = taskById(payload.tasks, "K4T8P1D7R3N9W2M6");
    assert.equal(layout.blockedBy, 1);
    assert.equal(layout.blocks, 0);
    assert.equal(invoice.blockedBy, 1, "closed blocker L2Q7 does not count");
    assert.equal(budget.blockedBy, 0, "closed blocker N5X8 does not count");
    assert.equal(budget.blocks, 2, "A3F9 and J7M3 are open dependents");
    assert.equal(taskById(payload.tasks, "L2Q7V4H1M8S3T6X9").blocks, 0);
  });

  it("maps unresolved conflicts to their task and ignores resolved or series rows", () => {
    const payload = build(tables, 7, NOW);
    const conflicted = taskById(payload.tasks, "Q8V2H5N1T7K4B9M3");
    assert.equal(conflicted.hasConflict, true);
    assert.equal(conflicted.conflictCount, 1);
    assert.deepEqual(conflicted.conflicts, [
      {
        field: "title",
        localValue: "Reconcile sync conflict",
        remoteValue: "Reconcile sync",
      },
    ]);
    assert.equal(taskById(payload.tasks, "A3F9D2L7P4W8N6C1").hasConflict, false);
    assert.equal(taskById(payload.tasks, "A3F9D2L7P4W8N6C1").conflictCount, 0);
  });

  it("joins live attachment metadata and drops deleted attachments", () => {
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    assert.deepEqual(layout.attachments, [
      {
        attachmentId: "ATT0000000000001",
        taskId: "A3F9D2L7P4W8N6C1",
        sha256: "a".repeat(64),
        byteSize: 12345,
        mediaType: "image/png",
        filename: "layout.png",
        altText: "Kitchen layout sketch",
        width: 640,
        height: 420,
        createdAt: "2026-12-17T09:00:00Z",
      },
      {
        attachmentId: "ATT0000000000002",
        taskId: "A3F9D2L7P4W8N6C1",
        sha256: "b".repeat(64),
        byteSize: 248000,
        mediaType: "application/pdf",
        filename: "quote.pdf",
        altText: null,
        width: null,
        height: null,
        createdAt: "2026-12-17T10:00:00Z",
      },
    ]);
    assert.deepEqual(
      taskById(payload.tasks, "B8H4S6V2Y9J3Q5M7").attachments.map((attachment) => attachment.attachmentId),
      ["ATT0000000000004"],
    );
  });

  it("joins linked related tasks symmetrically and skips unlinked or deleted tasks", () => {
    const payload = build(tables, 7, NOW);
    const layout = taskById(payload.tasks, "A3F9D2L7P4W8N6C1");
    assert.deepEqual(layout.related, [
      { id: "B8H4S6V2Y9J3Q5M7", ref: "HOM-B8H4", title: "Get quotes from two more contractors", status: "active" },
    ]);
    const quotes = taskById(payload.tasks, "B8H4S6V2Y9J3Q5M7");
    assert.deepEqual(
      quotes.related.map((related) => related.id),
      ["A3F9D2L7P4W8N6C1"],
    );
  });

  it("preserves queue inputs: availability, due date, activity time and epics", () => {
    const payload = build(tables, 7, NOW);
    const deferred = taskById(payload.tasks, "F4R8T2Q6N1Y7K3W9");
    assert.equal(deferred.availableAt, "2026-12-25T09:00:00Z");
    assert.equal(deferred.dueOn, null);
    assert.equal(deferred.queueActivityAt, "2026-12-15T09:00:00Z");
    const dueToday = taskById(payload.tasks, "B8H4S6V2Y9J3Q5M7");
    assert.equal(dueToday.dueOn, "2026-12-20");
    assert.equal(taskById(payload.tasks, "E7K2Q9M4R1T8X3P6").isEpic, true);
  });
});
