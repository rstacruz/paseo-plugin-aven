import {
  isOpenStatus,
  type AttachmentMetadata,
  type Epic,
  type ExportTables,
  type ExportTaskRow,
  type Note,
  type Payload,
  type Project,
  type RelatedTask,
  type Task,
  type TaskConflict,
  type TaskPriority,
  type TaskStatus,
} from "./types";

const LEADING_TAG = /^\[([^\]]*)\]\s*/;
const DAY_MS = 864e5;

/** Display refs as aven prints them: project prefix + shortest unique id prefix (4+ chars). */
export function taskRefs(tasks: Pick<ExportTaskRow, "id" | "project_id">[], prefixes: Record<string, string>) {
  const ids = tasks.map((task) => task.id);
  const refs: Record<string, string> = {};
  for (const task of tasks) {
    let size = Math.min(4, task.id.length);
    while (size < task.id.length && ids.some((other) => other !== task.id && other.startsWith(task.id.slice(0, size)))) {
      size++;
    }
    refs[task.id] = `${prefixes[task.project_id] ?? ""}-${task.id.slice(0, size)}`;
  }
  return refs;
}

/** Split leading "[...]" tags off a title: "[ENR-1] [#2] Fix it" -> tags ["ENR-1", "#2"], title "Fix it". */
export function splitTitleTags(title: string) {
  const tags: string[] = [];
  let rest = title;
  for (let match = LEADING_TAG.exec(rest); match; match = LEADING_TAG.exec(rest)) {
    tags.push(match[1] ?? "");
    rest = rest.slice(match[0].length);
  }
  return { tags, title: rest.trim() };
}

/**
 * `aven export` tables -> snapshot payload: open tasks of any age plus tasks closed in the last
 * `closedDays`, with metadata, labels, epics, dependencies, conflicts, notes, related tasks and
 * attachment metadata joined.
 */
export function build(tables: ExportTables, closedDays: number, now = new Date()) {
  const cutoff = now.getTime() - closedDays * DAY_MS;

  const projectsById = new Map<string, ExportTables["projects"][number]>();
  const prefixes: Record<string, string> = {};
  const projects: Project[] = [];
  for (const project of tables.projects) {
    prefixes[project.id] = project.prefix;
    if (project.deleted) continue;
    projectsById.set(project.id, project);
    projects.push({
      id: project.id,
      key: project.key ?? "",
      name: project.name,
      prefix: project.prefix,
    });
  }

  const activeTasks = tables.tasks.filter((task) => !task.deleted && projectsById.has(task.project_id));
  const byId = new Map(activeTasks.map((task) => [task.id, task] as const));
  const refs = taskRefs(tables.tasks, prefixes);

  const fieldKeys = new Map((tables.metadata_fields ?? []).map((field) => [field.id, field.key] as const));
  const metadataByTask = new Map<string, Record<string, string>>();
  for (const row of tables.task_metadata ?? []) {
    const meta = metadataByTask.get(row.task_id) ?? {};
    meta[fieldKeys.get(row.field_id) ?? row.field_id] = row.value;
    metadataByTask.set(row.task_id, meta);
  }

  const labelsByTask = new Map<string, string[]>();
  for (const row of tables.task_labels ?? []) {
    const labels = labelsByTask.get(row.task_id) ?? [];
    if (!labels.includes(row.label)) labels.push(row.label);
    labelsByTask.set(row.task_id, labels);
  }
  for (const labels of labelsByTask.values()) labels.sort();

  const notesByTask = new Map<string, Note[]>();
  for (const row of tables.notes ?? []) {
    const notes = notesByTask.get(row.task_id) ?? [];
    notes.push({ id: row.id ?? "", body: row.body, createdAt: row.created_at });
    notesByTask.set(row.task_id, notes);
  }
  for (const notes of notesByTask.values()) {
    notes.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
      if (a.id === b.id) return 0;
      return a.id < b.id ? 1 : -1;
    });
  }

  const epicOf = new Map<string, string>();
  for (const link of tables.task_epic_links ?? []) {
    if (byId.has(link.epic_task_id)) epicOf.set(link.child_task_id, link.epic_task_id);
  }

  const relatedByTask = new Map<string, string[]>();
  for (const link of tables.task_related_links ?? []) {
    if (!link.linked || !byId.has(link.task_a_id) || !byId.has(link.task_b_id)) continue;
    const forward = relatedByTask.get(link.task_a_id) ?? [];
    if (!forward.includes(link.task_b_id)) forward.push(link.task_b_id);
    relatedByTask.set(link.task_a_id, forward);
    const reverse = relatedByTask.get(link.task_b_id) ?? [];
    if (!reverse.includes(link.task_a_id)) reverse.push(link.task_a_id);
    relatedByTask.set(link.task_b_id, reverse);
  }

  const openTaskIds = new Set<string>();
  for (const task of tables.tasks) {
    if (!task.deleted && isOpenStatus(task.status)) openTaskIds.add(task.id);
  }
  const blockedByCounts = new Map<string, number>();
  const blockCounts = new Map<string, number>();
  for (const dependency of tables.task_dependencies ?? []) {
    const blockerOpen = openTaskIds.has(dependency.depends_on_task_id);
    if (!blockerOpen) continue;
    blockedByCounts.set(dependency.task_id, (blockedByCounts.get(dependency.task_id) ?? 0) + 1);
    if (openTaskIds.has(dependency.task_id)) {
      blockCounts.set(
        dependency.depends_on_task_id,
        (blockCounts.get(dependency.depends_on_task_id) ?? 0) + 1,
      );
    }
  }

  const conflictsByTask = new Map<string, TaskConflict[]>();
  for (const row of tables.conflicts ?? []) {
    if (row.resolved) continue;
    const taskId = row.task_id || (row.entity_type === "task" ? (row.entity_id ?? "") : "");
    if (!taskId) continue;
    const conflicts = conflictsByTask.get(taskId) ?? [];
    conflicts.push({
      field: row.field,
      localValue: row.local_value ?? "",
      remoteValue: row.remote_value ?? "",
    });
    conflictsByTask.set(taskId, conflicts);
  }
  for (const conflicts of conflictsByTask.values()) {
    conflicts.sort((a, b) => (a.field === b.field ? 0 : a.field < b.field ? -1 : 1));
  }

  const attachmentsByTask = new Map<string, AttachmentMetadata[]>();
  for (const row of tables.task_attachments ?? []) {
    if (row.deleted) continue;
    const attachments = attachmentsByTask.get(row.task_id) ?? [];
    attachments.push({
      attachmentId: row.attachment_id,
      taskId: row.task_id,
      sha256: row.sha256,
      byteSize: row.byte_size ?? 0,
      mediaType: row.media_type,
      filename: row.filename ?? null,
      altText: row.alt_text ?? null,
      width: row.width ?? null,
      height: row.height ?? null,
      createdAt: row.created_at ?? "",
    });
    attachmentsByTask.set(row.task_id, attachments);
  }
  for (const attachments of attachmentsByTask.values()) {
    attachments.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
      if (a.attachmentId === b.attachmentId) return 0;
      return a.attachmentId < b.attachmentId ? -1 : 1;
    });
  }

  const changeTimes = new Map((tables.changes ?? []).map((change) => [change.change_id, change.created_at] as const));
  const statusAt = new Map<string, string>();
  for (const version of tables.field_versions ?? []) {
    if (version.entity_type !== "task" || version.field !== "status") continue;
    const at = changeTimes.get(version.version);
    if (at !== undefined) statusAt.set(version.entity_id, at);
  }

  const closedAt = (task: ExportTaskRow) => {
    if (isOpenStatus(task.status)) return null;
    return statusAt.get(task.id) ?? task.updated_at;
  };

  const keep = (task: ExportTaskRow) => {
    if (isOpenStatus(task.status)) return true;
    const closed = closedAt(task);
    if (closed === null) return false;
    const time = new Date(closed).getTime();
    return !Number.isNaN(time) && time >= cutoff;
  };

  const toTask = (task: ExportTaskRow): Task => {
    const meta = metadataByTask.get(task.id) ?? {};
    const metadata = Object.fromEntries(
      Object.entries(meta).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    const { tags, title } = splitTitleTags(task.title);
    const conflicts = conflictsByTask.get(task.id) ?? [];
    const related: RelatedTask[] = [];
    for (const relatedId of relatedByTask.get(task.id) ?? []) {
      const other = byId.get(relatedId);
      if (other === undefined) continue;
      related.push({
        id: relatedId,
        ref: refs[relatedId] ?? "",
        title: splitTitleTags(other.title).title,
        status: other.status as TaskStatus,
      });
    }
    const project = projectsById.get(task.project_id);
    return {
      id: task.id,
      ref: refs[task.id] ?? "",
      title,
      tags,
      projectId: task.project_id,
      projectKey: project?.key ?? "",
      project: project?.name ?? "",
      status: task.status as TaskStatus,
      priority: task.priority as TaskPriority,
      isEpic: Boolean(task.is_epic),
      epicId: epicOf.get(task.id) ?? null,
      labels: labelsByTask.get(task.id) ?? [],
      metadata,
      availableAt: task.available_at || null,
      dueOn: task.due_on || null,
      queueActivityAt: task.queue_activity_at || task.created_at,
      createdAt: task.created_at,
      updatedAt: task.updated_at,
      closedAt: closedAt(task),
      blockedBy: blockedByCounts.get(task.id) ?? 0,
      blocks: blockCounts.get(task.id) ?? 0,
      hasConflict: conflicts.length > 0,
      conflictCount: conflicts.length,
      conflicts,
      attachments: attachmentsByTask.get(task.id) ?? [],
      description: task.description ?? "",
      notes: notesByTask.get(task.id) ?? [],
      related,
    };
  };

  const kept: Task[] = [];
  for (const task of activeTasks) {
    if (keep(task)) kept.push(toTask(task));
  }
  // An epic stays in the snapshot while it is open or still holds a kept task.
  const childEpics = new Set(kept.flatMap((task) => (task.epicId ? [task.epicId] : [])));
  for (const epicId of childEpics) {
    if (kept.some((task) => task.id === epicId)) continue;
    const epic = byId.get(epicId);
    if (epic !== undefined) kept.push(toTask(epic));
  }

  return {
    generatedAt: now.toISOString().replace(/\.\d{3}Z$/, "Z"),
    closedDays,
    projects,
    tasks: kept,
  } satisfies Payload;
}

/** Epic containers with rollup counts over the snapshot's tasks. */
export function buildEpics(tasks: Task[]) {
  const epics: Epic[] = [];
  for (const task of tasks) {
    if (!task.isEpic) continue;
    const children = tasks.filter((child) => child.epicId === task.id);
    let done = 0;
    let canceled = 0;
    for (const child of children) {
      if (child.status === "done") done++;
      else if (child.status === "canceled") canceled++;
    }
    epics.push({
      id: task.id,
      ref: task.ref,
      title: task.title,
      projectId: task.projectId,
      projectKey: task.projectKey,
      project: task.project,
      status: task.status,
      priority: task.priority,
      childIds: children.map((child) => child.id),
      total: children.length,
      open: children.length - done - canceled,
      done,
      canceled,
    });
  }
  return epics;
}
