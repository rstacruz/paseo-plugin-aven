import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { AvenSearchField } from "../list/search-field";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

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
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const refreshDisabled = onRefresh === undefined || refreshing;

  const brand = (
    <View style={styles.brand}>
      <View style={styles.brandMark}>
        <Icon name="Check" size={compact ? 12 : 15} color={tokens.logoCheck} />
      </View>
      <Text style={styles.brandTitle}>Aven</Text>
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
      </View>
    );
  }

  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        {brand}
        <View style={styles.searchColumn}>
          <AvenSearchField
            theme={theme}
            compact={compact}
            value={query}
            onChangeText={onQueryChange}
          />
        </View>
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
