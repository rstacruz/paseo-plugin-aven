import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { AvenStartAgent } from "../../shared/contract";
import type { Task } from "../../shared/types";
import { avenTokens } from "../theme/tokens";
import { createLaunchStyles } from "./launch-styles";
import { useStartAgentDialog } from "./use-start-agent-dialog";

interface OptionRow {
  readonly id: string;
  readonly label: string;
  readonly description: string | null;
  readonly selected: boolean;
  onSelect(): void;
}

export function StartAgentDialog({
  theme,
  compact,
  hostLabel,
  workspace,
  task,
  onCancel,
  onLaunched,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly hostLabel: string;
  readonly workspace?: string;
  readonly task: Task;
  onCancel(): void;
  onLaunched(result: AvenStartAgent): void;
}) {
  const styles = useMemo(() => createLaunchStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const dialog = useStartAgentDialog({ task, workspace, onCancel, onLaunched });

  const taskProject = task.project || task.projectKey;
  const projectName = dialog.project?.name ?? null;
  const subtitle = projectName === null ? hostLabel : `${hostLabel} · ${projectName}`;

  let optionRows: OptionRow[] = [];
  if (dialog.picker === "model") {
    for (const provider of dialog.providers ?? []) {
      for (const model of provider.models) {
        optionRows.push({
          id: `${provider.id}/${model.id}`,
          label: `${provider.label} · ${model.label}`,
          description: provider.description ?? model.description,
          selected:
            provider.id === dialog.configuration?.provider &&
            model.id === dialog.configuration?.model,
          onSelect: () => dialog.selectModel(provider.id, model.id),
        });
      }
    }
  } else if (dialog.picker === "thinking") {
    optionRows = dialog.thinkingOptions.map((option) => ({
      id: option.id,
      label: option.label,
      description: option.description,
      selected: option.id === dialog.configuration?.thinkingOptionId,
      onSelect: () => dialog.selectThinking(option.id),
    }));
  } else if (dialog.picker === "mode") {
    optionRows = dialog.modes.map((option) => ({
      id: option.id,
      label: option.label,
      description: option.description,
      selected: option.id === dialog.configuration?.modeId,
      onSelect: () => dialog.selectMode(option.id),
    }));
  }

  let modelLabel = "Select model";
  if (dialog.providers === null) modelLabel = "Loading agents…";
  else if (dialog.providers.length === 0) modelLabel = "No agents available";
  else if (dialog.provider !== null && dialog.model !== null) {
    modelLabel = `${dialog.provider.label} · ${dialog.model.label}`;
  }
  const thinkingLabel =
    dialog.thinkingOptions.find(
      (option) => option.id === dialog.configuration?.thinkingOptionId,
    )?.label ?? "Thinking";
  const modeLabel =
    dialog.modes.find((option) => option.id === dialog.configuration?.modeId)?.label ??
    "Permission mode";

  let matchHint = "";
  if (dialog.avenProject !== null) {
    const avenName = dialog.avenProject.name || dialog.avenProject.key;
    const mappingHint = `add a mapping with aven project path add ${dialog.avenProject.key} <path>`;
    if (dialog.matchCount === 0) {
      if (dialog.projects.length === 0) {
        matchHint = `No Paseo project matches “${avenName}”. Add a mapping with aven project path add ${dialog.avenProject.key} <path>.`;
      } else if (dialog.projects.length === 1) {
        const chosen = dialog.usingDefaultProject
          ? "Using your default Paseo project."
          : "Using the available Paseo project.";
        matchHint = `No Paseo project matches “${avenName}”. ${chosen} Add a mapping with aven project path add ${dialog.avenProject.key} <path>.`;
      } else if (dialog.usingDefaultProject) {
        matchHint = `No Paseo project matches “${avenName}”. Using your default Paseo project; pick another below, or ${mappingHint}.`;
      } else {
        matchHint = `No Paseo project matches “${avenName}”. Pick one below, or ${mappingHint}.`;
      }
    } else if (dialog.matchCount > 1) {
      matchHint = `Several Aven paths map to ${avenName}; pick the target below.`;
    } else {
      matchHint = `Matched from aven project path list ${dialog.avenProject.key} ↔ Paseo projects.`;
    }
  }

  const canPickProject = dialog.projects.length > 1 && !dialog.busy;

  return (
    <Modal title="New workspace" open onOpenChange={dialog.requestClose}>
      <Modal.Content contentContainerStyle={styles.body}>
        <Text style={styles.sub} numberOfLines={1}>
          {subtitle}
        </Text>
        <Text style={styles.taskLine} numberOfLines={2}>
          <Text style={styles.taskRef}>
            {taskProject} · {task.ref}
          </Text>{" "}
          — {task.title}
        </Text>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Target project</Text>
          {dialog.optionsLoading ? (
            <Text style={styles.note}>Loading Paseo projects…</Text>
          ) : dialog.projects.length === 0 ? (
            <Text style={styles.note}>No Paseo projects are available.</Text>
          ) : (
            <View style={styles.projectList}>
              {dialog.projects.map((project, index) => {
                const selected = project.id === dialog.project?.id;
                return (
                  <Pressable
                    key={project.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Target project ${project.name}`}
                    accessibilityState={{ selected, disabled: !canPickProject }}
                    disabled={!canPickProject}
                    onPress={() => dialog.selectProject(project.id)}
                    style={({ pressed }) => [
                      styles.projectRow,
                      index === 0 && styles.projectRowFirst,
                      selected && styles.projectRowSelected,
                      pressed && canPickProject && styles.projectRowPressed,
                    ]}
                  >
                    <View style={styles.projectMain}>
                      <Text style={styles.projectName} numberOfLines={1}>
                        {project.name}
                      </Text>
                      <Text style={styles.projectPath} numberOfLines={1}>
                        {project.rootPath}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.projectBadge,
                        project.supportsWorktree
                          ? styles.projectBadgeGit
                          : styles.projectBadgePlain,
                      ]}
                    >
                      {project.supportsWorktree ? "git" : "no worktree"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {matchHint.length > 0 ? <Text style={styles.note}>{matchHint}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Isolation</Text>
          <View style={styles.segmented}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New worktree"
              accessibilityState={{
                selected: dialog.isolation === "worktree",
                disabled: !dialog.supportsWorktree || dialog.busy,
              }}
              disabled={!dialog.supportsWorktree || dialog.busy}
              onPress={() => dialog.selectIsolation("worktree")}
              style={[
                styles.segment,
                dialog.isolation === "worktree" && styles.segmentActive,
                (!dialog.supportsWorktree || dialog.busy) && styles.segmentDisabled,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  dialog.isolation === "worktree" && styles.segmentTextActive,
                ]}
              >
                New worktree
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Current checkout"
              accessibilityState={{
                selected: dialog.isolation === "current_checkout",
                disabled: dialog.busy,
              }}
              disabled={dialog.busy}
              onPress={() => dialog.selectIsolation("current_checkout")}
              style={[
                styles.segment,
                dialog.isolation === "current_checkout" && styles.segmentActive,
                dialog.busy && styles.segmentDisabled,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  dialog.isolation === "current_checkout" && styles.segmentTextActive,
                ]}
              >
                Current checkout
              </Text>
            </Pressable>
          </View>
          {dialog.project !== null && !dialog.supportsWorktree ? (
            <Text style={styles.note}>
              This project is not a git checkout, so it launches in the current checkout.
            </Text>
          ) : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>First message</Text>
          <TextInput
            accessibilityLabel="First message"
            style={styles.promptInput}
            value={dialog.prompt}
            onChangeText={dialog.setPrompt}
            multiline
            editable={!dialog.busy}
            placeholder="What should the agent do?"
            placeholderTextColor={tokens.faint}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Agent</Text>
          <View style={styles.agentRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={modelLabel}
              accessibilityState={{
                disabled:
                  dialog.providers === null ||
                  dialog.providers.length === 0 ||
                  dialog.busy,
              }}
              disabled={
                dialog.providers === null || dialog.providers.length === 0 || dialog.busy
              }
              onPress={() => dialog.togglePicker("model")}
              style={({ pressed }) => [
                styles.chip,
                (dialog.providers === null ||
                  dialog.providers.length === 0 ||
                  dialog.busy) &&
                  styles.chipDisabled,
                pressed && styles.chipPressed,
              ]}
            >
              <Text style={styles.chipText} numberOfLines={1}>
                {modelLabel}
              </Text>
              <Icon name="ChevronDown" size={14} color={tokens.faint} />
            </Pressable>
            {dialog.thinkingOptions.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={thinkingLabel}
                accessibilityState={{ disabled: dialog.busy }}
                disabled={dialog.busy}
                onPress={() => dialog.togglePicker("thinking")}
                style={({ pressed }) => [
                  styles.chip,
                  dialog.busy && styles.chipDisabled,
                  pressed && !dialog.busy && styles.chipPressed,
                ]}
              >
                <Text style={styles.chipText} numberOfLines={1}>
                  {thinkingLabel}
                </Text>
                <Icon name="ChevronDown" size={14} color={tokens.faint} />
              </Pressable>
            ) : null}
            {dialog.modes.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={modeLabel}
                accessibilityState={{ disabled: dialog.busy }}
                disabled={dialog.busy}
                onPress={() => dialog.togglePicker("mode")}
                style={({ pressed }) => [
                  styles.chip,
                  dialog.busy && styles.chipDisabled,
                  pressed && !dialog.busy && styles.chipPressed,
                ]}
              >
                <Text style={styles.chipText} numberOfLines={1}>
                  {modeLabel}
                </Text>
                <Icon name="ChevronDown" size={14} color={tokens.faint} />
              </Pressable>
            ) : null}
          </View>
          {dialog.providers !== null && dialog.providers.length === 0 ? (
            <Text style={styles.note}>
              No launchable agents are available for this project.
            </Text>
          ) : null}
          {dialog.picker !== null && optionRows.length > 0 ? (
            <View style={styles.optionList}>
              {optionRows.map((row, index) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityLabel={row.label}
                  accessibilityState={{ selected: row.selected }}
                  onPress={row.onSelect}
                  style={({ pressed }) => [
                    styles.optionRow,
                    index === 0 && styles.optionRowFirst,
                    row.selected && styles.optionRowSelected,
                    pressed && styles.optionRowPressed,
                  ]}
                >
                  <View style={styles.optionText}>
                    <Text style={styles.optionLabel} numberOfLines={1}>
                      {row.label}
                    </Text>
                    {row.description === null ? null : (
                      <Text style={styles.optionDescription} numberOfLines={1}>
                        {row.description}
                      </Text>
                    )}
                  </View>
                  {row.selected ? <Text style={styles.optionTick}>✓</Text> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          <Text style={styles.note}>
            Providers come from Paseo's live snapshot for{" "}
            {dialog.project?.rootPath ?? "this project"}; stale choices fall back to host defaults.
          </Text>
        </View>

        {dialog.error === null ? null : (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{dialog.error}</Text>
          </View>
        )}

        <View style={styles.footer}>
          {dialog.busy ? <ActivityIndicator color={tokens.accent} /> : null}
          <View style={styles.footerSpacer} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            accessibilityState={{ disabled: dialog.busy }}
            disabled={dialog.busy}
            onPress={onCancel}
            style={({ pressed }) => [
              styles.cancelButton,
              dialog.busy && styles.cancelButtonDisabled,
              pressed && !dialog.busy && styles.cancelButtonPressed,
            ]}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dialog.busy ? "Starting agent" : "Start agent"}
            accessibilityState={{ disabled: !dialog.ready || dialog.busy }}
            disabled={!dialog.ready || dialog.busy}
            onPress={dialog.send}
            style={({ pressed }) => [
              styles.primaryButton,
              (!dialog.ready || dialog.busy) && styles.primaryButtonDisabled,
              pressed && dialog.ready && !dialog.busy && styles.primaryButtonPressed,
            ]}
          >
            <Icon name="Sparkles" size={13} color={tokens.onFill} />
            <Text style={styles.primaryButtonText}>
              {dialog.busy ? "Starting…" : "Start agent"}
            </Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}
