import { Platform } from "react-native";

export const avenMonoFont = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
});

export const AVEN_TYPE = {
  title: 15,
  body: 13,
  small: 12,
  meta: 11,
  micro: 10.5,
} as const;
