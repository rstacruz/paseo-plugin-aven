import type { AvenIssue, AvenIssuePatch } from "./contract";
import type { TaskPriority, TaskStatus } from "./types";

export interface EditDraft {
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  projectKey: string;
  epicRef: string | null;
  availableAt: string;
  dueOn: string;
}

function dateInputValue(value: string | null) {
  if (value === null) return "";
  const trimmed = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})T/.exec(trimmed);
  return match === null ? trimmed : match[1];
}

export function editDraftFromIssue(issue: AvenIssue) {
  return {
    title: issue.title,
    status: issue.status,
    priority: issue.priority,
    projectKey: issue.projectKey,
    epicRef: issue.epicParent?.ref ?? null,
    availableAt: dateInputValue(issue.availableAt),
    dueOn: dateInputValue(issue.dueOn),
  };
}

function dateChanged(current: string | null, draft: string) {
  return draft.trim() !== dateInputValue(current);
}

function dateChange(current: string | null, draft: string) {
  if (!dateChanged(current, draft)) return undefined;
  const next = draft.trim();
  return next.length === 0 ? null : next;
}

/** Minimal patch of changed fields against the loaded issue */
export function diffEditDraft(issue: AvenIssue, draft: EditDraft) {
  const patch: AvenIssuePatch = {};
  const title = draft.title.trim();
  if (title.length > 0 && title !== issue.title.trim()) {
    const tags = issue.tags.map((tag) => `[${tag}]`).join(" ");
    patch.title = tags.length > 0 ? `${tags} ${title}` : title;
  }
  if (draft.status !== issue.status) patch.status = draft.status;
  if (draft.priority !== issue.priority) patch.priority = draft.priority;
  if (draft.projectKey !== issue.projectKey) patch.project = draft.projectKey;
  const epicRef = issue.epicParent?.ref ?? null;
  if (draft.epicRef !== epicRef) {
    patch.epic = draft.epicRef === null ? null : { ref: draft.epicRef };
  }
  const availableAt = dateChange(issue.availableAt, draft.availableAt);
  if (availableAt !== undefined) patch.availableAt = availableAt;
  const dueOn = dateChange(issue.dueOn, draft.dueOn);
  if (dueOn !== undefined) patch.dueOn = dueOn;
  return Object.keys(patch).length === 0 ? null : patch;
}

/** Counts dirty fields; project and epic changes count as one */
export function countEditDraftChanges(issue: AvenIssue, draft: EditDraft) {
  let count = 0;
  if (draft.title.trim() !== issue.title.trim()) count += 1;
  if (draft.status !== issue.status) count += 1;
  if (draft.priority !== issue.priority) count += 1;
  if (
    draft.projectKey !== issue.projectKey ||
    draft.epicRef !== (issue.epicParent?.ref ?? null)
  ) {
    count += 1;
  }
  if (dateChanged(issue.availableAt, draft.availableAt)) count += 1;
  if (dateChanged(issue.dueOn, draft.dueOn)) count += 1;
  return count;
}
