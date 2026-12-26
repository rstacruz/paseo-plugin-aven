import type { Project, Task } from "./types";
import { filterTasks, type ViewFilterOptions, type ViewId } from "./views";

/** Hidden projects are stored by key, so a project new to the snapshot starts visible. */
export function projectFilterSummary(
  projects: readonly Project[],
  hidden: ReadonlySet<string>,
) {
  const visibleProjects = projects.filter((project) => !hidden.has(project.key));
  const total = projects.length;
  const selected = visibleProjects.length;
  const hiddenCount = total - selected;
  return {
    total,
    selected,
    hiddenCount,
    allSelected: hiddenCount === 0,
    visibleProjects,
    label: hiddenCount === 0 ? "All projects" : `${selected}/${total} projects`,
  };
}

export function toggleHiddenProject(hidden: ReadonlySet<string>, key: string) {
  const next = new Set(hidden);
  if (!next.delete(key)) next.add(key);
  return next;
}

export function selectNoProjects(projects: readonly Project[]) {
  return new Set(projects.map((project) => project.key));
}

/** Persist a deterministic, duplicate-free hidden set. */
export function hiddenProjectList(hidden: Iterable<string>) {
  return [...new Set(hidden)].sort();
}

export function filterProjects(projects: readonly Project[], query: string) {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return projects;
  return projects.filter((project) => project.name.toLowerCase().includes(needle));
}

/** Per-project task counts for the active view and search, ignoring the project filter. */
export function projectTaskCounts(
  tasks: readonly Task[],
  view: ViewId,
  options: ViewFilterOptions = {},
) {
  const { hiddenProjects: _ignored, ...viewOptions } = options;
  const counts = new Map<string, number>();
  for (const task of filterTasks(tasks, view, viewOptions)) {
    counts.set(task.projectKey, (counts.get(task.projectKey) ?? 0) + 1);
  }
  return counts;
}
