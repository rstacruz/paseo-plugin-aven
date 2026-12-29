import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  filterProjects,
  projectFilterSummary,
} from "../../shared/filter";
import type { Project } from "../../shared/types";
import { createAvenStyles } from "../theme/styles";
import { avenTokens, projectColor } from "../theme/tokens";

export interface ProjectFilterProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly projects: readonly Project[];
  readonly hidden: ReadonlySet<string>;
  readonly counts: ReadonlyMap<string, number>;
  readonly open: boolean;
  onOpenChange(open: boolean): void;
  onToggleProject(key: string): void;
  onSelectAll(): void;
  onSelectNone(): void;
}

function ProjectFilterPanel({
  theme,
  compact,
  projects,
  hidden,
  counts,
  query,
  onQueryChange,
  onDismiss,
  onToggleProject,
  onSelectAll,
  onSelectNone,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly projects: readonly Project[];
  readonly hidden: ReadonlySet<string>;
  readonly counts: ReadonlyMap<string, number>;
  readonly query: string;
  onQueryChange(value: string): void;
  onDismiss(): void;
  onToggleProject(key: string): void;
  onSelectAll(): void;
  onSelectNone(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const visibleProjects = useMemo(() => filterProjects(projects, query), [projects, query]);

  return (
    <View>
      <View style={styles.projectFilterActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show all projects"
          onPress={onSelectAll}
          style={({ pressed }) => [
            styles.projectFilterAction,
            pressed && styles.projectFilterActionPressed,
          ]}
        >
          <Text style={styles.projectFilterActionText}>All</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide all projects"
          onPress={onSelectNone}
          style={({ pressed }) => [
            styles.projectFilterAction,
            pressed && styles.projectFilterActionPressed,
          ]}
        >
          <Text style={styles.projectFilterActionText}>None</Text>
        </Pressable>
      </View>
      <TextInput
        value={query}
        onChangeText={onQueryChange}
        placeholder="Filter projects…"
        onKeyPress={(event) => {
          if (event.nativeEvent.key === "Escape") onDismiss();
        }}
        placeholderTextColor={tokens.faint}
        accessibilityLabel="Filter projects by name"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.projectFilterSearch}
      />
      <ScrollView
        style={[styles.projectFilterList, compact && styles.projectFilterListCompact]}
        contentContainerStyle={styles.projectFilterListContent}
        keyboardShouldPersistTaps="handled"
      >
        {visibleProjects.length === 0 ? (
          <Text style={styles.projectFilterEmpty}>No projects match.</Text>
        ) : (
          visibleProjects.map((project) => {
            const checked = !hidden.has(project.key);
            const count = counts.get(project.key) ?? 0;
            return (
              <Pressable
                key={project.key}
                accessibilityRole="checkbox"
                accessibilityLabel={`${project.name}, ${count} ${count === 1 ? "task" : "tasks"}`}
                accessibilityState={{ checked }}
                aria-checked={checked}
                onPress={() => onToggleProject(project.key)}
                style={({ pressed }) => [
                  styles.projectFilterRow,
                  compact && styles.projectFilterRowCompact,
                  pressed && styles.projectFilterRowPressed,
                ]}
              >
                <View
                  style={[
                    styles.projectFilterCheck,
                    checked && styles.projectFilterCheckChecked,
                  ]}
                >
                  {checked ? <Text style={styles.projectFilterCheckMark}>✓</Text> : null}
                </View>
                <View
                  style={[
                    styles.projectFilterRowDot,
                    { backgroundColor: projectColor(project.key, tokens.dark) },
                  ]}
                />
                <Text
                  style={[styles.projectFilterName, compact && styles.projectFilterNameCompact]}
                  numberOfLines={1}
                >
                  {project.name}
                </Text>
                <Text style={styles.projectFilterCount}>{count}</Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>
      <Text style={styles.projectFilterFoot}>
        Counts follow the current view and search. Hidden projects stay hidden, and new projects
        start selected.
      </Text>
    </View>
  );
}

export function ProjectFilter({
  theme,
  compact,
  projects,
  hidden,
  counts,
  open,
  onOpenChange,
  onToggleProject,
  onSelectAll,
  onSelectNone,
}: ProjectFilterProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const summary = useMemo(() => projectFilterSummary(projects, hidden), [projects, hidden]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const button = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Filter projects: ${summary.label}`}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={() => onOpenChange(!open)}
      style={({ pressed }) => [
        styles.controlButton,
        compact && styles.compactControlButton,
        pressed && styles.controlButtonPressed,
      ]}
    >
      {summary.hiddenCount > 0 ? (
        <View
          style={styles.projectFilterDots}
          accessibilityLabel={`${summary.selected} projects visible`}
        >
          {summary.visibleProjects.slice(0, 4).map((project) => (
            <View
              key={project.key}
              style={[
                styles.projectFilterDot,
                { backgroundColor: projectColor(project.key, tokens.dark) },
              ]}
            />
          ))}
        </View>
      ) : null}
      <Text style={styles.controlText} numberOfLines={1}>
        {summary.label}
      </Text>
      <Icon name="ChevronDown" size={16} color={tokens.faint} />
    </Pressable>
  );

  if (compact) {
    return (
      <View style={[styles.dropdownWrap, styles.compactControlWrap]}>
        {button}
        <Modal
          title="Projects"
          open={open}
          onOpenChange={(next) => {
            if (!next) onOpenChange(false);
          }}
        >
          <Modal.Content contentContainerStyle={styles.modalSheetContent} scrollable={false}>
            <ProjectFilterPanel
              theme={theme}
              compact
              projects={projects}
              hidden={hidden}
              counts={counts}
              query={query}
              onQueryChange={setQuery}
              onDismiss={() => onOpenChange(false)}
              onToggleProject={onToggleProject}
              onSelectAll={onSelectAll}
              onSelectNone={onSelectNone}
            />
          </Modal.Content>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.dropdownWrap}>
      {button}
      {open ? (
        <View style={styles.projectFilterPopover}>
          <ProjectFilterPanel
            theme={theme}
            compact={false}
            projects={projects}
            hidden={hidden}
            counts={counts}
            query={query}
            onQueryChange={setQuery}
            onDismiss={() => onOpenChange(false)}
            onToggleProject={onToggleProject}
            onSelectAll={onSelectAll}
            onSelectNone={onSelectNone}
          />
        </View>
      ) : null}
    </View>
  );
}
