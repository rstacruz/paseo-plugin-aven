import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { createSettingsStyles } from "../theme/styles";

export interface AvenSettingsSectionProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly title: string;
  readonly info?: string;
  readonly children: ReactNode;
}

export function AvenSettingsSection({
  theme,
  compact,
  title,
  info,
  children,
}: AvenSettingsSectionProps) {
  const styles = useMemo(() => createSettingsStyles(theme, compact), [theme, compact]);
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {info === undefined ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${title} info`}
              accessibilityState={{ expanded: infoOpen }}
              aria-expanded={infoOpen}
              hitSlop={8}
              onPress={() => setInfoOpen((open) => !open)}
              style={({ pressed }) => [
                styles.sectionInfoButton,
                pressed && styles.sectionInfoButtonPressed,
              ]}
            >
              <Icon name="Info" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          )}
        </View>
      </View>
      {infoOpen && info !== undefined ? (
        <View style={styles.sectionInfoBox}>
          <Text style={styles.sectionInfoText}>{info}</Text>
        </View>
      ) : null}
      <View style={styles.sectionContent}>{children}</View>
    </View>
  );
}
