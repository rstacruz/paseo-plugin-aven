import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SCREEN_IDS } from "../../shared/routes";
import { AvenScreenHeader } from "./screen-header";
import { EmptyState } from "./states";
import { createAvenStyles } from "../theme/styles";

function AvenScreen({ theme, layout, openScreen }: PluginScreenProps) {
  const styles = useMemo(() => createAvenStyles(theme, layout.compact), [theme, layout.compact]);
  const [query, setQuery] = useState("");

  return (
    <View style={styles.screen}>
      <AvenScreenHeader
        theme={theme}
        compact={layout.compact}
        query={query}
        onQueryChange={setQuery}
        onOpenSettings={() => openScreen({ screenId: SCREEN_IDS.settings })}
      />
      <View style={styles.body}>
        <EmptyState
          theme={theme}
          compact={layout.compact}
          title="No tasks here"
          description="Tasks from your Aven workspace will appear here."
        />
      </View>
    </View>
  );
}

export { AvenScreen };
