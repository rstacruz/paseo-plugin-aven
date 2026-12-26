import {
  QUEUE_BAND_DEFS,
  compareQueue,
  queueMeta,
  unixSeconds,
  type QueueBand,
  type QueueContext,
} from "./queue";
import { isOpenStatus, type Project, type Task, type TaskPriority, type TaskStatus } from "./types";

/** Snapshot tasks plus an optional deleted flag for callers that filter raw rows. */
export type ViewTask = Task & { deleted?: boolean };

export const VIEW_IDS = [
  "queue",
  "ready",
  "inbox",
  "upcoming",
  "overdue",
  "blocked",
  "epics",
  "done",
  "all",
  "open",
  "active",
  "todo",
  "backlog",
  "conflicts",
] as const;
export type ViewId = (typeof VIEW_IDS)[number];

export type ViewSection = "primary" | "views" | "status";

export interface ViewDef {
  readonly id: ViewId;
  readonly label: string;
  readonly section: ViewSection;
  readonly more: boolean;
  readonly about: string;
}

export const DEFAULT_VIEW_ID: ViewId = "queue";
export const DEFAULT_GROUP_ID = "queue";
export const DEFAULT_SORT_ID = "queue";

export const VIEW_DEFS: readonly ViewDef[] = [
  {
    id: "queue",
    label: "Queue",
    section: "primary",
    more: false,
    about: "Open tasks available now; Queue bands by default; excludes epics",
  },
  {
    id: "ready",
    label: "Ready",
    section: "primary",
    more: false,
    about: "Unblocked and available, including Inbox and Backlog",
  },
  {
    id: "inbox",
    label: "Inbox",
    section: "primary",
    more: false,
    about: "Captured, not yet decided",
  },
  {
    id: "upcoming",
    label: "Upcoming",
    section: "views",
    more: true,
    about: "Deferred tasks, by when they become available",
  },
  {
    id: "overdue",
    label: "Overdue",
    section: "views",
    more: true,
    about: "Past due and available now",
  },
  {
    id: "blocked",
    label: "Blocked",
    section: "views",
    more: true,
    about: "Waiting on open dependencies",
  },
  {
    id: "epics",
    label: "Epics",
    section: "views",
    more: true,
    about: "Open epics",
  },
  {
    id: "done",
    label: "Done",
    section: "views",
    more: true,
    about: "Done and canceled, newest first",
  },
  {
    id: "all",
    label: "All",
    section: "status",
    more: true,
    about: "All available tasks, including closed",
  },
  {
    id: "open",
    label: "Open",
    section: "status",
    more: true,
    about: "All unfinished, available work",
  },
  {
    id: "active",
    label: "Active",
    section: "status",
    more: true,
    about: "Non-epic work in progress",
  },
  {
    id: "todo",
    label: "Todo",
    section: "status",
    more: true,
    about: "Non-epic committed work",
  },
  {
    id: "backlog",
    label: "Backlog",
    section: "status",
    more: true,
    about: "Non-epic work saved for later",
  },
  {
    id: "conflicts",
    label: "Conflicts",
    section: "status",
    more: true,
    about: "Tasks with sync conflicts",
  },
];

const VIEW_DEF_BY_ID = Object.fromEntries(VIEW_DEFS.map((def) => [def.id, def])) as Record<
  ViewId,
  ViewDef
>;

export const PRIMARY_VIEWS: readonly ViewDef[] = VIEW_DEFS.filter((def) => def.section === "primary");

export interface ViewGroupDef {
  readonly title: string;
  readonly section: ViewSection;
  readonly items: readonly ViewDef[];
}

export const MORE_VIEW_GROUPS: readonly ViewGroupDef[] = [
  { title: "Views", section: "views", items: VIEW_DEFS.filter((def) => def.section === "views") },
  { title: "Statuses & filters", section: "status", items: VIEW_DEFS.filter((def) => def.section === "status") },
];

export function isViewId(value: string): value is ViewId {
  return Object.hasOwn(VIEW_DEF_BY_ID, value);
}

export function viewDef(id: ViewId) {
  return VIEW_DEF_BY_ID[id] ?? VIEW_DEFS[0]!;
}

export const GROUP_IDS = ["queue", "epic", "status", "priority", "project", "none"] as const;
export type GroupId = (typeof GROUP_IDS)[number];

export interface GroupDef {
  readonly id: GroupId;
  readonly label: string;
}

export const GROUP_DEFS: readonly GroupDef[] = [
  { id: "queue", label: "By queue" },
  { id: "epic", label: "By epic" },
  { id: "status", label: "By status" },
  { id: "priority", label: "By priority" },
  { id: "project", label: "By project" },
  { id: "none", label: "No grouping" },
];

const GROUP_DEF_BY_ID = Object.fromEntries(GROUP_DEFS.map((def) => [def.id, def])) as Record<
  GroupId,
  GroupDef
>;

export function isGroupId(value: string): value is GroupId {
  return Object.hasOwn(GROUP_DEF_BY_ID, value);
}

export const SORT_IDS = ["queue", "priority", "due", "available", "created", "updated", "project", "title"] as const;
export type SortId = (typeof SORT_IDS)[number];

export interface SortDef {
  readonly id: SortId;
  readonly label: string;
}

export const SORT_DEFS: readonly SortDef[] = [
  { id: "queue", label: "Queue order" },
  { id: "priority", label: "Priority" },
  { id: "due", label: "Due date" },
  { id: "available", label: "Available" },
  { id: "created", label: "Created" },
  { id: "updated", label: "Updated" },
  { id: "project", label: "Project" },
  { id: "title", label: "Title" },
];

const SORT_DEF_BY_ID = Object.fromEntries(SORT_DEFS.map((def) => [def.id, def])) as Record<
  SortId,
  SortDef
>;

export function isSortId(value: string): value is SortId {
  return Object.hasOwn(SORT_DEF_BY_ID, value);
}

export const STATUS_GROUP_ORDER: readonly TaskStatus[] = ["active", "todo", "inbox", "backlog", "done", "canceled"];
export const PRIORITY_GROUP_ORDER: readonly TaskPriority[] = ["urgent", "high", "medium", "low", "none"];
export const EPIC_GROUP_STATUS_ORDER: readonly TaskStatus[] = ["active", "todo", "inbox", "backlog"];

const STATUS_LABELS: Record<TaskStatus, string> = {
  inbox: "Inbox",
  backlog: "Backlog",
  todo: "Todo",
  active: "Active",
  done: "Done",
  canceled: "Canceled",
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
  none: "None",
};

export const UPCOMING_BUCKET_DEFS = [
  { id: "tomorrow", label: "Tomorrow or sooner" },
  { id: "week", label: "Next 7 days" },
  { id: "later", label: "Later" },
] as const;
export type UpcomingBucketId = (typeof UPCOMING_BUCKET_DEFS)[number]["id"];

const DAY_SECONDS = 86400;

export function localDateString(nowSeconds = Math.floor(Date.now() / 1000)) {
  const date = new Date(nowSeconds * 1000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

function ymdToDayNumber(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  const match = YMD.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.trunc(date.getTime() / (DAY_SECONDS * 1000));
}

export function dueDayDiff(task: Pick<ViewTask, "dueOn">, today: string) {
  const due = ymdToDayNumber(task.dueOn);
  const base = ymdToDayNumber(today);
  if (due === null || base === null) return null;
  return due - base;
}

export function availableAtSeconds(task: Pick<ViewTask, "availableAt">) {
  const raw = task.availableAt?.trim() ?? "";
  if (raw.length === 0) return null;
  return unixSeconds(raw);
}

export function isAvailableNow(task: Pick<ViewTask, "availableAt">, nowSeconds: number) {
  const raw = task.availableAt?.trim() ?? "";
  if (raw.length === 0) return true;
  const at = unixSeconds(raw);
  return at !== null && at <= nowSeconds;
}

export function isDeferred(task: Pick<ViewTask, "availableAt">, nowSeconds: number) {
  const raw = task.availableAt?.trim() ?? "";
  if (raw.length === 0) return false;
  const at = unixSeconds(raw);
  return at !== null && at > nowSeconds;
}

export function upcomingBucket(
  task: Pick<ViewTask, "availableAt">,
  nowSeconds: number,
): UpcomingBucketId | null {
  const at = availableAtSeconds(task);
  if (at === null || at <= nowSeconds) return null;
  const remaining = at - nowSeconds;
  if (remaining <= DAY_SECONDS) return "tomorrow";
  if (remaining <= 7 * DAY_SECONDS) return "week";
  return "later";
}

export function isTerminal(task: Pick<ViewTask, "status">) {
  return task.status === "done" || task.status === "canceled";
}

export interface ViewContext extends QueueContext {
  readonly tasksById?: ReadonlyMap<string, Task>;
}

export interface ViewFilterOptions extends ViewContext {
  /** Search needle across ref, title, labels, metadata, project, epic, notes, attachments. */
  readonly search?: string;
  /** Hidden project keys or ids. Empty or omitted means every project is visible. */
  readonly hiddenProjects?: Iterable<string> | ReadonlySet<string>;
  /** Extra filter for future facets (label, priority, metadata). */
  readonly include?: (task: Task) => boolean;
  readonly nowSeconds?: number;
  readonly today?: string;
}

interface PreparedFilter {
  readonly nowSeconds: number;
  readonly today: string;
  readonly tasksById: ReadonlyMap<string, ViewTask>;
  readonly hidden: ReadonlySet<string> | null;
  readonly needle: string;
  readonly include: ((task: Task) => boolean) | undefined;
}

function resolveFilter(tasks: readonly ViewTask[], options: ViewFilterOptions): PreparedFilter {
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const today = options.today ?? localDateString(nowSeconds);
  const tasksById =
    options.tasksById ?? new Map<string, ViewTask>(tasks.map((task) => [task.id, task] as const));
  const hidden =
    options.hiddenProjects === undefined ? null : new Set(options.hiddenProjects);
  return {
    nowSeconds,
    today,
    tasksById,
    hidden: hidden !== null && hidden.size > 0 ? hidden : null,
    needle: (options.search ?? "").trim().toLowerCase(),
    include: options.include,
  };
}

function isHiddenProject(task: ViewTask, hidden: ReadonlySet<string>) {
  return hidden.has(task.projectKey) || hidden.has(task.projectId);
}

function epicFor(task: ViewTask, tasksById: ReadonlyMap<string, ViewTask>) {
  if (task.epicId === null) return undefined;
  return tasksById.get(task.epicId);
}

export function searchText(task: Task, epic?: Task | null) {
  const parts: (string | null | undefined)[] = [
    task.ref,
    task.title,
    task.project,
    task.projectKey,
    task.projectId,
    ...task.tags,
    ...task.labels,
    task.description,
  ];
  if (epic !== undefined && epic !== null) {
    parts.push(epic.ref, epic.title, ...epic.tags);
  }
  for (const [key, value] of Object.entries(task.metadata)) {
    parts.push(key, value);
  }
  for (const note of task.notes) {
    parts.push(note.body);
  }
  for (const related of task.related) {
    parts.push(related.ref, related.title);
  }
  for (const attachment of task.attachments) {
    parts.push(attachment.filename, attachment.altText);
  }
  for (const conflict of task.conflicts) {
    parts.push(conflict.field, conflict.localValue, conflict.remoteValue);
  }
  return parts
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join("\n")
    .toLowerCase();
}

export function matchesSearch(task: Task, query: string, epic?: Task | null) {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return searchText(task, epic).includes(needle);
}

/** Aven view filter semantics; deleted and deferred rows follow queue rules. */
export function matchesView(task: ViewTask, view: ViewId, context: QueueContext = {}) {
  if (task.deleted === true) return false;
  const nowSeconds = context.nowSeconds ?? Math.floor(Date.now() / 1000);
  const today = context.today ?? localDateString(nowSeconds);
  const open = isOpenStatus(task.status);
  const available = isAvailableNow(task, nowSeconds);
  const visibleOpen = open && available;

  switch (view) {
    case "queue":
      return visibleOpen && !task.isEpic;
    case "ready":
      return visibleOpen && !task.isEpic && task.blockedBy === 0;
    case "inbox":
      return visibleOpen && !task.isEpic && task.status === "inbox";
    case "upcoming":
      return open && isDeferred(task, nowSeconds);
    case "overdue": {
      if (!visibleOpen || task.isEpic) return false;
      const diff = dueDayDiff(task, today);
      return diff !== null && diff < 0;
    }
    case "blocked":
      return visibleOpen && !task.isEpic && task.blockedBy > 0;
    case "epics":
      return visibleOpen && task.isEpic;
    case "done":
      return isTerminal(task);
    case "all":
      return available;
    case "open":
      return visibleOpen;
    case "active":
      return visibleOpen && !task.isEpic && task.status === "active";
    case "todo":
      return visibleOpen && !task.isEpic && task.status === "todo";
    case "backlog":
      return visibleOpen && !task.isEpic && task.status === "backlog";
    case "conflicts":
      return task.hasConflict;
  }
}

export function filterTasks<T extends ViewTask>(
  tasks: readonly T[],
  view: ViewId,
  options: ViewFilterOptions = {},
) {
  const prep = resolveFilter(tasks, options);
  const context: QueueContext = { nowSeconds: prep.nowSeconds, today: prep.today };
  const result: T[] = [];
  for (const task of tasks) {
    if (!matchesView(task, view, context)) continue;
    if (prep.hidden !== null && isHiddenProject(task, prep.hidden)) continue;
    if (prep.include !== undefined && !prep.include(task)) continue;
    if (prep.needle.length > 0 && !matchesSearch(task, prep.needle, epicFor(task, prep.tasksById))) continue;
    result.push(task);
  }
  return result;
}

export function countTasks(
  tasks: readonly ViewTask[],
  view: ViewId,
  options: ViewFilterOptions = {},
) {
  const prep = resolveFilter(tasks, options);
  const context: QueueContext = { nowSeconds: prep.nowSeconds, today: prep.today };
  let count = 0;
  for (const task of tasks) {
    if (!matchesView(task, view, context)) continue;
    if (prep.hidden !== null && isHiddenProject(task, prep.hidden)) continue;
    if (prep.include !== undefined && !prep.include(task)) continue;
    if (prep.needle.length > 0 && !matchesSearch(task, prep.needle, epicFor(task, prep.tasksById))) continue;
    count++;
  }
  return count;
}

/** Counts for every tab and More menu item; respects search, project filter and include. */
export function viewCounts(
  tasks: readonly ViewTask[],
  options: ViewFilterOptions = {},
) {
  const prep = resolveFilter(tasks, options);
  const context: QueueContext = { nowSeconds: prep.nowSeconds, today: prep.today };
  const counts = Object.fromEntries(VIEW_IDS.map((id) => [id, 0])) as Record<ViewId, number>;
  for (const task of tasks) {
    if (prep.hidden !== null && isHiddenProject(task, prep.hidden)) continue;
    if (prep.include !== undefined && !prep.include(task)) continue;
    if (prep.needle.length > 0 && !matchesSearch(task, prep.needle, epicFor(task, prep.tasksById))) continue;
    for (const view of VIEW_IDS) {
      if (matchesView(task, view, context)) counts[view]++;
    }
  }
  return counts;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

function compareText(a: string, b: string) {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  if (left !== right) return left < right ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareId(a: Pick<Task, "id">, b: Pick<Task, "id">) {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

function compareTimestampDesc(a: string, b: string) {
  const left = unixSeconds(a) ?? 0;
  const right = unixSeconds(b) ?? 0;
  if (left === right) return 0;
  return right - left;
}

function dueDateValue(task: Pick<Task, "dueOn">) {
  return ymdToDayNumber(task.dueOn) === null ? null : task.dueOn!.trim();
}

function comparePriority(a: ViewTask, b: ViewTask) {
  const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (rank !== 0) return rank;
  const dueA = dueDateValue(a);
  const dueB = dueDateValue(b);
  if (dueA !== dueB) {
    if (dueA === null) return 1;
    if (dueB === null) return -1;
    return dueA < dueB ? -1 : 1;
  }
  const updated = compareTimestampDesc(a.updatedAt, b.updatedAt);
  if (updated !== 0) return updated;
  return compareId(a, b);
}

function compareDue(a: ViewTask, b: ViewTask) {
  const dueA = dueDateValue(a);
  const dueB = dueDateValue(b);
  if (dueA !== dueB) {
    if (dueA === null) return 1;
    if (dueB === null) return -1;
    return dueA < dueB ? -1 : 1;
  }
  const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (rank !== 0) return rank;
  const updated = compareTimestampDesc(a.updatedAt, b.updatedAt);
  if (updated !== 0) return updated;
  return compareId(a, b);
}

function compareAvailable(a: ViewTask, b: ViewTask) {
  const atA = availableAtSeconds(a);
  const atB = availableAtSeconds(b);
  if (atA !== atB) {
    if (atA === null) return -1;
    if (atB === null) return 1;
    return atA - atB;
  }
  const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (rank !== 0) return rank;
  const updated = compareTimestampDesc(a.updatedAt, b.updatedAt);
  if (updated !== 0) return updated;
  return compareId(a, b);
}

function compareCreated(a: ViewTask, b: ViewTask) {
  const result = compareTimestampDesc(a.createdAt, b.createdAt);
  return result !== 0 ? result : compareId(a, b);
}

function compareUpdated(a: ViewTask, b: ViewTask) {
  const result = compareTimestampDesc(a.updatedAt, b.updatedAt);
  return result !== 0 ? result : compareId(a, b);
}

function compareProject(a: ViewTask, b: ViewTask) {
  const project = compareText(a.project || a.projectKey, b.project || b.projectKey);
  if (project !== 0) return project;
  const title = compareText(a.title, b.title);
  if (title !== 0) return title;
  return compareId(a, b);
}

function compareTitle(a: ViewTask, b: ViewTask) {
  const title = compareText(a.title, b.title);
  return title !== 0 ? title : compareId(a, b);
}

function compareTerminal(a: ViewTask, b: ViewTask) {
  const left = a.closedAt ?? a.updatedAt;
  const right = b.closedAt ?? b.updatedAt;
  const result = compareTimestampDesc(left, right);
  return result !== 0 ? result : compareId(a, b);
}

function comparatorFor(sort: Exclude<SortId, "queue">) {
  switch (sort) {
    case "priority":
      return comparePriority;
    case "due":
      return compareDue;
    case "available":
      return compareAvailable;
    case "created":
      return compareCreated;
    case "updated":
      return compareUpdated;
    case "project":
      return compareProject;
    case "title":
      return compareTitle;
  }
}

/** Sort rows: Queue order (Aven bands + attention score; terminals newest first) or a flat order. */
export function sortTasks<T extends ViewTask>(
  tasks: readonly T[],
  sort: SortId = DEFAULT_SORT_ID,
  context: QueueContext = {},
) {
  if (sort === "queue") {
    const nowSeconds = context.nowSeconds ?? Math.floor(Date.now() / 1000);
    const today = context.today ?? localDateString(nowSeconds);
    const queueContext: QueueContext = { nowSeconds, today };
    const decorated = tasks.map((task) => ({ task, meta: queueMeta(task, queueContext) }));
    decorated.sort((a, b) => {
      if (isTerminal(a.task) && isTerminal(b.task)) return compareTerminal(a.task, b.task);
      return compareQueue(a, b);
    });
    return decorated.map((entry) => entry.task);
  }
  const comparator = comparatorFor(sort);
  return [...tasks].sort(comparator);
}

export interface ProjectGroupInfo {
  readonly id: string;
  readonly key: string;
  readonly name: string;
}

export type TaskGroupKind =
  | "queue"
  | "upcoming"
  | "epic"
  | "no-epic"
  | "epics"
  | "status"
  | "priority"
  | "project"
  | "flat";

export interface TaskGroup<T extends ViewTask = Task> {
  readonly id: string;
  readonly kind: TaskGroupKind;
  readonly label: string;
  readonly tasks: readonly T[];
  readonly band?: QueueBand;
  readonly upcoming?: UpcomingBucketId;
  readonly epicId?: string;
  readonly epic?: Task | null;
  readonly project?: ProjectGroupInfo;
}

export interface GroupOptions extends QueueContext {
  readonly sort?: SortId;
  readonly tasksById?: ReadonlyMap<string, Task>;
  readonly projects?: readonly Project[];
}

function compareEpicSections(
  a: { readonly epic: Task },
  b: { readonly epic: Task },
) {
  const statusRank = (status: TaskStatus) => {
    const index = EPIC_GROUP_STATUS_ORDER.indexOf(status);
    return index === -1 ? EPIC_GROUP_STATUS_ORDER.length : index;
  };
  const status = statusRank(a.epic.status) - statusRank(b.epic.status);
  if (status !== 0) return status;
  const priority = PRIORITY_RANK[a.epic.priority] - PRIORITY_RANK[b.epic.priority];
  if (priority !== 0) return priority;
  const title = compareText(a.epic.title, b.epic.title);
  if (title !== 0) return title;
  return compareId(a.epic, b.epic);
}

/** Group already-filtered, already-sorted rows into display sections. */
export function groupTasks<T extends ViewTask>(
  tasks: readonly T[],
  group: GroupId,
  view: ViewId,
  options: GroupOptions = {},
): TaskGroup<T>[] {
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const today = options.today ?? localDateString(nowSeconds);
  const queueContext: QueueContext = { nowSeconds, today };
  const sort = options.sort ?? DEFAULT_SORT_ID;
  const allTasks: readonly ViewTask[] = options.tasksById ? [...options.tasksById.values()] : tasks;
  const epicsById = new Map<string, Task>();
  for (const task of allTasks) {
    if (task.isEpic) epicsById.set(task.id, task);
  }

  if (group === "none") {
    const rows = view === "epics" ? tasks : tasks.filter((task) => !task.isEpic);
    return rows.length === 0 ? [] : [{ id: "none", kind: "flat", label: "", tasks: rows }];
  }

  if (group === "epic") {
    if (view === "epics") {
      return tasks.length === 0 ? [] : [{ id: "epics", kind: "epics", label: "Epics", tasks }];
    }
    const buckets = new Map<string, T[]>();
    for (const task of tasks) {
      if (task.isEpic) continue;
      const epicId = task.epicId !== null && epicsById.has(task.epicId) ? task.epicId : "";
      const bucket = buckets.get(epicId);
      if (bucket === undefined) buckets.set(epicId, [task]);
      else bucket.push(task);
    }
    const epicSections: (TaskGroup<T> & { readonly epic: Task })[] = [];
    let unlinked: T[] | null = null;
    for (const [epicId, rows] of buckets) {
      if (epicId === "") {
        unlinked = rows;
        continue;
      }
      const epic = epicsById.get(epicId);
      if (epic === undefined) continue;
      epicSections.push({
        id: `epic-${epic.id}`,
        kind: "epic",
        label: epic.title,
        tasks: rows,
        epicId: epic.id,
        epic,
      });
    }
    epicSections.sort(compareEpicSections);
    const sections: TaskGroup<T>[] = [...epicSections];
    if (unlinked !== null && unlinked.length > 0) {
      sections.push({ id: "no-epic", kind: "no-epic", label: "No epic", tasks: unlinked });
    }
    return sections;
  }

  if (group === "queue") {
    if (view === "upcoming") {
      const sections: TaskGroup<T>[] = [];
      for (const def of UPCOMING_BUCKET_DEFS) {
        const rows = tasks.filter((task) => upcomingBucket(task, nowSeconds) === def.id);
        if (rows.length === 0) continue;
        if (sort === "queue") {
          rows.sort((a, b) => {
            const atA = availableAtSeconds(a) ?? Number.POSITIVE_INFINITY;
            const atB = availableAtSeconds(b) ?? Number.POSITIVE_INFINITY;
            return atA !== atB ? atA - atB : compareId(a, b);
          });
        }
        sections.push({
          id: `upcoming-${def.id}`,
          kind: "upcoming",
          label: def.label,
          tasks: rows,
          upcoming: def.id,
        });
      }
      return sections;
    }
    if (view === "epics") {
      return tasks.length === 0 ? [] : [{ id: "epics", kind: "epics", label: "Epics", tasks }];
    }
    const queueRows = tasks.filter((task) => !task.isEpic);
    const buckets = new Map<QueueBand, T[]>();
    for (const task of queueRows) {
      const band = queueMeta(task, queueContext).band;
      const bucket = buckets.get(band);
      if (bucket === undefined) buckets.set(band, [task]);
      else bucket.push(task);
    }
    const sections: TaskGroup<T>[] = [];
    for (const def of QUEUE_BAND_DEFS) {
      const rows = buckets.get(def.id);
      if (rows === undefined || rows.length === 0) continue;
      sections.push({
        id: def.id,
        kind: "queue",
        label: def.label,
        tasks: rows,
        band: def.id,
      });
    }
    return sections;
  }

  const flat = view === "epics" ? tasks : tasks.filter((task) => !task.isEpic);

  if (group === "status") {
    const sections: TaskGroup<T>[] = [];
    for (const status of STATUS_GROUP_ORDER) {
      const rows = flat.filter((task) => task.status === status);
      if (rows.length === 0) continue;
      sections.push({
        id: `status-${status}`,
        kind: "status",
        label: STATUS_LABELS[status],
        tasks: rows,
      });
    }
    return sections;
  }

  if (group === "priority") {
    const sections: TaskGroup<T>[] = [];
    for (const priority of PRIORITY_GROUP_ORDER) {
      const rows = flat.filter((task) => task.priority === priority);
      if (rows.length === 0) continue;
      sections.push({
        id: `priority-${priority}`,
        kind: "priority",
        label: PRIORITY_LABELS[priority],
        tasks: rows,
      });
    }
    return sections;
  }

  // group === "project"
  const buckets = new Map<string, T[]>();
  for (const task of flat) {
    const bucket = buckets.get(task.projectId);
    if (bucket === undefined) buckets.set(task.projectId, [task]);
    else bucket.push(task);
  }
  const sections: TaskGroup<T>[] = [];
  const emitted = new Set<string>();
  const pushProject = (project: ProjectGroupInfo) => {
    const rows = buckets.get(project.id);
    if (rows === undefined || rows.length === 0 || emitted.has(project.id)) return;
    emitted.add(project.id);
    sections.push({
      id: `project-${project.id}`,
      kind: "project",
      label: project.name,
      tasks: rows,
      project,
    });
  };
  for (const project of options.projects ?? []) {
    pushProject({ id: project.id, key: project.key, name: project.name });
  }
  for (const task of flat) {
    if (emitted.has(task.projectId)) continue;
    pushProject({
      id: task.projectId,
      key: task.projectKey,
      name: task.project || task.projectKey || task.projectId,
    });
  }
  return sections;
}

export interface ListOptions extends ViewFilterOptions {
  readonly view: ViewId;
  readonly group?: GroupId;
  readonly sort?: SortId;
  readonly projects?: readonly Project[];
}

/** Filter, sort and group snapshot tasks for the active view. */
export function buildSections<T extends ViewTask>(
  tasks: readonly T[],
  options: ListOptions,
) {
  const tasksById = new Map<string, ViewTask>(tasks.map((task) => [task.id, task] as const));
  const filtered = filterTasks(tasks, options.view, { ...options, tasksById });
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const today = options.today ?? localDateString(nowSeconds);
  const sort = options.sort ?? DEFAULT_SORT_ID;
  const sorted = sortTasks(filtered, sort, { nowSeconds, today });
  return groupTasks(sorted, options.group ?? DEFAULT_GROUP_ID, options.view, {
    nowSeconds,
    today,
    sort,
    tasksById,
    projects: options.projects,
  });
}

export interface EpicRollup {
  readonly total: number;
  readonly open: number;
  readonly done: number;
  readonly canceled: number;
}

/** Child rollup counts per epic id, over the snapshot's tasks. */
export function epicRollups(tasks: readonly ViewTask[]) {
  const rollups = new Map<string, { total: number; open: number; done: number; canceled: number }>();
  for (const task of tasks) {
    if (task.epicId === null) continue;
    const current = rollups.get(task.epicId) ?? { total: 0, open: 0, done: 0, canceled: 0 };
    current.total++;
    if (task.status === "done") current.done++;
    else if (task.status === "canceled") current.canceled++;
    else current.open++;
    rollups.set(task.epicId, current);
  }
  return rollups;
}

