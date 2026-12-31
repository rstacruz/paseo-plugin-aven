import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import {
  avenEdit,
  avenIssue,
  type AvenIssue,
  type AvenIssueEpicLink,
  type AvenIssuePatch,
  type AvenProject,
} from "../../shared/contract";
import {
  countEditDraftChanges,
  diffEditDraft,
  editDraftFromIssue,
  type EditDraft,
} from "../../shared/edit-draft";
import { splitTitleTags } from "../../shared/payload";
import { priorityLabel } from "../../shared/priority";
import { statusLabel } from "../../shared/status";
import type { Task } from "../../shared/types";
import { PriorityGlyph, StatusGlyph } from "../list/glyphs";
import { avenErrorText } from "../list/format";
import { createAvenStyles, FLAT_ICON_HIT_SLOP } from "../theme/styles";
import { avenTokens, projectColor } from "../theme/tokens";
import { formatDateLabel } from "./format";
import { PickerRow } from "./picker";
import { PriorityPickerRows } from "./priority-picker";
import { StatusPickerRows } from "./status-picker";
import { listenForEscape, openNativeDatePicker } from "./web";

type OpenPicker = "status" | "priority" | "project" | "epic" | null;

interface FormError {
  readonly kind: "save" | "reload";
  readonly message: string;
  readonly force?: boolean;
}

function applyPatchToIssue(
  issue: AvenIssue,
  patch: AvenIssuePatch,
  tasks: readonly Task[],
) {
  let epicParent: AvenIssueEpicLink | null = issue.epicParent;
  if (patch.epic !== undefined) {
    if (patch.epic === null) epicParent = null;
    else if (issue.epicParent?.ref !== patch.epic.ref) {
      const epic = tasks.find((task) => task.ref === patch.epic?.ref);
      epicParent = {
        id: epic?.id ?? patch.epic.ref,
        ref: patch.epic.ref,
        title: epic?.title ?? patch.epic.ref,
        tags: epic?.tags ?? [],
        status: epic?.status ?? "todo",
        priority: epic?.priority ?? "none",
        open: true,
      };
    }
  }
  const parsedTitle = patch.title === undefined ? null : splitTitleTags(patch.title);
  return {
    ...issue,
    title: parsedTitle?.title ?? issue.title,
    tags: parsedTitle?.tags ?? issue.tags,
    status: patch.status ?? issue.status,
    priority: patch.priority ?? issue.priority,
    projectKey: patch.project ?? issue.projectKey,
    availableAt: patch.availableAt !== undefined ? patch.availableAt : issue.availableAt,
    dueOn: patch.dueOn !== undefined ? patch.dueOn : issue.dueOn,
    epicParent,
  };
}

export function EditTaskSheet({
  theme,
  compact,
  issue,
  projects,
  tasks,
  workspace,
  onClose,
  onSaved,
  onSavingChange,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly issue: AvenIssue;
  readonly projects: readonly AvenProject[];
  readonly tasks: readonly Task[];
  readonly workspace?: string;
  onClose(): void;
  onSaved(issue: AvenIssue): void;
  onSavingChange?(saving: boolean): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const saveIssue = useRpc(avenEdit);
  const fetchIssue = useRpc(avenIssue);
  const toast = useToast();

  const [baseline, setBaseline] = useState<AvenIssue>(issue);
  const [draft, setDraft] = useState<EditDraft>(() => editDraftFromIssue(issue));
  const [openPicker, setOpenPicker] = useState<OpenPicker>(null);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [conflict, setConflict] = useState<{ readonly issue: AvenIssue | null } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const mountedRef = useRef(true);
  const savingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const onSavingChangeRef = useRef(onSavingChange);
  onSavingChangeRef.current = onSavingChange;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const patch = useMemo(() => diffEditDraft(baseline, draft), [baseline, draft]);
  const dirtyCount = useMemo(() => countEditDraftChanges(baseline, draft), [baseline, draft]);
  const titleInvalid = draft.title.trim().length === 0;
  const canSave = patch !== null && !titleInvalid && !saving && conflict === null;

  const dirtyRef = useRef(dirtyCount > 0);
  dirtyRef.current = dirtyCount > 0;
  const confirmOpenRef = useRef(confirmOpen);
  confirmOpenRef.current = confirmOpen;

  const updateDraft = useCallback((changes: Partial<EditDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
  }, []);

  const requestClose = useCallback(() => {
    if (savingRef.current) return;
    if (confirmOpenRef.current) {
      setConfirmOpen(false);
      return;
    }
    if (dirtyRef.current) {
      setConfirmOpen(true);
      return;
    }
    onCloseRef.current();
  }, []);

  useEffect(
    () =>
      listenForEscape(() => {
        if (openPicker !== null) {
          setOpenPicker(null);
          return;
        }
        requestClose();
      }),
    [openPicker, requestClose],
  );

  const save = useCallback(
    async (force: boolean) => {
      if (savingRef.current) return;
      const currentPatch = diffEditDraft(baseline, draft);
      if (currentPatch === null) return;
      if (draft.title.trim().length === 0) return;
      savingRef.current = true;
      setSaving(true);
      setError(null);
      if (force) setConflict(null);
      onSavingChangeRef.current?.(true);
      try {
        const result = await saveIssue({
          ref: baseline.ref,
          ...(workspace !== undefined && { workspace }),
          patch: currentPatch,
          ...(!force && { expectedUpdatedAt: baseline.updatedAt }),
        });
        if (!mountedRef.current) return;
        if (result.conflict) {
          setConflict({ issue: result.conflict.issue });
          return;
        }
        const refreshed = result.issue ?? applyPatchToIssue(baseline, currentPatch, tasks);
        toast.show("Saved", { variant: "success" });
        onSavedRef.current(refreshed);
      } catch (reason) {
        if (!mountedRef.current) return;
        setError({
          kind: "save",
          message: avenErrorText(reason instanceof Error ? reason : String(reason)),
          force,
        });
      } finally {
        savingRef.current = false;
        if (mountedRef.current) setSaving(false);
        onSavingChangeRef.current?.(false);
      }
    },
    [baseline, draft, saveIssue, tasks, toast, workspace],
  );

  const reloadConflict = useCallback(async () => {
    if (savingRef.current || reloading) return;
    setReloading(true);
    setError(null);
    try {
      const fresh =
        conflict?.issue ??
        (await fetchIssue({
          ref: baseline.ref,
          ...(workspace !== undefined && { workspace }),
        }));
      if (!mountedRef.current) return;
      setBaseline(fresh);
      setDraft(editDraftFromIssue(fresh));
      setConflict(null);
    } catch (reason) {
      if (!mountedRef.current) return;
      setError({
        kind: "reload",
        message: avenErrorText(reason instanceof Error ? reason : String(reason)),
      });
    } finally {
      if (mountedRef.current) setReloading(false);
    }
  }, [baseline.ref, conflict, fetchIssue, reloading, workspace]);

  const retry = useCallback(() => {
    if (error === null) return;
    if (error.kind === "reload") {
      void reloadConflict();
      return;
    }
    void save(error.force ?? false);
  }, [error, reloadConflict, save]);

  const projectOptions = useMemo(() => {
    const list = projects.map((project) => ({
      key: project.key,
      name: project.name.trim().length > 0 ? project.name : project.key,
    }));
    if (!list.some((project) => project.key === issue.projectKey)) {
      list.unshift({ key: issue.projectKey, name: issue.projectKey });
    }
    return list;
  }, [issue.projectKey, projects]);

  const epicOptions = useMemo(() => {
    const list = tasks.flatMap((task) =>
      task.isEpic && task.projectKey === draft.projectKey
        ? [{ ref: task.ref, title: task.title }]
        : [],
    );
    const current = issue.epicParent;
    if (
      draft.epicRef !== null &&
      current !== null &&
      current.ref === draft.epicRef &&
      issue.projectKey === draft.projectKey &&
      !list.some((epic) => epic.ref === draft.epicRef)
    ) {
      list.unshift({ ref: current.ref, title: current.title });
    }
    return list;
  }, [draft.epicRef, draft.projectKey, issue.epicParent, issue.projectKey, tasks]);

  const projectLabel =
    projectOptions.find((project) => project.key === draft.projectKey)?.name ?? draft.projectKey;
  const epicLabel =
    draft.epicRef === null
      ? "No epic"
      : (epicOptions.find((epic) => epic.ref === draft.epicRef)?.title ?? draft.epicRef);

  const selectProject = useCallback(
    (key: string) => {
      setOpenPicker(null);
      setDraft((current) => {
        const epicRef = current.epicRef;
        const valid =
          epicRef === null ||
          tasks.some(
            (task) => task.isEpic && task.ref === epicRef && task.projectKey === key,
          ) ||
          (issue.projectKey === key && issue.epicParent?.ref === epicRef);
        return { ...current, projectKey: key, epicRef: valid ? epicRef : null };
      });
    },
    [issue.epicParent, issue.projectKey, tasks],
  );

  const selectEpic = useCallback(
    (ref: string | null) => {
      setOpenPicker(null);
      updateDraft({ epicRef: ref });
    },
    [updateDraft],
  );

  const titleError = titleInvalid ? "A title is required." : null;

  const pickerPopover = (content: ReactNode) => (
    <View accessibilityRole="menu" style={styles.editPickerPopover}>
      <ScrollView
        style={styles.editPickerScroll}
        contentContainerStyle={styles.editPickerScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {content}
      </ScrollView>
    </View>
  );

  const dateCalendarIcon = (
    accessibilityLabel: string,
    value: string,
    onChange: (next: string) => void,
  ) => {
    const calendarIcon = <Icon name="Calendar" size={14} color={tokens.faint} />;
    if (Platform.OS !== "web") {
      return (
        <View pointerEvents="none" style={styles.editDateIcon}>
          {calendarIcon}
        </View>
      );
    }
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={saving}
        onPress={() => {
          openNativeDatePicker(value, onChange);
        }}
        style={({ pressed }) => [
          styles.editDateIcon,
          pressed && !saving && styles.editDateIconPressed,
          saving && styles.editPillDisabled,
        ]}
      >
        {calendarIcon}
      </Pressable>
    );
  };
  const pickerTrigger = (
    label: string,
    expanded: boolean,
    onPress: () => void,
    content: ReactNode,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      aria-expanded={expanded}
      disabled={saving}
      onPress={onPress}
      style={({ pressed }) => [
        styles.editTrigger,
        pressed && !saving && styles.editTriggerPressed,
        saving && styles.editPillDisabled,
      ]}
    >
      {content}
      <Icon name="ChevronDown" size={14} color={tokens.faint} />
    </Pressable>
  );

  const banners = (
    <>
      {conflict === null ? null : (
        <View accessibilityRole="alert" style={[styles.editBanner, styles.editConflictBanner]}>
          <Text style={styles.editConflictText}>Changed in Aven since you opened it</Text>
          <View style={styles.editBannerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reload"
              disabled={reloading || saving}
              onPress={() => void reloadConflict()}
              style={({ pressed }) => [
                styles.editBannerButton,
                (reloading || saving) && styles.editPillDisabled,
                pressed && styles.editPillPressed,
              ]}
            >
              <Text style={styles.editBannerButtonText}>{reloading ? "Reloading…" : "Reload"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save anyway"
              disabled={saving || titleInvalid}
              onPress={() => void save(true)}
              style={({ pressed }) => [
                styles.editBannerButton,
                styles.editBannerButtonPrimary,
                (saving || titleInvalid) && styles.editPillDisabled,
                pressed && styles.editPillPressed,
              ]}
            >
              <Text style={styles.editBannerButtonText}>Save anyway</Text>
            </Pressable>
          </View>
        </View>
      )}
      {error === null ? null : (
        <View accessibilityRole="alert" style={[styles.editBanner, styles.editErrorBanner]}>
          <Text style={styles.editBannerText}>{error.message}</Text>
          <View style={styles.editBannerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry"
              disabled={saving || reloading}
              onPress={retry}
              style={({ pressed }) => [
                styles.editBannerButton,
                (saving || reloading) && styles.editPillDisabled,
                pressed && styles.editPillPressed,
              ]}
            >
              <Text style={styles.editBannerButtonText}>Retry</Text>
            </Pressable>
          </View>
        </View>
      )}
    </>
  );

  const fields = (
    <>
      <View style={styles.editField}>
        <Text style={styles.editFieldLabel}>Title</Text>
        <TextInput
          accessibilityLabel="Title"
          style={[styles.editInput, titleError !== null && styles.editInputError]}
          value={draft.title}
          onChangeText={(value) => updateDraft({ title: value })}
          placeholder="Task title"
          placeholderTextColor={tokens.faint}
          editable={!saving}
        />
        {titleError === null ? null : <Text style={styles.editFieldError}>{titleError}</Text>}
      </View>

      <View style={[styles.editField, openPicker === "status" && styles.editFieldRaised]}>
        <Text style={styles.editFieldLabel}>Status</Text>
        <View
          style={[
            styles.editPickerWrap,
            openPicker === "status" && styles.editPickerWrapOpen,
          ]}
        >
          {pickerTrigger(
            `Status: ${statusLabel(draft.status)}`,
            openPicker === "status",
            () => setOpenPicker(openPicker === "status" ? null : "status"),
            <>
              <StatusGlyph status={draft.status} tokens={tokens} />
              <Text style={styles.editTriggerText} numberOfLines={1}>
                {statusLabel(draft.status)}
              </Text>
            </>,
          )}
          {openPicker === "status"
            ? pickerPopover(
                <StatusPickerRows
                  theme={theme}
                  compact={compact}
                  current={draft.status}
                  onSelect={(status) => {
                    setOpenPicker(null);
                    updateDraft({ status });
                  }}
                />,
              )
            : null}
        </View>
      </View>

      <View style={[styles.editField, openPicker === "priority" && styles.editFieldRaised]}>
        <Text style={styles.editFieldLabel}>Priority</Text>
        <View
          style={[
            styles.editPickerWrap,
            openPicker === "priority" && styles.editPickerWrapOpen,
          ]}
        >
          {pickerTrigger(
            `Priority: ${priorityLabel(draft.priority)}`,
            openPicker === "priority",
            () => setOpenPicker(openPicker === "priority" ? null : "priority"),
            <>
              <PriorityGlyph priority={draft.priority} tokens={tokens} />
              <Text style={styles.editTriggerText} numberOfLines={1}>
                {priorityLabel(draft.priority)}
              </Text>
            </>,
          )}
          {openPicker === "priority"
            ? pickerPopover(
                <PriorityPickerRows
                  theme={theme}
                  compact={compact}
                  current={draft.priority}
                  onSelect={(priority) => {
                    setOpenPicker(null);
                    updateDraft({ priority });
                  }}
                />,
              )
            : null}
        </View>
      </View>

      <View
        style={[
          styles.editField,
          (openPicker === "project" || openPicker === "epic") && styles.editFieldRaised,
        ]}
      >
        <Text style={styles.editFieldLabel}>Project · Epic</Text>
        <View
          style={[
            styles.editPickerWrap,
            (openPicker === "project" || openPicker === "epic") &&
              styles.editPickerWrapOpen,
          ]}
        >
          <View style={styles.editDateRow}>
            <View style={styles.editDateInput}>
              {pickerTrigger(
                `Project: ${projectLabel}`,
                openPicker === "project",
                () => setOpenPicker(openPicker === "project" ? null : "project"),
                <>
                  <View
                    style={[
                      styles.detailBreadcrumbDot,
                      { backgroundColor: projectColor(draft.projectKey, tokens.dark) },
                    ]}
                  />
                  <Text style={styles.editTriggerText} numberOfLines={1}>
                    {projectLabel}
                  </Text>
                </>,
              )}
            </View>
            <View style={styles.editDateInput}>
              {pickerTrigger(
                `Epic: ${epicLabel}`,
                openPicker === "epic",
                () => setOpenPicker(openPicker === "epic" ? null : "epic"),
                <>
                  <View
                    style={[styles.detailBreadcrumbDot, { backgroundColor: tokens.epic }]}
                  />
                  <Text style={styles.editTriggerText} numberOfLines={1}>
                    {epicLabel}
                  </Text>
                </>,
              )}
            </View>
          </View>
          {openPicker === "project"
            ? pickerPopover(
                projectOptions.map((project) => (
                  <PickerRow
                    key={project.key}
                    theme={theme}
                    compact={compact}
                    label={project.name}
                    hint={project.key}
                    selected={project.key === draft.projectKey}
                    color={projectColor(project.key, tokens.dark)}
                    onPress={() => selectProject(project.key)}
                  >
                    <View
                      style={[
                        styles.detailBreadcrumbDot,
                        { backgroundColor: projectColor(project.key, tokens.dark) },
                      ]}
                    />
                  </PickerRow>
                )),
              )
            : null}
          {openPicker === "epic"
            ? pickerPopover(
                <>
                  <PickerRow
                    theme={theme}
                    compact={compact}
                    label="No epic"
                    hint="Remove from its epic"
                    selected={draft.epicRef === null}
                    color={tokens.faint}
                    onPress={() => selectEpic(null)}
                  >
                    <View
                      style={[styles.detailBreadcrumbDot, { backgroundColor: tokens.faint }]}
                    />
                  </PickerRow>
                  {epicOptions.map((epic) => (
                    <PickerRow
                      key={epic.ref}
                      theme={theme}
                      compact={compact}
                      label={epic.title}
                      hint={epic.ref}
                      selected={epic.ref === draft.epicRef}
                      color={tokens.epic}
                      onPress={() => selectEpic(epic.ref)}
                    >
                      <View
                        style={[
                          styles.detailBreadcrumbDot,
                          { backgroundColor: tokens.epic },
                        ]}
                      />
                    </PickerRow>
                  ))}
                  {epicOptions.length === 0 ? (
                    <Text style={[styles.editHelper, styles.editPickerEmpty]}>
                      No epics in this project.
                    </Text>
                  ) : null}
                </>,
              )
            : null}
        </View>
      </View>

      <View style={styles.editField}>
        <Text style={styles.editFieldLabel}>Available</Text>
        <Text style={styles.editHelper}>
          Current: {baseline.availableAt === null ? "From now" : formatDateLabel(baseline.availableAt)}
        </Text>
        <View style={styles.editDateRow}>
          <View style={styles.editDateInput}>
            <TextInput
              accessibilityLabel="Available"
              style={[styles.editInput, styles.editDateTextInput]}
              value={draft.availableAt}
              onChangeText={(value) => updateDraft({ availableAt: value })}
              placeholder="YYYY-MM-DD or tomorrow"
              placeholderTextColor={tokens.faint}
              editable={!saving}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {dateCalendarIcon("Pick available date", draft.availableAt, (value) =>
              updateDraft({ availableAt: value }),
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Set available from now"
            disabled={saving || draft.availableAt.length === 0}
            onPress={() => updateDraft({ availableAt: "" })}
            style={({ pressed }) => [
              styles.editClearButton,
              (saving || draft.availableAt.length === 0) && styles.editPillDisabled,
              pressed && styles.editClearButtonPressed,
            ]}
          >
            <Text style={styles.editClearText}>From now</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.editField}>
        <Text style={styles.editFieldLabel}>Due</Text>
        <Text style={styles.editHelper}>
          Current: {baseline.dueOn === null ? "Set date" : formatDateLabel(baseline.dueOn)}
        </Text>
        <View style={styles.editDateRow}>
          <View style={styles.editDateInput}>
            <TextInput
              accessibilityLabel="Due"
              style={[styles.editInput, styles.editDateTextInput]}
              value={draft.dueOn}
              onChangeText={(value) => updateDraft({ dueOn: value })}
              placeholder="YYYY-MM-DD or tomorrow"
              placeholderTextColor={tokens.faint}
              editable={!saving}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {dateCalendarIcon("Pick due date", draft.dueOn, (value) =>
              updateDraft({ dueOn: value }),
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear due date"
            disabled={saving || draft.dueOn.length === 0}
            onPress={() => updateDraft({ dueOn: "" })}
            style={({ pressed }) => [
              styles.editClearButton,
              (saving || draft.dueOn.length === 0) && styles.editPillDisabled,
              pressed && styles.editClearButtonPressed,
            ]}
          >
            <Text style={styles.editClearText}>Clear</Text>
          </Pressable>
        </View>
      </View>
    </>
  );

  const footer = (
    <View style={styles.editFooter}>
      <View style={styles.editFooterStatus}>
        {dirtyCount > 0 ? (
          <Text style={styles.editFooterDirty}>
            ● {dirtyCount} unsaved {dirtyCount === 1 ? "change" : "changes"}
          </Text>
        ) : (
          <Text style={styles.editFooterClean}>No changes</Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Discard"
        disabled={saving}
        onPress={requestClose}
        style={({ pressed }) => [
          styles.editPill,
          styles.editPillSecondary,
          saving && styles.editPillDisabled,
          pressed && !saving && styles.editPillPressed,
        ]}
      >
        <Text style={styles.editPillText}>Discard</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Save changes"
        accessibilityState={{ disabled: !canSave, busy: saving }}
        disabled={!canSave}
        onPress={() => void save(false)}
        style={({ pressed }) => [
          styles.editPill,
          styles.editPillPrimary,
          !canSave && styles.editPillDisabled,
          pressed && canSave && styles.editPillPressed,
        ]}
      >
        <Text style={styles.editPillPrimaryText}>{saving ? "Saving…" : "Save changes"}</Text>
      </Pressable>
    </View>
  );

  const confirmDialog = confirmOpen ? (
    <View style={styles.editConfirmScrim}>
      <View accessibilityRole="alert" style={styles.editConfirmCard}>
        <Text style={styles.editConfirmTitle}>Discard changes?</Text>
        <Text style={styles.editConfirmText}>Your unsaved changes will be lost.</Text>
        <View style={styles.editConfirmActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keep editing"
            onPress={() => setConfirmOpen(false)}
            style={({ pressed }) => [
              styles.editPill,
              styles.editPillSecondary,
              pressed && styles.editPillPressed,
            ]}
          >
            <Text style={styles.editPillText}>Keep editing</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discard"
            onPress={() => {
              setConfirmOpen(false);
              onCloseRef.current();
            }}
            style={({ pressed }) => [
              styles.editPill,
              styles.editPillDestructive,
              pressed && styles.editPillPressed,
            ]}
          >
            <Text style={styles.editPillDestructiveText}>Discard</Text>
          </Pressable>
        </View>
      </View>
    </View>
  ) : null;

  if (compact) {
    return (
      <Modal
        title="Edit task"
        open
        onOpenChange={(open) => {
          if (open) return;
          if (openPicker !== null) {
            setOpenPicker(null);
            return;
          }
          requestClose();
        }}
      >
        <Modal.Content contentContainerStyle={styles.editModalContent}>
          {openPicker !== null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close picker"
              onPress={() => setOpenPicker(null)}
              style={styles.editPickerScrim}
            />
          ) : null}
          <View style={styles.editCompactHeader}>
            <Text style={styles.editHeaderRef}>{baseline.ref}</Text>
          </View>
          {banners}
          <View style={styles.editBody}>{fields}</View>
          {footer}
          {confirmDialog}
        </Modal.Content>
      </Modal>
    );
  }

  return (
    <View style={styles.editOverlay}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close edit form"
        onPress={() => {
          if (openPicker !== null) {
            setOpenPicker(null);
            return;
          }
          requestClose();
        }}
        style={styles.editScrim}
      />
      <View accessibilityLabel="Edit task" style={styles.editSheet}>
        {openPicker !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close picker"
            onPress={() => setOpenPicker(null)}
            style={styles.editPickerScrim}
          />
        ) : null}
        <View style={styles.editHeader}>
          <Text style={styles.editHeaderTitle}>Edit task</Text>
          <Text style={styles.editHeaderRef}>{baseline.ref}</Text>
          <View style={styles.detailHeaderSpacer} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close edit form"
            hitSlop={FLAT_ICON_HIT_SLOP}
            onPress={requestClose}
            style={({ pressed }) => [
              styles.flatIconButton,
              pressed && styles.flatIconButtonPressed,
            ]}
          >
            <Icon name="X" size={15} color={tokens.body} />
          </Pressable>
        </View>
        {banners}
        <ScrollView style={styles.editScroll} contentContainerStyle={styles.editBody}>
          {fields}
        </ScrollView>
        {footer}
        {confirmDialog}
      </View>
    </View>
  );
}
