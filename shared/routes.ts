export const SCREEN_IDS = {
  aven: "aven",
  settings: "settings",
} as const;

export const SETTINGS_SCREEN_ID = "aven-settings";

export const SIDEBAR_ITEM_ID = "aven";

export const COMMAND_IDS = {
  openTasks: "aven-open",
} as const;

export type ScreenId = (typeof SCREEN_IDS)[keyof typeof SCREEN_IDS];
