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
  AVEN_DARK_TOKENS,
  AVEN_LIGHT_TOKENS,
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

describe("Aven theme tokens", () => {
  it("uses Aven Desktop's warm dark and light palettes", () => {
    assert.equal(AVEN_DARK_TOKENS.page, "#181716");
    assert.equal(AVEN_DARK_TOKENS.accent, "#b68af5");
    assert.equal(AVEN_LIGHT_TOKENS.page, "#fdfcfa");
    assert.equal(AVEN_LIGHT_TOKENS.accent, "#6b3fc4");
  });

  it("picks dark or light from the host surface", () => {
    assert.equal(isDarkTheme({ colors: { surface0: "#181716" } }), true);
    assert.equal(isDarkTheme({ colors: { surface0: "#fdfcfa" } }), false);
    assert.equal(avenTokens({ colors: { surface0: "#f6f4ef" } }).dark, false);
  });

  it("assigns stable project colours from Aven's 14-colour palette", () => {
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
