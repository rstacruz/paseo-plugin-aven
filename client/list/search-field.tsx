import type { PluginTheme } from "@getpaseo/plugin";
import { TextInput } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { View } from "react-native";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

const SEARCH_PLACEHOLDER = "Search title, ref, labels, metadata…";

export interface AvenSearchFieldProps {
  readonly theme: PluginTheme;
  readonly compact?: boolean;
  readonly value: string;
  onChangeText(value: string): void;
}

export function AvenSearchField({
  theme,
  compact = false,
  value,
  onChangeText,
}: AvenSearchFieldProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  return (
    <View style={styles.searchWrap}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={SEARCH_PLACEHOLDER}
        placeholderTextColor={tokens.faint}
        accessibilityLabel="Search tasks"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.searchInput}
      />
    </View>
  );
}
