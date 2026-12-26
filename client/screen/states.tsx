import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";

export interface AvenStateProps {
  readonly theme: PluginTheme;
  readonly compact?: boolean;
}

function LoadingState({ theme, compact = false }: AvenStateProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);

  return (
    <View style={styles.listWrap} accessibilityLabel="Loading tasks">
      {[0, 1, 2].map((section) => (
        <View key={section} style={styles.skeletonSection}>
          <View style={styles.skeletonHead}>
            <View style={[styles.skeletonBar, { width: 96 }]} />
            <View style={[styles.skeletonBar, { width: 24 }]} />
          </View>
          {[0, 1].map((row) => (
            <View key={row} style={styles.skeletonRow}>
              <View style={[styles.skeletonBar, { width: 16, height: 16, borderRadius: 4 }]} />
              <View style={[styles.skeletonBar, { flex: 1 }]} />
              <View style={[styles.skeletonBar, { width: 52 }]} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export interface ErrorStateProps extends AvenStateProps {
  readonly title?: string;
  readonly message: string;
  onRetry(): void;
  readonly retrying?: boolean;
}

function ErrorState({
  theme,
  compact = false,
  title = "Could not load Aven tasks",
  message,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = avenTokens(theme);

  return (
    <View style={styles.errorWrap}>
      <View style={styles.errorCard}>
        <View style={styles.errorTitle}>
          <Icon name="AlertTriangle" size={16} color={tokens.bad} />
          <Text style={styles.errorTitleText}>{title}</Text>
        </View>
        <Text style={styles.errorBody} selectable>
          {message}
        </Text>
        <View style={styles.errorActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry loading Aven tasks"
            accessibilityState={{ disabled: retrying }}
            disabled={retrying}
            onPress={onRetry}
            style={({ pressed }) => [
              styles.primaryButton,
              retrying && styles.iconButtonDisabled,
              pressed && !retrying && { backgroundColor: tokens.fillH },
            ]}
          >
            <Text style={styles.primaryButtonText}>{retrying ? "Retrying…" : "Retry"}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export interface EmptyStateProps extends AvenStateProps {
  readonly title: string;
  readonly description?: string;
  readonly actionLabel?: string;
  onAction?(): void;
}

function EmptyState({
  theme,
  compact = false,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);

  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description !== undefined ? <Text style={styles.emptyDescription}>{description}</Text> : null}
      {actionLabel !== undefined && onAction !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={({ pressed }) => [
            styles.secondaryButton,
            styles.emptyActionButton,
            pressed && styles.iconButtonPressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export { EmptyState, ErrorState, LoadingState };
