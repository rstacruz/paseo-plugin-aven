import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import type { TaskPriority, TaskStatus } from "../../shared/types";
import { PriorityGlyph, StatusGlyph } from "../list/glyphs";
import { createAvenStyles, FLAT_ICON_HIT_SLOP } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

export function DetailHeader({
  theme,
  compact,
  refText,
  priority,
  status,
  asOfLabel,
  asOfFull,
  busy,
  onRefresh,
  onClose,
  onCopyRef,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly refText: string;
  readonly priority: TaskPriority;
  readonly status: TaskStatus;
  readonly asOfLabel: string;
  readonly asOfFull: string | null;
  readonly busy: boolean;
  onRefresh(): void;
  onClose(): void;
  onCopyRef(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  return (
    <View style={styles.detailHeader}>
      {compact ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details"
          hitSlop={FLAT_ICON_HIT_SLOP}
          onPress={onClose}
          style={({ pressed }) => [
            styles.flatIconButton,
            pressed && styles.flatIconButtonPressed,
          ]}
        >
          <Icon name="ArrowLeft" size={15} color={tokens.body} />
        </Pressable>
      ) : null}
      <PriorityGlyph priority={priority} tokens={tokens} />
      <StatusGlyph status={status} tokens={tokens} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Copy task ref ${refText}`}
        onPress={onCopyRef}
        style={({ pressed }) => [
          styles.detailRefChip,
          pressed && styles.detailRefChipPressed,
        ]}
      >
        <Text style={styles.detailRefText}>{refText}</Text>
      </Pressable>
      <View style={styles.detailHeaderSpacer} />
      <Text
        style={styles.asOf}
        accessibilityLabel={asOfFull ? `${asOfLabel} (${asOfFull})` : asOfLabel}
      >
        {asOfLabel}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh task details"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        hitSlop={FLAT_ICON_HIT_SLOP}
        onPress={onRefresh}
        style={({ pressed }) => [
          styles.flatIconButton,
          busy && styles.flatIconButtonDisabled,
          pressed && !busy && styles.flatIconButtonPressed,
        ]}
      >
        <Icon name="RefreshCw" size={14} color={tokens.muted} />
      </Pressable>
      {!compact ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details"
          hitSlop={FLAT_ICON_HIT_SLOP}
          onPress={onClose}
          style={({ pressed }) => [
            styles.flatIconButton,
            pressed && styles.flatIconButtonPressed,
          ]}
        >
          <Icon name="X" size={15} color={tokens.body} />
        </Pressable>
      ) : null}
    </View>
  );
}
