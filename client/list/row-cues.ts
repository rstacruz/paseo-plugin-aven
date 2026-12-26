import { queueMeta } from "../../shared/queue";
import type { Task } from "../../shared/types";
import { availableAtSeconds, dueDayDiff, isTerminal } from "../../shared/views";
import { formatElapsedSeconds, formatRemaining } from "./format";

export type RowCueTone = "muted" | "warn" | "bad" | "good";

export interface RowCue {
  readonly key: string;
  readonly label: string;
  readonly tone: RowCueTone;
  readonly title: string;
}

export interface RowCueContext {
  readonly nowSeconds: number;
  readonly today: string;
}

/** Native Aven reason cues only: conflict, stale, blocked, arrived, deferred, due. */
export function buildRowCues(task: Task, context: RowCueContext) {
  if (task.isEpic || isTerminal(task)) return [];
  const meta = queueMeta(task, context);
  const cues: RowCue[] = [];

  if (meta.reason?.kind === "conflict") {
    cues.push({ key: "conflict", label: "Conflict", tone: "bad", title: "Sync conflict" });
  }
  if (meta.reason?.kind === "stale") {
    const days = meta.reason.days;
    cues.push({
      key: "stale",
      label: `No activity for ${days}d`,
      tone: "warn",
      title: `No activity for ${days} ${days === 1 ? "day" : "days"}`,
    });
  }
  if (task.blockedBy > 0) {
    cues.push({
      key: "blocked",
      label: task.blockedBy === 1 ? "Blocked" : `Blocked by ${task.blockedBy}`,
      tone: "warn",
      title: `Blocked by ${task.blockedBy} open ${task.blockedBy === 1 ? "dependency" : "dependencies"}`,
    });
  }

  const availableAt = availableAtSeconds(task);
  if (meta.reason?.kind === "available-after-deferral") {
    const elapsed = availableAt === null ? 0 : Math.max(0, context.nowSeconds - availableAt);
    cues.push({
      key: "available",
      label: `Available since ${formatElapsedSeconds(elapsed)}`,
      tone: "good",
      title: "Deferred task whose availability arrived",
    });
  }
  if (availableAt !== null && availableAt > context.nowSeconds) {
    cues.push({
      key: "deferred",
      label: `Deferred in ${formatRemaining(availableAt - context.nowSeconds)}`,
      tone: "good",
      title: "Deferred until later",
    });
  }

  const dueDiff = dueDayDiff(task, context.today);
  if (dueDiff !== null && meta.dateKind !== null) {
    if (meta.dateKind === "overdue" && dueDiff < 0) {
      cues.push({
        key: "due",
        label: `${-dueDiff}d overdue`,
        tone: "bad",
        title: "Past due",
      });
    } else if (meta.dateKind === "due-today") {
      cues.push({ key: "due", label: "Due today", tone: "warn", title: "Due today" });
    } else if (meta.dateKind === "due" && dueDiff > 0) {
      cues.push({
        key: "due",
        label: dueDiff === 1 ? "Due tomorrow" : `Due in ${dueDiff}d`,
        tone: "muted",
        title: `Due in ${dueDiff} ${dueDiff === 1 ? "day" : "days"}`,
      });
    }
  }

  return cues;
}
