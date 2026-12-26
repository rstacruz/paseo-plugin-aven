import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  avenAttachment,
  avenIssue,
  avenSendOptions,
  avenSnapshot,
  avenStartAgent,
} from "../shared/contract";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "../shared/settings";
import { AvenAttachmentService } from "./aven/attachments";
import { fetchIssueDetail } from "./aven/detail";
import { sendOptionsHandler } from "./aven/projects";
import { startAgentHandler } from "./aven/launch";
import { AvenSnapshotService } from "./aven/snapshot";

export function contributeServer(server: PluginServerContext) {
  server.registerSettings(avenDisplaySettings);
  server.registerSettings(avenPromptsSettings);
  server.registerSettings(avenLaunchSettings);

  const snapshots = new AvenSnapshotService();
  const attachments = new AvenAttachmentService();
  server.handle(avenSnapshot, (input) => snapshots.snapshot(input));
  server.handle(avenAttachment, async (input) => {
    const result = await attachments.fetch(input.attachmentId);
    if (!result.ok) throw result.error;
    return result.attachment;
  });
  server.handle(avenIssue, async (input) => {
    const result = await fetchIssueDetail(input.ref, { workspace: input.workspace });
    if (!result.ok) throw result.error;
    return result.issue;
  });
  server.handle(avenSendOptions, (input, context) =>
    sendOptionsHandler(input, context.paseo),
  );
  server.handle(avenStartAgent, (input, context) =>
    startAgentHandler(input, context.paseo),
  );

  return () => {
    snapshots.clear();
    attachments.clear();
  };
}
