import type { AvenStartAgentInput } from "../../shared/contract";
import { validateIsolation } from "../../shared/launch";
import {
  AVEN_TASK_TIMELINE_KIND,
  AVEN_TASK_TIMELINE_VERSION,
} from "../../shared/timeline";

const MAX_TITLE_CHARS = 200;

export interface LaunchPaseoProject {
  readonly projectId: string;
  readonly projectRootPath: string;
  readonly projectDisplayName: string;
  readonly projectKind: string;
}

export interface LaunchWorkspaceCreateInput {
  readonly title: string;
  readonly firstAgentContext: {
    readonly prompt: string;
    readonly attachments: [];
  };
  readonly source:
    | { readonly kind: "worktree"; readonly cwd: string; readonly projectId: string }
    | { readonly kind: "directory"; readonly path: string; readonly projectId: string };
}

export interface LaunchAgentCreateInput {
  readonly config: {
    readonly provider: string;
    readonly modeId?: string;
    readonly thinkingOptionId?: string;
  };
  readonly prompt: string;
}

export interface LaunchTimelineItem {
  readonly type: "plugin";
  readonly id: string;
  readonly kind: string;
  readonly version: number;
  readonly data: {
    readonly ref: string;
    readonly title: string;
    readonly project: string;
    readonly status: string;
    readonly priority: string;
  };
}

export interface LaunchAgentHandle {
  readonly id: string;
  readonly timeline: {
    append(item: LaunchTimelineItem): Promise<{ seq: number; epoch: string }>;
  };
}

export interface LaunchWorkspaceHandle {
  readonly id: string;
  readonly name?: string | null;
  readonly agents: {
    create(options: LaunchAgentCreateInput): Promise<LaunchAgentHandle>;
  };
}

export interface LaunchPaseoClient {
  readonly projects: {
    list(): Promise<{ readonly projects: readonly LaunchPaseoProject[] }>;
  };
  readonly workspaces: {
    create(options: LaunchWorkspaceCreateInput): Promise<LaunchWorkspaceHandle>;
  };
}

export async function startAgentHandler(
  input: AvenStartAgentInput,
  paseo: LaunchPaseoClient,
) {
  const listed = await paseo.projects.list();
  const project = listed.projects.find((entry) => entry.projectId === input.projectId);
  if (project === undefined) {
    throw new Error(`No Paseo project with id "${input.projectId}" is available.`);
  }

  const supportsWorktree = project.projectKind === "git";
  const isolationError = validateIsolation(input.isolation, {
    name: project.projectDisplayName,
    supportsWorktree,
  });
  if (isolationError !== null) throw new Error(isolationError);

  const trimmedTitle = input.title.trim();
  const title = (trimmedTitle.length > 0 ? trimmedTitle : input.ref).slice(0, MAX_TITLE_CHARS);

  const workspace = await paseo.workspaces.create({
    title,
    firstAgentContext: { prompt: input.prompt, attachments: [] },
    source:
      input.isolation === "worktree"
        ? {
            kind: "worktree",
            cwd: project.projectRootPath,
            projectId: project.projectId,
          }
        : {
            kind: "directory",
            path: project.projectRootPath,
            projectId: project.projectId,
          },
  });

  let agent: LaunchAgentHandle;
  try {
    agent = await workspace.agents.create({
      config: {
        provider: `${input.provider}/${input.model}`,
        ...(input.modeId !== null && { modeId: input.modeId }),
        ...(input.thinkingOptionId !== null && {
          thinkingOptionId: input.thinkingOptionId,
        }),
      },
      prompt: input.prompt,
    });
  } catch (cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    const workspaceName = workspace.name ?? title;
    throw new Error(
      `Workspace “${workspaceName}” was created in ${project.projectDisplayName}, but the agent could not be started: ${detail}`,
    );
  }

  await agent.timeline
    .append({
      type: "plugin",
      id: `${AVEN_TASK_TIMELINE_KIND}:${input.ref}`,
      kind: AVEN_TASK_TIMELINE_KIND,
      version: AVEN_TASK_TIMELINE_VERSION,
      data: {
        ref: input.ref,
        title: input.title,
        project: input.project,
        status: input.status,
        priority: input.priority,
      },
    })
    .catch((cause: unknown) => {
      console.warn("[paseo-aven] could not append the timeline row", cause);
    });

  return {
    workspaceId: workspace.id,
    workspaceName: workspace.name ?? project.projectDisplayName,
    projectName: project.projectDisplayName,
    agentId: agent.id,
  };
}
