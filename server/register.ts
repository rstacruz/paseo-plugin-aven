import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  avenAttachment,
  avenEdit,
  avenIssue,
  avenLabels,
  avenSendOptions,
  avenSnapshot,
  avenStartAgent,
  avenWatch,
  avenWorkspaces,
} from "../shared/contract";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "../shared/settings";
import { AvenAttachmentService } from "./aven/attachments";
import { fetchIssueDetail } from "./aven/detail";
import { editIssue } from "./aven/edit";
import { createLabel, listLabels } from "./aven/labels";
import { sendOptionsHandler } from "./aven/projects";
import { startAgentHandler } from "./aven/launch";
import { AvenSnapshotService } from "./aven/snapshot";
import { AvenSnapshotWatcher } from "./aven/watch";
import { listAvenWorkspaces } from "./aven/workspaces";

export function contributeServer(server: PluginServerContext) {
  server.registerSettings(avenDisplaySettings);
  server.registerSettings(avenPromptsSettings);
  server.registerSettings(avenLaunchSettings);

  const snapshots = new AvenSnapshotService();
  const attachments = new AvenAttachmentService();
  server.handle(avenSnapshot, (input) => snapshots.snapshot(input));
  server.handle(avenWorkspaces, async () => {
    const result = await listAvenWorkspaces();
    if (!result.ok) throw result.error;
    return { workspaces: result.workspaces };
  });
  server.handle(avenWatch, (input, context) => {
    const watcher = new AvenSnapshotWatcher(
      () => snapshots.snapshot(input),
      (snapshot) => context.push(snapshot),
    );
    watcher.start();
    return () => watcher.stop();
  });
  server.handle(avenAttachment, async (input) => {
    const result = await attachments.fetch(input.attachmentId, {
      workspace: input.workspace,
      allowNonImage: input.allowNonImage,
    });
    if (!result.ok) throw result.error;
    return result.attachment;
  });
  server.handle(avenIssue, async (input) => {
    const result = await fetchIssueDetail(input.ref, { workspace: input.workspace });
    if (!result.ok) throw result.error;
    return result.issue;
  });
  server.handle(avenEdit, async (input) => {
    const result = await editIssue(input.ref, input.patch, {
      workspace: input.workspace,
      expectedUpdatedAt: input.expectedUpdatedAt,
    });
    if (!result.ok) throw result.error;
    return {
      issue: result.issue,
      applied: result.applied,
      ...(result.conflict !== undefined && { conflict: result.conflict }),
    };
  });
  server.handle(avenLabels, async (input) => {
    if (input.action === "list") {
      const result = await listLabels({
        workspace: input.workspace,
        search: input.search,
        limit: input.limit,
      });
      if (!result.ok) throw result.error;
      return { labels: result.labels };
    }
    const created = await createLabel(input.name, { workspace: input.workspace });
    if (!created.ok) throw created.error;
    const listed = await listLabels({ workspace: input.workspace });
    return {
      labels: listed.ok ? listed.labels : [],
      created: created.name,
    };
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
