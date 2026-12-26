import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

const SEARCH_PLACEHOLDER = "Search title, ref, labels, metadata…";

export interface AvenScreenHeaderProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly query: string;
  onQueryChange(value: string): void;
  onOpenSettings(): void;
  readonly asOfLabel?: string;
  readonly asOfTimestamp?: string | null;
  readonly onRefresh?: () => void;
  readonly refreshing?: boolean;
}

function AvenScreenHeader({
  theme,
  compact,
  query,
  onQueryChange,
  onOpenSettings,
  asOfLabel = "as of —",
  asOfTimestamp = null,
  onRefresh,
  refreshing = false,
}: AvenScreenHeaderProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = avenTokens(theme);
  const refreshDisabled = onRefresh === undefined || refreshing;

  const brand = (
    <View style={styles.brand}>
      <View style={styles.brandMark}>
        <Icon name="Check" size={compact ? 12 : 15} color={tokens.logoCheck} />
      </View>
      <Text style={styles.brandTitle}>Aven</Text>
    </View>
  );

  const search = (
    <View style={styles.searchWrap}>
      <TextInput
        value={query}
        onChangeText={onQueryChange}
        placeholder={SEARCH_PLACEHOLDER}
        placeholderTextColor={tokens.faint}
        accessibilityLabel="Search tasks"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.searchInput}
      />
    </View>
  );

  const asOf = (
    <Text
      style={styles.asOf}
      accessibilityLabel={asOfTimestamp ? `${asOfLabel} (${asOfTimestamp})` : asOfLabel}
    >
      {asOfLabel}
    </Text>
  );

  const refreshButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Refresh from aven export"
      accessibilityState={{ disabled: refreshDisabled }}
      disabled={refreshDisabled}
      onPress={onRefresh}
      style={({ pressed }) => [
        styles.iconButton,
        refreshDisabled && styles.iconButtonDisabled,
        pressed && !refreshDisabled && styles.iconButtonPressed,
      ]}
    >
      <Icon name="RefreshCw" size={15} color={tokens.muted} />
    </Pressable>
  );

  const settingsButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Aven settings"
      onPress={onOpenSettings}
      style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
    >
      <Icon name="Settings" size={15} color={tokens.muted} />
    </Pressable>
  );

  if (compact) {
    return (
      <View style={styles.header}>
        <View style={styles.compactTopRow}>
          {brand}
          {asOf}
          {refreshButton}
          {settingsButton}
        </View>
        {search}
      </View>
    );
  }

  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        {brand}
        <View style={styles.searchColumn}>{search}</View>
        <View style={styles.headerRight}>
          {asOf}
          {refreshButton}
          {settingsButton}
        </View>
      </View>
    </View>
  );
}

export { AvenScreenHeader };
