import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { ScrollView, Text } from "react-native";
import { createSettingsStyles } from "../theme/styles";

function AvenSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const styles = useMemo(() => createSettingsStyles(theme, layout.compact), [theme, layout.compact]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Aven settings</Text>
      <SettingsSection title="Aven">
        <SettingsCard>
          <Text style={styles.body}>Aven settings are not available yet.</Text>
        </SettingsCard>
      </SettingsSection>
    </ScrollView>
  );
}

export { AvenSettingsScreen };
