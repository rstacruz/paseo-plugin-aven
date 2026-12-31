import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { TaskPriority, TaskStatus } from "../../shared/types";
import { DetailPicker } from "./picker";
import { PriorityButton, PriorityPickerRows } from "./priority-picker";
import { StatusPickerRows, StatusPill } from "./status-picker";
import { createAvenStyles, FLAT_ICON_HIT_SLOP } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

function DetailMenuItems({
  theme,
  compact,
  refText,
  busy,
  onStartAgent,
  onCopyRef,
  onRefresh,
  onClose,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly refText: string;
  readonly busy: boolean;
  readonly onStartAgent?: () => void;
  onCopyRef(): void;
  onRefresh(): void;
  onClose(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const startDisabled = onStartAgent === undefined;

  const pick = (action: () => void) => {
    onClose();
    action();
  };

  return (
    <>
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel="Start agent"
        accessibilityState={{ disabled: startDisabled }}
        disabled={startDisabled}
        onPress={() => {
          if (onStartAgent !== undefined) pick(onStartAgent);
        }}
        style={({ pressed }) => [
          styles.menuItem,
          startDisabled && styles.detailMenuItemDisabled,
          pressed && !startDisabled && styles.menuItemPressed,
        ]}
      >
        <View style={styles.detailMenuItemLabel}>
          <Icon name="Sparkles" size={13} color={tokens.muted} />
          <Text style={styles.menuItemText}>Start agent</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel="Copy ref"
        accessibilityHint={refText}
        onPress={() => pick(onCopyRef)}
        style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
      >
        <View style={styles.detailMenuItemLabel}>
          <Icon name="Copy" size={13} color={tokens.muted} />
          <Text style={styles.menuItemText}>Copy ref</Text>
        </View>
        <Text style={styles.menuItemCount}>{refText}</Text>
      </Pressable>
      <View style={styles.detailMenuDivider} />
      <Pressable
        accessibilityRole="menuitem"
        accessibilityLabel="Refresh task details"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => pick(onRefresh)}
        style={({ pressed }) => [
          styles.menuItem,
          busy && styles.detailMenuItemDisabled,
          pressed && !busy && styles.menuItemPressed,
        ]}
      >
        <View style={styles.detailMenuItemLabel}>
          {busy ? (
            <ActivityIndicator size="small" color={tokens.muted} />
          ) : (
            <Icon name="RefreshCw" size={13} color={tokens.muted} />
          )}
          <Text style={styles.menuItemText}>Refresh</Text>
        </View>
      </Pressable>
    </>
  );
}

export function DetailHeader({
  theme,
  compact,
  refText,
  priority,
  prioritySaving,
  priorityDisabled,
  priorityOpen,
  onPriorityOpenChange,
  onSelectPriority,
  status,
  statusSaving,
  statusDisabled,
  statusOpen,
  onStatusOpenChange,
  onSelectStatus,
  busy,
  menuOpen,
  onMenuOpenChange,
  onStartAgent,
  onRefresh,
  onClose,
  onCopyRef,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly refText: string;
  readonly priority: TaskPriority;
  readonly prioritySaving: boolean;
  readonly priorityDisabled: boolean;
  readonly priorityOpen: boolean;
  onPriorityOpenChange(open: boolean): void;
  onSelectPriority(priority: TaskPriority): void;
  readonly status: TaskStatus;
  readonly statusSaving: boolean;
  readonly statusDisabled: boolean;
  readonly statusOpen: boolean;
  onStatusOpenChange(open: boolean): void;
  onSelectStatus(status: TaskStatus): void;
  readonly busy: boolean;
  readonly menuOpen: boolean;
  onMenuOpenChange(open: boolean): void;
  readonly onStartAgent?: () => void;
  onRefresh(): void;
  onClose(): void;
  onCopyRef(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  const menuItems = (
    <DetailMenuItems
      theme={theme}
      compact={compact}
      refText={refText}
      busy={busy}
      onStartAgent={onStartAgent}
      onCopyRef={onCopyRef}
      onRefresh={onRefresh}
      onClose={() => onMenuOpenChange(false)}
    />
  );

  return (
    <>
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
        <Text style={styles.detailRefText}>{refText}</Text>
        <View style={styles.detailHeaderSpacer} />
        <DetailPicker
          theme={theme}
          compact={compact}
          title="Priority"
          open={priorityOpen}
          onOpenChange={onPriorityOpenChange}
          trigger={(expanded) => (
            <PriorityButton
              theme={theme}
              compact={compact}
              priority={priority}
              saving={prioritySaving}
              disabled={priorityDisabled}
              expanded={expanded}
              onPress={() => onPriorityOpenChange(!expanded)}
            />
          )}
        >
          <PriorityPickerRows
            theme={theme}
            compact={compact}
            current={priority}
            onSelect={onSelectPriority}
          />
        </DetailPicker>
        <DetailPicker
          theme={theme}
          compact={compact}
          title="Status"
          open={statusOpen}
          onOpenChange={onStatusOpenChange}
          trigger={(expanded) => (
            <StatusPill
              theme={theme}
              compact={compact}
              status={status}
              saving={statusSaving}
              disabled={statusDisabled}
              expanded={expanded}
              onPress={() => onStatusOpenChange(!expanded)}
            />
          )}
        >
          <StatusPickerRows
            theme={theme}
            compact={compact}
            current={status}
            onSelect={onSelectStatus}
          />
        </DetailPicker>
        <View style={styles.detailMoreWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More actions"
            accessibilityState={{ expanded: menuOpen }}
            aria-expanded={menuOpen}
            hitSlop={FLAT_ICON_HIT_SLOP}
            onPress={() => onMenuOpenChange(!menuOpen)}
            style={({ pressed }) => [
              styles.flatIconButton,
              pressed && styles.flatIconButtonPressed,
            ]}
          >
            <Icon name="Ellipsis" size={16} color={tokens.body} />
          </Pressable>
          {!compact && menuOpen ? (
            <View style={styles.detailMoreMenu}>{menuItems}</View>
          ) : null}
        </View>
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
      {compact ? (
        <Modal title="More actions" open={menuOpen} onOpenChange={onMenuOpenChange}>
          <Modal.Content contentContainerStyle={styles.modalSheetContent}>
            {menuItems}
          </Modal.Content>
        </Modal>
      ) : null}
    </>
  );
}
