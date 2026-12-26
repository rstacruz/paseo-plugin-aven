import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  QUEUE_BAND_DEFS,
  availableSinceDefer,
  compareQueue,
  isQueueVisible,
  queueMeta,
  unixSeconds,
  workVisible,
  type QueueBand,
  type QueueContext,
  type QueueMeta,
  type QueueTask,
} from "../shared/queue";

const NOW = Math.floor(Date.parse("2026-12-20T12:00:00Z") / 1000);
const TODAY = "2026-12-20";
const ctx: QueueContext = { nowSeconds: NOW, today: TODAY };

function isoAt(unixSecondsValue: number) {
  return new Date(unixSecondsValue * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function daysAgo(days: number) {
  return isoAt(NOW - days * 86400);
}

function baseTask(overrides: Partial<QueueTask> = {}): QueueTask {
  return {
    id: "TASK000000000001",
    status: "todo",
    priority: "medium",
    isEpic: false,
    queueActivityAt: daysAgo(1),
    availableAt: null,
    dueOn: null,
    createdAt: daysAgo(10),
    updatedAt: daysAgo(1),
    hasConflict: false,
    blockedBy: 0,
    blocks: 0,
    ...overrides,
  };
}

function metaFor(band: QueueBand, score: number): QueueMeta {
  return {
    band,
    score,
    idleDays: null,
    idleSeconds: null,
    reason: null,
    dateKind: null,
    hasDeferredDate: false,
  };
}

describe("queue bands", () => {
  it("uses Aven Desktop labels and order without hint copy", () => {
    assert.deepEqual(
      QUEUE_BAND_DEFS.map((def) => def.label),
      [
        "Needs action",
        "Available",
        "Focus",
        "Medium priority",
        "Triage",
        "Blocked",
        "Later",
        "Epics",
        "Done",
        "Canceled",
      ],
    );
    assert.deepEqual(
      QUEUE_BAND_DEFS.map((def) => def.order),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    );
    assert.equal(
      QUEUE_BAND_DEFS.some((def) => "hint" in def),
      false,
    );
  });

  it("classifies terminal tasks as Done or Canceled", () => {
    const done = queueMeta(baseTask({ status: "done", priority: "urgent", hasConflict: true, blockedBy: 2 }), ctx);
    assert.equal(done.band, "done");
    assert.equal(done.reason, null);
    const canceled = queueMeta(baseTask({ status: "canceled", isEpic: true }), ctx);
    assert.equal(canceled.band, "canceled");
    assert.equal(canceled.reason, null);
  });

  it("keeps epic containers in the Epics band and out of Queue", () => {
    const epic = baseTask({ isEpic: true, status: "active", priority: "urgent", hasConflict: true, blockedBy: 2 });
    const meta = queueMeta(epic, ctx);
    assert.equal(meta.band, "epics");
    assert.equal(meta.reason, null);
    assert.equal(isQueueVisible(epic, ctx), false);

    assert.equal(isQueueVisible(baseTask({ status: "active", priority: "urgent" }), ctx), true);
    assert.equal(isQueueVisible(baseTask({ blockedBy: 2 }), ctx), true);
    assert.equal(isQueueVisible(baseTask({ status: "done" }), ctx), false);
    assert.equal(isQueueVisible(baseTask({ status: "canceled" }), ctx), false);
    assert.equal(isQueueVisible(baseTask({ deleted: true }), ctx), false);
    assert.equal(isQueueVisible(baseTask({ availableAt: "2026-12-25T09:00:00Z" }), ctx), false);
    assert.equal(isQueueVisible(baseTask({ availableAt: "2026-12-19T09:00:00Z" }), ctx), true);
  });

  it("follows classify_queue precedence: conflict, urgent, stale, blocked, due", () => {
    const task = baseTask({
      status: "active",
      priority: "urgent",
      queueActivityAt: daysAgo(8),
      blockedBy: 3,
      dueOn: "2026-12-18",
      hasConflict: true,
    });

    const conflicted = queueMeta(task, ctx);
    assert.equal(conflicted.band, "needs-action");
    assert.deepEqual(conflicted.reason, { kind: "conflict" });

    const urgent = queueMeta({ ...task, hasConflict: false }, ctx);
    assert.equal(urgent.band, "needs-action");
    assert.deepEqual(urgent.reason, { kind: "urgent" });

    const stale = queueMeta({ ...task, hasConflict: false, priority: "none" }, ctx);
    assert.equal(stale.band, "needs-action");
    assert.deepEqual(stale.reason, { kind: "stale", days: 8 });

    const blocked = queueMeta({ ...task, hasConflict: false, priority: "none", status: "todo" }, ctx);
    assert.equal(blocked.band, "blocked");
    assert.deepEqual(blocked.reason, { kind: "blocked", count: 3 });

    const overdue = queueMeta(
      { ...task, hasConflict: false, priority: "none", status: "todo", blockedBy: 0 },
      ctx,
    );
    assert.equal(overdue.band, "needs-action");
    assert.deepEqual(overdue.reason, { kind: "overdue", days: 2 });
    assert.equal(overdue.dateKind, "overdue");

    const dueToday = queueMeta(
      { ...task, hasConflict: false, priority: "none", status: "todo", blockedBy: 0, dueOn: "2026-12-20" },
      ctx,
    );
    assert.equal(dueToday.band, "needs-action");
    assert.deepEqual(dueToday.reason, { kind: "due-today" });
    assert.equal(dueToday.dateKind, "due-today");
  });

  it("only applies due rules to visible tasks", () => {
    const deferred = queueMeta(
      baseTask({
        status: "todo",
        priority: "none",
        dueOn: "2026-12-18",
        availableAt: "2026-12-25T09:00:00Z",
      }),
      ctx,
    );
    assert.equal(deferred.band, "later");
    assert.equal(deferred.reason, null);
    assert.equal(deferred.dateKind, null);
    assert.equal(deferred.hasDeferredDate, true);

    const futureDue = queueMeta(baseTask({ status: "todo", priority: "none", dueOn: "2026-12-27" }), ctx);
    assert.equal(futureDue.band, "later");
    assert.equal(futureDue.reason, null);
    assert.equal(futureDue.dateKind, "due");
  });

  it("classifies available-after-deferral and ignores later activity", () => {
    const arrived = queueMeta(
      baseTask({
        status: "todo",
        priority: "none",
        availableAt: "2026-12-20T08:00:00Z",
        queueActivityAt: "2026-12-19T07:00:00Z",
      }),
      ctx,
    );
    assert.equal(arrived.band, "available");
    assert.deepEqual(arrived.reason, { kind: "available-after-deferral" });
    assert.equal(arrived.dateKind, null);
    assert.equal(arrived.hasDeferredDate, true);
    assert.equal(arrived.idleSeconds, 4 * 3600);
    assert.equal(arrived.idleDays, 0);

    const seeded = baseTask({
      status: "todo",
      priority: "none",
      availableAt: daysAgo(3),
      queueActivityAt: daysAgo(2),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    });
    assert.equal(availableSinceDefer(seeded, NOW), true);
    assert.equal(queueMeta(seeded, ctx).band, "available");

    const acknowledged = baseTask({
      status: "inbox",
      priority: "none",
      availableAt: daysAgo(2),
      queueActivityAt: daysAgo(1),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(1),
    });
    assert.equal(availableSinceDefer(acknowledged, NOW), false);
    const meta = queueMeta(acknowledged, ctx);
    assert.equal(meta.band, "triage");
    assert.equal(meta.reason, null);
  });

  it("classifies focus, medium priority, triage and later", () => {
    assert.equal(queueMeta(baseTask({ status: "active", priority: "none" }), ctx).band, "focus");
    assert.equal(queueMeta(baseTask({ status: "todo", priority: "high" }), ctx).band, "focus");
    assert.equal(queueMeta(baseTask({ status: "todo", priority: "medium" }), ctx).band, "medium");
    assert.equal(queueMeta(baseTask({ status: "todo", priority: "low" }), ctx).band, "later");
    assert.equal(queueMeta(baseTask({ status: "todo", priority: "none" }), ctx).band, "later");
    assert.equal(queueMeta(baseTask({ status: "backlog", priority: "none" }), ctx).band, "later");
    assert.equal(queueMeta(baseTask({ status: "backlog", priority: "urgent" }), ctx).band, "needs-action");
    assert.equal(queueMeta(baseTask({ status: "inbox", priority: "none" }), ctx).band, "triage");
  });

  it("marks stale active work from 7 idle days but never stale todo or inbox", () => {
    const active6 = queueMeta(baseTask({ status: "active", priority: "none", queueActivityAt: daysAgo(6) }), ctx);
    assert.equal(active6.band, "focus");
    assert.equal(active6.idleDays, 6);

    const active7 = queueMeta(baseTask({ status: "active", priority: "none", queueActivityAt: daysAgo(7) }), ctx);
    assert.equal(active7.band, "needs-action");
    assert.deepEqual(active7.reason, { kind: "stale", days: 7 });

    const todo60 = queueMeta(baseTask({ status: "todo", priority: "none", queueActivityAt: daysAgo(60) }), ctx);
    assert.equal(todo60.band, "later");
    const todoHigh60 = queueMeta(baseTask({ status: "todo", priority: "high", queueActivityAt: daysAgo(60) }), ctx);
    assert.equal(todoHigh60.band, "focus");
    const inbox60 = queueMeta(baseTask({ status: "inbox", priority: "none", queueActivityAt: daysAgo(60) }), ctx);
    assert.equal(inbox60.band, "triage");
  });
});

describe("attention score", () => {
  it("sums status, priority, idle, dependents, due, available and conflict weights", () => {
    assert.equal(queueMeta(baseTask({ status: "todo", priority: "medium" }), ctx).score, 55);

    const dependedOn = queueMeta(baseTask({ status: "todo", priority: "medium", blocks: 3 }), ctx);
    assert.equal(dependedOn.score, 55 + 18);
    const capped = queueMeta(baseTask({ status: "todo", priority: "medium", blocks: 10 }), ctx);
    assert.equal(capped.score, 55 + 30);

    assert.equal(queueMeta(baseTask({ status: "active", priority: "none" }), ctx).score, 50);
    assert.equal(
      queueMeta(baseTask({ status: "active", priority: "none", queueActivityAt: daysAgo(7) }), ctx).score,
      50 + 15,
    );
    assert.equal(
      queueMeta(baseTask({ status: "active", priority: "none", queueActivityAt: daysAgo(14) }), ctx).score,
      50 + 25,
    );
    assert.equal(
      queueMeta(baseTask({ status: "inbox", priority: "none", queueActivityAt: daysAgo(7) }), ctx).score,
      25 + 5,
    );
    assert.equal(
      queueMeta(baseTask({ status: "inbox", priority: "none", queueActivityAt: daysAgo(14) }), ctx).score,
      25 + 10,
    );
    assert.equal(
      queueMeta(baseTask({ status: "todo", priority: "medium", queueActivityAt: daysAgo(14) }), ctx).score,
      55 + 10,
    );
    assert.equal(
      queueMeta(baseTask({ status: "todo", priority: "medium", queueActivityAt: daysAgo(30) }), ctx).score,
      55 + 15,
    );

    for (const [dueOn, bonus] of [
      ["2026-12-20", 40],
      ["2026-12-21", 35],
      ["2026-12-27", 5],
      ["2026-12-28", 0],
    ] as const) {
      assert.equal(queueMeta(baseTask({ status: "todo", priority: "medium", dueOn }), ctx).score, 55 + bonus);
    }

    const available = queueMeta(
      baseTask({
        status: "todo",
        priority: "none",
        availableAt: "2026-12-20T08:00:00Z",
        queueActivityAt: "2026-12-19T07:00:00Z",
      }),
      ctx,
    );
    assert.equal(available.score, 35 + 100);

    const conflicted = queueMeta(baseTask({ status: "todo", priority: "medium", hasConflict: true }), ctx);
    assert.equal(conflicted.score, 55 + 50);

    const epic = queueMeta(
      baseTask({ isEpic: true, status: "active", priority: "high", dueOn: "2026-12-20" }),
      ctx,
    );
    assert.equal(epic.score, 50 + 30);
  });
});

describe("queue ordering", () => {
  const createdAt = daysAgo(5);

  it("orders by band, score, priority, creation time and id", () => {
    const byBand = [
      { task: { id: "A", priority: "none", createdAt }, meta: metaFor("later", 999) },
      { task: { id: "B", priority: "none", createdAt }, meta: metaFor("needs-action", 0) },
    ].sort(compareQueue);
    assert.deepEqual(
      byBand.map((item) => item.task.id),
      ["B", "A"],
    );

    const byScore = [
      { task: { id: "A", priority: "none", createdAt }, meta: metaFor("later", 40) },
      { task: { id: "B", priority: "none", createdAt }, meta: metaFor("later", 60) },
    ].sort(compareQueue);
    assert.deepEqual(
      byScore.map((item) => item.task.id),
      ["B", "A"],
    );

    const byPriority = [
      { task: { id: "A", priority: "high", createdAt }, meta: metaFor("later", 50) },
      { task: { id: "B", priority: "urgent", createdAt }, meta: metaFor("later", 50) },
    ].sort(compareQueue);
    assert.deepEqual(
      byPriority.map((item) => item.task.id),
      ["B", "A"],
    );

    const byCreated = [
      { task: { id: "A", priority: "none", createdAt: daysAgo(1) }, meta: metaFor("later", 50) },
      { task: { id: "B", priority: "none", createdAt: daysAgo(3) }, meta: metaFor("later", 50) },
    ].sort(compareQueue);
    assert.deepEqual(
      byCreated.map((item) => item.task.id),
      ["B", "A"],
    );

    const byId = [
      { task: { id: "B", priority: "none", createdAt }, meta: metaFor("later", 50) },
      { task: { id: "A", priority: "none", createdAt }, meta: metaFor("later", 50) },
    ].sort(compareQueue);
    assert.deepEqual(
      byId.map((item) => item.task.id),
      ["A", "B"],
    );
  });
});

describe("timestamp parsing", () => {
  it("parses epoch strings, UTC ISO timestamps and fractional milliseconds", () => {
    assert.equal(unixSeconds("1970-01-02T01:02:03Z"), 90123);
    assert.equal(unixSeconds("100"), 100);
    assert.equal(unixSeconds("2026-12-20T12:00:00.000Z"), NOW);
    assert.equal(unixSeconds(""), null);
    assert.equal(workVisible(baseTask({ availableAt: "not a date" }), NOW), false);
  });
});
