import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { DEFAULT_CLOSED_DAYS } from "./types";

export const DEFAULT_VIEW = "ready";
export const DEFAULT_GROUP = "queue";
export const DEFAULT_SORT = "queue";

export const CLOSED_DAYS_MIN = 0;
export const CLOSED_DAYS_MAX = 365;
export const MAX_TASK_PROMPT_CHARS = 4000;

export const closedDaysSchema = z
  .number()
  .int()
  .min(CLOSED_DAYS_MIN)
  .max(CLOSED_DAYS_MAX);

export const DEFAULT_TASK_PROMPT = [
  "Work on {ref} {title}.",
  "",
  "Run `aven show {ref} --full` for details, add notes with `aven note {ref}`, and update status when you start.",
].join("\n");

export const TASK_PROMPT_PLACEHOLDERS = [
  { token: "{ref}", label: "task ref", example: "HOM-A3F9" },
  { token: "{title}", label: "task title", example: "Plan layout" },
  { token: "{project}", label: "Aven project", example: "Home" },
] as const;

export function normalizeTaskPrompt(value: string) {
  return value.trim().length === 0 ? DEFAULT_TASK_PROMPT : value;
}

export function parseClosedDaysInput(
  raw: string,
): { readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, error: "Enter a number of days." };
  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: `Use a whole number from ${CLOSED_DAYS_MIN} to ${CLOSED_DAYS_MAX}.`,
    };
  }
  const value = Number(trimmed);
  if (value < CLOSED_DAYS_MIN || value > CLOSED_DAYS_MAX) {
    return {
      ok: false,
      error: `Use a whole number from ${CLOSED_DAYS_MIN} to ${CLOSED_DAYS_MAX}.`,
    };
  }
  return { ok: true, value };
}

export const displaySettingsSchema = z.object({
  workspace: z.string().trim().min(1).nullable().default(null),
  closedDays: closedDaysSchema.default(DEFAULT_CLOSED_DAYS),
  hiddenProjects: z.array(z.string().trim().min(1)).default([]),
  view: z.string().trim().min(1).default(DEFAULT_VIEW),
  group: z.string().trim().min(1).default(DEFAULT_GROUP),
  sort: z.string().trim().min(1).default(DEFAULT_SORT),
  detailWidthFraction: z.number().min(0).max(1).nullable().default(null),
});
export type AvenDisplaySettings = z.output<typeof displaySettingsSchema>;
export type AvenDisplaySettingsInput = z.input<typeof displaySettingsSchema>;

export const promptsSettingsSchema = z.object({
  taskPrompt: z
    .string()
    .max(MAX_TASK_PROMPT_CHARS)
    .refine((value) => value.trim().length > 0, {
      message: "Enter a prompt, or clear the field in the editor to reset to the default.",
    })
    .default(DEFAULT_TASK_PROMPT),
});
export type AvenPromptsSettings = z.output<typeof promptsSettingsSchema>;
export type AvenPromptsSettingsInput = z.input<typeof promptsSettingsSchema>;

export function normalizePromptsSettings(
  values: AvenPromptsSettingsInput,
): AvenPromptsSettings {
  return { taskPrompt: normalizeTaskPrompt(values.taskPrompt ?? DEFAULT_TASK_PROMPT) };
}

export const isolationSchema = z.enum(["worktree", "current_checkout"]);
export type AvenIsolation = z.output<typeof isolationSchema>;

export const launchSettingsSchema = z.object({
  provider: z.string().trim().min(1).nullable().default(null),
  model: z.string().trim().min(1).nullable().default(null),
  modeId: z.string().trim().min(1).nullable().default(null),
  thinkingOptionId: z.string().trim().min(1).nullable().default(null),
  isolation: isolationSchema.nullable().default(null),
  defaultProjectId: z.string().trim().min(1).nullable().default(null),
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
