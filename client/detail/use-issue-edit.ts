import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { avenEdit, type AvenIssue, type AvenIssuePatch } from "../../shared/contract";
import { applyLabelChange, labelChangeToast } from "../../shared/labels";
import { priorityLabel } from "../../shared/priority";
import { statusLabel } from "../../shared/status";
import type { Task, TaskPriority, TaskStatus } from "../../shared/types";
import { avenErrorText } from "../list/format";

export type EditableIssueField = "status" | "priority" | "labels";

export interface IssueEditError {
  readonly field: EditableIssueField;
  readonly summary: string;
  readonly message: string;
  readonly retryLabel: string;
  readonly dismissLabel: string;
}

interface IssueRef {
  current: AvenIssue | null;
}

export interface LabelChange {
  readonly add?: readonly string[];
  readonly remove?: readonly string[];
}

interface EditCopy {
  readonly success: string;
  readonly summary: string;
  readonly retryLabel: string;
  readonly dismissLabel: string;
}

type PendingEdit =
  | { readonly field: "status"; readonly target: TaskStatus }
  | { readonly field: "priority"; readonly target: TaskPriority }
  | {
      readonly field: "labels";
      readonly add: readonly string[];
      readonly remove: readonly string[];
      readonly labels: readonly string[];
    };

function editCopy(field: "status" | "priority", target: TaskStatus | TaskPriority) {
  if (field === "status") {
    const label = statusLabel(target as TaskStatus);
    return {
      success: `Moved to ${label}`,
      summary: `Couldn't move to ${label}`,
      retryLabel: "Retry status change",
      dismissLabel: "Dismiss status error",
    };
  }
  const label = priorityLabel(target as TaskPriority);
  return {
    success: `Priority set to ${label}`,
    summary: `Couldn't set priority to ${label}`,
    retryLabel: "Retry priority change",
    dismissLabel: "Dismiss priority error",
  };
}

function labelEditCopy(remove: readonly string[], add: readonly string[]) {
  const summary =
    add.length === 0 && remove.length === 1
      ? `Couldn't remove label "${remove[0]}"`
      : "Couldn't update labels";
  return {
    success: labelChangeToast(add, remove),
    summary,
    retryLabel: "Retry label change",
    dismissLabel: "Dismiss label error",
  };
}

function patchFor(action: PendingEdit): AvenIssuePatch {
  if (action.field === "status") return { status: action.target };
  if (action.field === "priority") return { priority: action.target };
  return {
    ...(action.add.length > 0 && { labelsAdd: [...action.add] }),
    ...(action.remove.length > 0 && { labelsRemove: [...action.remove] }),
  };
}

export function useIssueEdit({
  issue,
  issueRef,
  task,
  workspace,
  blocked,
  onSavingChange,
  onSaved,
  onChanged,
}: {
  readonly issue: AvenIssue | null;
  readonly issueRef: IssueRef;
  readonly task: Task;
  readonly workspace?: string;
  readonly blocked: boolean;
  onSavingChange?(saving: boolean): void;
  onSaved(issue: AvenIssue): void;
  onChanged?(issue: AvenIssue): void;
}) {
  const saveIssue = useRpc(avenEdit);
  const toast = useToast();
  const [pending, setPending] = useState<PendingEdit | null>(null);
  const [error, setError] = useState<IssueEditError | null>(null);
  const pendingRef = useRef<PendingEdit | null>(null);
  const failedRef = useRef<PendingEdit | null>(null);
  const mountedRef = useRef(true);
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const onSavingChangeRef = useRef(onSavingChange);
  onSavingChangeRef.current = onSavingChange;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const commit = useCallback(
    async (action: PendingEdit) => {
      const currentIssue = issueRef.current;
      if (currentIssue === null || pendingRef.current !== null) return;
      if (blockedRef.current) return;

      let edit = action;
      if (action.field === "status" && action.target === currentIssue.status) return;
      if (action.field === "priority" && action.target === currentIssue.priority) return;
      if (action.field === "labels") {
        const add = action.add.filter((label) => !currentIssue.labels.includes(label));
        const remove = action.remove.filter((label) => currentIssue.labels.includes(label));
        if (add.length === 0 && remove.length === 0) return;
        edit = {
          field: "labels",
          add,
          remove,
          labels: applyLabelChange(currentIssue.labels, add, remove),
        };
      }

      pendingRef.current = edit;
      setPending(edit);
      setError(null);
      failedRef.current = null;
      onSavingChangeRef.current?.(true);
      const input = workspace
        ? { ref: currentIssue.ref, workspace, patch: patchFor(edit) }
        : { ref: currentIssue.ref, patch: patchFor(edit) };
      try {
        const result = await saveIssue(input);
        if (!mountedRef.current) return;
        let fallback: AvenIssue;
        let copy: EditCopy;
        if (edit.field === "labels") {
          fallback = { ...currentIssue, labels: [...edit.labels] };
          copy = labelEditCopy(edit.remove, edit.add);
        } else {
          const field = edit.field;
          fallback =
            field === "status"
              ? { ...currentIssue, status: edit.target as TaskStatus }
              : { ...currentIssue, priority: edit.target as TaskPriority };
          copy = editCopy(field, edit.target as TaskStatus | TaskPriority);
        }
        const refreshed = result.issue ?? fallback;
        pendingRef.current = null;
        setPending(null);
        onSavedRef.current(refreshed);
        toast.show(copy.success, { variant: "success" });
        onChangedRef.current?.(refreshed);
      } catch (reason) {
        if (!mountedRef.current) return;
        pendingRef.current = null;
        setPending(null);
        failedRef.current = edit;
        const copy =
          edit.field === "labels"
            ? labelEditCopy(edit.remove, edit.add)
            : editCopy(edit.field, edit.target as TaskStatus | TaskPriority);
        setError({
          field: edit.field,
          summary: copy.summary,
          message: avenErrorText(reason instanceof Error ? reason : String(reason)),
          retryLabel: copy.retryLabel,
          dismissLabel: copy.dismissLabel,
        });
      } finally {
        onSavingChangeRef.current?.(false);
      }
    },
    [issueRef, saveIssue, toast, workspace],
  );

  const changeStatus = useCallback(
    (target: TaskStatus) => {
      void commit({ field: "status", target });
    },
    [commit],
  );

  const changePriority = useCallback(
    (target: TaskPriority) => {
      void commit({ field: "priority", target });
    },
    [commit],
  );

  const changeLabels = useCallback(
    (change: LabelChange) => {
      void commit({
        field: "labels",
        add: change.add ?? [],
        remove: change.remove ?? [],
        labels: [],
      });
    },
    [commit],
  );

  const retry = useCallback(() => {
    const action = failedRef.current;
    if (action === null) return;
    void commit(action);
  }, [commit]);

  const dismissError = useCallback(() => {
    failedRef.current = null;
    setError(null);
  }, []);

  const saving = pending !== null;
  const pendingField = pending === null ? null : pending.field;
  const displayedStatus =
    pending?.field === "status"
      ? pending.target
      : (issue?.status ?? task.status);
  const displayedPriority =
    pending?.field === "priority"
      ? pending.target
      : (issue?.priority ?? task.priority);
  const displayedLabels =
    pending?.field === "labels" ? pending.labels : (issue?.labels ?? task.labels);

  return {
    saving,
    pendingField,
    error,
    disabled: issue === null || saving || blocked,
    displayedStatus,
    displayedPriority,
    displayedLabels,
    changeStatus,
    changePriority,
    changeLabels,
    retry,
    dismissError,
  };
}
