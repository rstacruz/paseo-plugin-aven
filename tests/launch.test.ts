import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  avenSendOptions,
  avenSendOptionsSchema,
  avenStartAgent,
  avenStartAgentInputSchema,
  avenStartAgentSchema,
} from "../shared/contract";
import {
  defaultIsolationFor,
  defaultTaskPrompt,
  matchProjects,
  normalizeProjectPath,
  renderTaskPrompt,
  resolveIsolation,
  resolveLaunchDefaults,
  supportsWorktreeProject,
  validateIsolation,
} from "../shared/launch";
import {
  DEFAULT_AVEN_LAUNCH_SETTINGS,
  DEFAULT_TASK_PROMPT,
  launchSettingsSchema,
} from "../shared/settings";
import {
  AVEN_TASK_TIMELINE_KIND,
  AVEN_TASK_TIMELINE_VERSION,
  AvenTaskTimelineItemSchema,
} from "../shared/timeline";
import {
  computeSendOptions,
  parseProjectPathLines,
  sendOptionsHandler,
} from "../server/aven/projects";
import {
  startAgentHandler,
  type LaunchAgentCreateInput,
  type LaunchPaseoProject,
  type LaunchTimelineItem,
  type LaunchWorkspaceCreateInput,
} from "../server/aven/launch";
import { readProviders, resolveConfiguration, type ProviderEntry } from "../client/launch/providers";
import { contributeServer } from "../server/register";

const fakeBin = fileURLToPath(new URL("./fixtures/fake-aven.mjs", import.meta.url));
const showFixture = fileURLToPath(new URL("./fixtures/show.json", import.meta.url));

function avenEnv(projectPaths: { project: string; path: string }[], projects: { key: string; name: string }[]) {
  return {
    ...process.env,
    AVEN_BIN: fakeBin,
    FAKE_AVEN_SHOW_MODE: "success",
    FAKE_AVEN_SHOW_FIXTURE: showFixture,
    FAKE_AVEN_PROJECT_PATHS: JSON.stringify(projectPaths),
    FAKE_AVEN_PROJECTS: JSON.stringify(projects),
  };
}

describe("prompt template rendering", () => {
  it("replaces ref, title and project and leaves unknown placeholders literal", () => {
    const rendered = renderTaskPrompt(
      "Work on {ref} {title} in {project}; keep {unknown} and {ref}.",
      { ref: "HOM-A3F9", title: "Plan {layout}", project: "Home" },
    );
    assert.equal(
      rendered,
      "Work on HOM-A3F9 Plan {layout} in Home; keep {unknown} and HOM-A3F9.",
    );
  });

  it("reuses the default task prompt", () => {
    const values = { ref: "HOM-A3F9", title: "Plan layout", project: "Home" };
    assert.equal(
      defaultTaskPrompt(values),
      renderTaskPrompt(DEFAULT_TASK_PROMPT, values),
    );
    assert.match(defaultTaskPrompt(values), /Work on HOM-A3F9 Plan layout\./);
    assert.equal(defaultTaskPrompt(values).includes("{ref}"), false);
    assert.equal(defaultTaskPrompt(values).includes("aven show HOM-A3F9 --full"), true);
  });
});

describe("project path normalization and matching", () => {
  const home = "/home/rsc";

  it("expands ~ and normalizes duplicate and relative segments", () => {
    assert.equal(normalizeProjectPath(" ~/Dev/rlab/ ", home), "/home/rsc/Dev/rlab");
    assert.equal(normalizeProjectPath("~", home), "/home/rsc");
    assert.equal(normalizeProjectPath("~/", home), "/home/rsc");
    assert.equal(normalizeProjectPath("/home/rsc/Dev/../Dev/rlab/", home), "/home/rsc/Dev/rlab");
    assert.equal(normalizeProjectPath("relative//path/", home), "relative/path");
    assert.equal(normalizeProjectPath("  "), "");
  });

  it("intersects multiple Aven paths with Paseo project roots in project order", () => {
    const projects = [
      { id: "rlab", rootPath: "/home/rsc/Dev/rlab" },
      { id: "nix", rootPath: "~/nixfiles" },
      { id: "work", rootPath: "/home/rsc/Dev/work" },
      { id: "cc", rootPath: "/home/rsc/command-centre/" },
    ];
    const matched = matchProjects(
      ["~/Dev/rlab", "/home/rsc/command-centre", "/home/rsc/nixfiles/"],
      projects,
      home,
    );
    assert.deepEqual(
      matched.map((project) => project.id),
      ["rlab", "nix", "cc"],
    );
    assert.deepEqual(matchProjects(["~/missing"], projects, home), []);
    assert.deepEqual(matchProjects([], projects, home), []);
  });

  it("parses aven project path list lines and keeps ~ paths raw", () => {
    assert.deepEqual(
      parseProjectPathLines('rlab path="~/Dev/rlab"\nother path="/tmp/x"\n\nnoise\n'),
      [
        { project: "rlab", path: "~/Dev/rlab" },
        { project: "other", path: "/tmp/x" },
      ],
    );
  });
});

describe("isolation defaults and validation", () => {
  it("defaults git projects to worktree and non-git projects to current checkout", () => {
    assert.equal(defaultIsolationFor(true), "worktree");
    assert.equal(defaultIsolationFor(false), "current_checkout");
    assert.equal(resolveIsolation(null, true), "worktree");
    assert.equal(resolveIsolation("current_checkout", true), "current_checkout");
    assert.equal(resolveIsolation("worktree", false), "current_checkout");
    assert.equal(supportsWorktreeProject({ kind: "git" }), true);
    assert.equal(supportsWorktreeProject({ kind: "non_git" }), false);
    assert.equal(supportsWorktreeProject({ supportsWorktree: false, kind: "git" }), false);
  });

  it("validates worktree isolation against project capabilities", () => {
    assert.equal(
      validateIsolation("worktree", { name: "rlab", supportsWorktree: true }),
      null,
    );
    assert.equal(
      validateIsolation("current_checkout", { name: "Home", supportsWorktree: false }),
      null,
    );
    const error = validateIsolation("worktree", { name: "Home", supportsWorktree: false });
    assert.match(error ?? "", /Home is not a git checkout/);
  });

  it("resolves launch defaults with isolation settled for the project", () => {
    const defaults = resolveLaunchDefaults(
      { provider: "claude", model: "sonnet", modeId: "auto", thinkingOptionId: "high", isolation: "worktree" },
      { supportsWorktree: false },
    );
    assert.deepEqual(defaults, {
      provider: "claude",
      model: "sonnet",
      modeId: "auto",
      thinkingOptionId: "high",
      isolation: "current_checkout",
      defaultProjectId: null,
    });
    assert.equal(
      resolveLaunchDefaults(DEFAULT_AVEN_LAUNCH_SETTINGS, { supportsWorktree: true }).isolation,
      "worktree",
    );
  });
});

describe("provider snapshot resolution", () => {
  const entries: ProviderEntry[] = [
    {
      provider: "claude",
      status: "ready",
      enabled: true,
      label: "Claude",
      description: "Claude Code",
      defaultModeId: "auto",
      modes: [
        { id: "auto", label: "Auto" },
        { id: "plan", label: "Plan" },
      ],
      models: [
        {
          provider: "claude",
          id: "sonnet",
          label: "Sonnet 4.5",
          isDefault: true,
          defaultThinkingOptionId: "high",
          thinkingOptions: [
            { id: "low", label: "Low" },
            { id: "high", label: "High" },
          ],
        },
      ],
    },
    { provider: "disabled", status: "ready", enabled: false },
    { provider: "empty", status: "ready", enabled: true, models: [] },
  ];

  it("reads launchable providers and drops disabled or empty ones", () => {
    const providers = readProviders(entries);
    assert.deepEqual(
      providers.map((provider) => provider.id),
      ["claude"],
    );
    assert.deepEqual(
      providers[0]?.models[0]?.thinkingOptions.map((option) => option.id),
      ["low", "high"],
    );
  });

  it("falls back to host defaults when saved choices are stale", () => {
    const providers = readProviders(entries);
    assert.deepEqual(
      resolveConfiguration(providers, {
        provider: "removed",
        model: "removed",
        modeId: "removed",
        thinkingOptionId: "removed",
      }),
      { provider: "claude", model: "sonnet", modeId: "auto", thinkingOptionId: "high" },
    );
    assert.deepEqual(
      resolveConfiguration(providers, {
        provider: "claude",
        model: "sonnet",
        modeId: "plan",
        thinkingOptionId: "low",
      }),
      { provider: "claude", model: "sonnet", modeId: "plan", thinkingOptionId: "low" },
    );
    assert.equal(resolveConfiguration([], { provider: null, model: null, modeId: null, thinkingOptionId: null }), null);
  });
});

describe("aven.sendOptions matching", () => {
  const paseoProjects = [
    { projectId: "p-home", projectRootPath: "/home/rsc", projectDisplayName: "Home", projectKind: "non_git" },
    { projectId: "p-rlab", projectRootPath: "/home/rsc/Dev/rlab", projectDisplayName: "rlab", projectKind: "git" },
    { projectId: "p-cc", projectRootPath: "/home/rsc/command-centre", projectDisplayName: "Command Centre", projectKind: "git" },
    { projectId: "p-work", projectRootPath: "/home/rsc/Dev/work", projectDisplayName: "Work", projectKind: "git" },
  ];
  const paseo = {
    projects: {
      list: async () => ({ projects: paseoProjects }),
    },
  };

  it("matches several Aven paths against Paseo projects and preselects the first", async () => {
    const env = avenEnv(
      [
        { project: "home", path: "~/Dev/rlab" },
        { project: "home", path: "~/command-centre" },
      ],
      [{ key: "home", name: "Home" }],
    );
    const result = await sendOptionsHandler({ ref: "HOM-A3F9" }, paseo, {
      env,
      homeDir: "/home/rsc",
    });
    assert.equal(result.avenProject.key, "home");
    assert.equal(result.avenProject.name, "Home");
    assert.deepEqual(result.avenProject.paths, ["~/Dev/rlab", "~/command-centre"]);
    assert.equal(result.matchCount, 2);
    assert.deepEqual(
      result.matchedProjects.map((project) => project.id),
      ["p-rlab", "p-cc"],
    );
    assert.equal(result.matchedProjects[0]?.supportsWorktree, true);
    assert.equal(result.defaults.isolation, "worktree");
    assert.equal(avenSendOptionsSchema.parse(result).matchCount, 2);
  });

  it("returns all Paseo projects with no match and falls back by project kind", async () => {
    const env = avenEnv(
      [{ project: "home", path: "~/Dev/private" }],
      [{ key: "home", name: "Home" }],
    );
    const result = await computeSendOptions(paseo, "HOM-A3F9", {
      env,
      homeDir: "/home/rsc",
    });
    assert.equal(result.matchCount, 0);
    assert.deepEqual(
      result.matchedProjects.map((project) => project.id),
      ["p-home", "p-rlab", "p-cc", "p-work"],
    );
    assert.equal(result.defaults.isolation, "current_checkout");
    assert.equal(avenSendOptionsSchema.parse(result).matchedProjects.length, 4);
  });

  it("matches a non-git project and reports worktree support", async () => {
    const env = avenEnv(
      [{ project: "home", path: "~" }],
      [{ key: "home", name: "Home" }],
    );
    const result = await computeSendOptions(paseo, "HOM-A3F9", {
      env,
      homeDir: "/home/rsc",
    });
    assert.equal(result.matchCount, 1);
    assert.deepEqual(result.matchedProjects, [
      { id: "p-home", name: "Home", rootPath: "/home/rsc", supportsWorktree: false },
    ]);
    assert.equal(result.defaults.isolation, "current_checkout");
  });

  it("falls back to the project key when aven project list fails", async () => {
    const env = {
      ...avenEnv([{ project: "home", path: "/home/rsc" }], []),
      FAKE_AVEN_PROJECT_LIST_MODE: "fail",
    };
    const result = await computeSendOptions(paseo, "HOM-A3F9", { env, homeDir: "/home/rsc" });
    assert.equal(result.avenProject.name, "home");
  });

  it("surfaces aven path-list failures as typed errors", async () => {
    const env = {
      ...avenEnv([], []),
      FAKE_AVEN_PROJECT_PATHS_MODE: "fail",
    };
    await assert.rejects(
      computeSendOptions(paseo, "HOM-A3F9", { env, homeDir: "/home/rsc" }),
      /project path list failed/,
    );
  });
});

describe("aven.startAgent", () => {
  const gitProject: LaunchPaseoProject = {
    projectId: "p-rlab",
    projectRootPath: "/home/rsc/Dev/rlab",
    projectDisplayName: "rlab",
    projectKind: "git",
  };
  const nonGitProject: LaunchPaseoProject = {
    projectId: "p-home",
    projectRootPath: "/home/rsc",
    projectDisplayName: "Home",
    projectKind: "non_git",
  };

  const baseInput = avenStartAgentInputSchema.parse({
    ref: "HOM-A3F9",
    title: "Plan layout",
    projectId: "p-rlab",
    prompt: "Work on HOM-A3F9 Plan layout.",
    isolation: "worktree",
    provider: "claude",
    model: "sonnet",
    modeId: "auto",
    thinkingOptionId: "high",
    project: "Home",
    status: "todo",
    priority: "high",
  });

  function createFakePaseo(projects: readonly LaunchPaseoProject[], options: {
    agentFails?: Error;
    timelineFails?: Error;
  } = {}) {
    const calls: string[] = [];
    let createdWorkspace: LaunchWorkspaceCreateInput | null = null;
    let createdAgent: LaunchAgentCreateInput | null = null;
    let appendedTimeline: LaunchTimelineItem | null = null;
    const paseo = {
      projects: {
        list: async () => ({ projects }),
      },
      workspaces: {
        create: async (input: LaunchWorkspaceCreateInput) => {
          calls.push("workspace");
          createdWorkspace = input;
          return {
            id: "ws-123",
            name: "Plan layout",
            agents: {
              create: async (agentInput: LaunchAgentCreateInput) => {
                calls.push("agent");
                createdAgent = agentInput;
                if (options.agentFails !== undefined) throw options.agentFails;
                return {
                  id: "agent-456",
                  timeline: {
                    append: async (item: LaunchTimelineItem) => {
                      calls.push("timeline");
                      appendedTimeline = item;
                      if (options.timelineFails !== undefined) throw options.timelineFails;
                      return { seq: 1, epoch: "epoch-1" };
                    },
                  },
                };
              },
            },
          };
        },
      },
    };
    return {
      paseo,
      calls,
      workspace: () => createdWorkspace,
      agent: () => createdAgent,
      timeline: () => appendedTimeline,
    };
  }

  it("creates workspace, then agent, then timeline row", async () => {
    const fake = createFakePaseo([gitProject]);
    const result = await startAgentHandler(baseInput, fake.paseo);
    assert.deepEqual(fake.calls, ["workspace", "agent", "timeline"]);
    assert.deepEqual(fake.workspace(), {
      title: "Plan layout",
      firstAgentContext: { prompt: "Work on HOM-A3F9 Plan layout.", attachments: [] },
      source: {
        kind: "worktree",
        cwd: "/home/rsc/Dev/rlab",
        projectId: "p-rlab",
      },
    });
    assert.deepEqual(fake.agent(), {
      config: {
        provider: "claude/sonnet",
        modeId: "auto",
        thinkingOptionId: "high",
      },
      prompt: "Work on HOM-A3F9 Plan layout.",
    });
    assert.deepEqual(fake.timeline(), {
      type: "plugin",
      id: `${AVEN_TASK_TIMELINE_KIND}:HOM-A3F9`,
      kind: AVEN_TASK_TIMELINE_KIND,
      version: AVEN_TASK_TIMELINE_VERSION,
      data: {
        ref: "HOM-A3F9",
        title: "Plan layout",
        project: "Home",
        status: "todo",
        priority: "high",
      },
    });
    assert.deepEqual(
      AvenTaskTimelineItemSchema.parse(fake.timeline()?.data),
      {
        ref: "HOM-A3F9",
        title: "Plan layout",
        project: "Home",
        status: "todo",
        priority: "high",
      },
    );
    assert.deepEqual(result, {
      workspaceId: "ws-123",
      workspaceName: "Plan layout",
      projectName: "rlab",
      agentId: "agent-456",
    });
    assert.deepEqual(avenStartAgentSchema.parse(result), result);
  });

  it("uses the current checkout source and omits null modes", async () => {
    const fake = createFakePaseo([gitProject]);
    const input = avenStartAgentInputSchema.parse({
      ...baseInput,
      isolation: "current_checkout",
      modeId: null,
      thinkingOptionId: null,
    });
    await startAgentHandler(input, fake.paseo);
    assert.deepEqual(fake.workspace()?.source, {
      kind: "directory",
      path: "/home/rsc/Dev/rlab",
      projectId: "p-rlab",
    });
    assert.deepEqual(fake.agent(), {
      config: { provider: "claude/sonnet" },
      prompt: "Work on HOM-A3F9 Plan layout.",
    });
  });

  it("rejects worktree isolation for a non-git project before creating anything", async () => {
    const fake = createFakePaseo([nonGitProject]);
    const input = { ...baseInput, projectId: "p-home" };
    await assert.rejects(
      startAgentHandler(input, fake.paseo),
      /Home is not a git checkout/,
    );
    assert.deepEqual(fake.calls, []);
  });

  it("names the workspace and project when agent creation fails after workspace creation", async () => {
    const fake = createFakePaseo([gitProject], { agentFails: new Error("provider refused") });
    await assert.rejects(
      startAgentHandler(baseInput, fake.paseo),
      (error: Error) =>
        /Workspace “Plan layout”/.test(error.message) &&
        /rlab/.test(error.message) &&
        /provider refused/.test(error.message),
    );
    assert.deepEqual(fake.calls, ["workspace", "agent"]);
  });

  it("keeps the launch result when the timeline row fails to append", async () => {
    const fake = createFakePaseo([gitProject], { timelineFails: new Error("timeline down") });
    const originalWarn = console.warn;
    const warnings: string[] = [];
    console.warn = () => {
      warnings.push("warned");
    };
    try {
      const result = await startAgentHandler(baseInput, fake.paseo);
      assert.equal(result.agentId, "agent-456");
      assert.deepEqual(fake.calls, ["workspace", "agent", "timeline"]);
      assert.equal(warnings.length, 1);
    } finally {
      console.warn = originalWarn;
    }
  });

  it("reports a missing Paseo project", async () => {
    const fake = createFakePaseo([gitProject]);
    await assert.rejects(
      startAgentHandler({ ...baseInput, projectId: "missing" }, fake.paseo),
      /No Paseo project with id "missing" is available/,
    );
    assert.deepEqual(fake.calls, []);
  });

  it("validates the RPC contracts and registers both handlers", () => {
    assert.equal(avenSendOptions.name, "aven.send-options");
    assert.equal(avenStartAgent.name, "aven.start-agent");
    assert.equal(avenStartAgentInputSchema.parse({ ...baseInput, title: " Plan layout " }).title, "Plan layout");
    assert.throws(() => avenStartAgentInputSchema.parse({ ...baseInput, prompt: "   " }));
    assert.throws(() => launchSettingsSchema.parse({ isolation: "docker" }));

    const handlers = new Map<string, (input: never, context: never) => void>();
    const fakeServer = {
      registerSettings: () => ({
        read: async () => ({ status: "invalid" as const, revision: "test", error: "unused" }),
        subscribe: () => () => undefined,
      }),
      handle: (contract: { name: string }, handler: (input: never, context: never) => void) => {
        handlers.set(contract.name, handler);
      },
    };
    const cleanup = contributeServer(fakeServer as never);
    try {
      assert.equal(handlers.has("aven.send-options"), true);
      assert.equal(handlers.has("aven.start-agent"), true);
    } finally {
      cleanup();
    }
  });
});
