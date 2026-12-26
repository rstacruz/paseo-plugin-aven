import { z } from "zod";
import { TASK_PRIORITIES, TASK_STATUSES } from "./types";

/** Unique within this plugin; the host scopes it by plugin id. */
export const AVEN_TASK_TIMELINE_KIND = "aven-task";

/** Bump when `AvenTaskTimelineItemSchema` changes shape. */
export const AVEN_TASK_TIMELINE_VERSION = 1;

export const AvenTaskTimelineItemSchema = z.object({
  ref: z.string(),
  title: z.string(),
  project: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
});

export type AvenTaskTimelineItem = z.output<typeof AvenTaskTimelineItemSchema>;
