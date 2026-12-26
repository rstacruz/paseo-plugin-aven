import type { PluginServerContext } from "@getpaseo/plugin/server";
import { avenIssue, avenSnapshot } from "../shared/contract";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "../shared/settings";
import { fetchIssueDetail } from "./aven/detail";
import { AvenSnapshotService } from "./aven/snapshot";

export function contributeServer(server: PluginServerContext) {
  server.registerSettings(avenDisplaySettings);
  server.registerSettings(avenPromptsSettings);
  server.registerSettings(avenLaunchSettings);

  const snapshots = new AvenSnapshotService();
  server.handle(avenSnapshot, (input) => snapshots.snapshot(input));
  server.handle(avenIssue, async (input) => {
    const result = await fetchIssueDetail(input.ref, { workspace: input.workspace });
    if (!result.ok) throw result.error;
    return result.issue;
  });

  return () => {
    snapshots.clear();
  };
}
