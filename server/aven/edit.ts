import type { AvenIssuePatch } from "../../shared/contract";
import type { IssueDetail } from "../../shared/types";
import { classifyCliError, fetchIssueDetail } from "./detail";
import { AvenError, runAven, type RunAvenOptions } from "./run";

export interface EditIssueConflict {
  readonly currentUpdatedAt: string;
  readonly issue: IssueDetail | null;
}

export type EditIssueResult =
  | {
      readonly ok: true;
      readonly issue: IssueDetail | null;
      readonly applied: AvenIssuePatch;
      readonly conflict?: EditIssueConflict;
    }
  | { readonly ok: false; readonly error: AvenError };

function fail(code: AvenError["code"], message: string) {
  return { ok: false, error: new AvenError({ code, message }) } as const;
}

function cleanLabels(labels: readonly string[] | undefined) {
  if (labels === undefined) return undefined;
  const cleaned = labels.flatMap((label) => {
    const trimmed = label.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  });
  return cleaned.length > 0 ? cleaned : undefined;
}

function classifyEditError(error: AvenError, ref: string) {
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
  if (
    /error (?:invalid-|unknown-project|ambiguous-|available-at-empty|due-empty)\b/.test(stderr)
  ) {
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

function buildApplied(patch: AvenIssuePatch) {
  const labelsAdd = cleanLabels(patch.labelsAdd);
  const labelsRemove = cleanLabels(patch.labelsRemove);
  return {
    ...(patch.title !== undefined && { title: patch.title }),
    ...(patch.status !== undefined && { status: patch.status }),
    ...(patch.priority !== undefined && { priority: patch.priority }),
    ...(patch.project !== undefined && { project: patch.project }),
    ...(patch.availableAt !== undefined && { availableAt: patch.availableAt }),
    ...(patch.dueOn !== undefined && { dueOn: patch.dueOn }),
    ...(patch.epic !== undefined && { epic: patch.epic }),
    ...(labelsAdd !== undefined && { labelsAdd }),
    ...(labelsRemove !== undefined && { labelsRemove }),
  } satisfies AvenIssuePatch;
}

function editFlags(applied: AvenIssuePatch) {
  const args: string[] = [];
  if (applied.title !== undefined) args.push("--title", applied.title);
  if (applied.project !== undefined) args.push("--project", applied.project);
  if (applied.availableAt !== undefined) {
    if (applied.availableAt === null) args.push("--clear-available-at");
    else args.push("--available-at", applied.availableAt);
  }
  if (applied.dueOn !== undefined) {
    if (applied.dueOn === null) args.push("--clear-due");
    else args.push("--due", applied.dueOn);
  }
  if (applied.status !== undefined) args.push("--status", applied.status);
  if (applied.priority !== undefined) args.push("--priority", applied.priority);
  for (const label of applied.labelsAdd ?? []) args.push("--label", label);
  for (const label of applied.labelsRemove ?? []) args.push("--remove-label", label);
  return args;
}

export interface EditIssueOptions extends Omit<RunAvenOptions, "label"> {
  readonly workspace?: string | null;
  readonly label?: string;
  readonly expectedUpdatedAt?: string;
}

/** One batched `aven edit` plus optional epic change, then refreshes */
export async function editIssue(
  refInput: string,
  patch: AvenIssuePatch,
  options: EditIssueOptions = {},
): Promise<EditIssueResult> {
  const ref = refInput.trim();
  if (ref.length === 0) return fail("invalid-ref", "A task ref is required.");
  const applied = buildApplied(patch);
  if (Object.keys(applied).length === 0) {
    return fail("invalid-input", "No editable fields were provided.");
  }

  const workspace = options.workspace?.trim() || undefined;
  const runOptions: Omit<RunAvenOptions, "label"> = {
    ...(options.env !== undefined && { env: options.env }),
    ...(options.bin !== undefined && { bin: options.bin }),
    ...(options.cwd !== undefined && { cwd: options.cwd }),
    ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs }),
  };
  const fetchOptions = {
    ...runOptions,
    ...(workspace !== undefined && { workspace }),
  };

  let current: IssueDetail | null = null;
  const needsCurrent =
    options.expectedUpdatedAt !== undefined || applied.epic !== undefined;
  if (needsCurrent) {
    const currentResult = await fetchIssueDetail(ref, fetchOptions);
    if (!currentResult.ok) return { ok: false, error: currentResult.error };
    current = currentResult.issue;
    if (
      options.expectedUpdatedAt !== undefined &&
      current.updatedAt !== options.expectedUpdatedAt
    ) {
      return {
        ok: true,
        issue: null,
        applied,
        conflict: { currentUpdatedAt: current.updatedAt, issue: current },
      };
    }
  }

  const flags = editFlags(applied);
  if (flags.length > 0) {
    const args = ["edit", ref, ...flags, ...(workspace ? ["--workspace", workspace] : [])];
    const run = await runAven(args, {
      ...runOptions,
      label: options.label ?? "aven edit",
    });
    if (!run.ok) return { ok: false, error: classifyEditError(run.error, ref) };
  }

  if (applied.epic !== undefined) {
    const nextEpicRef = applied.epic === null ? null : applied.epic.ref;
    const currentEpicRef = current?.epicParent?.ref ?? null;
    const epicCommands: string[][] = [];
    if (currentEpicRef !== null && currentEpicRef !== nextEpicRef) {
      epicCommands.push(["epic", "remove", ref, currentEpicRef]);
    }
    if (nextEpicRef !== null && nextEpicRef !== currentEpicRef) {
      epicCommands.push(["epic", "add", ref, nextEpicRef]);
    }
    for (const command of epicCommands) {
      if (workspace) command.push("--workspace", workspace);
      const run = await runAven(command, {
        ...runOptions,
        label: `aven ${command.slice(0, 2).join(" ")}`,
      });
      if (!run.ok) return { ok: false, error: classifyEditError(run.error, ref) };
    }
  }

  const refreshed = await fetchIssueDetail(ref, fetchOptions);
  return {
    ok: true,
    issue: refreshed.ok ? refreshed.issue : null,
    applied,
  };
}
