import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { PRIORITY_META, priorityLabel } from "../../shared/priority";
import { TASK_PRIORITIES, type TaskPriority } from "../../shared/types";
import { PriorityGlyph, priorityColor } from "../list/glyphs";
import { createAvenStyles, FLAT_ICON_HIT_SLOP } from "../theme/styles";
import { avenTokens } from "../theme/tokens";
import { PickerRow } from "./picker";

export function PriorityButton({
  theme,
  compact,
  priority,
  saving,
  disabled,
  expanded,
  onPress,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly priority: TaskPriority;
  readonly saving: boolean;
  readonly disabled: boolean;
  readonly expanded: boolean;
  onPress(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const label = priorityLabel(priority);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Priority: ${label}`}
      accessibilityState={{ disabled, expanded, busy: saving }}
      aria-expanded={expanded}
      disabled={disabled}
      hitSlop={FLAT_ICON_HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.flatIconButton,
        pressed && !disabled && styles.flatIconButtonPressed,
        disabled && !saving && styles.flatIconButtonDisabled,
      ]}
    >
      <View style={saving ? styles.priorityGlyphSaving : null}>
        <PriorityGlyph priority={priority} tokens={tokens} />
      </View>
      {saving ? (
        <View pointerEvents="none" style={styles.prioritySaving}>
          <ActivityIndicator
            size="small"
            color={tokens.muted}
            style={styles.prioritySavingIndicator}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

export function PriorityPickerRows({
  theme,
  compact,
  current,
  onSelect,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly current: TaskPriority;
  onSelect(priority: TaskPriority): void;
}) {
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  return (
    <>
      {TASK_PRIORITIES.map((priority) => {
        const meta = PRIORITY_META[priority];
        return (
          <PickerRow
            key={priority}
            theme={theme}
            compact={compact}
            label={meta.label}
            hint={meta.hint}
            selected={priority === current}
            color={priorityColor(priority, tokens)}
            onPress={() => onSelect(priority)}
          >
            <PriorityGlyph priority={priority} tokens={tokens} />
          </PickerRow>
        );
      })}
    </>
  );
}
