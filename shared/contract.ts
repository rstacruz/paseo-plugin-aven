import { defineRpc, settingsRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "./settings";
import { TASK_PRIORITIES, TASK_STATUSES } from "./types";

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
});
export type AvenSnapshotInput = z.output<typeof avenSnapshotInputSchema>;

export const avenSnapshot = defineRpc({
  name: "aven.snapshot",
  input: avenSnapshotInputSchema,
  output: avenSnapshotSchema,
});
