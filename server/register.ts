import type { PluginServerContext } from "@getpaseo/plugin/server";
import { avenSnapshot } from "../shared/contract";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "../shared/settings";
import { AvenSnapshotService } from "./aven/snapshot";

export function contributeServer(server: PluginServerContext) {
  server.registerSettings(avenDisplaySettings);
  server.registerSettings(avenPromptsSettings);
  server.registerSettings(avenLaunchSettings);

  const snapshots = new AvenSnapshotService();
  server.handle(avenSnapshot, (input) => snapshots.snapshot(input));

  return () => {
    snapshots.clear();
  };
}
