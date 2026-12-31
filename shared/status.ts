import type { TaskStatus } from "./types";

export interface StatusMeta {
  readonly label: string;
  readonly hint: string;
}

export const STATUS_META: Record<TaskStatus, StatusMeta> = {
  inbox: { label: "Inbox", hint: "Captured, not triaged yet" },
  backlog: { label: "Backlog", hint: "Parked for later" },
  todo: { label: "Todo", hint: "Ready to start" },
  active: { label: "Active", hint: "In progress" },
  done: { label: "Done", hint: "Finished" },
  canceled: { label: "Canceled", hint: "Won't do" },
};

export function statusLabel(status: TaskStatus) {
  return STATUS_META[status].label;
}
