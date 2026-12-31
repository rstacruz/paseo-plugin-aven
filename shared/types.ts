export const TASK_STATUSES = ["inbox", "backlog", "todo", "active", "done", "canceled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const OPEN_STATUSES = ["inbox", "backlog", "todo", "active"] as const;
export const TERMINAL_STATUSES = ["done", "canceled"] as const;

export const DEFAULT_CLOSED_DAYS = 7;

/** Open statuses are actionable work; done and canceled are terminal. */
export function isOpenStatus(status: string): status is (typeof OPEN_STATUSES)[number] {
  return (OPEN_STATUSES as readonly string[]).includes(status);
}

export type ExportFlag = number | boolean;

/** Raw `aven export` project row. */
export interface ExportProjectRow {
  id: string;
  key?: string;
  name: string;
  prefix: string;
  deleted?: ExportFlag;
}

/** Raw `aven export` task row. */
export interface ExportTaskRow {
  id: string;
  project_id: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  is_epic?: ExportFlag;
  available_at?: string | null;
  due_on?: string | null;
  queue_activity_at?: string;
  created_at: string;
  updated_at: string;
  deleted?: ExportFlag;
  source?: string;
}

export interface ExportMetadataFieldRow {
  id: string;
  key: string;
}

export interface ExportTaskMetadataRow {
  task_id: string;
  field_id: string;
  value: string;
  created_at?: string;
  updated_at?: string;
}

export interface ExportLabelRow {
  name: string;
}

export interface ExportTaskLabelRow {
  task_id: string;
  label: string;
}

export interface ExportNoteRow {
  id?: string;
  task_id: string;
  body: string;
  created_at: string;
  change_id?: string;
}

export interface ExportTaskEpicLinkRow {
  child_task_id: string;
  epic_task_id: string;
  created_at?: string;
}

export interface ExportTaskRelatedLinkRow {
  task_a_id: string;
  task_b_id: string;
  linked: ExportFlag;
}

export interface ExportTaskDependencyRow {
  task_id: string;
  depends_on_task_id: string;
  created_at?: string;
}

export interface ExportTaskAttachmentRow {
  attachment_id: string;
  task_id: string;
  sha256: string;
  byte_size?: number;
  media_type: string;
  filename?: string | null;
  alt_text?: string | null;
  width?: number | null;
  height?: number | null;
  created_at?: string;
  deleted?: ExportFlag;
}

export interface ExportChangeRow {
  change_id: string;
  created_at: string;
  entity_type?: string;
  entity_id?: string;
  field?: string | null;
}

export interface ExportFieldVersionRow {
  entity_type: string;
  entity_id: string;
  field: string;
  version: string;
}

export interface ExportConflictRow {
  id?: number;
  task_id?: string | null;
  entity_type?: string;
  entity_id?: string | null;
  field: string;
  local_value?: string;
  remote_value?: string;
  resolved?: ExportFlag;
  created_at?: string;
}

/** Tables `aven export --output <file>` writes under `tables`, limited to what the plugin reads. */
export interface ExportTables {
  projects: ExportProjectRow[];
  tasks: ExportTaskRow[];
  metadata_fields?: ExportMetadataFieldRow[];
  task_metadata?: ExportTaskMetadataRow[];
  labels?: ExportLabelRow[];
  task_labels?: ExportTaskLabelRow[];
  notes?: ExportNoteRow[];
  task_epic_links?: ExportTaskEpicLinkRow[];
  task_related_links?: ExportTaskRelatedLinkRow[];
  task_dependencies?: ExportTaskDependencyRow[];
  task_attachments?: ExportTaskAttachmentRow[];
  changes?: ExportChangeRow[];
  field_versions?: ExportFieldVersionRow[];
  conflicts?: ExportConflictRow[];
}

export interface ExportFile {
  format?: string;
  version?: number;
  exported_at?: string;
  tables: ExportTables;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  prefix: string;
}

export interface Note {
  id: string;
  body: string;
  createdAt: string;
}

export interface RelatedTask {
  id: string;
  ref: string;
  title: string;
  status: TaskStatus;
}

export interface TaskConflict {
  field: string;
  localValue: string;
  remoteValue: string;
}

export interface AttachmentMetadata {
  attachmentId: string;
  taskId: string;
  sha256: string;
  byteSize: number;
  mediaType: string;
  filename: string | null;
  altText: string | null;
  width: number | null;
  height: number | null;
  createdAt: string;
}

export interface Task {
  id: string;
  ref: string;
  title: string;
  tags: string[];
  projectId: string;
  projectKey: string;
  project: string;
  status: TaskStatus;
  priority: TaskPriority;
  isEpic: boolean;
  epicId: string | null;
  labels: string[];
  metadata: Record<string, string>;
  availableAt: string | null;
  dueOn: string | null;
  queueActivityAt: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  blockedBy: number;
  blocks: number;
  hasConflict: boolean;
  conflictCount: number;
  conflicts: TaskConflict[];
  attachments: AttachmentMetadata[];
  description: string;
  notes: Note[];
  related: RelatedTask[];
}

/** An epic container with rollup counts over the tasks in the snapshot. */
export interface Epic {
  id: string;
  ref: string;
  title: string;
  projectId: string;
  projectKey: string;
  project: string;
  status: TaskStatus;
  priority: TaskPriority;
  childIds: string[];
  total: number;
  open: number;
  done: number;
  canceled: number;
}

export interface Payload {
  generatedAt: string;
  closedDays: number;
  projects: Project[];
  tasks: Task[];
}

export interface IssueEpicLink {
  id: string;
  ref: string;
  title: string;
  tags: string[];
  status: TaskStatus;
  priority: TaskPriority;
  open: boolean;
}

export interface IssueDependencyItem {
  id: string;
  ref: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  deleted: boolean;
  unresolved: boolean;
  createdAt: string;
}

export interface IssueDependencies {
  dependsOnOpen: number;
  dependsOnTotal: number;
  blocksOpen: number;
  blocksTotal: number;
  dependsOn: IssueDependencyItem[];
  blocks: IssueDependencyItem[];
}

export interface IssueRelatedTask {
  id: string;
  ref: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  deleted: boolean;
  linkedAt: string;
}

export interface IssueAttachment {
  attachmentId: string;
  taskId: string;
  mediaType: string;
  byteSize: number;
  filename: string | null;
  altText: string | null;
  width: number | null;
  height: number | null;
  createdAt: string;
  hasBlob: boolean;
}

/** Full `aven show <ref> --full --json` detail, ready for the detail panel. */
export interface IssueDetail {
  id: string;
  ref: string;
  title: string;
  tags: string[];
  projectKey: string;
  projectPrefix: string;
  status: TaskStatus;
  priority: TaskPriority;
  isEpic: boolean;
  labels: string[];
  metadata: Record<string, string>;
  description: string;
  epicParent: IssueEpicLink | null;
  epicChildren: IssueEpicLink[];
  blockedBy: number;
  blocks: number;
  hasConflict: boolean;
  conflicts: TaskConflict[];
  availableAt: string | null;
  dueOn: string | null;
  createdAt: string;
  updatedAt: string;
  dependencies: IssueDependencies;
  related: IssueRelatedTask[];
  notes: Note[];
  attachments: IssueAttachment[];
}

export const AVEN_ERROR_CODES = [
  "missing-binary",
  "timeout",
  "exit",
  "parse",
  "invalid-output",
  "not-found",
  "invalid-ref",
  "invalid-attachment",
  "unsupported-media",
  "too-large",
  "missing-blob",
  "invalid-input",
  "conflict",
  "busy",
  "unknown",
] as const;
export type AvenErrorCode = (typeof AVEN_ERROR_CODES)[number];

/** Serializable error shape for a failed `aven` invocation. */
export interface AvenErrorData {
  code: AvenErrorCode;
  message: string;
  stderr?: string;
  exitCode?: number;
}
