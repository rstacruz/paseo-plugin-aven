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
  readonly hoverBg: string;
  readonly linkColor: string;
  readonly overlay: string;
  readonly shadow: string;
  readonly warn: string;
  readonly bad: string;
  readonly good: string;
  readonly stActive: string;
  readonly stTodo: string;
  readonly prHigh: string;
  readonly prUrgent: string;
  readonly epic: string;
  readonly logoCheck: string;
}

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

// Matches Aven Desktop and TUI project colours.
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

// Project dots keep the dark palette in both themes.
export function projectDotColor(key: string) {
  return projectColor(key, true);
}

type Rgba = readonly [number, number, number, number];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function parseChannel(value: string) {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = trimmed.endsWith("%")
    ? parseFloat(trimmed.slice(0, -1)) * 2.55
    : Number(trimmed);
  return Number.isFinite(parsed) ? clamp(Math.round(parsed), 0, 255) : null;
}

function parseAlpha(value: string | undefined) {
  if (value === undefined || value.trim().length === 0) return 1;
  const trimmed = value.trim();
  const parsed = trimmed.endsWith("%")
    ? parseFloat(trimmed.slice(0, -1)) / 100
    : Number(trimmed);
  return Number.isFinite(parsed) ? clamp(parsed, 0, 1) : null;
}

function parseColor(value: string): Rgba | null {
  const input = value.trim();
  if (input.startsWith("#")) {
    const hex = input.slice(1);
    if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex.slice(0, 1).repeat(2), 16);
      const g = parseInt(hex.slice(1, 2).repeat(2), 16);
      const b = parseInt(hex.slice(2, 3).repeat(2), 16);
      const a = hex.length === 4 ? parseInt(hex.slice(3, 4).repeat(2), 16) / 255 : 1;
      return [r, g, b, a];
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return [r, g, b, a];
    }
    return null;
  }

  const match = /^rgba?\((.*)\)$/i.exec(input);
  if (match === null) return null;
  const parts = match[1].replace(/\//g, " ").split(/[\s,]+/).filter((part) => part.length > 0);
  if (parts.length < 3) return null;
  const r = parseChannel(parts[0]);
  const g = parseChannel(parts[1]);
  const b = parseChannel(parts[2]);
  const a = parseAlpha(parts[3]);
  if (r === null || g === null || b === null || a === null) return null;
  return [r, g, b, a];
}

function toHex(rgb: Rgba) {
  const channel = (value: number) =>
    clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

function mix(from: string, to: string, weight = 0.5) {
  const a = parseColor(from);
  const b = parseColor(to);
  if (a === null || b === null) return weight >= 0.5 ? to : from;
  const ratio = clamp(weight, 0, 1);
  const rgba: Rgba = [
    a[0] + (b[0] - a[0]) * ratio,
    a[1] + (b[1] - a[1]) * ratio,
    a[2] + (b[2] - a[2]) * ratio,
    a[3] + (b[3] - a[3]) * ratio,
  ];
  const alpha = Number(clamp(rgba[3], 0, 1).toFixed(3));
  if (alpha >= 1) return toHex(rgba);
  return `rgba(${Math.round(rgba[0])}, ${Math.round(rgba[1])}, ${Math.round(rgba[2])}, ${alpha})`;
}

export function withAlpha(color: string, opacity: number) {
  const rgb = parseColor(color);
  if (rgb === null) return color;
  const alpha = Number(clamp(opacity, 0, 1).toFixed(3));
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

function relativeLuminance(value: string) {
  const rgb = parseColor(value);
  if (rgb === null) return null;
  const [r, g, b] = rgb.slice(0, 3).map((channel) => {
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

export function avenTokens(theme: PluginTheme) {
  const dark = isDarkTheme(theme);
  const c = theme.colors;
  const accent = c.accent;
  const good = c.statusSuccess;
  const warn = c.statusWarning;
  const bad = c.statusDanger;

  return {
    dark,
    chrome: mix(c.surface0, c.foreground, 0.05),
    page: c.surface0,
    panel: c.surface1,
    raised: c.surface2,
    pop: c.surface2,
    ink: c.foreground,
    body: mix(c.foreground, c.foregroundMuted, 0.5),
    muted: c.foregroundMuted,
    faint: mix(c.foregroundMuted, c.surface0, 0.08),
    line: c.border,
    line2: mix(c.border, c.foreground, 0.16),
    accent,
    tint: mix(c.surface0, c.accent, 0.14),
    tintLine: mix(c.border, c.accent, 0.36),
    fill: c.accent,
    fillTop: mix(c.accent, "#ffffff", 0.16),
    fillH: mix(c.accent, "#000000", 0.12),
    onFill: c.accentForeground,
    shade: withAlpha(dark ? c.surface0 : c.foreground, dark ? 0.55 : 0.25),
    hoverBg: withAlpha(c.foreground, 0.055),
    linkColor: accent,
    overlay: withAlpha(c.surface0, 0.92),
    shadow: withAlpha(dark ? c.surface0 : c.foreground, dark ? 0.55 : 0.22),
    warn,
    bad,
    good,
    stActive: warn,
    stTodo: accent,
    prHigh: warn,
    prUrgent: bad,
    epic: accent,
    logoCheck: dark ? "#ffffff" : "#2a1547",
  };
}
