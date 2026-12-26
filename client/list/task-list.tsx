import type { PluginTheme } from "@getpaseo/plugin";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import type { Task } from "../../shared/types";
import {
  localDateString,
  type EpicRollup,
  type TaskGroup,
} from "../../shared/views";
import { EmptyState } from "../screen/states";
import { createAvenStyles } from "../theme/styles";
import { avenTokens, projectColor, type AvenTokens } from "../theme/tokens";
import { TaskRow } from "./task-row";

export interface AvenTaskListProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly sections: readonly TaskGroup[];
  readonly rollups: ReadonlyMap<string, EpicRollup>;
  readonly nowSeconds: number;
  readonly selectedRef?: string | null;
  onSelectTask?(task: Task): void;
  readonly hasFilters: boolean;
  onClearFilters(): void;
}

function SectionHeader({
  section,
  theme,
  compact,
  tokens,
  onSelectTask,
}: {
  readonly section: TaskGroup;
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly tokens: AvenTokens;
  onSelectTask?(task: Task): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  if (section.kind === "flat" || section.label.length === 0) return null;
  const countLabel = `${section.tasks.length} ${section.tasks.length === 1 ? "task" : "tasks"}`;

  if (section.kind === "epic" && section.epic) {
    const epic = section.epic;
    const meta = compact ? countLabel : `${countLabel} · ${epic.ref}`;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Epic ${epic.ref} ${epic.title}`}
        onPress={onSelectTask === undefined ? undefined : () => onSelectTask(epic)}
        style={({ pressed }) => [styles.groupHead, pressed && styles.groupHeadPressed]}
      >
        <View style={styles.epicPill}>
          <View style={styles.epicPillTag}>
            <Text style={styles.epicPillTagText}>{epic.tags[0] ?? "EPIC"}</Text>
          </View>
          <View style={styles.epicPillTitle}>
            <Text style={styles.epicPillTitleText} numberOfLines={1}>
              {epic.title}
            </Text>
          </View>
        </View>
        <Text style={styles.groupMeta}>{meta}</Text>
      </Pressable>
    );
  }

  if (section.kind === "no-epic") {
    return (
      <View style={styles.groupHead}>
        <Text style={styles.noEpic}>No epic</Text>
        <Text style={styles.groupMeta}>{countLabel}</Text>
      </View>
    );
  }

  return (
    <View style={styles.groupHead}>
      {section.project !== undefined ? (
        <View
          style={[
            styles.groupDot,
            { backgroundColor: projectColor(section.project.key, tokens.dark) },
          ]}
        />
      ) : null}
      <Text style={styles.groupName} numberOfLines={1}>
        {section.label}
      </Text>
      <Text style={styles.groupCount}>{section.tasks.length}</Text>
    </View>
  );
}

export function AvenTaskList({
  theme,
  compact,
  sections,
  rollups,
  nowSeconds,
  selectedRef,
  onSelectTask,
  hasFilters,
  onClearFilters,
}: AvenTaskListProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const today = useMemo(() => localDateString(nowSeconds), [nowSeconds]);

  return (
    <ScrollView
      style={styles.listScroll}
      contentContainerStyle={[styles.listWrap, sections.length === 0 && styles.listWrapEmpty]}
    >
      {sections.length === 0 ? (
        <EmptyState
          theme={theme}
          compact={compact}
          title={hasFilters ? "No tasks match these filters" : "No tasks here"}
          description={
            hasFilters ? undefined : "Tasks from your Aven workspace will appear here."
          }
          actionLabel={hasFilters ? "Clear filters" : undefined}
          onAction={hasFilters ? onClearFilters : undefined}
        />
      ) : (
        sections.map((section) => (
          <View key={section.id} style={styles.groupSection}>
            <SectionHeader
              section={section}
              theme={theme}
              compact={compact}
              tokens={tokens}
              onSelectTask={onSelectTask}
            />
            {section.tasks.map((task, index) => (
              <TaskRow
                key={task.id}
                theme={theme}
                compact={compact}
                task={task}
                rollup={rollups.get(task.id)}
                nowSeconds={nowSeconds}
                today={today}
                selected={selectedRef === task.id}
                first={index === 0}
                onPress={onSelectTask}
              />
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}
