import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { avenEdit, type AvenIssue } from "../../shared/contract";
import { priorityLabel } from "../../shared/priority";
import { statusLabel } from "../../shared/status";
import type { Task, TaskPriority, TaskStatus } from "../../shared/types";
import { avenErrorText } from "../list/format";

export type EditableIssueField = "status" | "priority";

export interface IssueEditError {
  readonly field: EditableIssueField;
  readonly target: TaskStatus | TaskPriority;
  readonly summary: string;
  readonly message: string;
  readonly retryLabel: string;
  readonly dismissLabel: string;
}

interface PendingEdit {
  readonly field: EditableIssueField;
  readonly target: TaskStatus | TaskPriority;
}

interface IssueRef {
  current: AvenIssue | null;
}

function editCopy(field: EditableIssueField, target: TaskStatus | TaskPriority) {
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
    async (field: EditableIssueField, target: TaskStatus | TaskPriority) => {
      const currentIssue = issueRef.current;
      if (currentIssue === null || pendingRef.current !== null) return;
      if (blockedRef.current) return;
      if (field === "status" && target === currentIssue.status) return;
      if (field === "priority" && target === currentIssue.priority) return;
      const edit: PendingEdit = { field, target };
      pendingRef.current = edit;
      setPending(edit);
      setError(null);
      onSavingChangeRef.current?.(true);
      const patch =
        field === "status"
          ? { status: target as TaskStatus }
          : { priority: target as TaskPriority };
      const input = workspace
        ? { ref: currentIssue.ref, workspace, patch }
        : { ref: currentIssue.ref, patch };
      try {
        const result = await saveIssue(input);
        if (!mountedRef.current) return;
        const fallback =
          field === "status"
            ? { ...currentIssue, status: target as TaskStatus }
            : { ...currentIssue, priority: target as TaskPriority };
        const refreshed = result.issue ?? fallback;
        pendingRef.current = null;
        setPending(null);
        onSavedRef.current(refreshed);
        toast.show(editCopy(field, target).success, { variant: "success" });
        onChangedRef.current?.(refreshed);
      } catch (reason) {
        if (!mountedRef.current) return;
        pendingRef.current = null;
        setPending(null);
        const copy = editCopy(field, target);
        setError({
          field,
          target,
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
      void commit("status", target);
    },
    [commit],
  );

  const changePriority = useCallback(
    (target: TaskPriority) => {
      void commit("priority", target);
    },
    [commit],
  );

  const retry = useCallback(() => {
    if (error === null) return;
    void commit(error.field, error.target);
  }, [commit, error]);

  const dismissError = useCallback(() => setError(null), []);

  const saving = pending !== null;
  const pendingField = pending === null ? null : pending.field;
  const displayedStatus =
    pending?.field === "status"
      ? (pending.target as TaskStatus)
      : (issue?.status ?? task.status);
  const displayedPriority =
    pending?.field === "priority"
      ? (pending.target as TaskPriority)
      : (issue?.priority ?? task.priority);

  return {
    saving,
    pendingField,
    error,
    disabled: issue === null || saving || blocked,
    displayedStatus,
    displayedPriority,
    changeStatus,
    changePriority,
    retry,
    dismissError,
  };
}
