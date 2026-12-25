import type { PluginTheme } from "@getpaseo/plugin";

export interface AvenTokens {
  readonly dark: boolean;
  readonly chrome: string;
  readonly page: string;
  readonly panel: string;
  readonly raised: string;
  readonly pop: string;
  readonly ink: string;
  readonly body: string;
  readonly muted: string;
  readonly faint: string;
  readonly line: string;
  readonly line2: string;
  readonly accent: string;
  readonly tint: string;
  readonly tintLine: string;
  readonly fill: string;
  readonly fillTop: string;
  readonly fillH: string;
  readonly onFill: string;
  readonly shade: string;
  readonly bar: string;
  readonly warn: string;
  readonly bad: string;
  readonly good: string;
  readonly stActive: string;
  readonly stTodo: string;
  readonly prLow: string;
  readonly prHigh: string;
  readonly prUrgent: string;
  readonly epic: string;
  readonly logoCheck: string;
  readonly logoGlow: string;
}

// Aven Desktop's theme.rs tokens.
export const AVEN_DARK_TOKENS: AvenTokens = {
  dark: true,
  chrome: "#100f0e",
  page: "#181716",
  panel: "#1f1e1b",
  raised: "#282623",
  pop: "#272420",
  ink: "#eeece6",
  body: "#c3c0b8",
  muted: "#aca69e",
  faint: "#918b83",
  line: "#2c2a27",
  line2: "#3b3834",
  accent: "#b68af5",
  tint: "#2a2233",
  tintLine: "#5c4676",
  fill: "#5a387a",
  fillTop: "#6a4690",
  fillH: "#6a4490",
  onFill: "#ffffff",
  shade: "rgba(10, 9, 8, 0.55)",
  bar: "#4a4845",
  warn: "#d9851f",
  bad: "#e8595c",
  good: "#5ea732",
  stActive: "#d9a520",
  stTodo: "#4680cb",
  prLow: "#7d8db0",
  prHigh: "#e8952a",
  prUrgent: "#ef5256",
  epic: "#ffcf57",
  logoCheck: "#ffffff",
  logoGlow: "#e8d5ff",
};

export const AVEN_LIGHT_TOKENS: AvenTokens = {
  dark: false,
  chrome: "#efece6",
  page: "#fdfcfa",
  panel: "#f6f4ef",
  raised: "#ebe7df",
  pop: "#fffdfa",
  ink: "#1a1816",
  body: "#3f3b37",
  muted: "#68625c",
  faint: "#756e67",
  line: "#e7e2d9",
  line2: "#d8d2c7",
  accent: "#6b3fc4",
  tint: "#ece4f8",
  tintLine: "#b9a0e6",
  fill: "#6237b8",
  fillTop: "#7147c9",
  fillH: "#5a33ab",
  onFill: "#ffffff",
  shade: "rgba(60, 50, 40, 0.25)",
  bar: "#d0cbc2",
  warn: "#b5650f",
  bad: "#c93034",
  good: "#3f8a1c",
  stActive: "#b8860b",
  stTodo: "#2f6db5",
  prLow: "#5f6f92",
  prHigh: "#cf7a12",
  prUrgent: "#d93c40",
  epic: "#a87c00",
  logoCheck: "#2a1547",
  logoGlow: "#965ff5",
};

export const AVEN_PROJECT_DARK: readonly string[] = [
  "#ae7fff",
  "#3ccba2",
  "#ffb14a",
  "#ff745c",
  "#f270a6",
  "#95d555",
  "#5cb5ff",
  "#ffcf57",
  "#78dfe1",
  "#c78fff",
  "#ff8b68",
  "#7edc87",
  "#7b9cff",
  "#e880d6",
];

export const AVEN_PROJECT_LIGHT: readonly string[] = [
  "#7640d4",
  "#108a68",
  "#b87008",
  "#c83e28",
  "#b83070",
  "#548c18",
  "#1870c0",
  "#a87c00",
  "#10888c",
  "#8850d4",
  "#c44c28",
  "#28883c",
  "#385cd0",
  "#b0389c",
];

// Same hash and palette as Aven Desktop and TUI, so projects keep their colour.
export function projectSlot(key: string) {
  let hash = 5381n;
  for (const byte of new TextEncoder().encode(key)) {
    hash = ((hash * 33n) & 0xffffffffffffffffn) ^ BigInt(byte);
  }
  return Number(hash % 14n);
}

export function projectColor(key: string, dark = true) {
  const palette = dark ? AVEN_PROJECT_DARK : AVEN_PROJECT_LIGHT;
  return palette[projectSlot(key)];
}

// The dot beside a project keeps its raw colour in both themes.
export function projectDotColor(key: string) {
  return projectColor(key, true);
}

function parseHex(value: string): [number, number, number] | null {
  const hex = value.trim().replace(/^#/, "");
  if (hex.length === 3) {
    const [r, g, b] = hex.split("").map((part) => parseInt(part + part, 16));
    return [r, g, b];
  }
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function relativeLuminance(value: string) {
  const rgb = parseHex(value);
  if (rgb === null || rgb.some(Number.isNaN)) return null;
  const [r, g, b] = rgb.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface HostThemeLike {
  readonly colors: {
    readonly surface0: string;
  };
}

export function isDarkTheme(theme: HostThemeLike) {
  const luminance = relativeLuminance(theme.colors.surface0);
  return luminance === null ? true : luminance < 0.5;
}

export function avenTokens(theme: HostThemeLike) {
  return isDarkTheme(theme) ? AVEN_DARK_TOKENS : AVEN_LIGHT_TOKENS;
}
