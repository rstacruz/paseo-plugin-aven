import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useMemo, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { createAvenStyles } from "../theme/styles";
import { withAlpha } from "../theme/tokens";

export function DetailPicker({
  theme,
  compact,
  title,
  open,
  onOpenChange,
  trigger,
  children,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly title: string;
  readonly open: boolean;
  onOpenChange(open: boolean): void;
  trigger(expanded: boolean): ReactNode;
  readonly children: ReactNode;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);

  return (
    <>
      <View style={styles.pickerWrap}>
        {trigger(open)}
        {!compact && open ? (
          <View accessibilityRole="menu" aria-label={title} style={styles.pickerPopover}>
            {children}
          </View>
        ) : null}
      </View>
      {compact ? (
        <Modal title={title} open={open} onOpenChange={onOpenChange}>
          <Modal.Content contentContainerStyle={styles.modalSheetContent}>{children}</Modal.Content>
        </Modal>
      ) : null}
    </>
  );
}

export function PickerRow({
  theme,
  compact,
  label,
  hint,
  selected,
  color,
  onPress,
  children,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly label: string;
  readonly hint: string;
  readonly selected: boolean;
  readonly color: string;
  onPress(): void;
  readonly children: ReactNode;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);

  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pickerOption,
        selected && { backgroundColor: withAlpha(color, 0.12) },
        pressed && styles.menuItemPressed,
      ]}
    >
      {children}
      <View style={styles.pickerOptionText}>
        <Text style={[styles.pickerOptionLabel, selected && styles.menuItemTextSelected]}>
          {label}
        </Text>
        <Text style={styles.pickerOptionHint}>{hint}</Text>
      </View>
      {selected ? (
        <View style={styles.pickerOptionCheck}>
          <Icon name="Check" size={14} color={color} />
        </View>
      ) : null}
    </Pressable>
  );
}
