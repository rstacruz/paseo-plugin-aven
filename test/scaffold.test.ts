import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  avenDisplaySettingsRead,
  avenDisplaySettingsReset,
  avenDisplaySettingsWrite,
  avenLaunchSettingsRpc,
  avenPromptsSettingsRpc,
} from "../shared/contract";
import { COMMAND_IDS, SCREEN_IDS, SETTINGS_SCREEN_ID, SIDEBAR_ITEM_ID } from "../shared/routes";
import {
  DEFAULT_AVEN_DISPLAY_SETTINGS,
  DEFAULT_AVEN_LAUNCH_SETTINGS,
  DEFAULT_AVEN_PROMPTS_SETTINGS,
  DEFAULT_GROUP,
  DEFAULT_SORT,
  DEFAULT_TASK_PROMPT,
  DEFAULT_VIEW,
  avenDisplaySettings,
  avenLaunchSettings,
  avenPromptsSettings,
  displaySettingsSchema,
  launchSettingsSchema,
  promptsSettingsSchema,
} from "../shared/settings";
import { DEFAULT_CLOSED_DAYS } from "../shared/types";
import {
  AVEN_PROJECT_DARK,
  AVEN_PROJECT_LIGHT,
  avenTokens,
  isDarkTheme,
  projectColor,
  projectDotColor,
  projectSlot,
} from "../client/theme/tokens";

describe("plugin manifest", () => {
  const manifest = JSON.parse(readFileSync(new URL("../paseo-plugin.json", import.meta.url), "utf8")) as {
    id?: string;
    name?: string;
    requirements?: { paseo?: string };
  };

  it("identifies the plugin as Aven", () => {
    assert.equal(manifest.id, "paseo-aven");
    assert.equal(manifest.name, "Aven");
    assert.equal(manifest.requirements?.paseo, ">=0.22.4");
  });
});

describe("routes", () => {
  it("uses the plan's screen, settings and sidebar IDs", () => {
    assert.equal(SCREEN_IDS.aven, "aven");
    assert.equal(SETTINGS_SCREEN_ID, "aven-settings");
    assert.equal(SIDEBAR_ITEM_ID, "aven");
    assert.equal(COMMAND_IDS.openTasks, "aven-open");
  });
});

describe("settings", () => {
  it("defaults display preferences to the queue view", () => {
    assert.deepEqual(DEFAULT_AVEN_DISPLAY_SETTINGS, {
      workspace: null,
      closedDays: DEFAULT_CLOSED_DAYS,
      hiddenProjects: [],
      view: DEFAULT_VIEW,
      group: DEFAULT_GROUP,
      sort: DEFAULT_SORT,
      detailWidthFraction: null,
    });
    assert.equal(DEFAULT_VIEW, "queue");
    assert.equal(DEFAULT_GROUP, "queue");
    assert.equal(DEFAULT_SORT, "queue");
  });

  it("validates display preferences", () => {
    const parsed = displaySettingsSchema.parse({
      workspace: " work ",
      hiddenProjects: ["home"],
      view: "ready",
      group: "epic",
      sort: "priority",
      detailWidthFraction: 0.32,
    });
    assert.equal(parsed.workspace, "work");
    assert.equal(parsed.detailWidthFraction, 0.32);
    assert.throws(() => displaySettingsSchema.parse({ detailWidthFraction: 2 }));
    assert.throws(() => displaySettingsSchema.parse({ workspace: "   " }));
  });

  it("defaults the task prompt with placeholders", () => {
    assert.equal(DEFAULT_AVEN_PROMPTS_SETTINGS.taskPrompt, DEFAULT_TASK_PROMPT);
    assert.match(DEFAULT_TASK_PROMPT, /\{ref\}/);
    assert.match(DEFAULT_TASK_PROMPT, /\{title\}/);
    assert.equal(promptsSettingsSchema.parse({}).taskPrompt, DEFAULT_TASK_PROMPT);
  });

  it("defaults launch preferences to unset", () => {
    assert.deepEqual(DEFAULT_AVEN_LAUNCH_SETTINGS, {
      provider: null,
      model: null,
      modeId: null,
      thinkingOptionId: null,
      isolation: null,
      defaultProjectId: null,
    });
    assert.equal(launchSettingsSchema.parse({ isolation: "worktree" }).isolation, "worktree");
    assert.throws(() => launchSettingsSchema.parse({ isolation: "docker" }));
  });

  it("registers host-scoped settings documents", () => {
    assert.equal(avenDisplaySettings.id, "display");
    assert.equal(avenDisplaySettings.scope, "host");
    assert.equal(avenPromptsSettings.id, "prompts");
    assert.equal(avenPromptsSettings.scope, "host");
    assert.equal(avenLaunchSettings.id, "launch");
    assert.equal(avenLaunchSettings.scope, "host");
  });

  it("exports settings RPC contracts", () => {
    assert.equal(avenDisplaySettingsRead.name, "settings.display.read");
    assert.equal(avenDisplaySettingsWrite.name, "settings.display.write");
    assert.equal(avenDisplaySettingsReset.name, "settings.display.reset");
    assert.equal(avenPromptsSettingsRpc.read.name, "settings.prompts.read");
    assert.equal(avenLaunchSettingsRpc.reset.name, "settings.launch.reset");
  });
});

const DARK_THEME = {
  colors: {
    surface0: "#181716",
    surface1: "#1f1e1b",
    surface2: "#282623",
    border: "#2c2a27",
    foreground: "#eeece6",
    foregroundMuted: "#aca69e",
    accent: "#b68af5",
    accentForeground: "#1a1816",
    statusSuccess: "#5ea732",
    statusWarning: "#d9851f",
    statusDanger: "#e8595c",
  },
};

const LIGHT_THEME = {
  colors: {
    surface0: "#fdfcfa",
    surface1: "#f6f4ef",
    surface2: "#ebe7df",
    border: "#e7e2d9",
    foreground: "#1a1816",
    foregroundMuted: "#68625c",
    accent: "#6b3fc4",
    accentForeground: "#ffffff",
    statusSuccess: "#3f8a1c",
    statusWarning: "#b5650f",
    statusDanger: "#c93034",
  },
};

describe("Aven theme tokens", () => {
  it("maps Paseo host theme roles to Aven roles", () => {
    const dark = avenTokens(DARK_THEME);
    assert.equal(dark.page, DARK_THEME.colors.surface0);
    assert.equal(dark.panel, DARK_THEME.colors.surface1);
    assert.equal(dark.raised, DARK_THEME.colors.surface2);
    assert.equal(dark.pop, DARK_THEME.colors.surface2);
    assert.equal(dark.ink, DARK_THEME.colors.foreground);
    assert.equal(dark.muted, DARK_THEME.colors.foregroundMuted);
    assert.equal(dark.line, DARK_THEME.colors.border);
    assert.equal(dark.accent, DARK_THEME.colors.accent);
    assert.equal(dark.fill, DARK_THEME.colors.accent);
    assert.equal(dark.onFill, DARK_THEME.colors.accentForeground);
  });

  it("maps status and priority roles to host status colours", () => {
    const dark = avenTokens(DARK_THEME);
    assert.equal(dark.good, DARK_THEME.colors.statusSuccess);
    assert.equal(dark.warn, DARK_THEME.colors.statusWarning);
    assert.equal(dark.bad, DARK_THEME.colors.statusDanger);
    assert.equal(dark.stActive, dark.warn);
    assert.equal(dark.prHigh, dark.warn);
    assert.equal(dark.prUrgent, dark.bad);
    assert.equal(dark.stTodo, dark.accent);
    assert.equal(dark.epic, dark.accent);
  });

  it("derives mixed, alpha and fixed brand roles for dark and light themes", () => {
    const dark = avenTokens(DARK_THEME);
    const light = avenTokens(LIGHT_THEME);
    assert.equal(dark.dark, true);
    assert.equal(light.dark, false);
    assert.equal(dark.body, "#cdc9c2");
    assert.equal(light.body, "#413d39");
    assert.equal(dark.faint, "#a09b93");
    assert.equal(light.faint, "#746e69");
    assert.equal(dark.line2, "#4b4946");
    assert.equal(light.line2, "#c6c2ba");
    assert.equal(dark.hoverBg, "rgba(238, 236, 230, 0.055)");
    assert.equal(light.hoverBg, "rgba(26, 24, 22, 0.055)");
    assert.equal(dark.linkColor, dark.accent);
    assert.equal(light.linkColor, light.accent);
    assert.equal(dark.logoCheck, "#ffffff");
    assert.equal(light.logoCheck, "#2a1547");
  });

  it("keeps translucent host border alpha in tiered line tokens", () => {
    const dark = avenTokens({
      colors: { ...DARK_THEME.colors, border: "rgba(238, 236, 230, 0.1)" },
    });
    const light = avenTokens({
      colors: { ...LIGHT_THEME.colors, border: "rgba(26, 24, 22, 0.08)" },
    });
    assert.equal(dark.line2, "rgba(238, 236, 230, 0.244)");
    assert.equal(light.line2, "rgba(26, 24, 22, 0.227)");
    assert.equal(light.tintLine, "rgba(55, 38, 85, 0.411)");
  });

  it("picks dark or light from the host surface", () => {
    assert.equal(isDarkTheme({ colors: { surface0: "#181716" } }), true);
    assert.equal(isDarkTheme({ colors: { surface0: "#fdfcfa" } }), false);
  });

  it("parses rgb() host colours", () => {
    const tokens = avenTokens({
      colors: {
        ...DARK_THEME.colors,
        surface0: "rgb(0, 0, 0)",
        accent: "rgb(255, 0, 0)",
      },
    });
    assert.equal(tokens.page, "rgb(0, 0, 0)");
    assert.equal(tokens.chrome, "#0c0c0c");
    assert.equal(tokens.tint, "#240000");
    assert.equal(tokens.fillTop, "#ff2929");
  });

  it("assigns stable project colours from Aven's fixed 14-colour palette", () => {
    assert.equal(AVEN_PROJECT_DARK.length, 14);
    assert.equal(AVEN_PROJECT_LIGHT.length, 14);
    assert.equal(projectSlot("work"), 4);
    assert.equal(projectSlot("home"), 0);
    assert.equal(projectSlot("health"), 5);
    assert.equal(projectColor("work"), AVEN_PROJECT_DARK[4]);
    assert.equal(projectColor("work", false), AVEN_PROJECT_LIGHT[4]);
    assert.equal(projectDotColor("work"), AVEN_PROJECT_DARK[4]);
  });
});
