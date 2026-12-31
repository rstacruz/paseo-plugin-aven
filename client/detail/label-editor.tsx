import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { avenLabels } from "../../shared/contract";
import { filterLabels, hasExactLabel, labelDiff } from "../../shared/labels";
import { avenErrorText } from "../list/format";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

export interface LabelEditorProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly open: boolean;
  onOpenChange(open: boolean): void;
  readonly labels: readonly string[];
  readonly disabled: boolean;
  readonly saving: boolean;
  readonly workspace?: string;
  onApply(add: string[], remove: string[]): void;
}

export function LabelEditor({
  theme,
  compact,
  open,
  onOpenChange,
  labels,
  disabled,
  saving,
  workspace,
  onApply,
}: LabelEditorProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const fetchLabels = useRpc(avenLabels);

  const [query, setQuery] = useState("");
  const [workspaceLabels, setWorkspaceLabels] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [staged, setStaged] = useState<string[]>([...labels]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const labelsRef = useRef(labels);
  labelsRef.current = labels;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setQuery("");
    setCreateError(null);
    setCreating(false);
    setStaged([...labelsRef.current]);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    const input = workspace
      ? { action: "list" as const, workspace }
      : { action: "list" as const };
    fetchLabels(input)
      .then((result) => {
        if (cancelled || !mountedRef.current) return;
        setWorkspaceLabels(result.labels);
      })
      .catch((reason) => {
        if (cancelled || !mountedRef.current) return;
        setLoadError(avenErrorText(reason instanceof Error ? reason : String(reason)));
      })
      .finally(() => {
        if (!cancelled && mountedRef.current) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, workspace, fetchLabels, reloadToken]);

  const mergedLabels = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    const add = (name: string) => {
      if (name.length === 0 || seen.has(name)) return;
      seen.add(name);
      names.push(name);
    };
    for (const name of labels) add(name);
    for (const name of workspaceLabels ?? []) add(name);
    for (const name of staged) add(name);
    return names.sort((a, b) => a.localeCompare(b));
  }, [labels, workspaceLabels, staged]);

  const visibleLabels = useMemo(() => filterLabels(mergedLabels, query), [mergedLabels, query]);
  const diff = useMemo(() => labelDiff(labels, staged), [labels, staged]);
  const hasChanges = diff.labelsAdd.length > 0 || diff.labelsRemove.length > 0;
  const trimmedQuery = query.trim();
  const showCreate = trimmedQuery.length > 0 && !hasExactLabel(mergedLabels, trimmedQuery);
  const applyDisabled = !hasChanges || disabled || saving || creating;

  const toggleLabel = useCallback((name: string) => {
    setStaged((current) =>
      current.includes(name)
        ? current.filter((label) => label !== name)
        : [...current, name],
    );
  }, []);

  const apply = useCallback(() => {
    if (applyDisabled) return;
    onApply(diff.labelsAdd, diff.labelsRemove);
  }, [applyDisabled, diff.labelsAdd, diff.labelsRemove, onApply]);

  const create = useCallback(async () => {
    const name = trimmedQuery;
    if (name.length === 0 || creating || disabled) return;
    setCreating(true);
    setCreateError(null);
    try {
      const input = workspace
        ? { action: "create" as const, name, workspace }
        : { action: "create" as const, name };
      const result = await fetchLabels(input);
      if (!mountedRef.current) return;
      const created = result.created ?? name;
      if (result.labels.length > 0) {
        setWorkspaceLabels(result.labels);
      } else {
        setWorkspaceLabels((current) => {
          const base = current ?? [];
          return base.includes(created) ? base : [...base, created];
        });
      }
      setStaged((current) => (current.includes(created) ? current : [...current, created]));
      setQuery("");
    } catch (reason) {
      if (!mountedRef.current) return;
      setCreateError(avenErrorText(reason instanceof Error ? reason : String(reason)));
    } finally {
      if (mountedRef.current) setCreating(false);
    }
  }, [creating, disabled, fetchLabels, trimmedQuery, workspace]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  const trigger = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add label"
      accessibilityState={{ disabled, expanded: open, busy: saving }}
      aria-expanded={open}
      disabled={disabled}
      onPress={() => onOpenChange(!open)}
      style={({ pressed }) => [
        styles.chip,
        styles.chipAdd,
        pressed && !disabled && styles.chipAddPressed,
        disabled && !saving && styles.chipAddDisabled,
      ]}
    >
      {saving ? (
        <ActivityIndicator size="small" color={tokens.muted} style={styles.labelAddSpinner} />
      ) : (
        <Text style={styles.labelAddText}>+ Label</Text>
      )}
    </Pressable>
  );

  const content = (
    <View style={styles.labelEditor}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search labels…"
        placeholderTextColor={tokens.faint}
        accessibilityLabel="Search labels"
        autoCapitalize="none"
        autoCorrect={false}
        onKeyPress={(event) => {
          if (event.nativeEvent.key === "Escape") close();
        }}
        style={styles.labelSearchInput}
      />

      <ScrollView
        style={styles.labelList}
        contentContainerStyle={styles.labelListContent}
        keyboardShouldPersistTaps="handled"
      >
        {loadError !== null ? (
          <View style={styles.labelState}>
            <Text style={styles.labelEditorError}>{loadError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading labels"
              onPress={reload}
              style={({ pressed }) => [
                styles.labelPill,
                pressed && styles.labelPillPressed,
              ]}
            >
              <Text style={styles.labelPillText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && workspaceLabels === null ? (
          <View style={styles.labelState}>
            <ActivityIndicator size="small" color={tokens.muted} />
            <Text style={styles.labelStateText}>Loading labels…</Text>
          </View>
        ) : null}

        {showCreate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Create label ${trimmedQuery}`}
            accessibilityState={{ disabled: creating || disabled, busy: creating }}
            disabled={creating || disabled}
            onPress={() => void create()}
            style={({ pressed }) => [
              styles.labelOption,
              pressed && !creating && !disabled && styles.labelOptionPressed,
            ]}
          >
            <View pointerEvents="none" style={styles.labelCreateIcon}>
              {creating ? (
                <ActivityIndicator size="small" color={tokens.accent} />
              ) : (
                <Icon name="Plus" size={13} color={tokens.accent} />
              )}
            </View>
            <Text style={[styles.labelOptionText, styles.labelCreateText]}>
              Create '{trimmedQuery}'
            </Text>
          </Pressable>
        ) : null}

        {visibleLabels.map((name) => {
          const checked = staged.includes(name);
          return (
            <Pressable
              key={name}
              accessibilityRole="checkbox"
              accessibilityLabel={name}
              accessibilityState={{ checked, disabled }}
              aria-checked={checked}
              disabled={disabled}
              onPress={() => toggleLabel(name)}
              style={({ pressed }) => [
                styles.labelOption,
                pressed && !disabled && styles.labelOptionPressed,
                disabled && styles.labelOptionDisabled,
              ]}
            >
              <View
                pointerEvents="none"
                style={[styles.labelCheck, checked && styles.labelCheckChecked]}
              >
                {checked ? <Icon name="Check" size={11} color={tokens.onFill} /> : null}
              </View>
              <Text style={styles.labelOptionText} numberOfLines={1}>
                {name}
              </Text>
            </Pressable>
          );
        })}

        {visibleLabels.length === 0 && !showCreate && !loading && loadError === null ? (
          <Text style={[styles.labelStateText, styles.labelEmptyText]}>No labels match.</Text>
        ) : null}
      </ScrollView>

      {createError !== null ? (
        <Text accessibilityRole="alert" style={styles.labelEditorError}>
          {createError}
        </Text>
      ) : null}

      <View style={styles.labelEditorFooter}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={close}
          style={({ pressed }) => [styles.labelPill, pressed && styles.labelPillPressed]}
        >
          <Text style={styles.labelPillText}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Apply label changes"
          accessibilityState={{ disabled: applyDisabled, busy: saving }}
          disabled={applyDisabled}
          onPress={apply}
          style={({ pressed }) => [
            styles.labelPill,
            styles.labelPillPrimary,
            applyDisabled && styles.labelPillDisabled,
            pressed && !applyDisabled && styles.labelPillPressed,
          ]}
        >
          <Text style={[styles.labelPillText, styles.labelPillPrimaryText]}>Apply</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <>
      <View style={styles.labelEditorWrap}>
        {trigger}
        {!compact && open ? (
          <View accessibilityRole="menu" aria-label="Labels" style={styles.labelPopover}>
            {content}
          </View>
        ) : null}
      </View>
      {compact ? (
        <Modal title="Labels" open={open} onOpenChange={onOpenChange}>
          <Modal.Content contentContainerStyle={styles.modalSheetContent} scrollable={false}>
            {content}
          </Modal.Content>
        </Modal>
      ) : null}
    </>
  );
}
