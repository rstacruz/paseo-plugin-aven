import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { build } from "../shared/payload";
import {
  GROUP_DEFS,
  MORE_VIEW_GROUPS,
  PRIMARY_VIEWS,
  SORT_DEFS,
  UPCOMING_BUCKET_DEFS,
  VIEW_DEFS,
  VIEW_IDS,
  availableAtSeconds,
  buildSections,
  countTasks,
  dueDayDiff,
  epicRollups,
  filterTasks,
  groupTasks,
  isAvailableNow,
  isDeferred,
  isGroupId,
  isSortId,
  isTerminal,
  isViewId,
  localDateString,
  matchesSearch,
  matchesView,
  sortTasks,
  upcomingBucket,
  viewCounts,
  type TaskGroup,
  type ViewTask,
} from "../shared/views";
import type { ExportTables, Task } from "../shared/types";
import { exportFileSchema } from "../server/aven/run";

const NOW = Math.floor(Date.parse("2026-12-20T12:00:00Z") / 1000);
const TODAY = "2026-12-20";
const CONTEXT = { nowSeconds: NOW, today: TODAY };
const DAY_SECONDS = 86400;

const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const tables = fixture.tables;
const snapshot = build(tables, 7, new Date(NOW * 1000));
const projects = snapshot.projects;

const refs = (tasks: readonly Task[]) => tasks.map((task) => task.ref).sort();
const sectionRefs = (sections: readonly TaskGroup[]) =>
  sections.map((section) => [section.id, section.tasks.map((task) => task.ref)]);

function baseTask(overrides: Partial<ViewTask> = {}): ViewTask {
  const id = overrides.id ?? "SYN0000000000001";
  return {
    id,
    ref: overrides.ref ?? id,
    title: "Synthetic task",
    tags: [],
    projectId: "p-home",
    projectKey: "home",
    project: "Home",
    status: "todo",
    priority: "medium",
    isEpic: false,
    epicId: null,
    labels: [],
    metadata: {},
    availableAt: null,
    dueOn: null,
    queueActivityAt: "2026-12-19T12:00:00Z",
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-19T12:00:00Z",
    closedAt: null,
    blockedBy: 0,
    blocks: 0,
    hasConflict: false,
    conflictCount: 0,
    conflicts: [],
    attachments: [],
    description: "",
    notes: [],
    related: [],
    ...overrides,
  };
}

function isoIn(seconds: number) {
  return new Date((NOW + seconds) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

describe("view definitions", () => {
  it("keeps three primary tabs and grouped More views", () => {
    assert.deepEqual(
      VIEW_DEFS.map((def) => def.id),
      [...VIEW_IDS],
    );
    assert.deepEqual(
      PRIMARY_VIEWS.map((def) => def.label),
      ["Queue", "Ready", "Inbox"],
    );
    assert.deepEqual(
      MORE_VIEW_GROUPS.map((group) => group.title),
      ["Views", "Statuses & filters"],
    );
    assert.deepEqual(
      MORE_VIEW_GROUPS[0].items.map((def) => def.label),
      ["Upcoming", "Overdue", "Blocked", "Epics", "Done"],
    );
    assert.deepEqual(
      MORE_VIEW_GROUPS[1].items.map((def) => def.label),
      ["All", "Open", "Active", "Todo", "Backlog", "Conflicts"],
    );
    assert.equal(
      VIEW_DEFS.every((def) => def.more === (def.section !== "primary")),
      true,
    );
  });

  it("lists grouping and ordering controls with the wireframe labels", () => {
    assert.deepEqual(
      GROUP_DEFS.map((def) => [def.id, def.label]),
      [
        ["queue", "By queue"],
        ["epic", "By epic"],
        ["status", "By status"],
        ["priority", "By priority"],
        ["project", "By project"],
        ["none", "No grouping"],
      ],
    );
    assert.deepEqual(
      SORT_DEFS.map((def) => [def.id, def.label]),
      [
        ["queue", "Queue order"],
        ["priority", "Priority"],
        ["due", "Due date"],
        ["available", "Available"],
        ["created", "Created"],
        ["updated", "Updated"],
        ["project", "Project"],
        ["title", "Title"],
      ],
    );
  });

  it("guards persisted view, group and sort ids", () => {
    assert.equal(isViewId("queue"), true);
    assert.equal(isViewId("upcoming"), true);
    assert.equal(isViewId("nope"), false);
    assert.equal(isGroupId("epic"), true);
    assert.equal(isGroupId("labels"), false);
    assert.equal(isSortId("available"), true);
    assert.equal(isSortId("smart"), false);
  });
});

describe("view filters", () => {
  it("matches every Aven view on the fixture snapshot", () => {
    assert.deepEqual(
      refs(filterTasks(snapshot.tasks, "queue", CONTEXT)),
      [
        "HOM-A3F9",
        "HOM-B8H4",
        "HOM-C2N7",
        "HOM-D6P1",
        "HOM-R1M6",
        "HOM-S4B9",
        "HOM-V2H8",
        "WRK-H5W9",
        "WRK-J7M3",
        "WRK-K4T8",
        "WRK-Q8V2",
        "WRK-T7N3",
      ],
    );
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "ready", CONTEXT)), [
      "HOM-B8H4",
      "HOM-C2N7",
      "HOM-D6P1",
      "HOM-R1M6",
      "HOM-S4B9",
      "HOM-V2H8",
      "WRK-H5W9",
      "WRK-K4T8",
      "WRK-Q8V2",
      "WRK-T7N3",
    ]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "inbox", CONTEXT)), ["HOM-C2N7"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "upcoming", CONTEXT)), ["WRK-F4R8"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "overdue", CONTEXT)), ["WRK-H5W9", "WRK-J7M3"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "blocked", CONTEXT)), ["HOM-A3F9", "WRK-J7M3"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "epics", CONTEXT)), ["HOM-E7K2", "WRK-G9V3"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "done", CONTEXT)), ["HOM-L2Q7", "HOM-M9R1"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "active", CONTEXT)), [
      "HOM-B8H4",
      "HOM-S4B9",
      "WRK-H5W9",
      "WRK-Q8V2",
    ]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "todo", CONTEXT)), [
      "HOM-A3F9",
      "HOM-R1M6",
      "HOM-V2H8",
      "WRK-J7M3",
      "WRK-K4T8",
      "WRK-T7N3",
    ]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "backlog", CONTEXT)), ["HOM-D6P1"]);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "conflicts", CONTEXT)), ["WRK-Q8V2"]);

    const all = filterTasks(snapshot.tasks, "all", CONTEXT);
    assert.equal(all.length, 16);
    assert.ok(all.some((task) => task.status === "done"));
    assert.ok(all.some((task) => task.isEpic));
    assert.equal(filterTasks(snapshot.tasks, "open", CONTEXT).length, 14);
  });

  it("keeps blocked tasks in Queue and unblocked available work in Ready", () => {
    const byRef = new Map(snapshot.tasks.map((task) => [task.ref, task] as const));
    const blocked = byRef.get("HOM-A3F9")!;
    const ready = byRef.get("HOM-R1M6")!;
    assert.equal(blocked.blockedBy, 1);
    assert.equal(matchesView(blocked, "queue", CONTEXT), true);
    assert.equal(matchesView(blocked, "ready", CONTEXT), false);
    assert.equal(matchesView(blocked, "blocked", CONTEXT), true);
    assert.equal(matchesView(ready, "ready", CONTEXT), true);
    assert.equal(matchesView(byRef.get("HOM-E7K2")!, "queue", CONTEXT), false);
    assert.equal(matchesView(byRef.get("WRK-F4R8")!, "queue", CONTEXT), false);
    assert.equal(matchesView(byRef.get("HOM-L2Q7")!, "queue", CONTEXT), false);
  });

  it("excludes deleted rows and handles deferred availability", () => {
    const deleted = baseTask({ id: "DELETED1", deleted: true });
    const deferred = baseTask({
      id: "DEFERRED1",
      availableAt: isoIn(DAY_SECONDS * 3),
    });
    assert.equal(matchesView(deleted, "all", CONTEXT), false);
    assert.equal(matchesView(deferred, "queue", CONTEXT), false);
    assert.equal(matchesView(deferred, "ready", CONTEXT), false);
    assert.equal(matchesView(deferred, "all", CONTEXT), false);
    assert.equal(matchesView(deferred, "open", CONTEXT), false);
    assert.equal(matchesView(deferred, "upcoming", CONTEXT), true);
    assert.equal(isDeferred(deferred, NOW), true);
    assert.equal(isAvailableNow(deferred, NOW), false);
  });

  it("filters overdue and all views with late dates and closed tasks", () => {
    const overdue = baseTask({ id: "OVER", status: "todo", dueOn: "2026-12-19" });
    const dueToday = baseTask({ id: "TODAY", status: "todo", dueOn: TODAY });
    const done = baseTask({ id: "DONE", status: "done", closedAt: "2026-12-18T00:00:00Z" });
    const future = baseTask({ id: "FUTURE", availableAt: isoIn(3600) });
    const tasks = [overdue, dueToday, done, future];
    assert.deepEqual(refs(filterTasks(tasks, "overdue", CONTEXT)), ["OVER"]);
    assert.deepEqual(refs(filterTasks(tasks, "all", CONTEXT)), ["DONE", "OVER", "TODAY"]);
    assert.deepEqual(refs(filterTasks(tasks, "open", CONTEXT)), ["OVER", "TODAY"]);
    assert.equal(dueDayDiff(overdue, TODAY), -1);
    assert.equal(dueDayDiff(dueToday, TODAY), 0);
    assert.equal(dueDayDiff(baseTask({ dueOn: "not-a-date" }), TODAY), null);
    assert.equal(isTerminal(done), true);
  });
});

describe("counts", () => {
  it("counts every view on the fixture snapshot", () => {
    assert.deepEqual(viewCounts(snapshot.tasks, CONTEXT), {
      queue: 12,
      ready: 10,
      inbox: 1,
      upcoming: 1,
      overdue: 2,
      blocked: 2,
      epics: 2,
      done: 2,
      all: 16,
      open: 14,
      active: 4,
      todo: 6,
      backlog: 1,
      conflicts: 1,
    });
    assert.equal(countTasks(snapshot.tasks, "queue", CONTEXT), 12);
  });

  it("counts respect search and hidden projects by key or id", () => {
    assert.deepEqual(viewCounts(snapshot.tasks, { ...CONTEXT, search: "garden gate" }), {
      queue: 1,
      ready: 1,
      inbox: 0,
      upcoming: 0,
      overdue: 0,
      blocked: 0,
      epics: 0,
      done: 0,
      all: 1,
      open: 1,
      active: 0,
      todo: 1,
      backlog: 0,
      conflicts: 0,
    });

    assert.deepEqual(viewCounts(snapshot.tasks, { ...CONTEXT, hiddenProjects: ["home"] }), {
      queue: 5,
      ready: 4,
      inbox: 0,
      upcoming: 1,
      overdue: 2,
      blocked: 1,
      epics: 1,
      done: 0,
      all: 6,
      open: 6,
      active: 2,
      todo: 3,
      backlog: 0,
      conflicts: 1,
    });

    const hiddenById = viewCounts(snapshot.tasks, {
      ...CONTEXT,
      hiddenProjects: new Set(["PRJWORK000000002"]),
    });
    assert.deepEqual(hiddenById, {
      queue: 7,
      ready: 6,
      inbox: 1,
      upcoming: 0,
      overdue: 0,
      blocked: 1,
      epics: 1,
      done: 2,
      all: 10,
      open: 8,
      active: 2,
      todo: 3,
      backlog: 1,
      conflicts: 0,
    });

    assert.equal(
      viewCounts(snapshot.tasks, { ...CONTEXT, search: "garden", hiddenProjects: ["home"] }).queue,
      0,
    );
    assert.equal(
      viewCounts(snapshot.tasks, { ...CONTEXT, search: "garden", hiddenProjects: ["work"] }).queue,
      1,
    );
  });

  it("threads include predicates through counts and filters", () => {
    const options = {
      ...CONTEXT,
      include: (task: Task) => task.projectKey === "home",
    };
    assert.equal(countTasks(snapshot.tasks, "queue", options), 7);
    assert.deepEqual(refs(filterTasks(snapshot.tasks, "queue", options)), [
      "HOM-A3F9",
      "HOM-B8H4",
      "HOM-C2N7",
      "HOM-D6P1",
      "HOM-R1M6",
      "HOM-S4B9",
      "HOM-V2H8",
    ]);
  });
});

describe("grouping", () => {
  it("groups by Aven queue bands in order with labels and counts only", () => {
    const sections = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "queue",
      group: "queue",
      sort: "queue",
    });
    assert.deepEqual(sectionRefs(sections), [
      ["needs-action", ["HOM-B8H4", "WRK-Q8V2", "WRK-H5W9", "HOM-S4B9"]],
      ["available", ["HOM-R1M6"]],
      ["focus", ["WRK-T7N3"]],
      ["triage", ["HOM-C2N7"]],
      ["blocked", ["HOM-A3F9", "WRK-J7M3"]],
      ["later", ["WRK-K4T8", "HOM-V2H8", "HOM-D6P1"]],
    ]);
    assert.deepEqual(
      sections.map((section) => section.label),
      ["Needs action", "Available", "Focus", "Triage", "Blocked", "Later"],
    );
    assert.equal(
      sections.every((section) => !("hint" in section)),
      true,
    );
    assert.equal(
      sections.flatMap((section) => section.tasks).some((task) => task.isEpic),
      false,
    );
  });

  it("excludes epics from queue grouping outside the Epics view", () => {
    const allQueue = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "queue",
      sort: "queue",
    });
    const labels = allQueue.map((section) => section.label);
    assert.equal(labels.includes("Epics"), false);
    assert.equal(
      allQueue.flatMap((section) => section.tasks).some((task) => task.isEpic),
      false,
    );
    assert.equal(labels.includes("Done"), true);
    assert.equal(labels.includes("Canceled"), true);

    const epics = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "epics",
      group: "queue",
      sort: "queue",
    });
    assert.deepEqual(sectionRefs(epics), [["epics", ["HOM-E7K2", "WRK-G9V3"]]]);
    assert.equal(epics[0]!.label, "Epics");
  });

  it("buckets Upcoming tasks by availability when grouped by Queue", () => {
    const rows = [
      baseTask({ id: "A", ref: "A", title: "A", priority: "urgent", availableAt: isoIn(10 * 3600) }),
      baseTask({ id: "B", ref: "B", title: "B", priority: "low", availableAt: isoIn(2 * 3600) }),
      baseTask({ id: "C", ref: "C", title: "C", priority: "high", availableAt: isoIn(3 * DAY_SECONDS) }),
      baseTask({ id: "D", ref: "D", title: "D", priority: "medium", availableAt: isoIn(6 * DAY_SECONDS) }),
      baseTask({ id: "E", ref: "E", title: "E", priority: "low", availableAt: isoIn(10 * DAY_SECONDS) }),
    ];
    const byQueue = buildSections(rows, {
      ...CONTEXT,
      view: "upcoming",
      group: "queue",
      sort: "queue",
    });
    assert.deepEqual(
      byQueue.map((section) => section.label),
      UPCOMING_BUCKET_DEFS.map((def) => def.label),
    );
    assert.deepEqual(byQueue.map((section) => section.upcoming), ["tomorrow", "week", "later"]);
    assert.deepEqual(sectionRefs(byQueue), [
      ["upcoming-tomorrow", ["B", "A"]],
      ["upcoming-week", ["C", "D"]],
      ["upcoming-later", ["E"]],
    ]);

    const byPriority = buildSections(rows, {
      ...CONTEXT,
      view: "upcoming",
      group: "queue",
      sort: "priority",
    });
    assert.deepEqual(sectionRefs(byPriority), [
      ["upcoming-tomorrow", ["A", "B"]],
      ["upcoming-week", ["C", "D"]],
      ["upcoming-later", ["E"]],
    ]);
  });

  it("splits Upcoming buckets at 1 day and 7 days", () => {
    assert.equal(upcomingBucket(baseTask({ availableAt: isoIn(DAY_SECONDS) }), NOW), "tomorrow");
    assert.equal(upcomingBucket(baseTask({ availableAt: isoIn(DAY_SECONDS + 1) }), NOW), "week");
    assert.equal(upcomingBucket(baseTask({ availableAt: isoIn(7 * DAY_SECONDS) }), NOW), "week");
    assert.equal(upcomingBucket(baseTask({ availableAt: isoIn(7 * DAY_SECONDS + 1) }), NOW), "later");
    assert.equal(upcomingBucket(baseTask({ availableAt: isoIn(0) }), NOW), null);
    assert.equal(upcomingBucket(baseTask({ availableAt: null }), NOW), null);
  });

  it("groups by epic with epic pill sections and No epic last", () => {
    const sections = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "epic",
      sort: "queue",
      projects,
    });
    assert.equal(sections[0]!.kind, "epic");
    assert.equal(sections[0]!.epic?.ref, "HOM-E7K2");
    assert.deepEqual(sectionRefs(sections)[0], ["epic-E7K2Q9M4R1T8X3P6", ["HOM-A3F9", "HOM-D6P1"]]);
    assert.equal(sections.at(-1)!.kind, "no-epic");
    assert.equal(sections.at(-1)!.label, "No epic");
    assert.equal(
      sections.at(-1)!.tasks.some((task) => task.isEpic || task.epicId !== null),
      false,
    );

    const epics = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "epics",
      group: "epic",
      sort: "queue",
    });
    assert.deepEqual(sectionRefs(epics), [["epics", ["HOM-E7K2", "WRK-G9V3"]]]);
  });

  it("orders epic sections by status, priority then title", () => {
    const epics = [
      baseTask({ id: "EP1", ref: "E1", title: "Beta", isEpic: true, status: "active", priority: "medium" }),
      baseTask({ id: "EP2", ref: "E2", title: "Alpha", isEpic: true, status: "todo", priority: "urgent" }),
      baseTask({ id: "EP3", ref: "E3", title: "Gamma", isEpic: true, status: "active", priority: "urgent" }),
      baseTask({ id: "EP4", ref: "E4", title: "Delta", isEpic: true, status: "active", priority: "urgent" }),
    ];
    const children = [
      baseTask({ id: "C1", ref: "C1", title: "Child 1", epicId: "EP1" }),
      baseTask({ id: "C2", ref: "C2", title: "Child 2", epicId: "EP2" }),
      baseTask({ id: "C3", ref: "C3", title: "Child 3", epicId: "EP3" }),
      baseTask({ id: "C4", ref: "C4", title: "Child 4", epicId: "EP4" }),
      baseTask({ id: "C5", ref: "C5", title: "Unlinked" }),
    ];
    const all = [...epics, ...children];
    const sections = buildSections(all, {
      ...CONTEXT,
      view: "open",
      group: "epic",
      sort: "queue",
    });
    assert.deepEqual(
      sections.map((section) => section.epic?.ref ?? section.label),
      ["E4", "E3", "E1", "E2", "No epic"],
    );
  });

  it("groups by status, priority, project and none", () => {
    const byStatus = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "status",
      sort: "queue",
    });
    assert.deepEqual(
      byStatus.map((section) => section.label),
      ["Active", "Todo", "Inbox", "Backlog", "Done", "Canceled"],
    );
    assert.equal(
      byStatus.every((section) => section.tasks.every((task) => task.status === section.id.slice(7))),
      true,
    );
    assert.deepEqual(
      byStatus.map((section) => section.id.slice(7)),
      ["active", "todo", "inbox", "backlog", "done", "canceled"],
    );

    const byPriority = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "priority",
      sort: "queue",
    });
    assert.deepEqual(
      byPriority.map((section) => section.label),
      ["Urgent", "High", "Medium", "Low", "None"],
    );
    assert.deepEqual(byPriority[0]!.tasks.map((task) => task.ref), ["HOM-B8H4"]);

    const byProject = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "project",
      sort: "queue",
      projects,
    });
    assert.deepEqual(
      byProject.map((section) => [section.label, section.project?.key]),
      [
        ["Home", "home"],
        ["Work", "work"],
      ],
    );
    assert.equal(
      byProject.every((section) =>
        section.tasks.every((task) => task.projectId === section.project?.id),
      ),
      true,
    );

    const extra = [
      baseTask({ id: "EXTRA1", projectId: "p-extra", projectKey: "extra", project: "Extra" }),
      baseTask({
        id: "HOME1",
        projectId: "PRJHOME000000001",
        projectKey: "home",
        project: "Home",
      }),
    ];
    const withExtra = groupTasks(sortTasks(extra, "queue", CONTEXT), "project", "open", {
      ...CONTEXT,
      projects,
    });
    assert.deepEqual(
      withExtra.map((section) => section.label),
      ["Home", "Extra"],
    );

    const none = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "none",
      sort: "queue",
    });
    assert.equal(none.length, 1);
    assert.equal(none[0]!.kind, "flat");
    assert.equal(none[0]!.label, "");
    assert.equal(none[0]!.tasks.length, 14);
    assert.equal(none[0]!.tasks.some((task) => task.isEpic), false);

    const epicsNone = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "epics",
      group: "none",
      sort: "queue",
    });
    assert.deepEqual(refs(epicsNone[0]!.tasks as Task[]), ["HOM-E7K2", "WRK-G9V3"]);

    const epicsStatus = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "epics",
      group: "status",
      sort: "queue",
    });
    assert.deepEqual(
      epicsStatus.map((section) => [section.label, section.tasks.map((task) => task.ref)]),
      [["Active", ["HOM-E7K2", "WRK-G9V3"]]],
    );
  });

  it("returns no sections for empty views", () => {
    assert.deepEqual(
      buildSections([], { ...CONTEXT, view: "queue", group: "queue", sort: "queue" }),
      [],
    );
    assert.deepEqual(buildSections([], { ...CONTEXT, view: "all", group: "none", sort: "queue" }), []);
  });
});

describe("ordering and search", () => {
  it("orders Queue rows by band and attention score", () => {
    const [section] = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "queue",
      group: "none",
      sort: "queue",
    });
    assert.deepEqual(
      section!.tasks.map((task) => task.ref),
      [
        "HOM-B8H4",
        "WRK-Q8V2",
        "WRK-H5W9",
        "HOM-S4B9",
        "HOM-R1M6",
        "WRK-T7N3",
        "HOM-C2N7",
        "HOM-A3F9",
        "WRK-J7M3",
        "WRK-K4T8",
        "HOM-V2H8",
        "HOM-D6P1",
      ],
    );
  });

  it("orders Done newest first under Queue order", () => {
    const [section] = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "done",
      group: "none",
      sort: "queue",
    });
    assert.deepEqual(section!.tasks.map((task) => task.ref), ["HOM-L2Q7", "HOM-M9R1"]);
  });

  it("sorts by priority, due date, available, created, updated, project and title", () => {
    const [priority] = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "queue",
      group: "none",
      sort: "priority",
    });
    assert.equal(priority!.tasks[0]!.ref, "HOM-B8H4");
    assert.deepEqual(
      priority!.tasks.slice(1, 5).map((task) => [task.priority, task.ref]),
      [
        ["high", "HOM-A3F9"],
        ["high", "WRK-T7N3"],
        ["low", "WRK-K4T8"],
        ["low", "HOM-D6P1"],
      ],
    );

    const [due] = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "all",
      group: "none",
      sort: "due",
    });
    assert.deepEqual(
      due!.tasks.slice(0, 5).map((task) => task.ref),
      ["WRK-H5W9", "WRK-J7M3", "HOM-B8H4", "HOM-A3F9", "HOM-C2N7"],
    );
    assert.equal(due!.tasks.slice(5).every((task) => task.dueOn === null), true);

    const rows = [
      baseTask({ id: "S1", ref: "S1", title: "beta", availableAt: isoIn(7200), priority: "low" }),
      baseTask({ id: "S2", ref: "S2", title: "Alpha", availableAt: null, priority: "urgent" }),
      baseTask({
        id: "S3",
        ref: "S3",
        title: "gamma",
        availableAt: isoIn(-3600),
        priority: "high",
        project: "Work",
        projectKey: "work",
        projectId: "p-work",
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-10T00:00:00Z",
      }),
      baseTask({
        id: "S4",
        ref: "S4",
        title: "Delta",
        availableAt: isoIn(3600),
        priority: "medium",
        project: "Home",
        projectKey: "home",
        projectId: "p-home",
        createdAt: "2026-12-02T00:00:00Z",
        updatedAt: "2026-12-18T00:00:00Z",
      }),
    ];
    const available = sortTasks(rows, "available", CONTEXT);
    assert.deepEqual(
      available.map((task) => task.id),
      ["S2", "S3", "S4", "S1"],
    );
    assert.deepEqual(
      sortTasks(rows, "created", CONTEXT).map((task) => task.id),
      ["S3", "S4", "S1", "S2"],
    );
    assert.deepEqual(
      sortTasks(rows, "updated", CONTEXT).map((task) => task.id),
      ["S1", "S2", "S4", "S3"],
    );
    assert.deepEqual(
      sortTasks(rows, "project", CONTEXT).map((task) => task.id),
      ["S2", "S1", "S4", "S3"],
    );
    assert.deepEqual(
      sortTasks(rows, "title", CONTEXT).map((task) => task.id),
      ["S2", "S1", "S4", "S3"],
    );
    assert.equal(availableAtSeconds(rows[0]!), NOW + 7200);
    assert.equal(sortTasks(rows, "title", CONTEXT).length, rows.length);
  });

  it("searches refs, titles, labels, metadata, project, epic, notes and attachments", () => {
    const byRef = new Map(snapshot.tasks.map((task) => [task.id, task] as const));
    const layout = byRef.get("A3F9D2L7P4W8N6C1")!;
    const quotes = byRef.get("B8H4S6V2Y9J3Q5M7")!;
    const epic = byRef.get("G9V3M7B2S6C8X4L1")!;

    assert.equal(matchesSearch(layout, "hom-a3f9"), true);
    assert.equal(matchesSearch(layout, "plan layout"), true);
    assert.equal(matchesSearch(quotes, "contractor"), true);
    assert.equal(matchesSearch(layout, "26hom"), true);
    assert.equal(matchesSearch(layout, "budget"), true);
    assert.equal(matchesSearch(layout, "a$18,000"), true);
    assert.equal(matchesSearch(layout, "sink"), true);
    assert.equal(matchesSearch(layout, "electrician"), true);
    assert.equal(matchesSearch(layout, "renovation"), true);
    assert.equal(matchesSearch(layout, "Work"), false);
    assert.equal(matchesSearch(byRef.get("F4R8T2Q6N1Y7K3W9")!, "q1 planning", epic), true);
    assert.equal(matchesSearch(layout, "layout.png"), true);
    assert.equal(matchesSearch(quotes, "quote-photo.jpg"), true);
    assert.equal(matchesSearch(layout, "old-sketch.png"), false);

    const withAttachment = baseTask({
      attachments: [
        {
          attachmentId: "att-1",
          taskId: "SYN0000000000001",
          sha256: "abc",
          byteSize: 10,
          mediaType: "image/png",
          filename: "moodboard.png",
          altText: "Kitchen moodboard",
          width: 100,
          height: 80,
          createdAt: "2026-12-19T00:00:00Z",
        },
      ],
    });
    assert.equal(matchesSearch(withAttachment, "moodboard"), true);
    assert.equal(matchesSearch(withAttachment, "kitchen moodboard"), true);

    const deferredEpic = filterTasks(snapshot.tasks, "upcoming", {
      ...CONTEXT,
      search: "Q1 planning",
    });
    assert.deepEqual(refs(deferredEpic), ["WRK-F4R8"]);
    assert.equal(matchesSearch(layout, "   "), true);
  });

  it("combines search with queue grouping for the active view", () => {
    const sections = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "queue",
      group: "queue",
      sort: "queue",
      search: "renovation",
    });
    assert.deepEqual(sectionRefs(sections), [
      ["needs-action", ["HOM-B8H4"]],
      ["blocked", ["HOM-A3F9"]],
      ["later", ["HOM-D6P1"]],
    ]);
  });
});

describe("helpers", () => {
  it("computes epic rollups per epic id", () => {
    const rollups = epicRollups(snapshot.tasks);
    assert.deepEqual(rollups.get("E7K2Q9M4R1T8X3P6"), {
      total: 2,
      open: 2,
      done: 0,
      canceled: 0,
    });
    assert.deepEqual(rollups.get("G9V3M7B2S6C8X4L1"), {
      total: 1,
      open: 1,
      done: 0,
      canceled: 0,
    });

    const synthetic = [
      baseTask({ id: "E", isEpic: true }),
      baseTask({ id: "C1", epicId: "E", status: "done" }),
      baseTask({ id: "C2", epicId: "E", status: "canceled" }),
      baseTask({ id: "C3", epicId: "E", status: "active" }),
    ];
    assert.deepEqual(epicRollups(synthetic).get("E"), {
      total: 3,
      open: 1,
      done: 1,
      canceled: 1,
    });
  });

  it("formats local dates and exposes availability helpers", () => {
    assert.equal(localDateString(NOW), "2026-12-20");
    assert.equal(availableAtSeconds(baseTask({ availableAt: "2026-12-20T08:00:00Z" })), NOW - 4 * 3600);
    assert.equal(availableAtSeconds(baseTask({ availableAt: "" })), null);
    assert.equal(availableAtSeconds(baseTask({ availableAt: "nonsense" })), null);
    assert.equal(isAvailableNow(baseTask({ availableAt: "nonsense" }), NOW), false);
  });

  it("does not mutate the input list while sorting", () => {
    const input: ViewTask[] = [
      baseTask({ id: "B", title: "B" }),
      baseTask({ id: "A", title: "A" }),
    ];
    const sorted = sortTasks(input, "title", CONTEXT);
    assert.deepEqual(input.map((task) => task.id), ["B", "A"]);
    assert.deepEqual(sorted.map((task) => task.id), ["A", "B"]);
  });

  it("uses fixture tables as typed export tables", () => {
    const typed: ExportTables = tables;
    assert.equal(typed.tasks.length, 19);
    assert.equal(snapshot.projects.length, 2);
  });
});
