/**
 * Generates demo/aven-demo.html and demo/catalogue.html from one fixture.
 *
 * Fixture tasks and the detail issue are typed with the real contract types,
 * and counts, queue bands, row cues, grouping, sorting, filters, prompt
 * rendering, and Markdown blocks use the real shared helpers. Layout and CSS
 * are a parallel HTML rendering of the React Native screen (host theme tokens
 * are not defined in this repo); test/demo.test.ts guards the visible labels
 * against the plugin sources.
 *
 * Run: npx tsx demo/render.ts   (rewrites both HTML files)
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PluginTheme } from "@getpaseo/plugin";
import type { AvenIssue, AvenIssueAttachment, AvenSnapshot } from "../shared/contract";
import { projectFilterSummary, projectTaskCounts } from "../shared/filter";
import { filterLabels, hasExactLabel, labelDiff } from "../shared/labels";
import { defaultTaskPrompt } from "../shared/launch";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type AttachmentMetadata,
  type IssueDependencyItem,
  type Project,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "../shared/types";
import { PRIORITY_META } from "../shared/priority";
import { STATUS_META } from "../shared/status";
import {
  GROUP_DEFS,
  MORE_VIEW_GROUPS,
  PRIMARY_VIEWS,
  SORT_DEFS,
  buildSections,
  epicRollups,
  localDateString,
  viewCounts,
  type EpicRollup,
  type GroupId,
  type SortId,
  type TaskGroup,
  type ViewId,
} from "../shared/views";
import {
  attachmentDisplayName,
  attachmentDimensionsLabel,
  formatAttachmentMeta,
  formatByteSize,
  formatDateLabel,
  isImageAttachment,
  partitionMetadata,
} from "../client/detail/format";
import { parseInline, parseMarkdown, type InlineToken, type MarkdownBlock } from "../client/detail/markdown-parse";
import { formatAge, formatAsOf } from "../client/list/format";
import { buildRowCues } from "../client/list/row-cues";
import { avenTokens, projectColor, withAlpha } from "../client/theme/tokens";

/** Fixed "now" so generated pages and PNG renders are deterministic. */
export const NOW = Date.parse("2026-12-23T12:00:00.000Z");
const NOW_SECONDS = Math.floor(NOW / 1000);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const DARK_THEME: PluginTheme = {
  colors: {
    surface0: "#181716",
    surface1: "#1f1e1b",
    surface2: "#282623",
    border: "#2c2a27",
    foreground: "#eeece6",
    foregroundMuted: "#aca69e",
    accent: "#b68af5",
    accentForeground: "#1a1816",
    statusSuccess: "#5ea732",
    statusWarning: "#d9851f",
    statusDanger: "#e8595c",
  },
};
const tokens = avenTokens(DARK_THEME);
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const projectWeb: Project = { id: "proj-web", key: "web", name: "Web App", prefix: "WEB" };
const projectApi: Project = { id: "proj-api", key: "api", name: "API Server", prefix: "API" };
const projectMobile: Project = { id: "proj-mobile", key: "mobile", name: "Mobile", prefix: "MOB" };
const PROJECTS: readonly Project[] = [projectWeb, projectApi, projectMobile];

function ymdOffset(days: number) {
  const date = new Date(NOW);
  date.setDate(date.getDate() + days);
  return localDateString(Math.floor(date.getTime() / 1000));
}

interface AttachmentSpec {
  readonly id: string;
  readonly filename: string;
  readonly alt: string | null;
  readonly mediaType: string;
  readonly width: number | null;
  readonly height: number | null;
  readonly byteSize: number;
  readonly hasBlob: boolean;
}

const DETAIL_ATTACHMENTS: readonly AttachmentSpec[] = [
  {
    id: "att-rate-limit-chart",
    filename: "rate-limit-chart.png",
    alt: "Uploads per minute before and after limiting",
    mediaType: "image/png",
    width: 1200,
    height: 720,
    byteSize: 184320,
    hasBlob: true,
  },
  {
    id: "att-429-response",
    filename: "429-response.png",
    alt: "Sample 429 response with Retry-After header",
    mediaType: "image/png",
    width: 900,
    height: 600,
    byteSize: 96410,
    hasBlob: true,
  },
  {
    id: "att-rate-limit-notes",
    filename: "rate-limit-notes.pdf",
    alt: null,
    mediaType: "application/pdf",
    width: null,
    height: null,
    byteSize: 48214,
    hasBlob: true,
  },
];

function attachmentMetadata(taskId: string, spec: AttachmentSpec): AttachmentMetadata {
  return {
    attachmentId: spec.id,
    taskId,
    sha256: `${spec.id}-sha256`,
    byteSize: spec.byteSize,
    mediaType: spec.mediaType,
    filename: spec.id === "att-rate-limit-chart" ? spec.filename : null,
    altText: spec.alt,
    width: spec.width,
    height: spec.height,
    createdAt: ago(2 * HOUR),
  };
}

function makeTask(
  project: Project,
  number: number,
  title: string,
  overrides: Partial<Task> = {},
): Task {
  const ref = `${project.prefix}-${number}`;
  const base: Task = {
    id: `task-${ref.toLowerCase()}`,
    ref,
    title,
    tags: [],
    projectId: project.id,
    projectKey: project.key,
    project: project.name,
    status: "todo",
    priority: "none",
    isEpic: false,
    epicId: null,
    labels: [],
    metadata: {},
    availableAt: null,
    dueOn: null,
    queueActivityAt: ago(2 * HOUR),
    createdAt: ago(4 * DAY),
    updatedAt: ago(2 * HOUR),
    closedAt: null,
    blockedBy: 0,
    blocks: 0,
    hasConflict: false,
    conflictCount: 0,
    conflicts: [],
    attachments: [],
    description: "",
    notes: [],
    related: [],
  };
  return { ...base, ...overrides };
}

const detailTaskId = "task-api-83";
const detailDescription = [
  "## Context",
  "",
  "Uploads currently share a single limit across all endpoints.",
  "",
  "- Limit each API key to 60 uploads per minute",
  "- Return `429` with a `Retry-After` header",
  "- Keep the existing burst allowance for trusted clients",
  "",
  "See [API guidelines](https://example.com/docs/api-guidelines).",
].join("\n");

const tasks: readonly Task[] = [
  makeTask(projectWeb, 142, "Resolve pricing table sync conflict", {
    status: "active",
    priority: "high",
    hasConflict: true,
    conflictCount: 1,
    conflicts: [
      { field: "title", localValue: "Resolve pricing sync conflict", remoteValue: "Resolve pricing table sync conflict" },
    ],
    labels: ["pricing"],
    queueActivityAt: ago(2 * HOUR),
    updatedAt: ago(2 * HOUR),
  }),
  makeTask(projectApi, 87, "Approve migration for the orders table", {
    status: "todo",
    priority: "urgent",
    labels: ["backend"],
    queueActivityAt: ago(12 * MINUTE),
    updatedAt: ago(12 * MINUTE),
  }),
  makeTask(projectApi, 79, "Refactor search indexer", {
    status: "active",
    priority: "medium",
    labels: ["search"],
    queueActivityAt: ago(9 * DAY),
    updatedAt: ago(9 * DAY),
    createdAt: ago(20 * DAY),
  }),
  makeTask(projectWeb, 118, "Ship onboarding checklist", {
    status: "todo",
    priority: "high",
    dueOn: ymdOffset(0),
    labels: ["growth"],
    queueActivityAt: ago(3 * HOUR),
    updatedAt: ago(3 * HOUR),
  }),
  makeTask(projectApi, 64, "Add CSV export", {
    status: "todo",
    priority: "medium",
    blockedBy: 2,
    epicId: "task-api-50",
    labels: ["reports"],
    queueActivityAt: ago(26 * HOUR),
    updatedAt: ago(26 * HOUR),
  }),
  makeTask(projectApi, 83, "Add rate limiting to the upload endpoint", {
    status: "todo",
    priority: "high",
    tags: ["backend", "api"],
    labels: ["security"],
    metadata: {
      Issue: "https://github.com/acme/api-server/issues/214",
      Owner: "Platform",
      Estimate: "3d",
    },
    availableAt: ago(2 * HOUR),
    queueActivityAt: ago(3 * DAY),
    createdAt: ago(6 * DAY),
    updatedAt: ago(2 * HOUR),
    epicId: "task-api-50",
    attachments: DETAIL_ATTACHMENTS.map((spec) => attachmentMetadata(detailTaskId, spec)),
    description: detailDescription,
    notes: [
      {
        id: "note-1",
        body: "Decision: use a sliding window per API key; 429 responses include `Retry-After`.",
        createdAt: ago(HOUR),
      },
    ],
    related: [
      { id: "task-api-71", ref: "API-71", title: "Write API pagination guide", status: "todo" },
    ],
  }),
  makeTask(projectWeb, 131, "Build settings empty state", {
    status: "active",
    priority: "medium",
    labels: ["design"],
    queueActivityAt: ago(45 * MINUTE),
    updatedAt: ago(45 * MINUTE),
  }),
  makeTask(projectMobile, 42, "Fix flaky login test on Android", {
    status: "todo",
    priority: "high",
    labels: ["quality"],
    queueActivityAt: ago(3 * HOUR),
    updatedAt: ago(3 * HOUR),
  }),
  makeTask(projectApi, 71, "Write API pagination guide", {
    status: "todo",
    priority: "medium",
    labels: ["docs"],
    queueActivityAt: ago(5 * HOUR),
    updatedAt: ago(5 * HOUR),
  }),
  makeTask(projectWeb, 120, "Investigate slow dashboard load", {
    status: "inbox",
    priority: "low",
    labels: ["performance"],
    queueActivityAt: ago(30 * MINUTE),
    updatedAt: ago(30 * MINUTE),
  }),
  makeTask(projectMobile, 31, "Explore offline sync", {
    status: "backlog",
    priority: "low",
    labels: ["research"],
    queueActivityAt: ago(4 * DAY),
    updatedAt: ago(4 * DAY),
  }),
  makeTask(projectApi, 50, "Reliability hardening", {
    status: "active",
    priority: "high",
    isEpic: true,
    tags: ["EPIC"],
    epicId: null,
    queueActivityAt: ago(DAY),
    updatedAt: ago(DAY),
  }),
  makeTask(projectApi, 60, "Add smoke tests for billing", {
    status: "done",
    priority: "medium",
    closedAt: ago(2 * DAY),
    queueActivityAt: ago(2 * DAY),
    updatedAt: ago(2 * DAY),
    createdAt: ago(8 * DAY),
  }),
];

export const fixture: AvenSnapshot = {
  generatedAt: new Date(NOW).toISOString(),
  closedDays: 7,
  projects: [...PROJECTS],
  tasks: [...tasks],
};

function findTask(ref: string) {
  const task = fixture.tasks.find((item) => item.ref === ref);
  if (task === undefined) throw new Error(`missing fixture task: ${ref}`);
  return task;
}

function issueAttachment(spec: AttachmentSpec): AvenIssueAttachment {
  return {
    attachmentId: spec.id,
    taskId: detailTaskId,
    mediaType: spec.mediaType,
    byteSize: spec.byteSize,
    filename: spec.filename,
    altText: spec.alt,
    width: spec.width,
    height: spec.height,
    createdAt: ago(2 * HOUR),
    hasBlob: spec.hasBlob,
  };
}

function dependencyItem(
  task: Task,
  unresolved = false,
): IssueDependencyItem {
  return {
    id: task.id,
    ref: task.ref,
    title: task.title,
    status: task.status,
    priority: task.priority,
    deleted: false,
    unresolved,
    createdAt: task.createdAt,
  };
}

export const issueFixture: AvenIssue = {
  id: detailTaskId,
  ref: "API-83",
  title: "Add rate limiting to the upload endpoint",
  tags: ["backend", "api"],
  projectKey: projectApi.key,
  projectPrefix: projectApi.prefix,
  status: "todo",
  priority: "high",
  isEpic: false,
  labels: ["security"],
  metadata: {
    Issue: "https://github.com/acme/api-server/issues/214",
    Owner: "Platform",
    Estimate: "3d",
  },
  description: detailDescription,
  epicParent: {
    id: "task-api-50",
    ref: "API-50",
    title: "Reliability hardening",
    tags: ["EPIC"],
    status: "active",
    priority: "high",
    open: true,
  },
  epicChildren: [],
  blockedBy: 0,
  blocks: 0,
  hasConflict: false,
  conflicts: [],
  availableAt: ago(2 * HOUR),
  dueOn: null,
  createdAt: ago(6 * DAY),
  updatedAt: ago(2 * HOUR),
  dependencies: {
    dependsOnOpen: 0,
    dependsOnTotal: 1,
    blocksOpen: 0,
    blocksTotal: 0,
    dependsOn: [dependencyItem(findTask("API-60"))],
    blocks: [],
  },
  related: [
    {
      id: "task-api-71",
      ref: "API-71",
      title: "Write API pagination guide",
      status: "todo",
      priority: "medium",
      deleted: false,
      linkedAt: ago(2 * DAY),
    },
  ],
  notes: [
    {
      id: "note-1",
      body: "Decision: use a sliding window per API key; 429 responses include `Retry-After`.",
      createdAt: ago(HOUR),
    },
  ],
  attachments: DETAIL_ATTACHMENTS.map(issueAttachment),
};

const esc = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ICON_PATHS = {
  listTodo:
    '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><rect x="3" y="4" width="6" height="6" rx="1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  refresh:
    '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  settings:
    '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  sparkles:
    '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
  fileText:
    '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  download:
    '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  image:
    '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  ellipsis:
    '<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  pencil:
    '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  calendar:
    '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
} as const;

type IconName = keyof typeof ICON_PATHS;

function icon(name: IconName, size: number, strokeWidth = 2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

function priorityColor(priority: TaskPriority) {
  if (priority === "urgent") return tokens.prUrgent;
  if (priority === "high") return tokens.prHigh;
  if (priority === "medium") return tokens.muted;
  return tokens.faint;
}

function priorityGlyph(priority: TaskPriority) {
  const color = priorityColor(priority);
  if (priority === "urgent") {
    return `<span class="glyph-slot" aria-label="urgent"><span class="pg-urgent"><i></i><i></i></span></span>`;
  }
  if (priority === "none") {
    return `<span class="glyph-slot" aria-label="none"><span class="pg-none"><i></i><i></i><i></i></span></span>`;
  }
  const filled = priority === "low" ? 1 : priority === "medium" ? 2 : 3;
  const bars = [5, 9, 12]
    .map(
      (height, index) =>
        `<i style="height:${height}px;background:${color};opacity:${index < filled ? 1 : 0.25}"></i>`,
    )
    .join("");
  return `<span class="glyph-slot" aria-label="${priority}"><span class="pg-bars">${bars}</span></span>`;
}

function priorityButton(priority: TaskPriority, expanded = false) {
  const label = PRIORITY_META[priority].label;
  return `<span class="detail-icon-button detail-priority-button" role="button" aria-label="Priority: ${esc(label)}" aria-expanded="${expanded}">${priorityGlyph(priority)}</span>`;
}

function statusColor(status: TaskStatus) {
  if (status === "active") return tokens.stActive;
  if (status === "todo") return tokens.stTodo;
  if (status === "inbox") return tokens.accent;
  return tokens.faint;
}

function statusGlyph(status: TaskStatus) {
  const color = statusColor(status);
  if (status === "done" || status === "canceled") {
    return `<span class="glyph-slot" aria-label="${status}"><span class="sg-done" style="background:${color}">${status === "done" ? "✓" : "✕"}</span></span>`;
  }
  const borderStyle = status === "inbox" ? "dotted" : status === "backlog" ? "dashed" : "solid";
  const inner =
    status === "active" ? `<i style="background:${color}"></i>` : "";
  return `<span class="glyph-slot" aria-label="${status}"><span class="sg-ring" style="border:1.5px ${borderStyle} ${color}">${inner}</span></span>`;
}

function statusPill(status: TaskStatus) {
  const meta = STATUS_META[status];
  const color = statusColor(status);
  return `<span class="status-pill" role="button" aria-label="Status: ${esc(meta.label)}" style="background:${withAlpha(color, 0.14)};border-color:${withAlpha(color, 0.36)}">${statusGlyph(status)}<span class="status-pill-text">${esc(meta.label)}</span><span class="status-pill-chev" style="color:${color}">${icon("chevronDown", 13)}</span></span>`;
}

function pickerOptionHtml({
  kind,
  label,
  hint,
  glyph,
  color,
  selected,
}: {
  readonly kind: "status" | "priority";
  readonly label: string;
  readonly hint: string;
  readonly glyph: string;
  readonly color: string;
  readonly selected: boolean;
}) {
  const tint = selected ? ` style="background:${withAlpha(color, 0.12)}"` : "";
  const check = selected
    ? `<span class="${kind}-option-check" style="color:${color}">${icon("check", 14)}</span>`
    : "";
  return `<div class="${kind}-option" role="menuitem" aria-label="${esc(label)}" aria-checked="${selected}"${tint}>${glyph}<span class="${kind}-option-text"><span class="${kind}-option-label">${esc(label)}</span><span class="${kind}-option-hint">${esc(hint)}</span></span>${check}</div>`;
}

function pickerPopoverHtml(kind: "status" | "priority", label: string, options: string[]) {
  return `<div class="${kind}-popover" role="menu" aria-label="${esc(label)}">${options.join("")}</div>`;
}

function statusPickerHtml(current: TaskStatus) {
  const options = TASK_STATUSES.map((status) => {
    const meta = STATUS_META[status];
    return pickerOptionHtml({
      kind: "status",
      label: meta.label,
      hint: meta.hint,
      glyph: statusGlyph(status),
      color: statusColor(status),
      selected: status === current,
    });
  });
  return pickerPopoverHtml("status", "Status", options);
}

function priorityPickerHtml(current: TaskPriority) {
  const options = TASK_PRIORITIES.map((priority) => {
    const meta = PRIORITY_META[priority];
    return pickerOptionHtml({
      kind: "priority",
      label: meta.label,
      hint: meta.hint,
      glyph: priorityGlyph(priority),
      color: priorityColor(priority),
      selected: priority === current,
    });
  });
  return pickerPopoverHtml("priority", "Priority", options);
}

function renderChips(
  task: Task,
  rollup: EpicRollup | undefined,
  nowSeconds: number,
  today: string,
) {
  const cues = buildRowCues(task, { nowSeconds, today });
  const imageCount = task.attachments.filter((item) => item.mediaType.startsWith("image/")).length;
  const parts: string[] = [];
  parts.push(`<span class="chip chip-copy" role="button" aria-label="Copy ${esc(task.ref)}" title="Copy ${esc(task.ref)}"><span class="chip-text">${esc(task.ref)}</span></span>`);
  const projectName = task.project || task.projectKey;
  if (projectName.length > 0) {
    parts.push(
      `<span class="chip"><span class="chip-dot" style="background:${projectColor(task.projectKey, tokens.dark)}"></span><span class="chip-text">${esc(projectName)}</span></span>`,
    );
  }
  const visibleLabels = task.labels.slice(0, 2);
  for (const label of visibleLabels) {
    parts.push(`<span class="chip"><span class="chip-text chip-tag-text">${esc(label)}</span></span>`);
  }
  const extraLabels = task.labels.length - visibleLabels.length;
  if (extraLabels > 0) {
    parts.push(`<span class="chip"><span class="chip-text chip-tag-text">+${extraLabels}</span></span>`);
  }
  if (task.isEpic) {
    parts.push(
      `<span class="chip"><span class="chip-text">${rollup?.done ?? 0}/${rollup?.total ?? 0}</span></span>`,
    );
  }
  for (const cue of cues) {
    const tone = cue.tone === "warn" ? " cue-warn" : cue.tone === "bad" ? " cue-bad" : cue.tone === "good" ? " cue-good" : "";
    parts.push(`<span class="cue${tone}">${esc(cue.label)}</span>`);
  }
  if (imageCount > 0) {
    parts.push(
      `<span class="chip"><span class="img-ic">${icon("image", 11)}</span><span class="chip-text">${imageCount}</span></span>`,
    );
  }
  return parts.join("");
}

function renderTaskRow(
  task: Task,
  options: {
    readonly first: boolean;
    readonly rollup: EpicRollup | undefined;
    readonly nowSeconds: number;
    readonly today: string;
  },
) {
  const closed = task.status === "done" || task.status === "canceled";
  const age = formatAge(task.updatedAt, options.nowSeconds);
  return `<div class="row${options.first ? " row-first" : ""}">
      ${priorityGlyph(task.priority)}
      ${statusGlyph(task.status)}
      <div class="row-title-col">
        <div class="title-line">${task.isEpic ? `<span class="epic-glyph">★</span>` : ""}<span class="row-title${closed ? " row-title-closed" : ""}">${esc(task.title)}</span></div>
      </div>
      <div class="row-chips">${renderChips(task, options.rollup, options.nowSeconds, options.today)}</div>
      <div class="row-age">${esc(age)}</div>
    </div>`;
}

function renderGroupHeader(section: TaskGroup) {
  const countLabel = `${section.tasks.length} ${section.tasks.length === 1 ? "task" : "tasks"}`;
  if (section.kind === "epic" && section.epic) {
    const epic = section.epic;
    return `<div class="group-head">
        <span class="group-chev">${icon("chevronDown", 12)}</span>
        <span class="epic-pill">
          <span class="epic-tag">${esc(epic.tags[0] ?? "EPIC")}</span>
          <span class="epic-title">${esc(epic.title)}</span>
        </span>
        <span class="group-meta">${esc(countLabel)} · ${esc(epic.ref)}</span>
      </div>`;
  }
  if (section.kind === "no-epic") {
    return `<div class="group-head">
        <span class="group-chev">${icon("chevronDown", 12)}</span>
        <span class="group-name">No epic</span>
        <span class="group-meta">${esc(countLabel)}</span>
      </div>`;
  }
  const dot =
    section.project === undefined
      ? ""
      : `<span class="group-dot" style="background:${projectColor(section.project.key, tokens.dark)}"></span>`;
  return `<div class="group-head">
      <span class="group-chev">${icon("chevronDown", 12)}</span>
      ${dot}
      <span class="group-name">${esc(section.label)}</span>
      <span class="group-count">${section.tasks.length}</span>
    </div>`;
}

function renderTaskList(
  fx: AvenSnapshot,
  options: {
    readonly view: ViewId;
    readonly group: GroupId;
    readonly sort: SortId;
    readonly search: string;
    readonly hiddenProjects: readonly string[];
    readonly collapsed: readonly string[];
    readonly nowSeconds: number;
  },
) {
  const sections = buildSections(fx.tasks, {
    view: options.view,
    group: options.group,
    sort: options.sort,
    search: options.search,
    hiddenProjects: options.hiddenProjects,
    projects: fx.projects,
    nowSeconds: options.nowSeconds,
  });
  const rollups = epicRollups(fx.tasks);
  const today = localDateString(options.nowSeconds);
  if (sections.length === 0) {
    return `<div class="empty-state">
        <div class="empty-title">${options.search.length > 0 || options.hiddenProjects.length > 0 ? "No tasks match these filters" : "No tasks here"}</div>
      </div>`;
  }
  return sections
    .map((section) => {
      const collapsed = options.collapsed.includes(section.id);
      const rows = collapsed
        ? ""
        : section.tasks
            .map((task, index) =>
              renderTaskRow(task, {
                first: index === 0,
                rollup: rollups.get(task.id),
                nowSeconds: options.nowSeconds,
                today,
              }),
            )
            .join("");
      return `<div class="group-section">
          ${renderGroupHeader(section)}${rows}
        </div>`;
    })
    .join("");
}

function renderMoreMenu(view: ViewId, counts: Record<ViewId, number>) {
  const chunks: string[] = [];
  let index = 0;
  for (const group of MORE_VIEW_GROUPS) {
    const items = group.items.filter((def) => def.id !== view);
    if (items.length === 0) continue;
    const rows = items
      .map(
        (def) =>
          `<div class="menu-item"><span class="menu-item-text">${esc(def.label)}</span><span class="menu-item-count">${counts[def.id]}</span></div>`,
      )
      .join("");
    chunks.push(
      `<div class="more-section${index > 0 ? " more-divider" : ""}"><div class="more-title">${esc(group.title)}</div>${rows}</div>`,
    );
    index += 1;
  }
  return `<div class="more-menu">${chunks.join("")}</div>`;
}

function renderOptionMenu(
  defs: readonly { readonly id: string; readonly label: string }[],
  value: string,
) {
  return defs
    .map((def) => {
      const selected = def.id === value;
      return `<div class="menu-item${selected ? " menu-item-selected" : ""}"><span class="menu-item-text${selected ? " selected" : ""}">${esc(def.label)}</span>${selected ? `<span class="menu-check">✓</span>` : ""}</div>`;
    })
    .join("");
}

function renderProjectFilter(
  fx: AvenSnapshot,
  options: {
    readonly open: boolean;
    readonly hiddenProjects: readonly string[];
    readonly counts: ReadonlyMap<string, number>;
  },
) {
  const hiddenSet = new Set(options.hiddenProjects);
  const summary = projectFilterSummary(fx.projects, hiddenSet);
  const dots =
    summary.hiddenCount > 0
      ? `<span class="pf-dots">${summary.visibleProjects
          .slice(0, 4)
          .map(
            (project) =>
              `<span class="pf-dot-sm" style="background:${projectColor(project.key, tokens.dark)}"></span>`,
          )
          .join("")}</span>`
      : "";
  const button = `<div class="control-button">${dots}<span class="control-text">${esc(summary.label)}</span>${icon("chevronDown", 16)}</div>`;
  if (!options.open) {
    return `<div class="dropdown-wrap">${button}</div>`;
  }
  const rows = fx.projects
    .map((project) => {
      const checked = !hiddenSet.has(project.key);
      const count = options.counts.get(project.key) ?? 0;
      return `<div class="pf-row">
          <span class="pf-check${checked ? " checked" : ""}">${checked ? "✓" : ""}</span>
          <span class="pf-dot" style="background:${projectColor(project.key, tokens.dark)}"></span>
          <span class="pf-name">${esc(project.name)}</span>
          <span class="pf-count">${count}</span>
        </div>`;
    })
    .join("");
  const popover = `<div class="project-popover">
      <div class="pf-actions"><span class="pf-action">All</span><span class="pf-action">None</span></div>
      <div class="pf-search">Filter projects…</div>
      <div class="pf-list">${rows}</div>
      <div class="pf-foot">Counts follow the current view and search. Hidden projects stay hidden, and new projects start selected.</div>
    </div>`;
  return `<div class="dropdown-wrap">${button}${popover}</div>`;
}

function renderInline(tokensList: readonly InlineToken[]): string {
  return tokensList
    .map((token) => {
      switch (token.kind) {
        case "text":
          return esc(token.text);
        case "code":
          return `<code class="md-code">${esc(token.text)}</code>`;
        case "bold":
          return `<strong class="md-bold">${renderInline(token.children)}</strong>`;
        case "italic":
          return `<em class="md-italic">${renderInline(token.children)}</em>`;
        case "strike":
          return `<s class="md-strike">${renderInline(token.children)}</s>`;
        case "link": {
          const content = renderInline(token.children);
          return token.url === null ? content : `<span class="md-link">${content}</span>`;
        }
      }
    })
    .join("");
}

function renderMarkdownBlocks(blocks: readonly MarkdownBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.kind) {
        case "heading":
          return `<div class="md-heading${block.level <= 2 ? " md-heading-large" : ""}">${renderInline(parseInline(block.text))}</div>`;
        case "paragraph":
          return `<div class="md-paragraph">${renderInline(parseInline(block.text))}</div>`;
        case "code":
          return `<pre class="md-code-block">${esc(block.text)}</pre>`;
        case "quote":
          return `<div class="md-quote">${renderMarkdownBlocks(block.blocks)}</div>`;
        case "list": {
          const items = block.items
            .map(
              (item) =>
                `<div class="md-list-row" style="padding-left:${item.depth * 14}px"><span class="md-list-marker">${esc(item.marker)}</span><span class="md-list-text">${renderInline(parseInline(item.text))}</span></div>`,
            )
            .join("");
          return `<div class="md-list">${items}</div>`;
        }
        case "rule":
          return `<div class="md-rule"></div>`;
      }
    })
    .join("");
}

function renderMarkdown(source: string) {
  return `<div class="md-blocks">${renderMarkdownBlocks(parseMarkdown(source))}</div>`;
}

function renderDetailTaskRow(
  item: {
    readonly title: string;
    readonly ref: string;
    readonly status: TaskStatus;
    readonly priority: TaskPriority;
    readonly unresolved?: boolean;
  },
  options: { readonly first?: boolean; readonly plain?: boolean } = {},
) {
  return `<div class="detail-task-row${options.first ? " detail-task-row-first" : ""}${options.plain ? " plain" : ""}">
      ${priorityGlyph(item.priority)}
      ${statusGlyph(item.status)}
      <span class="detail-task-title">${esc(item.title)}</span>
      ${item.unresolved ? `<span class="detail-task-cue">open</span>` : ""}
      <span class="detail-task-ref">${esc(item.ref)}</span>
    </div>`;
}

function detailSection(title: string, content: string, count?: number) {
  return `<div class="detail-section">
      <div class="detail-section-head"><span class="detail-section-title">${esc(title)}</span>${count === undefined ? "" : `<span class="detail-section-count">· ${count}</span>`}</div>
      ${content}
    </div>`;
}

function attachmentArtwork(spec: AttachmentSpec, index: number) {
  if (spec.mediaType === "image/png" && index === 0) {
    return `<svg viewBox="0 0 240 144" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <rect width="240" height="144" fill="#151822"/>
        <g stroke="#262c3a" stroke-width="1">
          <line x1="20" y1="28" x2="224" y2="28"/>
          <line x1="20" y1="54" x2="224" y2="54"/>
          <line x1="20" y1="80" x2="224" y2="80"/>
          <line x1="20" y1="106" x2="224" y2="106"/>
        </g>
        <path d="M20 106 C 40 104 50 102 66 88 C 82 74 92 42 108 36 C 124 30 140 78 158 96 C 176 112 200 110 224 108" fill="none" stroke="#5cb5ff" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M20 106 C 40 105 52 105 68 104 C 84 103 96 104 112 104 C 130 105 144 106 162 106 C 184 107 204 107 224 107" fill="none" stroke="#b68af5" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 4"/>
        <rect x="20" y="12" width="70" height="6" rx="3" fill="#3a4052"/>
      </svg>`;
  }
  return `<svg viewBox="0 0 240 144" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <rect width="240" height="144" fill="#181b23"/>
      <rect x="26" y="20" width="188" height="104" rx="10" fill="#11141b" stroke="#2c3342"/>
      <circle cx="42" cy="38" r="4" fill="#e8595c"/>
      <text x="56" y="42" font-family="ui-monospace, monospace" font-size="10" fill="#e8595c">429 Too Many Requests</text>
      <rect x="40" y="58" width="110" height="6" rx="3" fill="#3a4052"/>
      <rect x="40" y="72" width="150" height="6" rx="3" fill="#2b3140"/>
      <rect x="40" y="90" width="86" height="16" rx="5" fill="#2a2438" stroke="#5b4b7c"/>
      <text x="49" y="102" font-family="ui-monospace, monospace" font-size="9" fill="#c8b6ee">Retry-After: 60</text>
    </svg>`;
}

function renderEditForm(issue: AvenIssue, fx: AvenSnapshot) {
  const project = fx.projects.find((item) => item.key === issue.projectKey);
  const epic = issue.epicParent;
  const availableValue =
    issue.availableAt === null ? "" : issue.availableAt.slice(0, 10);
  const availableCurrent =
    issue.availableAt === null ? "From now" : formatDateLabel(issue.availableAt);
  const dueCurrent = issue.dueOn === null ? "Set date" : formatDateLabel(issue.dueOn);
  return `<div class="edit-overlay">
      <div class="edit-scrim"></div>
      <div class="edit-sheet" role="dialog" aria-label="Edit task">
        <div class="edit-header">
          <span class="edit-title">Edit task</span>
          <span class="edit-ref">${esc(issue.ref)}</span>
          <span class="edit-header-spacer"></span>
          <span class="edit-close" role="button" aria-label="Close edit form">${icon("x", 15)}</span>
        </div>
        <div class="edit-body">
          <div class="edit-field">
            <div class="edit-label">Title</div>
            <div class="edit-input">Add rate limiting to uploads</div>
          </div>
          <div class="edit-field">
            <div class="edit-label">Status</div>
            <div class="edit-trigger">${statusGlyph(issue.status)}<span class="edit-trigger-text">${esc(STATUS_META[issue.status].label)}</span>${icon("chevronDown", 14)}</div>
          </div>
          <div class="edit-field">
            <div class="edit-label">Priority</div>
            <div class="edit-trigger">${priorityGlyph(issue.priority)}<span class="edit-trigger-text">${esc(PRIORITY_META[issue.priority].label)}</span>${icon("chevronDown", 14)}</div>
          </div>
          <div class="edit-field">
            <div class="edit-label">Project · Epic</div>
            <div class="edit-pair">
              <div class="edit-trigger"><span class="edit-dot" style="background:${projectColor(issue.projectKey, tokens.dark)}"></span><span class="edit-trigger-text">${esc(project?.name ?? issue.projectKey)}</span>${icon("chevronDown", 14)}</div>
              <div class="edit-trigger"><span class="edit-dot" style="background:var(--accent)"></span><span class="edit-trigger-text">${esc(epic?.title ?? "No epic")}</span>${icon("chevronDown", 14)}</div>
            </div>
          </div>
          <div class="edit-field">
            <div class="edit-label">Available</div>
            <div class="edit-helper">Current: ${esc(availableCurrent)}</div>
            <div class="edit-pair">
              <div class="edit-date-field">
                <div class="edit-input edit-date-input">${esc(availableValue)}</div>
                <span class="edit-date-icon">${icon("calendar", 14)}</span>
              </div>
              <span class="edit-clear">From now</span>
            </div>
          </div>
          <div class="edit-field">
            <div class="edit-label">Due</div>
            <div class="edit-helper">Current: ${esc(dueCurrent)}</div>
            <div class="edit-pair">
              <div class="edit-date-field">
                <div class="edit-input edit-date-input">tomorrow</div>
                <span class="edit-date-icon">${icon("calendar", 14)}</span>
              </div>
              <span class="edit-clear">Clear</span>
            </div>
          </div>
        </div>
        <div class="edit-footer">
          <span class="edit-footer-status">● 2 unsaved changes</span>
          <span class="edit-pill edit-pill-secondary">Discard</span>
          <span class="edit-pill edit-pill-primary">Save changes</span>
        </div>
      </div>
    </div>`;
}

const DEMO_WORKSPACE_LABELS = ["frontend-work", "incident-triage", "ready-for-agent", "security"];

function labelEditorContentHtml(
  query: string,
  currentLabels: readonly string[],
  staged: readonly string[],
) {
  const allLabels = Array.from(
    new Set([...currentLabels, ...DEMO_WORKSPACE_LABELS, ...staged]),
  ).sort((a, b) => a.localeCompare(b));
  const visible = filterLabels(allLabels, query);
  const trimmed = query.trim();
  const showCreate = trimmed.length > 0 && !hasExactLabel(allLabels, trimmed);
  const diff = labelDiff(currentLabels, staged);
  const applyDisabled = diff.labelsAdd.length === 0 && diff.labelsRemove.length === 0;
  const rows = visible
    .map((label) => {
      const checked = staged.includes(label);
      return `<div class="label-option" role="checkbox" aria-label="${esc(label)}" aria-checked="${checked}"><span class="label-check${checked ? " label-check-on" : ""}">${checked ? icon("check", 10) : ""}</span><span class="label-option-text">${esc(label)}</span></div>`;
    })
    .join("");
  const createRow = showCreate
    ? `<div class="label-create" role="button" aria-label="Create label ${esc(trimmed)}"><span class="label-create-icon">${icon("plus", 13)}</span><span>Create '${esc(trimmed)}'</span></div>`
    : "";
  const empty =
    visible.length === 0 && !showCreate
      ? `<div class="label-empty">No labels match.</div>`
      : "";
  return `<div class="label-editor">
    <div class="label-search${query.length > 0 ? " label-search-value" : ""}" role="searchbox" aria-label="Search labels">${query.length > 0 ? esc(query) : "Search labels…"}</div>
    <div class="label-list">${rows}${createRow}${empty}</div>
    <div class="label-footer">
      <span class="label-pill" role="button" aria-label="Cancel">Cancel</span>
      <span class="label-pill label-pill-primary${applyDisabled ? " label-pill-disabled" : ""}" role="button" aria-label="Apply label changes">Apply</span>
    </div>
  </div>`;
}

function renderDetailPanel(
  task: Task,
  issue: AvenIssue,
  fx: AvenSnapshot,
  nowSeconds: number,
  {
    detailMenu = false,
    statusPicker = false,
    priorityPicker = false,
    editForm = false,
    compact = false,
    labelSheet = false,
    labelQuery = "",
  }: {
    readonly detailMenu?: boolean;
    readonly statusPicker?: boolean;
    readonly priorityPicker?: boolean;
    readonly editForm?: boolean;
    readonly compact?: boolean;
    readonly labelSheet?: boolean;
    readonly labelQuery?: string;
  } = {},
) {
  const epic = issue.epicParent;
  const project = task.project || task.projectKey;
  const { rows: metadataRows, links } = partitionMetadata(issue.metadata);
  const images = issue.attachments.filter((item) => isImageAttachment(item.mediaType));
  const files = issue.attachments.filter((item) => !isImageAttachment(item.mediaType));

  const metaTable =
    metadataRows.length === 0
      ? ""
      : detailSection(
          "Metadata",
          `<div class="kv-table">${metadataRows
            .map(
              ([key, value], index) =>
                `<div class="kv-row${index === 0 ? " kv-row-first" : ""}"><span class="kv-key">${esc(key)}</span><span class="kv-value">${esc(value)}</span></div>`,
            )
            .join("")}</div>`,
        );

  const linksTable =
    links.length === 0
      ? ""
      : detailSection(
          "Links",
          `<div class="kv-table">${links
            .map(
              ([key, value], index) =>
                `<div class="kv-row${index === 0 ? " kv-row-first" : ""}"><span class="kv-key">${esc(key)}</span><span class="kv-link">${esc(value.replace(/^https?:\/\//i, ""))}</span></div>`,
            )
            .join("")}</div>`,
        );

  const description = detailSection(
    "Description",
    `<div class="md-box">${renderMarkdown(issue.description)}</div>`,
  );

  const deps = issue.dependencies;
  const hasDeps =
    deps.dependsOn.length > 0 ||
    deps.blocks.length > 0 ||
    issue.blockedBy > 0 ||
    issue.blocks > 0;
  const dependsOn = deps.dependsOn.length > 0
    ? `<div class="detail-subhead">Blocked by${deps.dependsOnOpen > 0 ? ` · ${deps.dependsOnOpen} open` : ""}</div>
        <div class="detail-task-list">${deps.dependsOn
          .map((item, index) => renderDetailTaskRow(item, { first: index === 0 }))
          .join("")}</div>`
    : "";
  const blocks = deps.blocks.length > 0
    ? `<div class="detail-subhead">Blocks${deps.blocksOpen > 0 ? ` · ${deps.blocksOpen} open` : ""}</div>
        <div class="detail-task-list">${deps.blocks
          .map((item, index) => renderDetailTaskRow(item, { first: index === 0 }))
          .join("")}</div>`
    : "";
  const dependencies = hasDeps ? detailSection("Dependencies", `${dependsOn}${blocks}`) : "";

  const notes =
    issue.notes.length === 0
      ? ""
      : detailSection(
          "Notes",
          issue.notes
            .map((note) => {
              const age = formatAge(note.createdAt, nowSeconds);
              const when = age === "now" ? "just now" : `${age} ago`;
              return `<div class="detail-note"><div class="detail-note-when">${esc(when)}</div>${renderMarkdown(note.body)}</div>`;
            })
            .join(""),
          issue.notes.length,
        );

  const related =
    issue.related.length === 0
      ? ""
      : detailSection(
          "Related",
          `<div class="detail-related-list">${issue.related
            .map((item) => renderDetailTaskRow(item, { plain: true }))
            .join("")}</div>`,
          issue.related.length,
        );

  const gallery = images
    .map((attachment) => {
      const spec = DETAIL_ATTACHMENTS.find((item) => item.id === attachment.attachmentId);
      const name = attachmentDisplayName(attachment);
      const altText = attachment.altText?.trim() ?? "";
      const imageMeta = [
        attachmentDimensionsLabel(attachment.width, attachment.height),
        formatByteSize(attachment.byteSize),
      ]
        .filter((part): part is string => part !== null && part.length > 0)
        .join(" · ");
      const index = DETAIL_ATTACHMENTS.findIndex((item) => item.id === attachment.attachmentId);
      const art = spec === undefined ? "" : attachmentArtwork(spec, index);
      return `<div class="attachment-card">
          <div class="attachment-frame" style="aspect-ratio:${attachment.width ?? 16}/${attachment.height ?? 10}">${art}</div>
          <div class="attachment-caption">
            <div class="attachment-name">${esc(name)}</div>
            ${altText.length > 0 && altText !== name ? `<div class="attachment-alt">${esc(altText)}</div>` : ""}
            <div class="attachment-meta">${esc(imageMeta)}</div>
          </div>
        </div>`;
    })
    .join("");
  const fileRows = files
    .map(
      (attachment, index) =>
        `<div class="attachment-row${index === 0 ? " attachment-row-first" : ""}">
          <span class="attachment-file-ic">${icon("fileText", 13)}</span>
          <span class="attachment-file-name">${esc(attachmentDisplayName(attachment))}</span>
          <span class="attachment-file-meta">${esc(formatAttachmentMeta(attachment))}</span>
          <span class="attachment-file-ic">${icon("download", 12)}</span>
        </div>`,
    )
    .join("");
  const attachments =
    images.length === 0 && files.length === 0
      ? ""
      : detailSection(
          "Attachments",
          `<div class="detail-attachment-block">${images.length > 0 ? `<div class="attachment-gallery">${gallery}</div>` : ""}${files.length > 0 ? `<div class="attachment-list">${fileRows}</div>` : ""}</div>`,
          issue.attachments.length,
        );

  const dateRows: string[] = [];
  dateRows.push(
    `<div class="detail-date-row"><span class="detail-date-label">Created</span><span class="detail-date-value">${esc(formatDateLabel(issue.createdAt))}</span></div>`,
  );
  const updatedAge = formatAge(issue.updatedAt, nowSeconds);
  dateRows.push(
    `<div class="detail-date-row"><span class="detail-date-label">Updated</span><span class="detail-date-value">${esc(formatDateLabel(issue.updatedAt))} · ${esc(updatedAge === "now" ? "just now" : `${updatedAge} ago`)}</span></div>`,
  );
  if (issue.availableAt !== null) {
    dateRows.push(
      `<div class="detail-date-row"><span class="detail-date-label">Available</span><span class="detail-date-value">${esc(formatDateLabel(issue.availableAt))}</span></div>`,
    );
  }
  if (issue.dueOn !== null) {
    dateRows.push(
      `<div class="detail-date-row"><span class="detail-date-label">Due</span><span class="detail-date-value">${esc(formatDateLabel(issue.dueOn))}</span></div>`,
    );
  }
  const dates = detailSection("Dates", `<div class="detail-date-grid">${dateRows.join("")}</div>`);

  const breadcrumb = `<div class="detail-breadcrumb">
      <span class="detail-breadcrumb-dot" style="background:${projectColor(task.projectKey, tokens.dark)}"></span>
      <span class="detail-breadcrumb-project">${esc(project)}</span>
      <span class="detail-breadcrumb-sep">›</span>
      ${
        epic === null
          ? `<span class="detail-breadcrumb-epic detail-breadcrumb-epic-muted">no epic</span>`
          : `<span class="detail-breadcrumb-epic">${esc(epic.title)}</span>`
      }
    </div>`;

  const chipBits: string[] = [];
  for (const tag of issue.tags) {
    chipBits.push(`<span class="chip"><span class="chip-text chip-tag-text">${esc(tag)}</span></span>`);
  }
  for (const label of issue.labels) {
    chipBits.push(`<span class="chip"><span class="chip-text chip-tag-text">${esc(label)}</span><span class="chip-remove" role="button" aria-label="Remove label ${esc(label)}">${icon("x", 9)}</span></span>`);
  }
  const stagedLabels = labelSheet ? [...issue.labels, "frontend-work"] : issue.labels;
  const labelTrigger = `<span class="chip chip-add" role="button" aria-label="Add label" aria-expanded="${labelSheet}">+ Label</span>`;
  const wideLabelPopover =
    labelSheet && !compact
      ? `<div class="label-popover" role="menu" aria-label="Labels">${labelEditorContentHtml(labelQuery, issue.labels, stagedLabels)}</div>`
      : "";
  chipBits.push(`<span class="label-editor-wrap">${labelTrigger}${wideLabelPopover}</span>`);
  const compactLabelSheet =
    labelSheet && compact
      ? `<div class="label-scrim"></div><div class="label-sheet" role="dialog" aria-label="Labels"><div class="label-sheet-head"><span class="label-sheet-title">Labels</span><span class="label-sheet-close" role="button" aria-label="Close labels">${icon("x", 15)}</span></div>${labelEditorContentHtml(labelQuery, issue.labels, stagedLabels)}</div>`
      : "";

  const detailMenuHtml = detailMenu
    ? `<div class="detail-more-menu" role="menu" aria-label="More actions">
        <div class="menu-item" role="menuitem" aria-label="Start agent"><span class="detail-menu-label">${icon("sparkles", 13)}<span class="menu-item-text">Start agent</span></span></div>
        <div class="menu-item" role="menuitem" aria-label="Refresh task details"><span class="detail-menu-label">${icon("refresh", 13)}<span class="menu-item-text">Refresh</span></span></div>
      </div>`
    : "";

  const scrimHtml = compact ? "" : `<div class="detail-scrim"></div>`;
  const resizeHtml = compact ? "" : `<div class="detail-resize-handle"></div>`;
  const backButton = compact
    ? `<span class="detail-icon-button" role="button" aria-label="Close details">${icon("arrowLeft", 15)}</span>`
    : "";
  const closeButton = compact
    ? ""
    : `<span class="detail-icon-button" role="button" aria-label="Close details">${icon("x", 15)}</span>`;

  return `${scrimHtml}
    <div class="detail-panel${compact ? " compact" : ""}" aria-label="Task details">
      ${resizeHtml}
      <div class="detail-header">
        ${backButton}
        <span class="detail-ref-text">${esc(issue.ref)}</span>
        <div class="detail-header-spacer"></div>
        <div class="detail-priority-wrap">
          ${priorityButton(issue.priority, priorityPicker)}
          ${priorityPicker ? priorityPickerHtml(issue.priority) : ""}
        </div>
        <div class="detail-status-wrap">
          ${statusPill(issue.status)}
          ${statusPicker ? statusPickerHtml(issue.status) : ""}
        </div>
        <div class="detail-more-wrap">
          <span class="detail-icon-button" role="button" aria-label="More actions">${icon("ellipsis", 16)}</span>
          ${detailMenuHtml}
        </div>
        ${closeButton}
      </div>
      <div class="detail-scroll">
        <div class="detail-body">
          <div class="detail-top">
            ${breadcrumb}
            <div class="detail-title">${esc(issue.title)}</div>
            <div class="detail-chips">${chipBits.join("")}</div>
          </div>
          ${metaTable}
          ${linksTable}
          ${description}
          ${dependencies}
          ${notes}
          ${related}
          ${attachments}
          ${dates}
        </div>
      </div>
      ${
        editForm
          ? renderEditForm(issue, fx)
          : `<span class="detail-fab" role="button" aria-label="Edit task">${icon("pencil", 20)}</span>`
      }
    </div>${compactLabelSheet}`;
}

function renderStartAgentDialog(task: Task) {
  const prompt = defaultTaskPrompt({
    ref: task.ref,
    title: task.title,
    project: task.project,
  });
  const rootPath = "/home/user/projects/api-server";
  return `<div class="modal-scrim"></div>
    <div class="modal" role="dialog" aria-label="New workspace">
      <div class="modal-head">
        <span class="modal-title">New workspace</span>
        <span class="modal-close">${icon("x", 16)}</span>
      </div>
      <div class="modal-body">
        <div class="launch-sub">Laptop · api-server</div>
        <div class="launch-task-line"><span class="launch-task-ref">API Server · ${esc(task.ref)}</span> — ${esc(task.title)}</div>

        <div class="launch-field">
          <div class="launch-label">Target project</div>
          <div class="project-list">
            <div class="project-row project-row-selected">
              <div class="project-main">
                <div class="project-name">api-server</div>
                <div class="project-path">${esc(rootPath)}</div>
              </div>
              <span class="project-badge project-badge-git">git</span>
            </div>
          </div>
          <div class="launch-note">Matched from aven project path list api ↔ Paseo projects.</div>
        </div>

        <div class="launch-field">
          <div class="launch-label">Isolation</div>
          <div class="segmented">
            <span class="segment segment-active">New worktree</span>
            <span class="segment">Current checkout</span>
          </div>
        </div>

        <div class="launch-field">
          <div class="launch-label">First message</div>
          <div class="prompt-input">${esc(prompt)}</div>
        </div>

        <div class="launch-field">
          <div class="launch-label">Agent</div>
          <div class="agent-row">
            <span class="agent-chip"><span class="agent-chip-text">Claude · Sonnet 5.5</span>${icon("chevronDown", 14)}</span>
            <span class="agent-chip"><span class="agent-chip-text">Extended thinking</span>${icon("chevronDown", 14)}</span>
            <span class="agent-chip"><span class="agent-chip-text">Auto</span>${icon("chevronDown", 14)}</span>
          </div>
          <div class="launch-note">Providers come from Paseo's live snapshot for ${esc(rootPath)}; stale choices fall back to host defaults.</div>
        </div>

        <div class="launch-footer">
          <div class="launch-footer-spacer"></div>
          <span class="launch-cancel">Cancel</span>
          <span class="launch-primary">${icon("sparkles", 13)}<span>Start agent</span></span>
        </div>
      </div>
    </div>`;
}

type ToolbarMenu = "more" | "group" | "sort" | "projects";

export interface ScreenSpec {
  readonly view?: ViewId;
  readonly group?: GroupId;
  readonly sort?: SortId;
  readonly search?: string;
  readonly hiddenProjects?: readonly string[];
  readonly openMenu?: ToolbarMenu | null;
  readonly selectedRef?: string | null;
  readonly issue?: AvenIssue | null;
  readonly launchRef?: string | null;
  readonly detailMenu?: boolean;
  readonly statusPicker?: boolean;
  readonly priorityPicker?: boolean;
  readonly editForm?: boolean;
  readonly compact?: boolean;
  readonly labelSheet?: boolean;
  readonly labelQuery?: string;
  readonly collapsed?: readonly string[];
  readonly nowSeconds?: number;
  readonly className?: string;
}

export function renderScreen(fx: AvenSnapshot, spec: ScreenSpec = {}) {
  const view = spec.view ?? "ready";
  const group = spec.group ?? "queue";
  const sort = spec.sort ?? "queue";
  const search = spec.search ?? "";
  const hiddenProjects = spec.hiddenProjects ?? [];
  const collapsed = spec.collapsed ?? [];
  const openMenu = spec.openMenu ?? null;
  const nowSeconds = spec.nowSeconds ?? NOW_SECONDS;
  const counts = viewCounts(fx.tasks, {
    search,
    hiddenProjects,
    nowSeconds,
  });
  const projectCounts = projectTaskCounts(fx.tasks, view, {
    search,
    nowSeconds,
  });
  const asOf = formatAsOf(fx.generatedAt, nowSeconds * 1000);
  const groupLabel = GROUP_DEFS.find((def) => def.id === group)?.label ?? "By queue";
  const sortLabel = SORT_DEFS.find((def) => def.id === sort)?.label ?? "Queue order";

  const tabButtons = PRIMARY_VIEWS.map((def) => {
    const active = def.id === view;
    return `<span class="tab${active ? " tab-active" : ""}" aria-label="${esc(`${def.label}, ${counts[def.id]}`)}">
        <span class="tab-text${active ? " active" : ""}">${esc(def.label)}</span>
        <span class="tab-count${active ? " active" : ""}">${counts[def.id]}</span>
      </span>`;
  }).join("");

  const moreMenu =
    openMenu === "more"
      ? renderMoreMenu(view, counts)
      : "";
  const projectFilter = renderProjectFilter(fx, {
    open: openMenu === "projects",
    hiddenProjects,
    counts: projectCounts,
  });
  const groupDropdown =
    openMenu === "group"
      ? `<div class="dropdown-menu">${renderOptionMenu(GROUP_DEFS, group)}</div>`
      : "";
  const sortDropdown =
    openMenu === "sort"
      ? `<div class="dropdown-menu">${renderOptionMenu(SORT_DEFS, sort)}</div>`
      : "";

  const listHtml = renderTaskList(fx, {
    view,
    group,
    sort,
    search,
    hiddenProjects,
    collapsed,
    nowSeconds,
  });

  const selectedTask =
    spec.selectedRef === null || spec.selectedRef === undefined
      ? null
      : fx.tasks.find((task) => task.ref === spec.selectedRef) ?? null;
  const issueForSelected = spec.issue ?? (selectedTask?.ref === "API-83" ? issueFixture : null);
  if (spec.compact) {
    const compactClass =
      spec.className === undefined ? "screen compact" : `screen compact ${spec.className}`;
    if (selectedTask === null || issueForSelected === null) {
      return `<div class="${compactClass}"></div>`;
    }
    return `<div class="${compactClass}">${renderDetailPanel(
      selectedTask,
      issueForSelected,
      fx,
      nowSeconds,
      {
        compact: true,
        editForm: spec.editForm ?? false,
        labelSheet: spec.labelSheet ?? false,
        labelQuery: spec.labelQuery ?? "",
      },
    )}</div>`;
  }
  const detailHtml =
    selectedTask === null || issueForSelected === null
      ? ""
      : renderDetailPanel(
          selectedTask,
          issueForSelected,
          fx,
          nowSeconds,
          {
            detailMenu: spec.detailMenu ?? false,
            statusPicker: spec.statusPicker ?? false,
            priorityPicker: spec.priorityPicker ?? false,
            editForm: spec.editForm ?? false,
            compact: spec.compact ?? false,
            labelSheet: spec.labelSheet ?? false,
            labelQuery: spec.labelQuery ?? "",
          },
        );

  const launchTask =
    spec.launchRef === null || spec.launchRef === undefined
      ? null
      : fx.tasks.find((task) => task.ref === spec.launchRef) ?? null;
  const modalHtml = launchTask === null ? "" : renderStartAgentDialog(launchTask);

  const className = spec.className === undefined ? "screen" : `screen ${spec.className}`;

  return `<div class="${className}">
    <div class="header">
      <div class="header-row">
        <div class="brand">
          <span class="brand-mark">${icon("check", 15)}</span>
          <span class="brand-title">Aven</span>
        </div>
        <div class="search-column"><div class="search-wrap"><span class="search-input">Search title, ref, labels, metadata…</span></div></div>
        <div class="header-right">
          <span class="as-of">${esc(asOf.label)}</span>
          <span class="icon-button">${icon("refresh", 15)}</span>
          <span class="icon-button">${icon("settings", 15)}</span>
        </div>
      </div>
    </div>
    <div class="toolbar">
      <div class="tabs-row">
        <div class="tabs">
          ${tabButtons}
          <div class="more-wrap">
            <span class="more-button">${icon("ellipsis", 18)}</span>
            ${moreMenu}
          </div>
        </div>
        <div class="filter-controls">
          ${projectFilter}
          <div class="dropdown-wrap">
            <div class="control-button"><span class="control-text">${esc(groupLabel)}</span>${icon("chevronDown", 16)}</div>
            ${groupDropdown}
          </div>
          <div class="dropdown-wrap">
            <div class="control-button"><span class="control-text">${esc(sortLabel)}</span>${icon("chevronDown", 16)}</div>
            ${sortDropdown}
          </div>
        </div>
      </div>
    </div>
    <div class="body">
      <div class="list-wrap">${listHtml}</div>
    </div>
    ${detailHtml}
    ${modalHtml}
  </div>`;
}

function screenCss() {
  return `
  :root {
    --page: ${tokens.page};
    --panel: ${tokens.panel};
    --raised: ${tokens.raised};
    --pop: ${tokens.pop};
    --ink: ${tokens.ink};
    --body: ${tokens.body};
    --muted: ${tokens.muted};
    --faint: ${tokens.faint};
    --line: ${tokens.line};
    --line2: ${tokens.line2};
    --chrome: ${tokens.chrome};
    --accent: ${tokens.accent};
    --tint: ${tokens.tint};
    --tint-line: ${tokens.tintLine};
    --fill: ${tokens.fill};
    --fill-top: ${tokens.fillTop};
    --on-fill: ${tokens.onFill};
    --shade: ${tokens.shade};
    --warn: ${tokens.warn};
    --bad: ${tokens.bad};
    --good: ${tokens.good};
    --mono: ${MONO};
  }
  .screen {
    position: relative; background: var(--page); color: var(--ink);
    display: flex; flex-direction: column; overflow: hidden;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .screen * { box-sizing: border-box; }
  .screen.catalogue { width: 960px; height: 860px; }
  .screen.demo { width: 1040px; height: 820px; }
  .header { background: var(--page); border-bottom: 1px solid var(--line); padding: 10px 18px; flex-shrink: 0; }
  .header-row { display: flex; align-items: center; gap: 12px; }
  .brand { display: flex; align-items: center; gap: 9px; flex: 1; min-width: 0; }
  .brand-mark { width: 28px; height: 28px; border-radius: 8px; background: var(--fill); border: 1px solid var(--fill-top); display: grid; place-items: center; color: ${tokens.logoCheck}; flex-shrink: 0; }
  .brand-title { color: var(--ink); font-size: 15px; line-height: 18px; font-weight: 600; letter-spacing: -0.15px; }
  .search-column { flex: 0 1 380px; min-width: 0; max-width: 380px; }
  .search-wrap { display: flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line2); background: var(--panel); }
  .search-input { flex: 1; min-width: 0; color: var(--faint); font-size: 12px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .header-right { flex: 1; display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }
  .as-of { color: var(--faint); font-size: 11px; line-height: 15px; margin-right: 4px; white-space: nowrap; }
  .icon-button { width: 28px; height: 28px; border-radius: 7px; border: 1px solid transparent; display: grid; place-items: center; color: var(--muted); flex-shrink: 0; }
  .toolbar { background: var(--page); border-bottom: 1px solid var(--line); z-index: 60; flex-shrink: 0; }
  .tabs-row { display: flex; align-items: flex-end; gap: 12px; padding: 4px 18px 0; min-width: 0; }
  .tabs { display: flex; align-items: flex-end; gap: 2px; min-width: 0; flex-wrap: wrap; }
  .tab { display: flex; align-items: center; gap: 6px; padding: 10px 7px 11px; border-bottom: 2px solid transparent; }
  .tab-active { border-bottom-color: var(--accent); }
  .tab-text { color: var(--muted); font-size: 12.5px; line-height: 16px; font-weight: 500; }
  .tab-text.active { color: var(--ink); font-weight: 600; }
  .tab-count { font-family: var(--mono); font-size: 9.5px; line-height: 13px; font-weight: 500; color: var(--muted); background: var(--raised); border-radius: 999px; padding: 1px 5px; min-width: 18px; text-align: center; overflow: hidden; }
  .tab-count.active { background: var(--tint); color: var(--accent); }
  .more-wrap { position: relative; padding-bottom: 7px; display: flex; align-items: center; justify-content: center; }
  .more-button { width: 28px; height: 28px; border-radius: 6px; display: grid; place-items: center; color: var(--muted); }
  .more-menu { position: absolute; top: 34px; left: 0; min-width: 196px; background: var(--pop); border: 1px solid var(--line); border-radius: 9px; padding: 4px; z-index: 70; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .more-section { padding-bottom: 2px; }
  .more-divider { border-top: 1px solid var(--line); margin-top: 4px; padding-top: 4px; }
  .more-title { color: var(--faint); font-size: 9.5px; line-height: 13px; font-weight: 600; letter-spacing: 0.6px; text-transform: uppercase; padding: 5px 8px 2px; }
  .menu-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 8px; border-radius: 6px; }
  .menu-item-selected { background: var(--tint); }
  .menu-item-text { color: var(--body); font-size: 12.5px; line-height: 17px; }
  .menu-item-text.selected { color: var(--ink); font-weight: 600; }
  .menu-item-count { color: var(--faint); font-family: var(--mono); font-size: 10px; line-height: 13px; }
  .menu-check { color: var(--accent); font-size: 12px; line-height: 14px; }
  .filter-controls { margin-left: auto; display: flex; align-items: center; gap: 6px; flex-shrink: 0; padding-bottom: 7px; }
  .dropdown-wrap { position: relative; }
  .control-button { height: 28px; border-radius: 7px; border: 1px solid var(--line2); background: var(--panel); padding: 0 9px; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .control-button svg { color: var(--faint); flex-shrink: 0; }
  .control-text { color: var(--body); font-size: 11.5px; line-height: 15px; font-weight: 500; flex-grow: 1; flex-shrink: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dropdown-menu { position: absolute; top: 32px; right: 0; min-width: 148px; background: var(--pop); border: 1px solid var(--line); border-radius: 9px; padding: 4px; z-index: 70; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .pf-dots { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
  .pf-dot-sm { width: 6px; height: 6px; border-radius: 3px; }
  .project-popover { position: absolute; top: 32px; right: 0; width: 282px; background: var(--pop); border: 1px solid var(--line); border-radius: 10px; padding: 8px; z-index: 70; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .pf-actions { display: flex; align-items: center; gap: 5px; margin-bottom: 7px; }
  .pf-action { background: var(--panel); border: 1px solid var(--line2); border-radius: 5px; padding: 3px 7px; color: var(--muted); font-size: 11px; line-height: 14px; font-weight: 500; }
  .pf-search { height: 28px; border-radius: 8px; border: 1px solid var(--line2); background: var(--panel); padding: 0 10px; margin-bottom: 6px; display: flex; align-items: center; color: var(--faint); font-size: 12px; line-height: 16px; }
  .pf-list { display: flex; flex-direction: column; gap: 1px; }
  .pf-row { display: flex; align-items: center; gap: 8px; padding: 6px 7px; border-radius: 6px; }
  .pf-check { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--line2); background: var(--panel); display: grid; place-items: center; color: var(--on-fill); font-size: 10px; line-height: 12px; font-weight: 600; flex-shrink: 0; }
  .pf-check.checked { background: var(--fill); border-color: var(--fill-top); }
  .pf-dot { width: 8px; height: 8px; border-radius: 4px; flex-shrink: 0; }
  .pf-name { flex: 1; min-width: 0; color: var(--body); font-size: 12.5px; line-height: 17px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pf-count { color: var(--faint); font-family: var(--mono); font-size: 10.5px; line-height: 14px; }
  .pf-foot { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); color: var(--faint); font-size: 10.5px; line-height: 14px; }
  .body { flex: 1; min-height: 0; overflow: hidden; }
  .list-wrap { padding: 14px 18px 28px; }
  .group-section { border: 1px solid var(--line); border-radius: 10px; background: var(--panel); margin-bottom: 12px; overflow: hidden; }
  .group-head { display: flex; align-items: center; gap: 8px; padding: 8px 14px; background: var(--page); border-bottom: 1px solid var(--line); min-width: 0; }
  .group-chev { display: grid; place-items: center; color: var(--faint); flex-shrink: 0; }
  .group-name { color: var(--muted); font-size: 12.5px; line-height: 16px; font-weight: 600; flex-shrink: 1; }
  .group-count { color: var(--faint); font-size: 11px; line-height: 14px; }
  .group-dot { width: 8px; height: 8px; border-radius: 4px; flex-shrink: 0; }
  .group-meta { margin-left: auto; color: var(--faint); font-size: 11px; line-height: 14px; flex-shrink: 0; }
  .epic-pill { display: flex; align-items: stretch; border-radius: 6px; overflow: hidden; flex-shrink: 1; min-width: 0; }
  .epic-tag { background: var(--ink); color: var(--page); padding: 5px 7px; font-family: var(--mono); font-size: 11px; line-height: 13px; font-weight: 600; letter-spacing: 0.2px; display: flex; align-items: center; }
  .epic-title { background: var(--line2); color: var(--ink); padding: 5px 8px; font-size: 12px; line-height: 14px; font-weight: 600; display: flex; align-items: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .row { display: flex; align-items: flex-start; gap: 9px; padding: 9px 14px; border-top: 1px solid var(--line); }
  .row-first { border-top: 0; }
  .glyph-slot { width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; margin-top: 1px; flex-shrink: 0; }
  .pg-bars { display: flex; align-items: flex-end; gap: 1.25px; height: 12px; }
  .pg-bars i { width: 2.5px; border-radius: 0.75px; display: block; }
  .pg-urgent { width: 12px; height: 12px; border-radius: 3px; background: ${tokens.prUrgent}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.25px; }
  .pg-urgent i:first-child { width: 1.75px; height: 4.5px; border-radius: 1px; background: var(--panel); display: block; }
  .pg-urgent i:last-child { width: 2px; height: 2px; border-radius: 1px; background: var(--panel); display: block; }
  .pg-none { display: flex; align-items: center; gap: 1.25px; }
  .pg-none i { width: 2.5px; height: 1.5px; border-radius: 0.5px; background: var(--faint); display: block; }
  .sg-done { width: 12px; height: 12px; border-radius: 6px; display: grid; place-items: center; color: var(--panel); font-size: 8px; line-height: 10px; font-weight: 700; }
  .sg-ring { width: 11px; height: 11px; border-radius: 5.5px; display: flex; justify-content: flex-end; overflow: hidden; }
  .sg-ring i { width: 4.5px; height: 100%; display: block; }
  .row-title-col { flex: 1; min-width: 0; }
  .title-line { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px; min-width: 0; }
  .epic-glyph { color: var(--accent); font-size: 12px; line-height: 15px; font-weight: 700; }
  .row-title { color: var(--ink); font-size: 13px; line-height: 18px; font-weight: 500; flex-shrink: 1; }
  .row-title-closed { color: var(--muted); }
  .row-chips { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px; padding-top: 2px; flex-shrink: 0; max-width: 48%; }
  .chip { display: flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px; border-radius: 5px; border: 1px solid var(--line2); background: transparent; flex-shrink: 0; }
  .chip-copy { cursor: pointer; }
  .chip-copy:active { opacity: 0.65; }
  .chip-text { color: var(--muted); font-size: 10.5px; line-height: 13px; font-weight: 500; white-space: nowrap; }
  .chip-tag-text { color: var(--faint); }
  .chip-dot { width: 7px; height: 7px; border-radius: 3.5px; flex-shrink: 0; }
  .chip-remove { display: grid; place-items: center; width: 14px; height: 14px; margin-right: -3px; border-radius: 7px; color: var(--faint); flex-shrink: 0; }
  .chip-add { padding: 0 7px; color: var(--muted); font-size: 10.5px; line-height: 13px; font-weight: 500; white-space: nowrap; }
  .label-editor-wrap { position: relative; display: inline-flex; align-items: center; }
  .label-popover { position: absolute; top: 26px; left: 0; width: 288px; z-index: 95; background: var(--pop); border: 1px solid var(--line); border-radius: 10px; padding: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .label-editor { display: flex; flex-direction: column; gap: 6px; }
  .label-search { display: flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line2); background: var(--page); color: var(--faint); font-size: 12px; line-height: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .label-search-value { color: var(--body); }
  .label-list { display: flex; flex-direction: column; align-items: stretch; gap: 1px; max-height: 240px; overflow: hidden; }
  .label-option { display: flex; align-items: center; align-self: stretch; gap: 8px; width: 100%; min-height: 36px; padding: 7px 8px; border-radius: 7px; cursor: pointer; user-select: none; }
  .label-check { width: 15px; height: 15px; border-radius: 4px; border: 1px solid var(--line2); background: var(--page); display: grid; place-items: center; flex-shrink: 0; }
  .label-check-on { background: var(--fill); border-color: var(--fill-top); color: var(--on-fill); }
  .label-option-text { color: var(--body); font-size: 12.5px; line-height: 16px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .label-create { display: flex; align-items: center; align-self: stretch; gap: 8px; width: 100%; min-height: 36px; padding: 7px 8px; border-radius: 7px; color: var(--accent); font-size: 12.5px; line-height: 16px; font-weight: 600; cursor: pointer; user-select: none; }
  .label-create-icon { display: grid; place-items: center; width: 15px; flex-shrink: 0; }
  .label-empty { color: var(--faint); font-size: 11.5px; line-height: 15px; padding: 8px; }
  .label-footer { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
  .label-pill { border-radius: 999px; border: 1px solid var(--line2); background: var(--raised); color: var(--body); font-size: 11.5px; line-height: 15px; font-weight: 500; padding: 6px 12px; }
  .label-pill-primary { background: var(--fill); border-color: var(--fill-top); color: var(--on-fill); font-weight: 600; }
  .label-pill-disabled { opacity: 0.45; }
  .img-ic { display: grid; place-items: center; color: var(--muted); }
  .cue { color: var(--faint); font-size: 10.5px; line-height: 14px; font-weight: 500; white-space: nowrap; }
  .cue-warn { color: var(--warn); }
  .cue-bad { color: var(--bad); }
  .cue-good { color: var(--good); }
  .row-age { width: 40px; color: var(--faint); font-size: 11px; line-height: 15px; text-align: right; padding-top: 2px; flex-shrink: 0; }
  .empty-state { display: flex; align-items: center; justify-content: center; padding: 48px; }
  .empty-title { color: var(--muted); font-size: 13px; line-height: 18px; font-weight: 500; }
  .detail-scrim { position: absolute; inset: 0; z-index: 75; background: var(--shade); }
  .detail-panel { position: absolute; top: 0; right: 0; bottom: 0; width: 460px; z-index: 80; background: var(--panel); border-left: 1px solid var(--line); box-shadow: -12px 0 24px rgba(0,0,0,0.35); display: flex; flex-direction: column; }
  .detail-panel.compact { left: 0; width: auto; border-left: 0; background: var(--page); box-shadow: none; }
  .detail-panel.compact .detail-header { padding: 8px 12px; background: var(--chrome); }
  .detail-panel.compact .detail-body { padding: 13px 14px 22px; }
  .screen.compact { width: 390px; height: 844px; background: var(--page); }
  .label-scrim { position: absolute; inset: 0; z-index: 95; background: var(--shade); }
  .label-sheet { position: absolute; left: 0; right: 0; bottom: 0; z-index: 96; background: var(--pop); border-top: 1px solid var(--line); border-radius: 14px 14px 0 0; padding: 12px 12px 18px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 -12px 30px rgba(0,0,0,0.35); }
  .label-sheet-head { display: flex; align-items: center; justify-content: space-between; padding: 0 2px 2px; }
  .label-sheet-title { color: var(--ink); font-size: 14px; line-height: 18px; font-weight: 600; }
  .label-sheet-close { display: grid; place-items: center; width: 28px; height: 28px; color: var(--muted); }
  .detail-resize-handle { position: absolute; top: 0; bottom: 0; left: -5px; width: 10px; z-index: 2; }
  .detail-header { display: flex; align-items: center; gap: 7px; padding: 10px 14px; border-bottom: 1px solid var(--line); background: var(--page); flex-shrink: 0; }
  .detail-header-spacer { flex: 1; min-width: 4px; }
  .detail-ref-text { color: var(--body); font-family: var(--mono); font-size: 10.5px; line-height: 14px; font-weight: 500; }
  .detail-icon-button { width: 32px; height: 32px; border: 0; border-radius: 0; background: transparent; display: grid; place-items: center; color: var(--body); flex-shrink: 0; }
  .detail-icon-button:active { opacity: 0.65; }
  .detail-more-wrap { position: relative; display: flex; align-items: center; justify-content: center; }
  .detail-priority-wrap { position: relative; display: flex; align-items: center; justify-content: center; }
  .detail-priority-button .glyph-slot { margin-top: 0; }
  .detail-status-wrap { position: relative; display: flex; align-items: center; justify-content: center; }
  .status-pill { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid; flex-shrink: 0; }
  .status-pill .glyph-slot { margin-top: 0; }
  .status-pill-text { color: var(--ink); font-size: 12px; line-height: 16px; font-weight: 600; }
  .status-pill-chev { display: grid; place-items: center; }
  .status-popover, .priority-popover { position: absolute; top: 38px; right: 0; width: 264px; background: var(--pop); border: 1px solid var(--line); border-radius: 10px; padding: 4px; z-index: 90; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .status-option, .priority-option { display: flex; align-items: center; gap: 10px; padding: 7px 9px; border-radius: 7px; min-height: 44px; }
  .status-option .glyph-slot, .priority-option .glyph-slot { margin-top: 0; }
  .status-option-text, .priority-option-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .status-option-label, .priority-option-label { color: var(--body); font-size: 12.5px; line-height: 16px; font-weight: 500; }
  .status-option-hint, .priority-option-hint { color: var(--faint); font-size: 10.5px; line-height: 14px; }
  .status-option-check, .priority-option-check { margin-left: 4px; display: grid; place-items: center; }
  .detail-more-menu { position: absolute; top: 34px; right: 0; min-width: 196px; background: var(--pop); border: 1px solid var(--line); border-radius: 9px; padding: 4px; z-index: 90; box-shadow: 0 8px 24px rgba(0,0,0,0.35); }
  .detail-fab { position: absolute; right: 16px; bottom: 16px; width: 52px; height: 52px; border-radius: 26px; background: var(--fill); border: 1px solid var(--fill-top); color: var(--on-fill); display: grid; place-items: center; z-index: 84; box-shadow: 0 6px 18px rgba(0,0,0,0.4); }
  .edit-overlay { position: absolute; inset: 0; z-index: 95; }
  .edit-scrim { position: absolute; inset: 0; background: var(--shade); }
  .edit-sheet { position: absolute; top: 0; right: 0; bottom: 0; width: 430px; background: var(--panel); border-left: 1px solid var(--line); box-shadow: -12px 0 24px rgba(0,0,0,0.35); display: flex; flex-direction: column; }
  .edit-header { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); background: var(--page); flex-shrink: 0; }
  .edit-title { color: var(--ink); font-size: 14px; line-height: 18px; font-weight: 600; }
  .edit-ref { color: var(--body); font-family: var(--mono); font-size: 10.5px; line-height: 14px; font-weight: 500; }
  .edit-header-spacer { flex: 1; min-width: 4px; }
  .edit-close { width: 32px; height: 32px; display: grid; place-items: center; color: var(--body); }
  .edit-body { flex: 1; min-height: 0; overflow: hidden; padding: 12px 14px 16px; display: flex; flex-direction: column; gap: 14px; }
  .edit-field { display: flex; flex-direction: column; gap: 6px; }
  .edit-label { color: var(--faint); font-family: var(--mono); font-size: 10px; line-height: 13px; font-weight: 600; letter-spacing: 0.7px; text-transform: uppercase; }
  .edit-helper { color: var(--faint); font-size: 11px; line-height: 15px; }
  .edit-input { min-height: 38px; border: 1px solid var(--line2); border-radius: 8px; background: var(--page); color: var(--ink); font-size: 12.5px; line-height: 17px; padding: 8px 10px; display: flex; align-items: center; }
  .edit-pair { display: flex; align-items: center; gap: 6px; }
  .edit-pair > .edit-trigger, .edit-date-field { flex: 1; min-width: 0; }
  .edit-date-field { position: relative; display: flex; }
  .edit-date-input { flex: 1; min-width: 0; height: 38px; padding-right: 34px; }
  .edit-date-icon { position: absolute; right: 9px; top: 50%; transform: translateY(-50%); display: grid; place-items: center; color: var(--faint); cursor: pointer; }
  .edit-trigger { display: flex; align-items: center; gap: 7px; min-height: 38px; border: 1px solid var(--line2); border-radius: 8px; background: var(--page); padding: 7px 10px; color: var(--faint); }
  .edit-trigger .glyph-slot { margin-top: 0; }
  .edit-trigger-text { flex: 1; min-width: 0; color: var(--ink); font-size: 12.5px; line-height: 17px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .edit-dot { width: 8px; height: 8px; border-radius: 4px; flex-shrink: 0; }
  .edit-clear { display: inline-flex; align-items: center; justify-content: center; height: 38px; border: 1px solid var(--line2); border-radius: 8px; background: var(--raised); color: var(--body); font-size: 11.5px; line-height: 15px; font-weight: 500; padding: 0 9px; flex-shrink: 0; }
  .edit-footer { display: flex; align-items: center; gap: 7px; padding: 10px 14px; border-top: 1px solid var(--line); background: var(--page); flex-shrink: 0; }
  .edit-footer-status { flex: 1; min-width: 0; color: var(--accent); font-size: 11.5px; line-height: 15px; font-weight: 600; }
  .edit-pill { border-radius: 999px; border: 1px solid; padding: 7px 12px; font-size: 11.5px; line-height: 15px; white-space: nowrap; }
  .edit-pill-secondary { background: var(--raised); border-color: var(--line2); color: var(--ink); font-weight: 500; }
  .edit-pill-primary { background: var(--fill); border-color: var(--fill-top); color: var(--on-fill); font-weight: 600; }
  .detail-menu-label { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .detail-menu-label svg { color: var(--muted); flex-shrink: 0; }
  .detail-scroll { flex: 1; min-height: 0; overflow: hidden; }
  .detail-body { padding: 15px 16px 28px; display: flex; flex-direction: column; gap: 16px; }
  .detail-top { display: flex; flex-direction: column; gap: 7px; }
  .detail-breadcrumb { display: flex; align-items: center; gap: 5px; min-width: 0; }
  .detail-breadcrumb-dot { width: 8px; height: 8px; border-radius: 4px; flex-shrink: 0; }
  .detail-breadcrumb-project { color: var(--muted); font-size: 12px; line-height: 16px; font-weight: 500; flex-shrink: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .detail-breadcrumb-sep { color: var(--faint); font-size: 12px; line-height: 16px; flex-shrink: 0; }
  .detail-breadcrumb-epic { color: var(--ink); font-size: 12px; line-height: 16px; font-weight: 500; flex-shrink: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .detail-breadcrumb-epic-muted { color: var(--faint); }
  .detail-title { color: var(--ink); font-size: 18px; line-height: 24px; font-weight: 600; letter-spacing: -0.1px; }
  .detail-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
  .detail-section { display: flex; flex-direction: column; gap: 6px; }
  .detail-section-head { display: flex; align-items: baseline; gap: 6px; }
  .detail-section-title { color: var(--faint); font-family: var(--mono); font-size: 10.5px; line-height: 14px; font-weight: 600; letter-spacing: 0.8px; text-transform: uppercase; }
  .detail-section-count { color: var(--faint); font-family: var(--mono); font-size: 10px; line-height: 13px; }
  .detail-subhead { color: var(--faint); font-size: 10.5px; line-height: 14px; font-weight: 600; margin-top: 2px; }
  .kv-table { border: 1px solid var(--line); border-radius: 7px; overflow: hidden; }
  .kv-row { display: flex; align-items: flex-start; gap: 10px; padding: 6px 9px; border-top: 1px solid var(--line); }
  .kv-row-first { border-top: 0; }
  .kv-key { width: 104px; flex-shrink: 0; color: var(--faint); font-family: var(--mono); font-size: 10.5px; line-height: 16px; }
  .kv-value { flex: 1; min-width: 0; color: var(--body); font-size: 12px; line-height: 16px; }
  .kv-link { flex: 1; min-width: 0; color: var(--accent); font-size: 12px; line-height: 16px; font-weight: 500; }
  .md-box { border: 1px solid var(--line); border-radius: 7px; padding: 10px 11px; background: var(--page); }
  .md-blocks { display: flex; flex-direction: column; gap: 6px; }
  .md-paragraph { color: var(--body); font-size: 12.5px; line-height: 18px; }
  .md-heading { color: var(--ink); font-size: 13.5px; line-height: 18px; font-weight: 600; }
  .md-heading-large { font-size: 15px; line-height: 20px; }
  .md-code { color: var(--ink); font-family: var(--mono); font-size: 11px; background: var(--raised); border-radius: 3px; padding: 0 2px; }
  .md-bold { color: var(--ink); font-weight: 600; }
  .md-italic { font-style: italic; }
  .md-strike { text-decoration: line-through; }
  .md-link { color: var(--accent); text-decoration: underline; }
  .md-code-block { margin: 0; border: 1px solid var(--line); border-radius: 6px; background: var(--page); padding: 8px; color: var(--body); font-family: var(--mono); font-size: 11px; line-height: 16px; }
  .md-quote { border-left: 2px solid var(--line); padding-left: 8px; display: flex; flex-direction: column; gap: 5px; }
  .md-list { display: flex; flex-direction: column; gap: 2px; }
  .md-list-row { display: flex; align-items: flex-start; gap: 5px; }
  .md-list-marker { width: 14px; color: var(--faint); font-size: 12px; line-height: 18px; flex-shrink: 0; }
  .md-list-text { flex: 1; min-width: 0; color: var(--body); font-size: 12.5px; line-height: 18px; }
  .md-rule { height: 1px; background: var(--line); margin: 2px 0; }
  .detail-task-list { border: 1px solid var(--line); border-radius: 7px; overflow: hidden; background: var(--panel); }
  .detail-related-list { display: flex; flex-direction: column; gap: 2px; }
  .detail-task-row { display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-top: 1px solid var(--line); min-width: 0; }
  .detail-task-row-first { border-top: 0; }
  .detail-task-row.plain { border-top: 0; border-radius: 5px; }
  .detail-task-row .glyph-slot { margin-top: 0; }
  .detail-task-title { flex: 1; min-width: 0; color: var(--body); font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .detail-task-ref { color: var(--faint); font-family: var(--mono); font-size: 10px; line-height: 13px; flex-shrink: 0; }
  .detail-task-cue { color: var(--warn); font-size: 10px; line-height: 13px; font-weight: 500; }
  .detail-note { border: 1px solid var(--line); border-radius: 7px; padding: 9px 10px; background: var(--page); display: flex; flex-direction: column; gap: 4px; }
  .detail-note-when { color: var(--faint); font-size: 10.5px; line-height: 14px; }
  .detail-attachment-block { display: flex; flex-direction: column; gap: 8px; }
  .attachment-gallery { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; }
  .attachment-card { flex: 1 1 168px; min-width: 156px; max-width: 100%; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--page); }
  .attachment-frame { width: 100%; min-height: 72px; max-height: 160px; overflow: hidden; background: var(--raised); display: flex; align-items: center; justify-content: center; }
  .attachment-frame svg { width: 100%; height: 100%; display: block; }
  .attachment-caption { padding: 6px 8px 7px; display: flex; flex-direction: column; gap: 2px; }
  .attachment-name { color: var(--body); font-size: 11px; line-height: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .attachment-alt { color: var(--faint); font-size: 10px; line-height: 13px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .attachment-meta { color: var(--faint); font-family: var(--mono); font-size: 9.5px; line-height: 13px; }
  .attachment-list { border: 1px solid var(--line); border-radius: 7px; overflow: hidden; background: var(--page); }
  .attachment-row { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border-top: 1px solid var(--line); }
  .attachment-row-first { border-top: 0; }
  .attachment-file-ic { display: grid; place-items: center; color: var(--muted); flex-shrink: 0; }
  .attachment-file-name { flex: 1; min-width: 0; color: var(--body); font-size: 11.5px; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .attachment-file-meta { color: var(--faint); font-family: var(--mono); font-size: 9.5px; line-height: 13px; flex-shrink: 0; }
  .detail-date-grid { display: flex; flex-direction: column; gap: 4px; }
  .detail-date-row { display: flex; align-items: baseline; gap: 12px; }
  .detail-date-label { width: 72px; color: var(--faint); font-size: 11.5px; line-height: 16px; flex-shrink: 0; }
  .detail-date-value { flex: 1; color: var(--body); font-size: 11.5px; line-height: 16px; }
  .modal-scrim { position: absolute; inset: 0; z-index: 90; background: var(--shade); }
  .modal { position: absolute; z-index: 95; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 560px; max-height: calc(100% - 48px); background: var(--panel); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.55); display: flex; flex-direction: column; overflow: hidden; }
  .modal-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-bottom: 1px solid var(--line); flex-shrink: 0; }
  .modal-title { color: var(--ink); font-size: 15px; line-height: 18px; font-weight: 600; }
  .modal-close { display: grid; place-items: center; color: var(--muted); }
  .modal-body { padding: 10px 16px 14px; display: flex; flex-direction: column; gap: 12px; }
  .launch-sub { color: var(--faint); font-size: 11px; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .launch-task-line { color: var(--body); font-size: 12.5px; line-height: 18px; }
  .launch-task-ref { color: var(--ink); font-family: var(--mono); font-size: 11.5px; font-weight: 600; }
  .launch-field { display: flex; flex-direction: column; gap: 5px; }
  .launch-label { color: var(--faint); font-family: var(--mono); font-size: 10px; line-height: 13px; font-weight: 600; letter-spacing: 0.7px; text-transform: uppercase; }
  .launch-note { color: var(--faint); font-size: 11px; line-height: 15.5px; }
  .project-list { border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--page); }
  .project-row { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-top: 1px solid var(--line); }
  .project-row-first { border-top: 0; }
  .project-row-selected { background: var(--tint); }
  .project-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .project-name { color: var(--ink); font-size: 12px; line-height: 16px; font-weight: 600; }
  .project-path { color: var(--faint); font-family: var(--mono); font-size: 9.5px; line-height: 13px; }
  .project-badge { flex-shrink: 0; border-radius: 5px; border: 1px solid var(--line2); padding: 2px 5px; font-family: var(--mono); font-size: 9px; line-height: 12px; }
  .project-badge-git { color: var(--good); background: var(--raised); }
  .segmented { display: flex; align-self: flex-start; border-radius: 7px; border: 1px solid var(--line2); background: var(--page); padding: 2px; gap: 2px; }
  .segment { border-radius: 5px; padding: 5px 9px; color: var(--muted); font-size: 11.5px; line-height: 15px; font-weight: 500; }
  .segment-active { background: var(--tint); border: 1px solid var(--tint-line); color: var(--ink); font-weight: 600; }
  .prompt-input { min-height: 104px; border: 1px solid var(--line2); border-radius: 8px; background: var(--page); color: var(--body); font-family: var(--mono); font-size: 11.5px; line-height: 17px; padding: 8px 10px; white-space: pre-wrap; }
  .agent-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .agent-chip { display: flex; align-items: center; gap: 5px; border: 1px solid var(--line2); border-radius: 7px; background: var(--page); padding: 5px 7px; max-width: 100%; }
  .agent-chip-text { color: var(--body); font-size: 11.5px; line-height: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .agent-chip svg { color: var(--faint); flex-shrink: 0; }
  .launch-footer { display: flex; align-items: center; gap: 7px; border-top: 1px solid var(--line); padding-top: 10px; }
  .launch-footer-spacer { flex: 1; min-width: 4px; }
  .launch-cancel { border: 1px solid var(--line2); border-radius: 7px; padding: 7px 11px; color: var(--body); font-size: 11.5px; line-height: 15px; font-weight: 500; }
  .launch-primary { display: flex; align-items: center; gap: 6px; background: var(--fill); border: 1px solid var(--fill-top); border-radius: 7px; padding: 7px 11px; color: var(--on-fill); font-size: 11.5px; line-height: 15px; font-weight: 600; }
`;
}

function detailScreenCss() {
  return `
  body { margin: 0; background: #0a0b0d; }
  .detail-mode { display: flex; justify-content: center; }
  .screen.detail-compact { width: 390px; height: 844px; }
  .screen.detail-wide { width: 1280px; height: 900px; }
  .screen.detail-compact .detail-scrim { display: none; }
  .screen.detail-compact .detail-panel { left: 0; width: auto; border-left: 0; box-shadow: none; }
  .screen.detail-compact .detail-resize-handle { display: none; }
`;
}

export function renderDetailPage(fx: AvenSnapshot = fixture) {
  const issue = { ...issueFixture, notes: [], related: [] };
  const compact = renderScreen(fx, {
    selectedRef: "API-83",
    issue,
    compact: true,
    className: "detail-compact",
  });
  const wide = renderScreen(fx, {
    selectedRef: "API-83",
    issue,
    className: "detail-wide",
  });
  const edit = renderScreen(fx, {
    selectedRef: "API-83",
    issue,
    editForm: true,
    className: "detail-wide",
  });
  const modes = [
    { id: "compact", screen: compact },
    { id: "wide", screen: wide },
    { id: "edit", screen: edit },
  ];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aven — detail panel</title>
<style>
${screenCss()}
${detailScreenCss()}
</style>
</head>
<body>
${modes
  .map(
    (mode) => `<div class="detail-mode" data-mode="${mode.id}">
  ${mode.screen}
</div>`,
  )
  .join("\n")}
<script>
  const mode = new URLSearchParams(location.search).get("mode") ?? "wide";
  document.querySelectorAll(".detail-mode").forEach((element) => {
    if (element.dataset.mode !== mode) element.remove();
  });
</script>
</body>
</html>
`;
}

export function renderDemoPage(fx: AvenSnapshot = fixture) {
  const screen = renderScreen(fx, {
    view: "ready",
    group: "queue",
    sort: "queue",
    className: "demo",
  });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aven — demo UI</title>
<style>
  html, body { margin: 0; }
  body {
    width: 1200px; height: 900px; overflow: hidden;
    background: radial-gradient(900px 700px at 50% 38%, #1b1d23 0%, #0b0c0f 58%, #080809 100%);
    color: var(--ink); display: grid; place-items: center;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }
${screenCss()}
  .demo-frame { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  .demo-screen { border-radius: 16px; overflow: hidden; border: 1px solid #2a2d35; box-shadow: 0 40px 90px rgba(0,0,0,0.55), 0 8px 24px rgba(0,0,0,0.45); }
  .demo-caption { color: #6b7280; font-size: 11px; line-height: 15px; }
</style>
</head>
<body>
  <div class="demo-frame">
    <div class="demo-screen">${screen}</div>
    <div class="demo-caption">Aven for Paseo demo · illustrative contents · demo/aven-demo.html (generated by demo/render.ts)</div>
  </div>
</body>
</html>
`;
}

const FRAME_CSS = `
  body { margin: 0; width: 1600px; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
  .frame {
    width: 1600px; height: 1000px; position: relative; overflow: hidden;
    background-color: #0a0b0d;
    background-image:
      radial-gradient(circle, rgba(255, 255, 255, .05) 1px, transparent 1.4px),
      radial-gradient(1050px 760px at 74% 46%, #22262f 0%, #14161a 52%, #0a0b0d 100%);
    background-size: 26px 26px, auto;
    color: #f5f6f8;
  }
  .frame .copy { position: absolute; left: 72px; top: 50%; transform: translateY(-50%); width: 430px; }
  .eyebrow { display: flex; align-items: center; gap: 12px; font-size: 18px; }
  .eyebrow .tile-ic { width: 40px; height: 40px; border-radius: 11px; background: #22262f; border: 1px solid #333845; display: grid; place-items: center; color: #fff; flex: 0 0 auto; }
  .eyebrow strong { font-weight: 700; color: #ffffff; }
  .eyebrow span { color: #8b93a1; font-weight: 400; }
  .frame h2 { font-size: 50px; font-weight: 700; letter-spacing: -.025em; line-height: 1.06; margin: 24px 0 0; text-wrap: pretty; color: #f7f8fa; }
  .frame .lede { margin: 20px 0 0; font-size: 19px; line-height: 1.48; color: #9aa1ad; max-width: 430px; text-wrap: pretty; }
  .frame .shot { position: absolute; right: 72px; top: 50%; transform: translateY(-50%); width: 960px; }
  .frame .shot.phone { width: 390px; right: 220px; }
  .frame .screen.catalogue { border-radius: 18px; border: 1px solid #2a2d35; box-shadow: 0 40px 90px rgba(0, 0, 0, .55), 0 8px 24px rgba(0, 0, 0, .45); }
  .frame .screen.compact { border-radius: 26px; border: 1px solid #2a2d35; box-shadow: 0 40px 90px rgba(0, 0, 0, .55), 0 8px 24px rgba(0, 0, 0, .45); }
`;

export function renderCataloguePage(fx: AvenSnapshot = fixture) {
  const frames: {
    readonly id: string;
    readonly headline: string;
    readonly sub: string;
    readonly screen: string;
    readonly phone?: boolean;
  }[] = [
    {
      id: "overview",
      headline: "Your Aven task board, inside Paseo",
      sub: "Ready, Queue, and Backlog views with Aven's queue bands, reason cues, and project filters.",
      screen: renderScreen(fx, { view: "ready", group: "queue", sort: "queue", className: "catalogue" }),
    },
    {
      id: "views",
      headline: "Every Aven view, one click away",
      sub: "Upcoming, Overdue, Blocked, Epics, Done, and more — grouped and sorted the way you work.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        openMenu: "more",
        className: "catalogue",
      }),
    },
    {
      id: "projects",
      headline: "Filter by project. Find anything.",
      sub: "Hide projects, search by title, ref, label, or metadata, and keep your choices across reloads.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        hiddenProjects: ["mobile"],
        openMenu: "projects",
        className: "catalogue",
      }),
    },
    {
      id: "detail",
      headline: "Task details and attachments, in place",
      sub: "Metadata, Markdown description, dependencies, and image attachments open in a side panel.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        selectedRef: "API-83",
        issue: { ...issueFixture, notes: [], related: [] },
        className: "catalogue",
      }),
    },
    {
      id: "detail-menu",
      headline: "Rare actions, one click away",
      sub: "The overflow menu keeps Start agent and Refresh off the reading surface.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        selectedRef: "API-83",
        issue: { ...issueFixture, notes: [], related: [] },
        detailMenu: true,
        className: "catalogue",
      }),
    },
    {
      id: "status-picker",
      headline: "Change status in one tap",
      sub: "The status pill opens a picker with a hint for every status; the current one is tinted and marked with a check.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        selectedRef: "API-83",
        issue: { ...issueFixture, notes: [], related: [] },
        statusPicker: true,
        className: "catalogue",
      }),
    },
    {
      id: "status-saved",
      headline: "Saved optimistically, refreshed in place",
      sub: "The pill switches immediately; the issue and list update once the write lands.",
      screen: renderScreen(
        {
          ...fx,
          tasks: fx.tasks.map((task) =>
            task.ref === "API-83" ? { ...task, status: "active" } : task,
          ),
        },
        {
          view: "ready",
          group: "queue",
          sort: "queue",
          selectedRef: "API-83",
          issue: { ...issueFixture, status: "active", notes: [], related: [] },
          className: "catalogue",
        },
      ),
    },
    {
      id: "priority-picker",
      headline: "Set priority in one tap",
      sub: "The flat priority icon opens a picker with each level; the current priority is tinted and checked.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        selectedRef: "API-83",
        issue: { ...issueFixture, notes: [], related: [] },
        priorityPicker: true,
        className: "catalogue",
      }),
    },
    {
      id: "priority-saved",
      headline: "Priority saved in place",
      sub: "The glyph switches immediately; the issue and list update once the write lands.",
      screen: renderScreen(
        {
          ...fx,
          tasks: fx.tasks.map((task) =>
            task.ref === "API-83" ? { ...task, priority: "urgent" } : task,
          ),
        },
        {
          view: "ready",
          group: "queue",
          sort: "queue",
          selectedRef: "API-83",
          issue: { ...issueFixture, priority: "urgent", notes: [], related: [] },
          className: "catalogue",
        },
      ),
    },
    {
      id: "edit-form",
      headline: "Edit mode: one form, one save",
      sub: "The pencil FAB opens every field at once; only changed fields save in one batched edit.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        selectedRef: "API-83",
        issue: { ...issueFixture, notes: [], related: [] },
        editForm: true,
        className: "catalogue",
      }),
    },
    {
      id: "start-agent",
      headline: "Start an agent on any task",
      sub: "Match the Aven project to a Paseo project, edit the prompt, choose a model, and launch.",
      screen: renderScreen(fx, {
        view: "ready",
        group: "queue",
        sort: "queue",
        launchRef: "API-83",
        className: "catalogue",
      }),
    },
    {
      id: "label-compact",
      headline: "Edit labels from the task panel",
      sub: "Each label chip has a remove ×; + Label opens the searchable label sheet.",
      phone: true,
      screen: renderScreen(fx, {
        compact: true,
        selectedRef: "API-83",
        issue: { ...issueFixture, labels: ["incident-triage", "security"], notes: [], related: [] },
      }),
    },
    {
      id: "label-sheet",
      headline: "Stage labels before you save",
      sub: "Search workspace labels, create a missing one, then press Apply to save every change.",
      phone: true,
      screen: renderScreen(fx, {
        compact: true,
        selectedRef: "API-83",
        issue: { ...issueFixture, labels: ["incident-triage", "security"], notes: [], related: [] },
        labelSheet: true,
        labelQuery: "incident",
      }),
    },
  ];

  const eyebrow = `<p class="eyebrow"><span class="tile-ic">${icon("listTodo", 24)}</span><strong>Aven</strong><span>task workspace for Paseo</span></p>`;
  const rendered = frames
    .map(
      (frame) => `  <!-- Frame: ${frame.id} -->
  <section class="frame" id="${frame.id}">
    <div class="copy">
      ${eyebrow}
      <h2>${esc(frame.headline)}</h2>
      <p class="lede">${esc(frame.sub)}</p>
    </div>
    <div class="shot${frame.phone ? " phone" : ""}">
      ${frame.screen}
    </div>
  </section>`,
    )
    .join("\n\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Aven — catalogue frames</title>
<style>
${screenCss()}
${FRAME_CSS}
</style>
</head>
<body>
${rendered}
<script>
  const frame = new URLSearchParams(location.search).get("frame");
  if (frame) {
    document.querySelectorAll(".frame").forEach((element) => {
      if (element.id !== frame) element.remove();
    });
  }
</script>
</body>
</html>
`;
}

async function main() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  await writeFile(path.join(dir, "aven-demo.html"), renderDemoPage());
  await writeFile(path.join(dir, "catalogue.html"), renderCataloguePage());
  await writeFile(path.join(dir, "detail.html"), renderDetailPage());
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  void main();
}
