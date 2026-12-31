import type { TaskPriority } from "./types";

export interface PriorityMeta {
  readonly label: string;
  readonly hint: string;
}

export const PRIORITY_META: Record<TaskPriority, PriorityMeta> = {
  none: { label: "None", hint: "No priority set" },
  low: { label: "Low", hint: "When there is time" },
  medium: { label: "Medium", hint: "Normal priority" },
  high: { label: "High", hint: "Important" },
  urgent: { label: "Urgent", hint: "Do next" },
};

export function priorityLabel(priority: TaskPriority) {
  return PRIORITY_META[priority].label;
}
