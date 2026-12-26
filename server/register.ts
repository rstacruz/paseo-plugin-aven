import type { PluginServerContext } from "@getpaseo/plugin/server";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "../shared/settings";

export function contributeServer(server: PluginServerContext) {
  server.registerSettings(avenDisplaySettings);
  server.registerSettings(avenPromptsSettings);
  server.registerSettings(avenLaunchSettings);
  return () => {};
}
