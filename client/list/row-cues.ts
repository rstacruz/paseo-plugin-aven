import { queueMeta } from "../../shared/queue";
import type { Task } from "../../shared/types";
import { availableAtSeconds, dueDayDiff, isTerminal } from "../../shared/views";
import { formatElapsedSeconds, formatRemaining } from "./format";

export type RowCueTone = "muted" | "warn" | "bad" | "good";

export interface RowCue {
  readonly key: string;
  readonly label: string;
  readonly tone: RowCueTone;
}

export interface RowCueContext {
  readonly nowSeconds: number;
  readonly today: string;
}

export function buildRowCues(task: Task, context: RowCueContext) {
  if (task.isEpic || isTerminal(task)) return [];
  const meta = queueMeta(task, context);
  const cues: RowCue[] = [];

  if (meta.reason?.kind === "conflict") {
    cues.push({ key: "conflict", label: "Conflict", tone: "bad" });
  }
  if (meta.reason?.kind === "stale") {
    cues.push({
      key: "stale",
      label: `No activity for ${meta.reason.days}d`,
      tone: "warn",
    });
  }
  if (task.blockedBy > 0) {
    cues.push({
      key: "blocked",
      label: task.blockedBy === 1 ? "Blocked" : `Blocked by ${task.blockedBy}`,
      tone: "warn",
    });
  }

  const availableAt = availableAtSeconds(task);
  if (meta.reason?.kind === "available-after-deferral") {
    const elapsed = availableAt === null ? 0 : Math.max(0, context.nowSeconds - availableAt);
    cues.push({
      key: "available",
      label: `Available since ${formatElapsedSeconds(elapsed)}`,
      tone: "good",
    });
  }
  if (availableAt !== null && availableAt > context.nowSeconds) {
    cues.push({
      key: "deferred",
      label: `Deferred in ${formatRemaining(availableAt - context.nowSeconds)}`,
      tone: "good",
    });
  }

  const dueDiff = dueDayDiff(task, context.today);
  if (dueDiff !== null && meta.dateKind !== null) {
    if (meta.dateKind === "overdue" && dueDiff < 0) {
      cues.push({ key: "due", label: `${-dueDiff}d overdue`, tone: "bad" });
    } else if (meta.dateKind === "due-today") {
      cues.push({ key: "due", label: "Due today", tone: "warn" });
    } else if (meta.dateKind === "due" && dueDiff > 0) {
      cues.push({
        key: "due",
        label: dueDiff === 1 ? "Due tomorrow" : `Due in ${dueDiff}d`,
        tone: "muted",
      });
    }
  }

  return cues;
}
