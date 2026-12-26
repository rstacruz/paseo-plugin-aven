import {
  DEFAULT_AVEN_LAUNCH_SETTINGS,
  DEFAULT_TASK_PROMPT,
  normalizeTaskPrompt,
  type AvenIsolation,
  type AvenLaunchSettings,
} from "./settings";

export interface TaskPromptValues {
  readonly ref: string;
  readonly title: string;
  readonly project: string;
}

const TASK_PLACEHOLDER = /\{(ref|title|project)\}/g;

export const SAMPLE_TASK_PROMPT_VALUES: TaskPromptValues = {
  ref: "HOM-A3F9",
  title: "Plan layout",
  project: "Home",
};

/** Renders the prompt template; unknown placeholders stay literal. */
export function renderTaskPrompt(template: string, values: TaskPromptValues) {
  return template.replace(TASK_PLACEHOLDER, (_match, key: string) => {
    if (key === "ref") return values.ref;
    if (key === "title") return values.title;
    return values.project;
  });
}

export function defaultTaskPrompt(values: TaskPromptValues) {
  return renderTaskPrompt(DEFAULT_TASK_PROMPT, values);
}

export function previewTaskPrompt(template: string) {
  return renderTaskPrompt(normalizeTaskPrompt(template), SAMPLE_TASK_PROMPT_VALUES);
}

/** Expands `~`, collapses duplicate slashes and resolves `.`/`..` without touching disk. */
export function normalizeProjectPath(input: string, homeDir?: string) {
  let value = input.trim();
  if (value.length === 0) return "";
  if (value === "~" || value.startsWith("~/")) {
    const home = homeDir?.trim();
    if (home !== undefined && home.length > 0) {
      const rest = value.slice(1).replace(/^\/+/, "");
      value = rest.length === 0 ? home : `${home.replace(/\/+$/, "")}/${rest}`;
    }
  }
  const absolute = value.startsWith("/");
  const segments: string[] = [];
  for (const segment of value.split("/")) {
    if (segment.length === 0 || segment === ".") continue;
    if (segment === "..") {
      if (segments.length > 0 && segments[segments.length - 1] !== "..") segments.pop();
      else if (!absolute) segments.push("..");
      continue;
    }
    segments.push(segment);
  }
  const joined = segments.join("/");
  if (absolute) return joined.length === 0 ? "/" : `/${joined}`;
  return joined.length === 0 ? "." : joined;
}

export interface ProjectPathLike {
  readonly rootPath: string;
}

/** Projects whose normalized root path intersects any normalized Aven project path. */
export function matchProjects<T extends ProjectPathLike>(
  avenPaths: readonly string[],
  projects: readonly T[],
  homeDir?: string,
) {
  const wanted = new Set<string>();
  for (const path of avenPaths) {
    const normalized = normalizeProjectPath(path, homeDir);
    if (normalized.length > 0) wanted.add(normalized);
  }
  if (wanted.size === 0) return [];
  return projects.filter((project) => {
    const root = normalizeProjectPath(project.rootPath, homeDir);
    return root.length > 0 && wanted.has(root);
  });
}

export interface ProjectKindLike {
  readonly kind?: string;
  readonly supportsWorktree?: boolean;
}

export function supportsWorktreeProject(project: ProjectKindLike | null | undefined) {
  if (project === null || project === undefined) return false;
  return project.supportsWorktree ?? project.kind === "git";
}

export function defaultIsolationFor(supportsWorktree: boolean): AvenIsolation {
  return supportsWorktree ? "worktree" : "current_checkout";
}

/** Resolves a saved isolation preference against the project's capabilities. */
export function resolveIsolation(
  saved: AvenIsolation | null | undefined,
  supportsWorktree: boolean,
): AvenIsolation {
  if (!supportsWorktree) return "current_checkout";
  return saved === "current_checkout" ? "current_checkout" : "worktree";
}

export function validateIsolation(
  isolation: AvenIsolation,
  project: ProjectKindLike & { readonly name?: string },
) {
  if (isolation === "worktree" && !supportsWorktreeProject(project)) {
    const name = project.name?.trim();
    return `${name && name.length > 0 ? name : "This project"} is not a git checkout, so New worktree cannot be used.`;
  }
  return null;
}

export function resolveLaunchDefaults(
  saved: Partial<AvenLaunchSettings> | null | undefined,
  capabilities: { readonly supportsWorktree: boolean },
) {
  const base = saved ?? DEFAULT_AVEN_LAUNCH_SETTINGS;
  return {
    provider: base.provider ?? null,
    model: base.model ?? null,
    modeId: base.modeId ?? null,
    thinkingOptionId: base.thinkingOptionId ?? null,
    isolation: resolveIsolation(base.isolation, capabilities.supportsWorktree),
    defaultProjectId: base.defaultProjectId ?? null,
  };
}

export function resolveLaunchProject<T extends { readonly id: string }>(
  projects: readonly T[],
  selection: {
    readonly matchCount: number;
    readonly pickedId: string | null;
    readonly defaultProjectId: string | null;
  },
) {
  if (selection.pickedId !== null) {
    const picked = projects.find((project) => project.id === selection.pickedId);
    if (picked !== undefined) return picked;
  }
  if (selection.matchCount === 0 && selection.defaultProjectId !== null) {
    const preferred = projects.find(
      (project) => project.id === selection.defaultProjectId,
    );
    if (preferred !== undefined) return preferred;
  }
  return projects[0] ?? null;
}

export function mergeLaunchSettings(
  current: AvenLaunchSettings | null | undefined,
  next: Pick<
    AvenLaunchSettings,
    "provider" | "model" | "modeId" | "thinkingOptionId" | "isolation"
  >,
): AvenLaunchSettings {
  const base = current ?? DEFAULT_AVEN_LAUNCH_SETTINGS;
  return { ...base, ...next };
}
