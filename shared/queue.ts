import { isOpenStatus, type TaskPriority, type TaskStatus } from "./types";

/** Active tasks idle this many days need attention. */
export const STALE_ACTIVE_DAYS = 7;
/** Todo tasks idle this many days are due for review; backlog is parked work. */
export const STALE_TODO_DAYS = 30;

export type QueueBand =
  | "needs-action"
  | "available"
  | "focus"
  | "medium"
  | "triage"
  | "blocked"
  | "later"
  | "epics"
  | "done"
  | "canceled";

export interface QueueBandDef {
  readonly id: QueueBand;
  readonly label: string;
  readonly order: number;
}

/** Band order and labels from aven-core/src/queue.rs and aven-desktop rows.rs. No hint copy. */
export const QUEUE_BAND_DEFS: readonly QueueBandDef[] = [
  { id: "needs-action", label: "Needs action", order: 0 },
  { id: "available", label: "Available", order: 1 },
  { id: "focus", label: "Focus", order: 2 },
  { id: "medium", label: "Medium priority", order: 3 },
  { id: "triage", label: "Triage", order: 4 },
  { id: "blocked", label: "Blocked", order: 5 },
  { id: "later", label: "Later", order: 6 },
  { id: "epics", label: "Epics", order: 7 },
  { id: "done", label: "Done", order: 8 },
  { id: "canceled", label: "Canceled", order: 9 },
];

const QUEUE_BAND_BY_ID = new Map(QUEUE_BAND_DEFS.map((def) => [def.id, def]));

const STATUS_SCORES: Record<TaskStatus, number> = {
  active: 50,
  todo: 35,
  inbox: 25,
  backlog: 5,
  done: 0,
  canceled: 0,
};

const PRIORITY_SCORES: Record<TaskPriority, number> = {
  urgent: 40,
  high: 30,
  medium: 20,
  low: 10,
  none: 0,
};

export type QueueReason =
  | { kind: "conflict" }
  | { kind: "urgent" }
  | { kind: "due-today" }
  | { kind: "overdue"; days: number }
  | { kind: "stale"; days: number }
  | { kind: "blocked"; count: number }
  | { kind: "available-after-deferral" };

export type QueueDateKind = "due-today" | "overdue" | "due";

export interface QueueMeta {
  band: QueueBand;
  score: number;
  idleDays: number | null;
  idleSeconds: number | null;
  reason: QueueReason | null;
  dateKind: QueueDateKind | null;
  hasDeferredDate: boolean;
}

/** The task fields the queue rules read. Payload tasks satisfy this shape. */
export interface QueueTask {
  id: string;
  status: string;
  priority: string;
  isEpic?: boolean;
  deleted?: boolean;
  queueActivityAt?: string;
  availableAt?: string | null;
  dueOn?: string | null;
  createdAt: string;
  updatedAt?: string;
  hasConflict?: boolean;
  blockedBy?: number;
  blocks?: number;
}

export interface QueueContext {
  /** Unix seconds; defaults to now. */
  nowSeconds?: number;
  /** Local calendar day as YYYY-MM-DD; defaults to the local day of `nowSeconds`. */
  today?: string;
}

export interface QueueOrderItem {
  task: Pick<QueueTask, "id" | "priority" | "createdAt">;
  meta: QueueMeta;
}

interface QueueClassification {
  task: QueueTask;
  hasConflict: boolean;
  unresolvedBlockers: number;
  idleDays: number;
  available: boolean;
  visibleDueDays: number | null;
}

function boundedU32(value: number) {
  return Math.min(Math.max(Math.trunc(value), 0), 0xffffffff);
}

function ymdToDays(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > (monthDays[month - 1] ?? 0)) return null;
  // Civil-from-days inverse (Howard Hinnant), matching chrono's NaiveDate day number.
  const shiftedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(shiftedYear / 400);
  const yearOfEra = shiftedYear - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** Parse epoch seconds or an ISO timestamp, like queue.rs's unix_seconds. */
export function unixSeconds(value: string) {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  const withoutZ = trimmed.endsWith("Z") ? trimmed.slice(0, -1) : trimmed;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(withoutZ);
  if (match) {
    const days = ymdToDays(`${match[1]}-${match[2]}-${match[3]}`);
    if (days !== null) {
      return days * 86400 + Number(match[4]) * 3600 + Number(match[5]) * 60 + Number(match[6]);
    }
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
}

/** Open, non-deleted and available now (or with no availability date). */
export function workVisible(task: QueueTask, nowSeconds: number) {
  if (task.deleted === true || !isOpenStatus(task.status)) return false;
  const raw = task.availableAt?.trim() ?? "";
  if (raw.length === 0) return true;
  const at = unixSeconds(raw);
  return at !== null && at <= nowSeconds;
}

/** Deferred work that has arrived since its last queue activity. */
export function availableSinceDefer(task: QueueTask, nowSeconds: number) {
  if (task.deleted === true || !isOpenStatus(task.status)) return false;
  const raw = task.availableAt?.trim() ?? "";
  if (raw.length === 0) return false;
  const availableAt = unixSeconds(raw);
  if (availableAt === null || availableAt > nowSeconds) return false;
  const activity = unixSeconds(task.queueActivityAt ?? "") ?? 0;
  const creationSeeded = task.queueActivityAt === task.createdAt && task.updatedAt === task.createdAt;
  return activity < availableAt || creationSeeded;
}

/** Queue view eligibility: open, available-now, non-deleted, never epic containers. */
export function isQueueVisible(task: QueueTask, context: QueueContext = {}) {
  const nowSeconds = context.nowSeconds ?? Math.floor(Date.now() / 1000);
  return task.isEpic !== true && workVisible(task, nowSeconds);
}

function idleScore(status: string, idleDays: number) {
  if (status === "active") {
    if (idleDays >= 14) return 25;
    if (idleDays >= 7) return 15;
    return 0;
  }
  if (status === "todo") {
    if (idleDays >= 30) return 15;
    if (idleDays >= 14) return 10;
    return 0;
  }
  if (status === "inbox") {
    if (idleDays >= 14) return 10;
    if (idleDays >= 7) return 5;
    return 0;
  }
  return 0;
}

function dueScore(days: number | null) {
  if (days === null) return 0;
  if (days <= 0) return 40;
  if (days <= 7) return 5 * (8 - days);
  return 0;
}

function classifyQueue(input: QueueClassification): [QueueBand, QueueReason | null] {
  const { task, hasConflict, unresolvedBlockers, idleDays, available, visibleDueDays } = input;
  if (task.status === "done") return ["done", null];
  if (task.status === "canceled") return ["canceled", null];
  if (task.isEpic === true) return ["epics", null];
  if (hasConflict) return ["needs-action", { kind: "conflict" }];
  if (task.priority === "urgent") return ["needs-action", { kind: "urgent" }];
  if (task.status === "active" && idleDays >= STALE_ACTIVE_DAYS) {
    return ["needs-action", { kind: "stale", days: boundedU32(idleDays) }];
  }
  if (unresolvedBlockers > 0) {
    return ["blocked", { kind: "blocked", count: boundedU32(unresolvedBlockers) }];
  }
  if (visibleDueDays !== null && visibleDueDays <= 0) {
    if (visibleDueDays === 0) return ["needs-action", { kind: "due-today" }];
    return ["needs-action", { kind: "overdue", days: boundedU32(-visibleDueDays) }];
  }
  if (available) return ["available", { kind: "available-after-deferral" }];
  if (task.status === "active" || (task.status === "todo" && task.priority === "high")) {
    return ["focus", null];
  }
  if (task.status === "todo" && task.priority === "medium") return ["medium", null];
  if (task.status === "inbox") return ["triage", null];
  return ["later", null];
}

/** Port of aven-core's queue_meta_on: band, reason, dates and attention score. */
export function queueMeta(task: QueueTask, context: QueueContext = {}) {
  const nowSeconds = context.nowSeconds ?? Math.floor(Date.now() / 1000);
  const localDate = new Date(nowSeconds * 1000);
  const today =
    context.today ??
    `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, "0")}-${String(localDate.getDate()).padStart(2, "0")}`;

  const available = availableSinceDefer(task, nowSeconds);
  const visible = workVisible(task, nowSeconds);
  const rawAvailable = task.availableAt?.trim() ?? "";
  const availableAtSeconds = rawAvailable.length > 0 ? unixSeconds(rawAvailable) : null;
  const queueActivityAt = task.queueActivityAt ?? "";
  const activityAt = available ? rawAvailable : queueActivityAt;
  const parsedActivity = unixSeconds(activityAt);
  const idleSeconds = parsedActivity === null ? null : Math.max(0, nowSeconds - parsedActivity);
  const idleDays = idleSeconds === null ? null : Math.floor(idleSeconds / 86400);
  const idle = idleDays ?? 0;

  const rawDue = task.dueOn?.trim() ?? "";
  const dueDay = rawDue.length > 0 ? ymdToDays(rawDue) : null;
  const todayDay = ymdToDays(today);
  const dueDays = dueDay !== null && todayDay !== null ? dueDay - todayDay : null;

  const hasConflict = task.hasConflict === true;
  const unresolvedBlockers = task.blockedBy ?? 0;
  const dependents = task.blocks ?? 0;
  const statusScore = (STATUS_SCORES as Record<string, number>)[task.status] ?? 0;
  const priorityScore = (PRIORITY_SCORES as Record<string, number>)[task.priority] ?? 0;
  const score =
    statusScore +
    priorityScore +
    idleScore(task.status, idle) +
    Math.min(Math.max(dependents, 0), 5) * 6 +
    (visible && task.isEpic !== true ? dueScore(dueDays) : 0) +
    (available ? 100 : 0) +
    (hasConflict ? 50 : 0);

  const [band, reason] = classifyQueue({
    task,
    hasConflict,
    unresolvedBlockers,
    idleDays: idle,
    available,
    visibleDueDays: visible ? dueDays : null,
  });

  const hasDeferredDate =
    reason?.kind === "available-after-deferral" ||
    (availableAtSeconds !== null && availableAtSeconds > nowSeconds);
  let dateKind: QueueDateKind | null = null;
  if (!hasDeferredDate && dueDays !== null) {
    if (dueDays === 0) dateKind = "due-today";
    else if (dueDays < 0) dateKind = "overdue";
    else dateKind = "due";
  }

  return { band, score, idleDays, idleSeconds, reason, dateKind, hasDeferredDate };
}

/** Aven's queue_order: band first, then attention score, priority, creation, id. */
export function compareQueue(a: QueueOrderItem, b: QueueOrderItem) {
  const bandA = QUEUE_BAND_BY_ID.get(a.meta.band)?.order ?? Number.MAX_SAFE_INTEGER;
  const bandB = QUEUE_BAND_BY_ID.get(b.meta.band)?.order ?? Number.MAX_SAFE_INTEGER;
  if (bandA !== bandB) return bandA - bandB;
  if (a.meta.score !== b.meta.score) return b.meta.score - a.meta.score;
  const priorityA = (PRIORITY_SCORES as Record<string, number>)[a.task.priority] ?? 0;
  const priorityB = (PRIORITY_SCORES as Record<string, number>)[b.task.priority] ?? 0;
  if (priorityA !== priorityB) return priorityB - priorityA;
  if (a.task.createdAt !== b.task.createdAt) return a.task.createdAt < b.task.createdAt ? -1 : 1;
  if (a.task.id !== b.task.id) return a.task.id < b.task.id ? -1 : 1;
  return 0;
}
