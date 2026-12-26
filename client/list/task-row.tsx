import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Task } from "../../shared/types";
import { isTerminal, type EpicRollup } from "../../shared/views";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";
import { TaskChips } from "./chips";
import { formatAge } from "./format";
import { EpicGlyph, PriorityGlyph, StatusGlyph } from "./glyphs";
import { buildRowCues } from "./row-cues";

export interface TaskRowProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly task: Task;
  readonly rollup?: EpicRollup;
  readonly nowSeconds: number;
  readonly today: string;
  readonly selected: boolean;
  readonly first: boolean;
  onPress?(task: Task): void;
}

export function TaskRow({
  theme,
  compact,
  task,
  rollup,
  nowSeconds,
  today,
  selected,
  first,
  onPress,
}: TaskRowProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const [hovered, setHovered] = useState(false);
  const closed = isTerminal(task);
  const age = formatAge(task.updatedAt, nowSeconds);
  const cues = buildRowCues(task, { nowSeconds, today });
  const imageCount = task.attachments.filter((item) => item.mediaType.startsWith("image/")).length;

  const titleLine = (
    <View style={[styles.titleLine, compact && styles.titleLineCompact]}>
      {task.isEpic ? <EpicGlyph tokens={tokens} /> : null}
      <Text style={[styles.rowTitle, compact && styles.rowTitleCompact, closed && styles.rowTitleClosed]}>
        {task.title}
      </Text>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${task.title}, ${task.ref}`}
      accessibilityState={{ selected }}
      onPress={onPress === undefined ? undefined : () => onPress(task)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.rowBase,
        compact ? styles.rowCompact : styles.rowDesktop,
        first && styles.rowFirst,
        (hovered || pressed) && styles.rowHover,
        selected && styles.rowSelected,
      ]}
    >
      {compact ? (
        <>
          <View style={styles.rowCompactTop}>
            <View style={styles.glyphSlot}>
              <PriorityGlyph priority={task.priority} tokens={tokens} />
            </View>
            <View style={styles.glyphSlot}>
              <StatusGlyph status={task.status} tokens={tokens} />
            </View>
            <View style={styles.rowTitleCol}>{titleLine}</View>
            <Text
              style={[styles.rowAge, styles.rowAgeCompact]}
              accessibilityLabel={age === "now" ? "Updated just now" : `Updated ${age} ago`}
            >
              {age}
            </Text>
          </View>
          <View style={styles.rowChipsColCompact}>
            <TaskChips
              theme={theme}
              compact
              task={task}
              rollup={rollup}
              cues={cues}
              imageCount={imageCount}
            />
          </View>
        </>
      ) : (
        <>
          <View style={styles.glyphSlot}>
            <PriorityGlyph priority={task.priority} tokens={tokens} />
          </View>
          <View style={styles.glyphSlot}>
            <StatusGlyph status={task.status} tokens={tokens} />
          </View>
          <View style={styles.rowTitleCol}>{titleLine}</View>
          <View style={styles.rowChipsCol}>
            <TaskChips
              theme={theme}
              compact={false}
              task={task}
              rollup={rollup}
              cues={cues}
              imageCount={imageCount}
            />
          </View>
          <Text
            style={styles.rowAge}
            accessibilityLabel={age === "now" ? "Updated just now" : `Updated ${age} ago`}
          >
            {age}
          </Text>
        </>
      )}
    </Pressable>
  );
}
