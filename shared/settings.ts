import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const DEFAULT_VIEW = "queue";
export const DEFAULT_GROUP = "queue";
export const DEFAULT_SORT = "queue";

export const DEFAULT_TASK_PROMPT = [
  "Work on {ref} {title}.",
  "",
  "Run `aven show {ref} --full` for details, add notes with `aven note {ref}`, and update status when you start.",
].join("\n");

export const displaySettingsSchema = z.object({
  workspace: z.string().trim().min(1).nullable().default(null),
  hiddenProjects: z.array(z.string().trim().min(1)).default([]),
  view: z.string().trim().min(1).default(DEFAULT_VIEW),
  group: z.string().trim().min(1).default(DEFAULT_GROUP),
  sort: z.string().trim().min(1).default(DEFAULT_SORT),
  detailWidthFraction: z.number().min(0).max(1).nullable().default(null),
});
export type AvenDisplaySettings = z.output<typeof displaySettingsSchema>;
export type AvenDisplaySettingsInput = z.input<typeof displaySettingsSchema>;

export const promptsSettingsSchema = z.object({
  taskPrompt: z.string().default(DEFAULT_TASK_PROMPT),
});
export type AvenPromptsSettings = z.output<typeof promptsSettingsSchema>;
export type AvenPromptsSettingsInput = z.input<typeof promptsSettingsSchema>;

export const isolationSchema = z.enum(["worktree", "current_checkout"]);
export type AvenIsolation = z.output<typeof isolationSchema>;

export const launchSettingsSchema = z.object({
  provider: z.string().trim().min(1).nullable().default(null),
  model: z.string().trim().min(1).nullable().default(null),
  modeId: z.string().trim().min(1).nullable().default(null),
  thinkingOptionId: z.string().trim().min(1).nullable().default(null),
  isolation: isolationSchema.nullable().default(null),
});
export type AvenLaunchSettings = z.output<typeof launchSettingsSchema>;
export type AvenLaunchSettingsInput = z.input<typeof launchSettingsSchema>;

export const DEFAULT_AVEN_DISPLAY_SETTINGS: AvenDisplaySettings = displaySettingsSchema.parse({});
export const DEFAULT_AVEN_PROMPTS_SETTINGS: AvenPromptsSettings = promptsSettingsSchema.parse({});
export const DEFAULT_AVEN_LAUNCH_SETTINGS: AvenLaunchSettings = launchSettingsSchema.parse({});

export const avenDisplaySettings = defineSettings({
  id: "display",
  scope: "host",
  version: 1,
  schema: displaySettingsSchema,
});

export const avenPromptsSettings = defineSettings({
  id: "prompts",
  scope: "host",
  version: 1,
  schema: promptsSettingsSchema,
});

export const avenLaunchSettings = defineSettings({
  id: "launch",
  scope: "host",
  version: 1,
  schema: launchSettingsSchema,
});
