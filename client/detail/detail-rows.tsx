import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import type { TaskPriority, TaskStatus } from "../../shared/types";
import { PriorityGlyph, StatusGlyph } from "../list/glyphs";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

export function DetailTaskRow({
  theme,
  compact,
  title,
  refText,
  status,
  priority,
  muted = false,
  unresolved = false,
  plain = false,
  first = false,
  onPress,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly title: string;
  readonly refText: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly muted?: boolean;
  readonly unresolved?: boolean;
  readonly plain?: boolean;
  readonly first?: boolean;
  onPress?: () => void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const content = (
    <>
      <View style={styles.glyphSlot}>
        <PriorityGlyph priority={priority} tokens={tokens} />
      </View>
      <View style={styles.glyphSlot}>
        <StatusGlyph status={status} tokens={tokens} />
      </View>
      <Text style={[styles.detailTaskTitle, muted && styles.detailTaskTitleMuted]} numberOfLines={1}>
        {title}
      </Text>
      {unresolved ? <Text style={styles.detailTaskCue}>open</Text> : null}
      <Text style={styles.detailTaskRef}>{refText}</Text>
    </>
  );
  const rowStyle = [
    styles.detailTaskRow,
    plain && styles.detailTaskRowPlain,
    first && styles.detailTaskRowFirst,
  ];

  if (onPress === undefined) {
    return <View style={rowStyle}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${refText}`}
      accessibilityHint="Open task details"
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && styles.detailTaskRowPressed]}
    >
      {content}
    </Pressable>
  );
}
