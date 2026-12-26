import type { AvenWorkspace } from "../../shared/contract";
import { AvenError, runAven, type RunAvenOptions } from "./run";

export type WorkspacesResult =
  | { readonly ok: true; readonly workspaces: AvenWorkspace[] }
  | { readonly ok: false; readonly error: AvenError };

export function parseWorkspaceLines(stdout: string) {
  const workspaces: AvenWorkspace[] = [];
  const seen = new Set<string>();
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const match = /^(\S+)\s+name="(.*)"$/.exec(trimmed);
    if (match === null) continue;
    const key = match[1];
    const name = match[2];
    if (key === undefined || name === undefined || seen.has(key)) continue;
    seen.add(key);
    workspaces.push({ key, name: name.trim().length > 0 ? name.trim() : key });
  }
  return workspaces;
}

export async function listAvenWorkspaces(
  options: Omit<RunAvenOptions, "label"> = {},
): Promise<WorkspacesResult> {
  const run = await runAven(["workspace", "list"], {
    ...options,
    label: "aven workspace list",
  });
  if (!run.ok) return run;
  const workspaces = parseWorkspaceLines(run.stdout);
  if (workspaces.length === 0 && run.stdout.trim().length > 0) {
    return {
      ok: false,
      error: new AvenError({
        code: "invalid-output",
        message: "aven workspace list returned unexpected output.",
      }),
    };
  }
  return { ok: true, workspaces };
}
