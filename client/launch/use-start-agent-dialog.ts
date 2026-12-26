import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard } from "react-native";
import {
  avenSendOptions,
  avenStartAgent,
  type AvenLaunchProject,
  type AvenSendOptions,
  type AvenStartAgent,
} from "../../shared/contract";
import {
  mergeLaunchSettings,
  renderTaskPrompt,
  resolveIsolation,
  resolveLaunchProject,
  validateIsolation,
} from "../../shared/launch";
import {
  DEFAULT_TASK_PROMPT,
  avenLaunchSettings,
  avenPromptsSettings,
  type AvenIsolation,
} from "../../shared/settings";
import type { Task } from "../../shared/types";
import { avenErrorText } from "../list/format";
import {
  readProviders,
  resolveConfiguration,
  type LaunchConfiguration,
  type ProviderChoice,
  type ProviderEntry,
} from "./providers";

export type LaunchPicker = "model" | "thinking" | "mode";

const NO_PROJECTS: readonly AvenLaunchProject[] = [];

export interface StartAgentDialogArgs {
  readonly task: Task;
  readonly workspace?: string;
  onCancel(): void;
  onLaunched(result: AvenStartAgent): void;
}

export function useStartAgentDialog({
  task,
  workspace,
  onCancel,
  onLaunched,
}: StartAgentDialogArgs) {
  const paseo = usePaseo();
  const fetchOptions = useRpc(avenSendOptions);
  const launchAgent = useRpc(avenStartAgent);
  const toast = useToast();
  const launchSettings = useSettings(avenLaunchSettings);
  const promptSettings = useSettings(avenPromptsSettings);

  const promptTemplate =
    promptSettings.status === "ready" ? promptSettings.values.taskPrompt : DEFAULT_TASK_PROMPT;
  const initialPrompt = useMemo(
    () =>
      renderTaskPrompt(promptTemplate, {
        ref: task.ref,
        title: task.title,
        project: task.project || task.projectKey,
      }),
    [promptTemplate, task.project, task.projectKey, task.ref, task.title],
  );

  const [prompt, setPromptState] = useState(initialPrompt);
  const promptEditedRef = useRef(false);

  useEffect(() => {
    if (!promptEditedRef.current) setPromptState(initialPrompt);
  }, [initialPrompt]);

  const setPrompt = useCallback(
    (next: string) => {
      promptEditedRef.current = next !== initialPrompt;
      setPromptState(next);
    },
    [initialPrompt],
  );

  const [options, setOptions] = useState<AvenSendOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [entries, setEntries] = useState<readonly ProviderEntry[] | null>(null);
  const [configuration, setConfiguration] = useState<LaunchConfiguration | null>(null);
  const [isolationChoice, setIsolationChoice] = useState<AvenIsolation | null>(null);
  const [picker, setPicker] = useState<LaunchPicker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const launchSettingsRef = useRef(launchSettings);
  useEffect(() => {
    launchSettingsRef.current = launchSettings;
  });

  useEffect(() => {
    let cancelled = false;
    setOptions(null);
    setOptionsLoading(true);
    setSelectedProjectId(null);
    setError(null);
    const input = workspace === undefined ? { ref: task.ref } : { ref: task.ref, workspace };
    fetchOptions(input)
      .then((result) => {
        if (cancelled) return;
        setOptions(result);
      })
      .catch((cause: Error | string) => {
        if (!cancelled) setError(avenErrorText(cause));
      })
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchOptions, task.ref, workspace]);

  const projects = options?.matchedProjects ?? NO_PROJECTS;
  const matchCount = options?.matchCount ?? 0;
  const savedLaunch = launchSettings.status === "ready" ? launchSettings.values : null;
  const settingsSettled = launchSettings.status !== "loading";
  const serverDefaults = options?.defaults;
  const defaultProjectId = savedLaunch?.defaultProjectId ?? null;
  const project = useMemo(
    () =>
      resolveLaunchProject(projects, {
        matchCount,
        pickedId: selectedProjectId,
        defaultProjectId,
      }),
    [defaultProjectId, matchCount, projects, selectedProjectId],
  );
  const usingDefaultProject =
    matchCount === 0 &&
    selectedProjectId === null &&
    defaultProjectId !== null &&
    project?.id === defaultProjectId;
  const supportsWorktree = project?.supportsWorktree ?? false;

  const desiredConfiguration = useMemo(
    () => ({
      provider: savedLaunch?.provider ?? serverDefaults?.provider ?? null,
      model: savedLaunch?.model ?? serverDefaults?.model ?? null,
      modeId: savedLaunch?.modeId ?? serverDefaults?.modeId ?? null,
      thinkingOptionId: savedLaunch?.thinkingOptionId ?? serverDefaults?.thinkingOptionId ?? null,
    }),
    [
      savedLaunch?.modeId,
      savedLaunch?.model,
      savedLaunch?.provider,
      savedLaunch?.thinkingOptionId,
      serverDefaults?.modeId,
      serverDefaults?.model,
      serverDefaults?.provider,
      serverDefaults?.thinkingOptionId,
    ],
  );

  const isolation = resolveIsolation(
    isolationChoice ?? savedLaunch?.isolation ?? null,
    supportsWorktree,
  );

  const cwd = project?.rootPath ?? null;
  useEffect(() => {
    if (cwd === null) {
      setEntries(null);
      return;
    }
    let cancelled = false;
    setEntries(null);
    paseo.providers
      .snapshot({ cwd })
      .then((snapshot) => {
        if (!cancelled) setEntries(snapshot.entries);
      })
      .catch((cause: Error | string) => {
        if (!cancelled) setError(avenErrorText(cause));
      });
    const unsubscribe = paseo.providers.subscribe((update) => {
      if (cancelled) return;
      if (update.cwd !== undefined && update.cwd !== cwd) return;
      setEntries(update.entries);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [cwd, paseo]);

  const providers = useMemo(
    () => (entries === null ? null : readProviders(entries)),
    [entries],
  );

  useEffect(() => {
    if (providers === null || options === null || !settingsSettled) return;
    setConfiguration((current) => resolveConfiguration(providers, current ?? desiredConfiguration));
  }, [desiredConfiguration, options, providers, settingsSettled]);

  const provider: ProviderChoice | null = useMemo(
    () => providers?.find((entry) => entry.id === configuration?.provider) ?? null,
    [configuration?.provider, providers],
  );
  const model = useMemo(
    () => provider?.models.find((entry) => entry.id === configuration?.model) ?? null,
    [configuration?.model, provider],
  );
  const thinkingOptions = model?.thinkingOptions ?? [];
  const modes = provider?.modes ?? [];
  const selectedModelId =
    configuration === null ? null : `${configuration.provider}/${configuration.model}`;

  const closePicker = useCallback(() => setPicker(null), []);

  const togglePicker = useCallback((id: LaunchPicker) => {
    Keyboard.dismiss();
    setPicker((current) => (current === id ? null : id));
  }, []);

  const selectProject = useCallback((id: string) => {
    setSelectedProjectId(id);
  }, []);

  const selectIsolation = useCallback((id: string) => {
    setIsolationChoice(id === "worktree" ? "worktree" : "current_checkout");
  }, []);

  const selectModel = useCallback(
    (nextProvider: string, nextModel: string) => {
      setConfiguration((current) =>
        providers === null
          ? current
          : resolveConfiguration(providers, {
              provider: nextProvider,
              model: nextModel,
              modeId: current?.modeId ?? null,
              thinkingOptionId: null,
            }),
      );
      setPicker(null);
    },
    [providers],
  );

  const selectThinking = useCallback((id: string) => {
    setConfiguration((current) =>
      current === null ? current : { ...current, thinkingOptionId: id },
    );
    setPicker(null);
  }, []);

  const selectMode = useCallback((id: string) => {
    setConfiguration((current) => (current === null ? current : { ...current, modeId: id }));
    setPicker(null);
  }, []);

  const requestClose = useCallback(
    (next: boolean) => {
      if (next) return;
      if (picker !== null) {
        setPicker(null);
        return;
      }
      if (busy) return;
      if (prompt !== initialPrompt) {
        toast.show("Press Cancel to discard your message.", { variant: "info" });
        return;
      }
      onCancel();
    },
    [busy, initialPrompt, onCancel, picker, prompt, toast],
  );

  const send = useCallback(() => {
    if (busy || project === null || configuration === null) return;
    const text = prompt.trim();
    if (text.length === 0) {
      setError("Write a first message.");
      return;
    }
    const isolationError = validateIsolation(isolation, project);
    if (isolationError !== null) {
      setError(isolationError);
      return;
    }
    setBusy(true);
    setError(null);
    setPicker(null);
    launchAgent({
      ref: task.ref,
      title: task.title.trim().length > 0 ? task.title : task.ref,
      projectId: project.id,
      prompt: text,
      isolation,
      provider: configuration.provider,
      model: configuration.model,
      modeId: configuration.modeId,
      thinkingOptionId: configuration.thinkingOptionId,
      project: task.project,
      status: task.status,
      priority: task.priority,
    })
      .then(async (result) => {
        const settingsState = launchSettingsRef.current;
        if (settingsState.status === "ready") {
          const savedValue = mergeLaunchSettings(settingsState.values, {
            provider: configuration.provider,
            model: configuration.model,
            modeId: configuration.modeId,
            thinkingOptionId: configuration.thinkingOptionId,
            isolation,
          });
          const saved = await settingsState
            .save(savedValue, settingsState.revision)
            .catch(() => false);
          if (!saved) void settingsState.reload();
        }
        toast.show(`Started ${result.workspaceName}`, { variant: "success" });
        onLaunched(result);
      })
      .catch((cause: Error | string) => {
        setBusy(false);
        setError(avenErrorText(cause));
      });
  }, [
    busy,
    configuration,
    isolation,
    launchAgent,
    onLaunched,
    project,
    prompt,
    task.priority,
    task.project,
    task.ref,
    task.status,
    task.title,
    toast,
  ]);

  const ready =
    project !== null &&
    configuration !== null &&
    prompt.trim().length > 0 &&
    !busy &&
    !optionsLoading &&
    settingsSettled;

  return {
    avenProject: options?.avenProject ?? null,
    matchCount,
    projects,
    project,
    usingDefaultProject,
    selectProject,
    optionsLoading,
    prompt,
    setPrompt,
    initialPrompt,
    requestClose,
    isolation,
    selectIsolation,
    supportsWorktree,
    providers,
    provider,
    model,
    configuration,
    selectedModelId,
    thinkingOptions,
    modes,
    picker,
    togglePicker,
    closePicker,
    selectModel,
    selectThinking,
    selectMode,
    error,
    busy,
    ready,
    send,
  };
}
