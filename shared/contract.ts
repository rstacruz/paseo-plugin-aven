import { defineRpc, defineSubscription, settingsRpc } from "@getpaseo/plugin";
import { z } from "zod";
import {
  avenDisplaySettings,
  avenLaunchSettings,
  avenPromptsSettings,
  closedDaysSchema,
  isolationSchema,
  launchSettingsSchema,
} from "./settings";
import { DEFAULT_CLOSED_DAYS, TASK_PRIORITIES, TASK_STATUSES } from "./types";

export const AVEN_RPC_PREFIX = "aven";

export const avenDisplaySettingsRpc = settingsRpc(avenDisplaySettings.id);
export const avenDisplaySettingsRead = avenDisplaySettingsRpc.read;
export const avenDisplaySettingsWrite = avenDisplaySettingsRpc.write;
export const avenDisplaySettingsReset = avenDisplaySettingsRpc.reset;

export const avenPromptsSettingsRpc = settingsRpc(avenPromptsSettings.id);
export const avenPromptsSettingsRead = avenPromptsSettingsRpc.read;
export const avenPromptsSettingsWrite = avenPromptsSettingsRpc.write;
export const avenPromptsSettingsReset = avenPromptsSettingsRpc.reset;

export const avenLaunchSettingsRpc = settingsRpc(avenLaunchSettings.id);
export const avenLaunchSettingsRead = avenLaunchSettingsRpc.read;
export const avenLaunchSettingsWrite = avenLaunchSettingsRpc.write;
export const avenLaunchSettingsReset = avenLaunchSettingsRpc.reset;

export const avenProjectSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
  prefix: z.string(),
});
export type AvenProject = z.output<typeof avenProjectSchema>;

export const avenNoteSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export const avenRelatedTaskSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
});

export const avenTaskConflictSchema = z.object({
  field: z.string(),
  localValue: z.string(),
  remoteValue: z.string(),
});

export const avenAttachmentSchema = z.object({
  attachmentId: z.string(),
  taskId: z.string(),
  sha256: z.string(),
  byteSize: z.number(),
  mediaType: z.string(),
  filename: z.string().nullable(),
  altText: z.string().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  createdAt: z.string(),
});

export const avenTaskSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  projectId: z.string(),
  projectKey: z.string(),
  project: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  isEpic: z.boolean(),
  epicId: z.string().nullable(),
  labels: z.array(z.string()),
  metadata: z.record(z.string(), z.string()),
  availableAt: z.string().nullable(),
  dueOn: z.string().nullable(),
  queueActivityAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  closedAt: z.string().nullable(),
  blockedBy: z.number().int().nonnegative(),
  blocks: z.number().int().nonnegative(),
  hasConflict: z.boolean(),
  conflictCount: z.number().int().nonnegative(),
  conflicts: z.array(avenTaskConflictSchema),
  attachments: z.array(avenAttachmentSchema),
  description: z.string(),
  notes: z.array(avenNoteSchema),
  related: z.array(avenRelatedTaskSchema),
});

export const avenSnapshotSchema = z.object({
  generatedAt: z.string(),
  closedDays: z.number().int().nonnegative(),
  projects: z.array(avenProjectSchema),
  tasks: z.array(avenTaskSchema),
});
export type AvenSnapshot = z.output<typeof avenSnapshotSchema>;

export const avenSnapshotInputSchema = z.object({
  workspace: z.string().trim().min(1).optional(),
  force: z.boolean().default(false),
  closedDays: closedDaysSchema.default(DEFAULT_CLOSED_DAYS),
});
export type AvenSnapshotInput = z.output<typeof avenSnapshotInputSchema>;

export const avenSnapshot = defineRpc({
  name: "aven.snapshot",
  input: avenSnapshotInputSchema,
  output: avenSnapshotSchema,
});

export const avenWorkspaceSchema = z.object({
  key: z.string(),
  name: z.string(),
});
export type AvenWorkspace = z.output<typeof avenWorkspaceSchema>;

export const avenWorkspacesInputSchema = z.object({});
export const avenWorkspacesSchema = z.object({
  workspaces: z.array(avenWorkspaceSchema),
});
export type AvenWorkspaces = z.output<typeof avenWorkspacesSchema>;

export const avenWorkspaces = defineRpc({
  name: "aven.workspaces",
  input: avenWorkspacesInputSchema,
  output: avenWorkspacesSchema,
});

export const avenWatchInputSchema = z.object({
  workspace: z.string().trim().min(1).optional(),
  closedDays: closedDaysSchema.default(DEFAULT_CLOSED_DAYS),
});
export type AvenWatchInput = z.output<typeof avenWatchInputSchema>;

export const avenWatch = defineSubscription({
  name: "aven.watch",
  input: avenWatchInputSchema,
  event: avenSnapshotSchema,
});

export const avenIssueEpicLinkSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  open: z.boolean(),
});
export type AvenIssueEpicLink = z.output<typeof avenIssueEpicLinkSchema>;

export const avenIssueDependencyItemSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  deleted: z.boolean(),
  unresolved: z.boolean(),
  createdAt: z.string(),
});

export const avenIssueDependenciesSchema = z.object({
  dependsOnOpen: z.number().int().nonnegative(),
  dependsOnTotal: z.number().int().nonnegative(),
  blocksOpen: z.number().int().nonnegative(),
  blocksTotal: z.number().int().nonnegative(),
  dependsOn: z.array(avenIssueDependencyItemSchema),
  blocks: z.array(avenIssueDependencyItemSchema),
});

export const avenIssueRelatedTaskSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  deleted: z.boolean(),
  linkedAt: z.string(),
});

export const avenIssueAttachmentSchema = z.object({
  attachmentId: z.string(),
  taskId: z.string(),
  mediaType: z.string(),
  byteSize: z.number().int().nonnegative(),
  filename: z.string().nullable(),
  altText: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  createdAt: z.string(),
  hasBlob: z.boolean(),
});
export type AvenIssueAttachment = z.output<typeof avenIssueAttachmentSchema>;

export const avenIssueSchema = z.object({
  id: z.string(),
  ref: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  projectKey: z.string(),
  projectPrefix: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  isEpic: z.boolean(),
  labels: z.array(z.string()),
  metadata: z.record(z.string(), z.string()),
  description: z.string(),
  epicParent: avenIssueEpicLinkSchema.nullable(),
  epicChildren: z.array(avenIssueEpicLinkSchema),
  blockedBy: z.number().int().nonnegative(),
  blocks: z.number().int().nonnegative(),
  hasConflict: z.boolean(),
  conflicts: z.array(avenTaskConflictSchema),
  availableAt: z.string().nullable(),
  dueOn: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  dependencies: avenIssueDependenciesSchema,
  related: z.array(avenIssueRelatedTaskSchema),
  notes: z.array(avenNoteSchema),
  attachments: z.array(avenIssueAttachmentSchema),
});
export type AvenIssue = z.output<typeof avenIssueSchema>;

export const avenIssueInputSchema = z.object({
  ref: z.string().trim().min(1),
  workspace: z.string().trim().min(1).optional(),
});
export type AvenIssueInput = z.output<typeof avenIssueInputSchema>;

export const avenIssue = defineRpc({
  name: "aven.issue",
  input: avenIssueInputSchema,
  output: avenIssueSchema,
});

export const avenIssuePatchSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    project: z.string().trim().min(1).optional(),
    availableAt: z.string().trim().min(1).nullable().optional(),
    dueOn: z.string().trim().min(1).nullable().optional(),
    epic: z.object({ ref: z.string().trim().min(1) }).nullable().optional(),
    labelsAdd: z.array(z.string().trim().min(1)).optional(),
    labelsRemove: z.array(z.string().trim().min(1)).optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    message: "patch must include at least one field",
  });
export type AvenIssuePatch = z.output<typeof avenIssuePatchSchema>;

export const avenEditInputSchema = avenIssueInputSchema.extend({
  patch: avenIssuePatchSchema,
  expectedUpdatedAt: z.string().trim().min(1).optional(),
});
export type AvenEditInput = z.output<typeof avenEditInputSchema>;

export const avenEditConflictSchema = z.object({
  currentUpdatedAt: z.string(),
  issue: avenIssueSchema.nullable(),
});
export type AvenEditConflict = z.output<typeof avenEditConflictSchema>;

export const avenEditOutputSchema = z.object({
  issue: avenIssueSchema.nullable(),
  applied: avenIssuePatchSchema,
  conflict: avenEditConflictSchema.nullable().optional(),
});
export type AvenEditOutput = z.output<typeof avenEditOutputSchema>;

export const avenEdit = defineRpc({
  name: "aven.edit",
  input: avenEditInputSchema,
  output: avenEditOutputSchema,
});

export const avenLabelListInputSchema = z.object({
  action: z.literal("list"),
  workspace: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).optional(),
  limit: z.number().int().positive().optional(),
});

export const avenLabelCreateInputSchema = z.object({
  action: z.literal("create"),
  workspace: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1),
});

export const avenLabelsInputSchema = z.discriminatedUnion("action", [
  avenLabelListInputSchema,
  avenLabelCreateInputSchema,
]);
export type AvenLabelsInput = z.output<typeof avenLabelsInputSchema>;

export const avenLabelsOutputSchema = z.object({
  labels: z.array(z.string()),
  created: z.string().optional(),
});
export type AvenLabelsOutput = z.output<typeof avenLabelsOutputSchema>;

export const avenLabels = defineRpc({
  name: "aven.labels",
  input: avenLabelsInputSchema,
  output: avenLabelsOutputSchema,
});

export const avenAttachmentPayloadSchema = z.object({
  encoding: z.literal("base64"),
  mimeType: z.string(),
  content: z.string(),
  filename: z.string().nullable().optional(),
  altText: z.string().nullable().optional(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
});
export type AvenAttachmentPayload = z.output<typeof avenAttachmentPayloadSchema>;

export const avenAttachmentInputSchema = z.object({
  attachmentId: z.string().trim().min(1),
  workspace: z.string().trim().min(1).optional(),
  allowNonImage: z.boolean().optional(),
});
export type AvenAttachmentInput = z.output<typeof avenAttachmentInputSchema>;

export const avenAttachment = defineRpc({
  name: "aven.attachment",
  input: avenAttachmentInputSchema,
  output: avenAttachmentPayloadSchema,
});

export const avenLaunchProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  rootPath: z.string(),
  supportsWorktree: z.boolean(),
});
export type AvenLaunchProject = z.output<typeof avenLaunchProjectSchema>;

export const avenLaunchProjectRefSchema = z.object({
  key: z.string(),
  name: z.string(),
  paths: z.array(z.string()),
});
export type AvenLaunchProjectRef = z.output<typeof avenLaunchProjectRefSchema>;

export const avenSendOptionsInputSchema = z.object({
  ref: z.string().trim().min(1),
  workspace: z.string().trim().min(1).optional(),
});
export type AvenSendOptionsInput = z.output<typeof avenSendOptionsInputSchema>;

export const avenSendOptionsSchema = z.object({
  avenProject: avenLaunchProjectRefSchema,
  matchedProjects: z.array(avenLaunchProjectSchema),
  matchCount: z.number().int().nonnegative(),
  defaults: launchSettingsSchema,
});
export type AvenSendOptions = z.output<typeof avenSendOptionsSchema>;

export const avenSendOptions = defineRpc({
  name: "aven.send-options",
  input: avenSendOptionsInputSchema,
  output: avenSendOptionsSchema,
});

export const avenStartAgentInputSchema = z.object({
  ref: z.string().trim().min(1),
  title: z.string().trim().min(1),
  projectId: z.string().trim().min(1),
  prompt: z.string().trim().min(1),
  isolation: isolationSchema,
  provider: z.string().trim().min(1),
  model: z.string().trim().min(1),
  modeId: z.string().trim().min(1).nullable().default(null),
  thinkingOptionId: z.string().trim().min(1).nullable().default(null),
  project: z.string().trim().default(""),
  status: z.enum(TASK_STATUSES).default("todo"),
  priority: z.enum(TASK_PRIORITIES).default("none"),
});
export type AvenStartAgentInput = z.output<typeof avenStartAgentInputSchema>;

export const avenStartAgentSchema = z.object({
  workspaceId: z.string(),
  workspaceName: z.string(),
  projectName: z.string(),
  agentId: z.string(),
});
export type AvenStartAgent = z.output<typeof avenStartAgentSchema>;

export const avenStartAgent = defineRpc({
  name: "aven.start-agent",
  input: avenStartAgentInputSchema,
  output: avenStartAgentSchema,
});
