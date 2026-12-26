import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text } from "react-native";
import { avenTokens } from "../theme/tokens";
import { createLaunchStyles } from "./launch-styles";

export function StartAgentButton({
  theme,
  compact,
  onPress,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  onPress(): void;
}) {
  const styles = useMemo(() => createLaunchStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Start agent"
      onPress={onPress}
      style={({ pressed }) => [styles.startButton, pressed && styles.startButtonPressed]}
    >
      <Icon name="Sparkles" size={13} color={tokens.onFill} />
      <Text style={styles.startButtonText}>Start agent</Text>
    </Pressable>
  );
}
