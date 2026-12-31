import type { AvenIssuePatch } from "../../shared/contract";
import type { IssueDetail } from "../../shared/types";
import { classifyCliError, fetchIssueDetail } from "./detail";
import { AvenError, runAven, type RunAvenOptions } from "./run";

export type EditIssueResult =
  | {
      readonly ok: true;
      readonly issue: IssueDetail | null;
      readonly applied: AvenIssuePatch;
    }
  | { readonly ok: false; readonly error: AvenError };

function fail(code: AvenError["code"], message: string): EditIssueResult {
  return { ok: false, error: new AvenError({ code, message }) };
}

function cleanLabels(labels: readonly string[] | undefined) {
  if (labels === undefined) return undefined;
  const cleaned = labels.flatMap((label) => {
    const trimmed = label.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  });
  return cleaned.length > 0 ? cleaned : undefined;
}

function classifyEditError(error: AvenError, ref: string): AvenError {
  const refError = classifyCliError(error, ref);
  if (refError !== error) return refError;
  if (error.code !== "exit") return error;
  const stderr = error.stderr ?? error.message;
  if (/error task-not-found\b/.test(stderr)) {
    return new AvenError({
      code: "not-found",
      message: `Task ${ref} was not found.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error (?:invalid-status|invalid-priority|invalid-task-update|invalid-label)\b/.test(stderr)) {
    return new AvenError({
      code: "invalid-input",
      message: "Aven rejected the task update.",
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error (?:conflicted-field|multiple-conflicts|stale-conflict)\b/.test(stderr)) {
    return new AvenError({
      code: "conflict",
      message: `Task ${ref} has unresolved conflicts; resolve them before editing.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (
    /error (?:workspace-busy|workspace-locked|database-busy|database-locked)\b|database is locked|SQLITE_BUSY/i.test(
      stderr,
    )
  ) {
    return new AvenError({
      code: "busy",
      message: "Aven is busy; try again in a moment.",
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  return error;
}

export interface EditIssueOptions extends Omit<RunAvenOptions, "label"> {
  readonly workspace?: string | null;
  readonly label?: string;
}

/** Runs `aven edit` and returns the refreshed issue */
export async function editIssue(
  refInput: string,
  patch: AvenIssuePatch,
  options: EditIssueOptions = {},
): Promise<EditIssueResult> {
  const ref = refInput.trim();
  if (ref.length === 0) return fail("invalid-ref", "A task ref is required.");
  const labelsAdd = cleanLabels(patch.labelsAdd);
  const labelsRemove = cleanLabels(patch.labelsRemove);
  const applied: AvenIssuePatch = {
    ...(patch.status !== undefined && { status: patch.status }),
    ...(patch.priority !== undefined && { priority: patch.priority }),
    ...(labelsAdd !== undefined && { labelsAdd }),
    ...(labelsRemove !== undefined && { labelsRemove }),
  };
  if (Object.keys(applied).length === 0) {
    return fail("invalid-input", "No editable fields were provided.");
  }

  const workspace = options.workspace?.trim() || undefined;
  const args = ["edit", ref];
  if (applied.status !== undefined) args.push("--status", applied.status);
  if (applied.priority !== undefined) args.push("--priority", applied.priority);
  for (const label of applied.labelsAdd ?? []) args.push("--label", label);
  for (const label of applied.labelsRemove ?? []) args.push("--remove-label", label);
  if (workspace) args.push("--workspace", workspace);

  const run = await runAven(args, {
    env: options.env,
    bin: options.bin,
    cwd: options.cwd,
    timeoutMs: options.timeoutMs,
    label: options.label ?? "aven edit",
  });
  if (!run.ok) return { ok: false, error: classifyEditError(run.error, ref) };

  const refreshed = await fetchIssueDetail(ref, {
    env: options.env,
    bin: options.bin,
    cwd: options.cwd,
    timeoutMs: options.timeoutMs,
    workspace,
  });
  return {
    ok: true,
    issue: refreshed.ok ? refreshed.issue : null,
    applied,
  };
}
