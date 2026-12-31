import { z } from "zod";
import { splitTitleTags } from "../../shared/payload";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type IssueDetail,
  type TaskConflict,
} from "../../shared/types";
import { AvenError, runAven, type RunAvenOptions, type RunAvenResult } from "./run";

const flagSchema = z.union([z.number(), z.boolean()]);

const epicLinkSchema = z.object({
  ref: z.string(),
  id: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  open: z.boolean(),
});

const dependencyItemSchema = z.object({
  ref: z.string(),
  id: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  deleted: flagSchema.optional(),
  unresolved: z.boolean(),
  created_at: z.string().optional(),
});

export const showResultSchema = z.object({
  task: z.object({
    ref: z.string(),
    id: z.string(),
    title: z.string(),
    project: z.string(),
    status: z.enum(TASK_STATUSES),
    priority: z.enum(TASK_PRIORITIES),
    labels: z.array(z.string()).default([]),
    is_epic: flagSchema.optional(),
    epic_parent: epicLinkSchema.nullable().optional(),
    epic_children: z.array(epicLinkSchema).default([]),
    has_conflict: flagSchema.optional(),
    blocked_by: z.number().int().nonnegative().default(0),
    blocks: z.number().int().nonnegative().default(0),
    available_at: z.string().nullable().optional(),
    due_on: z.string().nullable().optional(),
    created_at: z.string(),
    updated_at: z.string(),
  }),
  project_prefix: z.string().default(""),
  description: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.string()).default({}),
  metadata_details: z
    .array(
      z.object({
        field_id: z.string(),
        key: z.string(),
        value: z.string(),
      }),
    )
    .default([]),
  dependencies: z.object({
    depends_on_open: z.number().int().nonnegative().default(0),
    depends_on_total: z.number().int().nonnegative().default(0),
    blocks_open: z.number().int().nonnegative().default(0),
    blocks_total: z.number().int().nonnegative().default(0),
    depends_on: z.array(dependencyItemSchema).default([]),
    blocks: z.array(dependencyItemSchema).default([]),
  }),
  related: z
    .array(
      z.object({
        task_id: z.string(),
        display_ref: z.string(),
        title: z.string(),
        status: z.enum(TASK_STATUSES),
        priority: z.enum(TASK_PRIORITIES),
        deleted: flagSchema.optional(),
        linked_at: z.string().default(""),
      }),
    )
    .default([]),
  notes: z
    .array(
      z.object({
        id: z.string().default(""),
        body: z.string(),
        created_at: z.string(),
      }),
    )
    .default([]),
  conflicts: z
    .array(
      z.object({
        field: z.string(),
        local_value: z.string().optional(),
        remote_value: z.string().optional(),
      }),
    )
    .default([]),
  attachments: z
    .array(
      z.object({
        attachment_id: z.string(),
        task_id: z.string(),
        media_type: z.string(),
        byte_size: z.number().int().nonnegative().optional().default(0),
        filename: z.string().nullable().optional(),
        alt_text: z.string().nullable().optional(),
        width: z.number().int().nullable().optional(),
        height: z.number().int().nullable().optional(),
        created_at: z.string().default(""),
        deleted: flagSchema.optional(),
        has_blob: flagSchema.optional(),
      }),
    )
    .default([]),
});

export type ShowResult = z.output<typeof showResultSchema>;

function optionalTimestamp(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function mapEpicLink(link: NonNullable<ShowResult["task"]["epic_parent"]>) {
  const { tags, title } = splitTitleTags(link.title);
  return {
    id: link.id,
    ref: link.ref,
    title,
    tags,
    status: link.status,
    priority: link.priority,
    open: link.open,
  };
}

function mapDependencyItem(item: z.output<typeof dependencyItemSchema>) {
  return {
    id: item.id,
    ref: item.ref,
    title: splitTitleTags(item.title).title,
    status: item.status,
    priority: item.priority,
    deleted: Boolean(item.deleted),
    unresolved: item.unresolved,
    createdAt: item.created_at ?? "",
  };
}

function mapDependencies(raw: ShowResult["dependencies"]) {
  return {
    dependsOnOpen: raw.depends_on_open,
    dependsOnTotal: raw.depends_on_total,
    blocksOpen: raw.blocks_open,
    blocksTotal: raw.blocks_total,
    dependsOn: raw.depends_on.map(mapDependencyItem),
    blocks: raw.blocks.map(mapDependencyItem),
  };
}

function mapRelated(raw: ShowResult["related"][number]) {
  return {
    id: raw.task_id,
    ref: raw.display_ref,
    title: splitTitleTags(raw.title).title,
    status: raw.status,
    priority: raw.priority,
    deleted: Boolean(raw.deleted),
    linkedAt: raw.linked_at,
  };
}

function mapNotes(raw: ShowResult["notes"]) {
  return raw
    .map((note) => ({ id: note.id, body: note.body, createdAt: note.created_at }))
    .sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
      if (a.id === b.id) return 0;
      return a.id < b.id ? 1 : -1;
    });
}

function mapMetadata(raw: ShowResult) {
  const metadata: Record<string, string> = {};
  for (const detail of raw.metadata_details) metadata[detail.key] = detail.value;
  for (const [key, value] of Object.entries(raw.metadata)) metadata[key] = value;
  return Object.fromEntries(
    Object.entries(metadata).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/** Maps the parsed `aven show --full --json` payload into the detail contract. */
export function mapIssueDetail(raw: ShowResult) {
  const task = raw.task;
  const { tags, title } = splitTitleTags(task.title);
  const conflicts: TaskConflict[] = raw.conflicts.map((conflict) => ({
    field: conflict.field,
    localValue: conflict.local_value ?? "",
    remoteValue: conflict.remote_value ?? "",
  }));
  return {
    id: task.id,
    ref: task.ref,
    title,
    tags,
    projectKey: task.project,
    projectPrefix: raw.project_prefix,
    status: task.status,
    priority: task.priority,
    isEpic: Boolean(task.is_epic),
    labels: [...task.labels].sort(),
    metadata: mapMetadata(raw),
    description: raw.description ?? "",
    epicParent: task.epic_parent ? mapEpicLink(task.epic_parent) : null,
    epicChildren: task.epic_children.map(mapEpicLink),
    blockedBy: task.blocked_by,
    blocks: task.blocks,
    hasConflict: Boolean(task.has_conflict) || conflicts.length > 0,
    conflicts,
    availableAt: optionalTimestamp(task.available_at),
    dueOn: optionalTimestamp(task.due_on),
    createdAt: task.created_at,
    updatedAt: task.updated_at,
    dependencies: mapDependencies(raw.dependencies),
    related: raw.related.map(mapRelated),
    notes: mapNotes(raw.notes),
    attachments: raw.attachments.flatMap((attachment) =>
      attachment.deleted
        ? []
        : [
            {
              attachmentId: attachment.attachment_id,
              taskId: attachment.task_id,
              mediaType: attachment.media_type,
              byteSize: attachment.byte_size,
              filename: attachment.filename ?? null,
              altText: attachment.alt_text ?? null,
              width: attachment.width ?? null,
              height: attachment.height ?? null,
              createdAt: attachment.created_at,
              hasBlob: Boolean(attachment.has_blob),
            },
          ],
    ),
  };
}

export interface FetchIssueOptions extends Omit<RunAvenOptions, "label"> {
  readonly workspace?: string | null;
  readonly label?: string;
}

export type IssueDetailResult =
  | { readonly ok: true; readonly issue: IssueDetail }
  | { readonly ok: false; readonly error: AvenError };

function fail(code: AvenError["code"], message: string, stderr?: string): IssueDetailResult {
  const trimmed = stderr?.trim();
  return {
    ok: false,
    error: new AvenError(trimmed ? { code, message, stderr: trimmed } : { code, message }),
  };
}

export function classifyCliError(error: AvenError, ref: string) {
  if (error.code !== "exit") return error;
  const stderr = error.stderr ?? error.message;
  if (/error unknown-ref\b/.test(stderr)) {
    return new AvenError({
      code: "not-found",
      message: `Task ${ref} was not found.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error (?:ref-too-short|invalid-ref)\b/.test(stderr)) {
    return new AvenError({
      code: "invalid-ref",
      message: `Task ref "${ref}" is not valid.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error ambiguous-ref\b/.test(stderr)) {
    return new AvenError({
      code: "invalid-ref",
      message: `Task ref "${ref}" is ambiguous; use a longer ref.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  return error;
}

function unpackRun(run: Extract<RunAvenResult, { ok: true }>): IssueDetailResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(run.stdout);
  } catch (error) {
    return fail(
      "parse",
      `aven show returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      run.stderr,
    );
  }
  const parsed = showResultSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return fail(
      "invalid-output",
      `aven show returned unexpected output: ${parsed.error.message}`,
      run.stderr,
    );
  }
  return { ok: true, issue: mapIssueDetail(parsed.data) };
}

/** Runs `aven show <ref> --full --json` and validates it into the detail payload. */
export async function fetchIssueDetail(
  refInput: string,
  options: FetchIssueOptions = {},
): Promise<IssueDetailResult> {
  const ref = refInput.trim();
  if (ref.length === 0) return fail("invalid-ref", "A task ref is required.");

  const workspace = options.workspace?.trim() || undefined;
  const args = ["show", ref, "--full", "--json"];
  if (workspace) args.push("--workspace", workspace);

  const run = await runAven(args, { ...options, label: options.label ?? "aven show" });
  if (!run.ok) return { ok: false, error: classifyCliError(run.error, ref) };
  return unpackRun(run);
}
