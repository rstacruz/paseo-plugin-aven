import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { STATUS_META, statusLabel } from "../../shared/status";
import { TASK_STATUSES, type TaskStatus } from "../../shared/types";
import { StatusGlyph, statusColor } from "../list/glyphs";
import { createAvenStyles } from "../theme/styles";
import { avenTokens, withAlpha } from "../theme/tokens";

export function StatusPill({
  theme,
  compact,
  status,
  saving,
  disabled,
  expanded,
  onPress,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly status: TaskStatus;
  readonly saving: boolean;
  readonly disabled: boolean;
  readonly expanded: boolean;
  onPress(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const color = statusColor(status, tokens);
  const label = statusLabel(status);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Status: ${label}`}
      accessibilityState={{ disabled, expanded, busy: saving }}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.statusPill,
        { backgroundColor: withAlpha(color, 0.14), borderColor: withAlpha(color, 0.36) },
        pressed && !disabled && styles.statusPillPressed,
        disabled && !saving && styles.statusPillDisabled,
      ]}
    >
      <StatusGlyph status={status} tokens={tokens} />
      <Text style={styles.statusPillText}>{label}</Text>
      {saving ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Icon name="ChevronDown" size={13} color={color} />
      )}
    </Pressable>
  );
}

export function StatusPickerRows({
  theme,
  compact,
  current,
  onSelect,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly current: TaskStatus;
  onSelect(status: TaskStatus): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  return (
    <>
      {TASK_STATUSES.map((status) => {
        const meta = STATUS_META[status];
        const color = statusColor(status, tokens);
        const selected = status === current;
        return (
          <Pressable
            key={status}
            accessibilityRole="menuitem"
            accessibilityLabel={meta.label}
            accessibilityHint={meta.hint}
            accessibilityState={{ selected }}
            onPress={() => onSelect(status)}
            style={({ pressed }) => [
              styles.statusOption,
              selected && { backgroundColor: withAlpha(color, 0.12) },
              pressed && styles.menuItemPressed,
            ]}
          >
            <StatusGlyph status={status} tokens={tokens} />
            <View style={styles.statusOptionText}>
              <Text style={[styles.statusOptionLabel, selected && styles.menuItemTextSelected]}>
                {meta.label}
              </Text>
              <Text style={styles.statusOptionHint}>{meta.hint}</Text>
            </View>
            {selected ? (
              <View style={styles.statusOptionCheck}>
                <Icon name="Check" size={14} color={color} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </>
  );
}
