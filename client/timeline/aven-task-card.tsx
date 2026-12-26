import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { Text, View } from "react-native";
import type { AvenTaskTimelineItem } from "../../shared/timeline";
import { PriorityGlyph, StatusGlyph } from "../list/glyphs";
import { avenMonoFont } from "../theme/typography";
import { avenTokens } from "../theme/tokens";

export function AvenTaskTimelineCard({
  theme,
  layout,
  item,
}: PluginTimelineItemProps<AvenTaskTimelineItem>) {
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const { ref, title, project, status, priority } = item.data;
  const compact = layout.compact;
  const projectLabel = project.length > 0 ? project : "Aven";

  return (
    <View
      accessibilityLabel={`Aven task ${ref}: ${title}`}
      style={{
        borderWidth: 1,
        borderColor: tokens.line2,
        borderRadius: 10,
        backgroundColor: tokens.panel,
        paddingHorizontal: compact ? 10 : 12,
        paddingVertical: compact ? 8 : 10,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
        <StatusGlyph status={status} tokens={tokens} />
        <PriorityGlyph priority={priority} tokens={tokens} />
        <Text
          style={{
            color: tokens.muted,
            fontFamily: avenMonoFont,
            fontSize: 10.5,
            lineHeight: 14,
            fontWeight: "600",
          }}
          numberOfLines={1}
        >
          {ref}
        </Text>
        <View style={{ flex: 1 }} />
        <Text style={{ color: tokens.faint, fontSize: 10.5, lineHeight: 14 }} numberOfLines={1}>
          {projectLabel}
        </Text>
      </View>

      <Text
        style={{
          color: tokens.ink,
          fontSize: compact ? 14 : 13.5,
          lineHeight: compact ? 19 : 18,
          fontWeight: "600",
        }}
        numberOfLines={3}
      >
        {title}
      </Text>

      <Text style={{ color: tokens.faint, fontSize: 10.5, lineHeight: 14 }} numberOfLines={1}>
        {status} · {priority} priority
      </Text>
    </View>
  );
}
