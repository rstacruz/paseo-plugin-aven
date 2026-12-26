import type { PluginClientContext } from "@getpaseo/plugin/client";
import { COMMAND_IDS, SCREEN_IDS, SETTINGS_SCREEN_ID, SIDEBAR_ITEM_ID } from "../shared/routes";
import {
  AVEN_TASK_TIMELINE_KIND,
  AVEN_TASK_TIMELINE_VERSION,
  AvenTaskTimelineItemSchema,
} from "../shared/timeline";
import { AvenScreen } from "./screen/aven-screen";
import { AvenSettingsScreen } from "./settings/settings-screen";
import { AvenSidebarItem } from "./sidebar-item";
import { AvenTaskTimelineCard } from "./timeline/aven-task-card";

export const COMMAND_KEYWORDS = ["aven", "tasks", "issues", "tickets", "board"] as const;

export function contributeClient(client: PluginClientContext) {
  const cleanups = [
    client.addScreen({
      id: SCREEN_IDS.aven,
      title: "Aven",
      Component: AvenScreen,
    }),
    client.addScreen({
      id: SCREEN_IDS.settings,
      title: "Aven settings",
      Component: AvenSettingsScreen,
    }),
    client.addSettingsScreen({
      id: SETTINGS_SCREEN_ID,
      title: "Aven",
      icon: "ListTodo",
      Component: AvenSettingsScreen,
    }),
    client.addSidebarHeaderItem({
      id: SIDEBAR_ITEM_ID,
      title: "Aven",
      Component: AvenSidebarItem,
    }),
    client.addCommandCenterItem({
      id: COMMAND_IDS.openTasks,
      title: "Aven: Open tasks",
      icon: "ListTodo",
      keywords: COMMAND_KEYWORDS,
      context: "global",
      onSelect({ openScreen }) {
        openScreen({ screenId: SCREEN_IDS.aven });
      },
    }),
    client.addTimelineRenderer({
      kind: AVEN_TASK_TIMELINE_KIND,
      version: AVEN_TASK_TIMELINE_VERSION,
      schema: AvenTaskTimelineItemSchema,
      Component: AvenTaskTimelineCard,
    }),
  ];

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
