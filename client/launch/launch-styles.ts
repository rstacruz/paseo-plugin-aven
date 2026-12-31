import type { PluginTheme } from "@getpaseo/plugin";
import { avenMonoFont } from "../theme/typography";
import { avenTokens } from "../theme/tokens";

export function createLaunchStyles(theme: PluginTheme, compact: boolean) {
  const t = avenTokens(theme);
  const popShadow = {
    shadowColor: t.shadow,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  };
  return {
    body: {
      paddingHorizontal: compact ? 14 : 16,
      paddingTop: 10,
      paddingBottom: 14,
      gap: 12,
    },
    sub: {
      color: t.faint,
      fontSize: 11,
      lineHeight: 15,
    },
    taskLine: {
      color: t.body,
      fontSize: 12.5,
      lineHeight: 18,
    },
    taskRef: {
      color: t.ink,
      fontFamily: avenMonoFont,
      fontSize: 11.5,
      fontWeight: "600" as const,
    },
    field: {
      gap: 5,
    },
    fieldLabel: {
      color: t.faint,
      fontFamily: avenMonoFont,
      fontSize: 10,
      lineHeight: 13,
      fontWeight: "600" as const,
      letterSpacing: 0.7,
      textTransform: "uppercase" as const,
    },
    note: {
      color: t.faint,
      fontSize: 11,
      lineHeight: 15.5,
    },
    errorBox: {
      borderWidth: 1,
      borderColor: t.bad,
      borderRadius: 7,
      backgroundColor: t.raised,
      paddingHorizontal: 9,
      paddingVertical: 7,
    },
    errorText: {
      color: t.bad,
      fontSize: 11.5,
      lineHeight: 16,
    },
    projectList: {
      borderWidth: 1,
      borderColor: t.line,
      borderRadius: 8,
      overflow: "hidden" as const,
      backgroundColor: t.page,
    },
    projectRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
      paddingHorizontal: 9,
      paddingVertical: 7,
      borderTopWidth: 1,
      borderColor: t.line,
    },
    projectRowFirst: {
      borderTopWidth: 0,
    },
    projectRowSelected: {
      backgroundColor: t.tint,
    },
    projectRowPressed: {
      backgroundColor: t.raised,
    },
    projectMain: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    projectName: {
      color: t.ink,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600" as const,
    },
    projectPath: {
      color: t.faint,
      fontFamily: avenMonoFont,
      fontSize: 9.5,
      lineHeight: 13,
    },
    projectBadge: {
      flexShrink: 0,
      borderRadius: 5,
      borderWidth: 1,
      paddingHorizontal: 5,
      paddingVertical: 2,
      fontFamily: avenMonoFont,
      fontSize: 9,
      lineHeight: 12,
      overflow: "hidden" as const,
    },
    projectBadgeGit: {
      color: t.good,
      borderColor: t.line2,
      backgroundColor: t.raised,
    },
    projectBadgePlain: {
      color: t.muted,
      borderColor: t.line2,
      backgroundColor: "transparent",
    },
    segmented: {
      flexDirection: "row" as const,
      alignSelf: "flex-start" as const,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: t.line2,
      backgroundColor: t.page,
      padding: 2,
      gap: 2,
    },
    segment: {
      borderRadius: 5,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    segmentActive: {
      backgroundColor: t.tint,
      borderWidth: 1,
      borderColor: t.tintLine,
    },
    segmentDisabled: {
      opacity: 0.4,
    },
    segmentText: {
      color: t.muted,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "500" as const,
    },
    segmentTextActive: {
      color: t.ink,
      fontWeight: "600" as const,
    },
    promptInput: {
      minHeight: compact ? 92 : 104,
      borderWidth: 1,
      borderColor: t.line2,
      borderRadius: 8,
      backgroundColor: t.page,
      color: t.body,
      fontFamily: avenMonoFont,
      fontSize: 11.5,
      lineHeight: 17,
      paddingHorizontal: 10,
      paddingVertical: 8,
      textAlignVertical: "top" as const,
    },
    agentRow: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      gap: 6,
    },
    chip: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 5,
      borderWidth: 1,
      borderColor: t.line2,
      borderRadius: 7,
      backgroundColor: t.page,
      paddingHorizontal: 7,
      paddingVertical: 5,
      maxWidth: "100%" as const,
    },
    chipPressed: {
      backgroundColor: t.raised,
    },
    chipDisabled: {
      opacity: 0.5,
    },
    chipText: {
      color: t.body,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "500" as const,
      flexShrink: 1,
    },
    optionList: {
      borderWidth: 1,
      borderColor: t.line,
      borderRadius: 8,
      backgroundColor: t.pop,
      overflow: "hidden" as const,
      ...popShadow,
    },
    optionRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 8,
      paddingHorizontal: 9,
      paddingVertical: 7,
      borderTopWidth: 1,
      borderColor: t.line,
    },
    optionRowFirst: {
      borderTopWidth: 0,
    },
    optionRowSelected: {
      backgroundColor: t.tint,
    },
    optionRowPressed: {
      backgroundColor: t.raised,
    },
    optionText: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    optionLabel: {
      color: t.ink,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "500" as const,
    },
    optionDescription: {
      color: t.faint,
      fontSize: 10.5,
      lineHeight: 14,
    },
    optionTick: {
      color: t.accent,
      fontSize: 12,
      lineHeight: 15,
      fontWeight: "700" as const,
    },
    footer: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 7,
      borderTopWidth: 1,
      borderColor: t.line,
      paddingTop: 10,
    },
    footerSpacer: {
      flex: 1,
      minWidth: 4,
    },
    cancelButton: {
      borderWidth: 1,
      borderColor: t.line2,
      borderRadius: 7,
      backgroundColor: "transparent",
      paddingHorizontal: 11,
      paddingVertical: 7,
    },
    cancelButtonPressed: {
      backgroundColor: t.raised,
    },
    cancelButtonDisabled: {
      opacity: 0.5,
    },
    cancelButtonText: {
      color: t.body,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "500" as const,
    },
    primaryButton: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: 6,
      backgroundColor: t.fill,
      borderWidth: 1,
      borderColor: t.fillTop,
      borderRadius: 7,
      paddingHorizontal: 11,
      paddingVertical: 7,
    },
    primaryButtonPressed: {
      backgroundColor: t.fillH,
    },
    primaryButtonDisabled: {
      opacity: 0.5,
    },
    primaryButtonText: {
      color: t.onFill,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "600" as const,
    },
  };
}
