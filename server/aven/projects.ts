import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { z } from "zod";
import {
  DEFAULT_AVEN_LAUNCH_SETTINGS,
  type AvenLaunchSettings,
} from "../../shared/settings";
import { normalizeProjectPath, resolveLaunchDefaults } from "../../shared/launch";
import type {
  AvenLaunchProject,
  AvenSendOptionsInput,
} from "../../shared/contract";
import { AvenError, runAven } from "./run";
import { fetchIssueDetail } from "./detail";

export interface PaseoProjectRecord {
  readonly projectId: string;
  readonly projectRootPath: string;
  readonly projectDisplayName: string;
  readonly projectKey?: string;
  readonly projectKind: string;
}

export interface PaseoProjectsApi {
  readonly projects: {
    list(): Promise<{ readonly projects: readonly PaseoProjectRecord[] }>;
  };
}

export interface AvenProjectOptions {
  readonly bin?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly cwd?: string;
  readonly timeoutMs?: number;
  readonly workspace?: string | null;
  readonly homeDir?: string;
  readonly resolvePath?: (path: string) => Promise<string>;
}

const projectRowSchema = z.object({
  key: z.string(),
  name: z.string(),
});

function runOptions(options: AvenProjectOptions) {
  return {
    ...(options.bin !== undefined && { bin: options.bin }),
    ...(options.env !== undefined && { env: options.env }),
    ...(options.cwd !== undefined && { cwd: options.cwd }),
    ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs }),
  };
}

function issueOptions(options: AvenProjectOptions) {
  const workspace = options.workspace?.trim();
  return {
    ...runOptions(options),
    ...(workspace !== undefined && workspace.length > 0 && { workspace }),
  };
}

function cliArgs(args: string[], workspace: string | null | undefined) {
  const trimmed = workspace?.trim();
  return trimmed ? [...args, "--workspace", trimmed] : args;
}

/** Parses `<project> path="<dir>"` lines printed by `aven project path list`. */
export function parseProjectPathLines(stdout: string) {
  const rows: { project: string; path: string }[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const match = /^(\S+)\s+path="(.*)"$/.exec(trimmed);
    if (match === null) continue;
    const project = match[1];
    const path = match[2];
    if (project === undefined || path === undefined) continue;
    rows.push({ project, path });
  }
  return rows;
}

export async function resolveRealPath(path: string) {
  const trimmed = path.trim();
  if (trimmed.length === 0) return "";
  try {
    return await realpath(trimmed);
  } catch {
    return trimmed;
  }
}

export async function readAvenProjectPaths(
  projectKey: string,
  options: AvenProjectOptions = {},
) {
  const key = projectKey.trim();
  if (key.length === 0) return { ok: true as const, paths: [] as string[] };
  const workspace = options.workspace?.trim();
  const args = cliArgs(["project", "path", "list", key], workspace);
  const run = await runAven(args, {
    ...runOptions(options),
    label: "aven project path list",
  });
  if (!run.ok) return run;
  return {
    ok: true as const,
    paths: parseProjectPathLines(run.stdout).map((row) => row.path),
  };
}

export async function readAvenProjectName(
  projectKey: string,
  options: AvenProjectOptions = {},
) {
  const key = projectKey.trim();
  if (key.length === 0) return "";
  const workspace = options.workspace?.trim();
  const args = cliArgs(["project", "list", "--json"], workspace);
  const run = await runAven(args, {
    ...runOptions(options),
    label: "aven project list",
  });
  if (!run.ok) return key;
  try {
    const parsed = z.array(projectRowSchema).safeParse(JSON.parse(run.stdout));
    if (!parsed.success) return key;
    const match = parsed.data.find((entry) => entry.key === key);
    return match !== undefined && match.name.trim().length > 0 ? match.name.trim() : key;
  } catch {
    return key;
  }
}

/** Reads Paseo's projects and normalizes the fields launch matching needs. */
export async function readPaseoProjects(
  paseo: PaseoProjectsApi,
  options: Pick<AvenProjectOptions, "resolvePath"> = {},
) {
  const result = await paseo.projects.list();
  const resolvePath = options.resolvePath ?? resolveRealPath;
  const projects: AvenLaunchProject[] = [];
  for (const project of result.projects) {
    const rootPath = project.projectRootPath;
    const resolved = await resolvePath(rootPath).catch(() => rootPath);
    projects.push({
      id: project.projectId,
      name: project.projectDisplayName,
      rootPath: resolved.length > 0 ? resolved : rootPath,
      supportsWorktree: project.projectKind === "git",
    });
  }
  return projects;
}

export async function computeSendOptions(
  paseo: PaseoProjectsApi,
  ref: string,
  options: AvenProjectOptions = {},
) {
  const trimmedRef = ref.trim();
  if (trimmedRef.length === 0) {
    throw new AvenError({ code: "invalid-ref", message: "A task ref is required." });
  }
  const issueResult = await fetchIssueDetail(trimmedRef, issueOptions(options));
  if (!issueResult.ok) throw issueResult.error;
  const projectKey = issueResult.issue.projectKey;
  const [pathsResult, projectName, listed] = await Promise.all([
    readAvenProjectPaths(projectKey, options),
    readAvenProjectName(projectKey, options),
    readPaseoProjects(paseo, options),
  ]);
  if (!pathsResult.ok) throw pathsResult.error;

  const homeDir = options.homeDir ?? homedir();
  const resolvePath = options.resolvePath ?? resolveRealPath;
  const avenPaths = pathsResult.paths;
  const pathKeys = new Set<string>();
  for (const raw of avenPaths) {
    const normalized = normalizeProjectPath(raw, homeDir);
    if (normalized.length > 0) pathKeys.add(normalized);
    const resolved = await resolvePath(normalized).catch(() => normalized);
    const normalizedResolved = normalizeProjectPath(resolved, homeDir);
    if (normalizedResolved.length > 0) pathKeys.add(normalizedResolved);
  }

  const projects = listed.map((project) => ({
    ...project,
    rootPath: normalizeProjectPath(project.rootPath, homeDir),
  }));
  const matched = projects.filter((project) => {
    const root = normalizeProjectPath(project.rootPath, homeDir);
    return root.length > 0 && pathKeys.has(root);
  });
  const matchCount = matched.length;
  const candidates = matchCount > 0 ? matched : projects;
  const defaults: AvenLaunchSettings = resolveLaunchDefaults(DEFAULT_AVEN_LAUNCH_SETTINGS, {
    supportsWorktree: candidates[0]?.supportsWorktree ?? false,
  });

  return {
    avenProject: { key: projectKey, name: projectName || projectKey, paths: avenPaths },
    matchedProjects: candidates,
    matchCount,
    defaults,
  };
}

export async function sendOptionsHandler(
  input: AvenSendOptionsInput,
  paseo: PaseoProjectsApi,
  options: AvenProjectOptions = {},
) {
  return computeSendOptions(paseo, input.ref, {
    ...options,
    ...(input.workspace !== undefined && { workspace: input.workspace }),
  });
}
