import type { PluginTheme } from "@getpaseo/plugin";
import { avenTokens } from "./tokens";
import { avenMonoFont, AVEN_TYPE } from "./typography";

export function createAvenStyles(theme: PluginTheme, compact: boolean) {
  const t = avenTokens(theme);
  return {
    screen: {
      flex: 1,
      backgroundColor: t.page,
    },
    header: {
      backgroundColor: t.page,
      borderBottomWidth: 1,
      borderColor: t.line,
      paddingHorizontal: compact ? 12 : 18,
      paddingVertical: compact ? 8 : 10,
      gap: compact ? 8 : 12,
    },
    headerRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 12,
    },
    compactTopRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
    },
    brand: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 9,
      flex: 1,
      minWidth: 0,
    },
    brandMark: {
      width: compact ? 22 : 28,
      height: compact ? 22 : 28,
      borderRadius: compact ? 6 : 8,
      backgroundColor: t.fill,
      borderWidth: 1,
      borderColor: t.fillTop,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    brandTitle: {
      color: t.ink,
      fontSize: AVEN_TYPE.title,
      lineHeight: 18,
      fontWeight: "600" as const,
      letterSpacing: -0.15,
    },
    searchColumn: {
      flexGrow: 0,
      flexShrink: 1,
      flexBasis: 380,
      maxWidth: 380,
      minWidth: 0,
    },
    searchWrap: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: t.line2,
      backgroundColor: t.panel,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      color: t.body,
      fontSize: 12,
      lineHeight: 16,
      paddingVertical: 0,
      paddingHorizontal: 0,
    },
    headerRight: {
      flex: 1,
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "flex-end" as const,
      gap: 6,
      minWidth: 0,
    },
    asOf: {
      color: t.faint,
      fontSize: AVEN_TYPE.meta,
      lineHeight: 15,
      marginRight: 4,
    },
    iconButton: {
      width: 28,
      height: 28,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: "transparent",
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    iconButtonPressed: {
      backgroundColor: t.raised,
      borderColor: t.line2,
    },
    iconButtonDisabled: {
      opacity: 0.45,
    },
    body: {
      flex: 1,
      minHeight: 0,
    },
    listWrap: {
      flex: 1,
      paddingHorizontal: compact ? 12 : 18,
      paddingTop: compact ? 12 : 14,
      paddingBottom: compact ? 20 : 28,
    },
    emptyState: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      gap: 8,
      padding: 48,
    },
    emptyTitle: {
      color: t.muted,
      fontSize: AVEN_TYPE.body,
      lineHeight: 18,
      fontWeight: "500" as const,
      textAlign: "center" as const,
    },
    emptyDescription: {
      color: t.faint,
      fontSize: AVEN_TYPE.small,
      lineHeight: 17,
      maxWidth: 360,
      textAlign: "center" as const,
    },
    errorWrap: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      padding: compact ? 12 : 24,
    },
    errorCard: {
      width: "100%" as const,
      maxWidth: 560,
      backgroundColor: t.panel,
      borderWidth: 1,
      borderColor: t.line,
      borderRadius: 10,
      padding: 16,
      gap: 10,
    },
    errorTitle: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
    },
    errorTitleText: {
      color: t.ink,
      fontSize: 14,
      lineHeight: 19,
      fontWeight: "600" as const,
    },
    errorBody: {
      color: t.body,
      fontSize: AVEN_TYPE.small,
      lineHeight: 17,
      fontFamily: avenMonoFont,
    },
    errorActions: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 10,
    },
    primaryButton: {
      alignSelf: "flex-start" as const,
      backgroundColor: t.fill,
      borderWidth: 1,
      borderColor: t.fillTop,
      borderRadius: 7,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    primaryButtonText: {
      color: t.onFill,
      fontSize: AVEN_TYPE.small,
      lineHeight: 16,
      fontWeight: "600" as const,
    },
    secondaryButton: {
      alignSelf: "flex-start" as const,
      backgroundColor: t.raised,
      borderWidth: 1,
      borderColor: t.line2,
      borderRadius: 7,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    secondaryButtonText: {
      color: t.ink,
      fontSize: AVEN_TYPE.small,
      lineHeight: 16,
      fontWeight: "500" as const,
    },
    skeletonSection: {
      borderWidth: 1,
      borderColor: t.line,
      borderRadius: 10,
      backgroundColor: t.panel,
      marginBottom: 12,
      overflow: "hidden" as const,
    },
    skeletonHead: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderColor: t.line,
      backgroundColor: t.page,
    },
    skeletonRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 9,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderColor: t.line,
    },
    skeletonBar: {
      height: 12,
      borderRadius: 4,
      backgroundColor: t.raised,
    },
  };
}

export function createSettingsStyles(theme: PluginTheme, compact: boolean) {
  const colors = theme.colors;
  return {
    screen: {
      flex: 1,
      backgroundColor: colors.surface0,
    },
    content: {
      padding: compact ? 16 : 24,
      gap: 16,
    },
    title: {
      color: colors.foreground,
      fontSize: 20,
      lineHeight: 26,
      fontWeight: "600" as const,
    },
    body: {
      color: colors.foregroundMuted,
      fontSize: 13,
      lineHeight: 18,
    },
  };
}
