import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { Text, View } from "react-native";
import type { Task } from "../../shared/types";
import type { EpicRollup } from "../../shared/views";
import { createAvenStyles } from "../theme/styles";
import { avenTokens, projectColor } from "../theme/tokens";
import { ImageGlyph } from "./glyphs";
import type { RowCue } from "./row-cues";

export interface TaskChipsProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly task: Task;
  readonly rollup?: EpicRollup;
  readonly cues: readonly RowCue[];
  readonly imageCount: number;
}

export function TaskChips({
  theme,
  compact,
  task,
  rollup,
  cues,
  imageCount,
}: TaskChipsProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const projectName = task.project || task.projectKey;
  const visibleLabels = task.labels.slice(0, 2);
  const extraLabels = task.labels.slice(2);
  const metadata = Object.entries(task.metadata);
  const firstMetadata = metadata[0];
  const extraMetadata = metadata.slice(1);
  const imageLabel = `${imageCount} image ${imageCount === 1 ? "attachment" : "attachments"}`;

  return (
    <>
      <View style={styles.chip}>
        <Text style={styles.chipText}>{task.ref}</Text>
      </View>
      {projectName.length > 0 ? (
        <View style={styles.chip} accessibilityLabel={`Project ${projectName}`}>
          <View
            style={[
              styles.chipDot,
              { backgroundColor: projectColor(task.projectKey, tokens.dark) },
            ]}
          />
          <Text style={styles.chipText} numberOfLines={1}>
            {projectName}
          </Text>
        </View>
      ) : null}
      {visibleLabels.map((label) => (
        <View key={label} style={styles.chip}>
          <Text style={[styles.chipText, styles.chipTagText]}>{label}</Text>
        </View>
      ))}
      {extraLabels.length > 0 ? (
        <View
          style={styles.chip}
          accessibilityLabel={`${extraLabels.length} more labels: ${extraLabels.join(", ")}`}
        >
          <Text style={[styles.chipText, styles.chipTagText]}>+{extraLabels.length}</Text>
        </View>
      ) : null}
      {firstMetadata !== undefined ? (
        <View
          style={[styles.chip, styles.chipMeta]}
          accessibilityLabel={`Metadata ${firstMetadata[0]}: ${firstMetadata[1]}`}
        >
          <Text style={[styles.chipText, styles.chipTagText]} numberOfLines={1}>
            {firstMetadata[0]}: {firstMetadata[1]}
          </Text>
        </View>
      ) : null}
      {extraMetadata.length > 0 ? (
        <View
          style={styles.chip}
          accessibilityLabel={`${extraMetadata.length} more metadata fields`}
        >
          <Text style={[styles.chipText, styles.chipTagText]}>+{extraMetadata.length}</Text>
        </View>
      ) : null}
      {task.isEpic ? (
        <View
          style={styles.chip}
          accessibilityLabel={`Epic progress: ${rollup?.done ?? 0} of ${rollup?.total ?? 0} tasks done`}
        >
          <Text style={styles.chipText}>
            {rollup?.done ?? 0}/{rollup?.total ?? 0}
          </Text>
        </View>
      ) : null}
      {cues.map((cue) => (
        <Text
          key={cue.key}
          style={[
            styles.cue,
            cue.tone === "warn" && styles.cueWarn,
            cue.tone === "bad" && styles.cueBad,
            cue.tone === "good" && styles.cueGood,
          ]}
        >
          {cue.label}
        </Text>
      ))}
      {imageCount > 0 ? (
        <View style={styles.chip} accessibilityLabel={imageLabel}>
          <ImageGlyph tokens={tokens} />
          <Text style={styles.chipText}>{imageCount}</Text>
        </View>
      ) : null}
    </>
  );
}
