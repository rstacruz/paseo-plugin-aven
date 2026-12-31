import type { PluginSurfaceProps, SettingsState } from "@getpaseo/plugin/client";
import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import {
  Icon,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSelect,
  TextInput,
} from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { avenWorkspaces, type AvenWorkspace } from "../../shared/contract";
import {
  avenDisplaySettings,
  avenLaunchSettings,
  avenPromptsSettings,
  displaySettingsSchema,
  launchSettingsSchema,
  parseClosedDaysInput,
  promptsSettingsSchema,
  type AvenDisplaySettings,
  type AvenLaunchSettings,
} from "../../shared/settings";
import { DEFAULT_CLOSED_DAYS } from "../../shared/types";
import { createSettingsStyles } from "../theme/styles";
import { PromptEditor } from "./prompt-editor";
import { AvenSettingsSection } from "./section";

type ReadyDisplay = Extract<SettingsState<typeof displaySettingsSchema>, { status: "ready" }>;
type ReadyPrompts = Extract<SettingsState<typeof promptsSettingsSchema>, { status: "ready" }>;
type ReadyLaunch = Extract<SettingsState<typeof launchSettingsSchema>, { status: "ready" }>;

interface PaseoProjectOption {
  readonly id: string;
  readonly name: string;
  readonly rootPath: string;
}

interface SettingsContentProps {
  readonly theme: PluginSurfaceProps["theme"];
  readonly layout: PluginSurfaceProps["layout"];
  readonly host: PluginSurfaceProps["host"];
  readonly display: ReadyDisplay;
  readonly prompts: ReadyPrompts;
  readonly launch: ReadyLaunch;
}

function AvenSettingsContent({
  theme,
  layout,
  host,
  display,
  prompts,
  launch,
}: SettingsContentProps) {
  const compact = layout.compact;
  const styles = useMemo(() => createSettingsStyles(theme, compact), [theme, compact]);
  const fetchWorkspaces = useRpc(avenWorkspaces);
  const paseo = usePaseo();
  const mountedRef = useRef(true);

  const [workspaces, setWorkspaces] = useState<readonly AvenWorkspace[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState(true);
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [workspaceDraft, setWorkspaceDraft] = useState(display.values.workspace ?? "");

  const [projects, setProjects] = useState<readonly PaseoProjectOption[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [closedDaysDraft, setClosedDaysDraft] = useState(
    String(display.values.closedDays),
  );
  const [closedDaysError, setClosedDaysError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mappingHelpOpen, setMappingHelpOpen] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadWorkspaces = useCallback(async () => {
    setWorkspacesLoading(true);
    setWorkspacesError(null);
    try {
      const result = await fetchWorkspaces({});
      if (mountedRef.current) setWorkspaces(result.workspaces);
    } catch (reason) {
      if (mountedRef.current) {
        setWorkspacesError(reason instanceof Error ? reason.message : String(reason));
      }
    } finally {
      if (mountedRef.current) setWorkspacesLoading(false);
    }
  }, [fetchWorkspaces]);

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const result = await paseo.projects.list();
      if (mountedRef.current) {
        setProjects(
          result.projects.map((project) => ({
            id: project.projectId,
            name: project.projectDisplayName || project.projectId,
            rootPath: project.projectRootPath,
          })),
        );
      }
    } catch (reason) {
      if (mountedRef.current) {
        setProjectsError(reason instanceof Error ? reason.message : String(reason));
      }
    } finally {
      if (mountedRef.current) setProjectsLoading(false);
    }
  }, [paseo]);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    setWorkspaceDraft(display.values.workspace ?? "");
  }, [display.values.workspace]);

  useEffect(() => {
    setClosedDaysDraft(String(display.values.closedDays));
  }, [display.values.closedDays]);

  const saveDisplay = useCallback(
    async (patch: Partial<AvenDisplaySettings>) => {
      setActionError(null);
      try {
        const saved = await display.save({ ...display.values, ...patch }, display.revision);
        if (!saved) {
          setActionError(display.saveError ?? "Could not save settings. Reload and try again.");
        }
        return saved;
      } catch (reason) {
        setActionError(reason instanceof Error ? reason.message : String(reason));
        return false;
      }
    },
    [display],
  );

  const saveLaunch = useCallback(
    async (patch: Partial<AvenLaunchSettings>) => {
      setActionError(null);
      try {
        const saved = await launch.save({ ...launch.values, ...patch }, launch.revision);
        if (!saved) {
          setActionError(launch.saveError ?? "Could not save settings. Reload and try again.");
        }
        return saved;
      } catch (reason) {
        setActionError(reason instanceof Error ? reason.message : String(reason));
        return false;
      }
    },
    [launch],
  );

  const workspaceOptions = useMemo(() => {
    const options: { label: string; value: string }[] = [
      { label: "Default Aven workspace", value: "" },
    ];
    const seen = new Set<string>();
    for (const workspace of workspaces) {
      if (seen.has(workspace.key)) continue;
      seen.add(workspace.key);
      options.push({
        label:
          workspace.name.trim().length > 0 && workspace.name !== workspace.key
            ? `${workspace.name} (${workspace.key})`
            : workspace.key,
        value: workspace.key,
      });
    }
    const current = display.values.workspace;
    if (current !== null && !seen.has(current)) {
      options.push({ label: `${current} (not listed)`, value: current });
    }
    return options;
  }, [display.values.workspace, workspaces]);

  const defaultProjectOptions = useMemo(() => {
    const options: { label: string; value: string }[] = [
      { label: "First available Paseo project", value: "" },
    ];
    const seen = new Set<string>();
    for (const project of projects) {
      if (seen.has(project.id)) continue;
      seen.add(project.id);
      options.push({ label: project.name, value: project.id });
    }
    const current = launch.values.defaultProjectId;
    if (current !== null && !seen.has(current)) {
      options.push({ label: `${current} (unavailable)`, value: current });
    }
    return options;
  }, [launch.values.defaultProjectId, projects]);

  const selectedDefaultProject =
    projects.find((project) => project.id === launch.values.defaultProjectId) ?? null;

  let workspaceHint = "Applied to exports, task detail and project path matching.";
  if (workspacesLoading) workspaceHint = "Loading Aven workspaces…";
  else if (workspacesError !== null) {
    workspaceHint = "Could not list workspaces; enter a workspace key below.";
  }

  let defaultProjectHint = "Preselected in New workspace when no Aven path matches.";
  if (projectsLoading) defaultProjectHint = "Loading Paseo projects…";
  else if (selectedDefaultProject !== null) {
    defaultProjectHint = `Preselected when no Aven path matches · ${selectedDefaultProject.rootPath}`;
  }

  const bannerError = actionError ?? display.saveError ?? launch.saveError;

  const changeWorkspace = (value: string) => {
    setWorkspaceDraft(value);
    void saveDisplay({ workspace: value.length === 0 ? null : value });
  };

  const saveWorkspaceKey = () => {
    const trimmed = workspaceDraft.trim();
    void saveDisplay({ workspace: trimmed.length === 0 ? null : trimmed }).then((saved) => {
      if (saved) setWorkspaceDraft(trimmed);
    });
  };

  const applyClosedDays = () => {
    const parsed = parseClosedDaysInput(closedDaysDraft);
    if (!parsed.ok) {
      setClosedDaysError(parsed.error);
      return;
    }
    setClosedDaysError(null);
    if (parsed.value === display.values.closedDays) {
      setClosedDaysDraft(String(parsed.value));
      return;
    }
    void saveDisplay({ closedDays: parsed.value }).then((saved) => {
      if (saved) setClosedDaysDraft(String(parsed.value));
    });
  };

  const changeDefaultProject = (value: string) => {
    void saveLaunch({ defaultProjectId: value.length === 0 ? null : value });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.column}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Aven</Text>
            <View style={styles.hostPill} accessibilityLabel={`Settings for host ${host.label}`}>
              <Icon name="Monitor" size={12} color={theme.colors.foregroundMuted} />
              <Text style={styles.hostPillText}>{host.label}</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>
            Workspace, snapshot window, launch defaults and prompt for this host. Settings are
            stored per host.
          </Text>
        </View>

        {bannerError !== null ? (
          <View style={styles.banner}>
            <Icon name="AlertTriangle" size={16} color={theme.colors.statusDanger} />
            <Text style={styles.bannerText}>{bannerError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reload Aven settings"
              onPress={() => {
                setActionError(null);
                void Promise.all([
                  display.reload(),
                  prompts.reload(),
                  launch.reload(),
                  loadWorkspaces(),
                  loadProjects(),
                ]);
              }}
            >
              <Text style={styles.link}>Reload settings</Text>
            </Pressable>
          </View>
        ) : null}

        <AvenSettingsSection
          theme={theme}
          compact={compact}
          title="Workspace and snapshot"
          info="The Aven workspace and how many closed days snapshots include."
        >
          <SettingsCard>
            <SettingsSelect
              label="Aven workspace"
              hint={workspaceHint}
              value={display.values.workspace ?? ""}
              options={workspaceOptions}
              onValueChange={changeWorkspace}
              disabled={display.saving}
            />
            {workspacesError === null ? null : (
              <>
                <SettingsRow
                  label="Workspace key"
                  hint="Leave blank for the default workspace. Use a key from aven workspace list."
                >
                  <View style={styles.inlineEdit}>
                    <TextInput
                      accessibilityLabel="Aven workspace key"
                      style={styles.workspaceInput}
                      value={workspaceDraft}
                      onChangeText={setWorkspaceDraft}
                      placeholder="default"
                      placeholderTextColor={theme.colors.foregroundMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!display.saving}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Save workspace key"
                      accessibilityState={{ disabled: display.saving }}
                      disabled={display.saving}
                      onPress={saveWorkspaceKey}
                      style={({ pressed }) => [
                        styles.button,
                        display.saving && styles.buttonDisabled,
                        pressed && !display.saving && styles.buttonPressed,
                      ]}
                    >
                      <Text style={styles.buttonText}>{display.saving ? "Saving…" : "Save"}</Text>
                    </Pressable>
                  </View>
                </SettingsRow>
                <SettingsAction
                  label="Aven workspaces"
                  hint={`Could not list workspaces: ${workspacesError}`}
                  actionLabel={workspacesLoading ? "Retrying…" : "Retry"}
                  onPress={() => void loadWorkspaces()}
                  disabled={workspacesLoading}
                />
              </>
            )}
            <SettingsRow
              label="Closed-days window"
              hint={`Include tasks closed in the last N days. Default ${DEFAULT_CLOSED_DAYS}; use 0 for open tasks only.`}
              error={closedDaysError}
            >
              <View style={styles.inlineEdit}>
                <TextInput
                  accessibilityLabel="Closed-days window"
                  style={styles.closedDaysInput}
                  value={closedDaysDraft}
                  onChangeText={(text) => {
                    setClosedDaysDraft(text);
                    setClosedDaysError(null);
                  }}
                  keyboardType="number-pad"
                  placeholder={String(DEFAULT_CLOSED_DAYS)}
                  placeholderTextColor={theme.colors.foregroundMuted}
                  editable={!display.saving}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Apply closed-days window"
                  accessibilityState={{ disabled: display.saving }}
                  disabled={display.saving}
                  onPress={applyClosedDays}
                  style={({ pressed }) => [
                    styles.button,
                    display.saving && styles.buttonDisabled,
                    pressed && !display.saving && styles.buttonPressed,
                  ]}
                >
                  <Text style={styles.buttonText}>{display.saving ? "Saving…" : "Apply"}</Text>
                </Pressable>
              </View>
            </SettingsRow>
          </SettingsCard>
        </AvenSettingsSection>

        <AvenSettingsSection
          theme={theme}
          compact={compact}
          title="Start agent defaults"
          info="Project preselected when an Aven task has no matching Paseo project path."
        >
          <SettingsCard>
            <SettingsSelect
              label="Default Paseo project"
              hint={defaultProjectHint}
              value={launch.values.defaultProjectId ?? ""}
              options={defaultProjectOptions}
              onValueChange={changeDefaultProject}
              disabled={launch.saving || projectsLoading}
            />
            {projectsError === null ? null : (
              <SettingsAction
                label="Paseo projects"
                hint={`Could not list projects: ${projectsError}`}
                actionLabel={projectsLoading ? "Retrying…" : "Retry"}
                onPress={() => void loadProjects()}
                disabled={projectsLoading}
              />
            )}
          </SettingsCard>
        </AvenSettingsSection>

        <PromptEditor theme={theme} compact={compact} prompts={prompts} />

        <AvenSettingsSection
          theme={theme}
          compact={compact}
          title="Project mapping"
          info="How Aven project paths are matched to Paseo projects."
        >
          <SettingsCard>
            <View style={styles.mappingBody}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={mappingHelpOpen ? "Hide project mapping help" : "Show project mapping help"}
                accessibilityState={{ expanded: mappingHelpOpen }}
                aria-expanded={mappingHelpOpen}
                onPress={() => setMappingHelpOpen((open) => !open)}
                style={({ pressed }) => [
                  styles.mappingHelpButton,
                  pressed && styles.mappingHelpButtonPressed,
                ]}
              >
                <Icon name="CircleHelp" size={15} color={theme.colors.foregroundMuted} />
                <Text style={styles.mappingHelpText}>
                  {mappingHelpOpen ? "Hide help" : "Show help"}
                </Text>
                <Icon
                  name={mappingHelpOpen ? "ChevronUp" : "ChevronDown"}
                  size={14}
                  color={theme.colors.foregroundMuted}
                />
              </Pressable>
              {mappingHelpOpen ? (
                <>
                  <Text style={styles.mappingParagraph}>
                    Start agent runs{" "}
                    <Text style={styles.mappingCode}>{"aven project path list <project>"}</Text>{" "}
                    and compares those folders with Paseo project roots.{" "}
                    <Text style={styles.mappingCode}>~</Text> is expanded and paths are resolved
                    before comparing.
                  </Text>
                  <View style={styles.mappingList}>
                    <View style={styles.mappingBullet}>
                      <Text style={styles.mappingBulletDot}>•</Text>
                      <Text style={styles.mappingBulletText}>
                        One match preselects that Paseo project.
                      </Text>
                    </View>
                    <View style={styles.mappingBullet}>
                      <Text style={styles.mappingBulletDot}>•</Text>
                      <Text style={styles.mappingBulletText}>
                        Several matches list only those projects so you can pick the target.
                      </Text>
                    </View>
                    <View style={styles.mappingBullet}>
                      <Text style={styles.mappingBulletDot}>•</Text>
                      <Text style={styles.mappingBulletText}>
                        No match lists every Paseo project and preselects the default above.
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.mappingParagraph}>Add or change a mapping on the host:</Text>
                  <View style={styles.codeBlock}>
                    <Text style={styles.codeBlockText}>
                      {"aven project path add <project> <path>"}
                    </Text>
                  </View>
                  <Text style={styles.helper}>
                    Mappings live in Aven; the plugin only reads project paths.
                  </Text>
                </>
              ) : null}
            </View>
          </SettingsCard>
        </AvenSettingsSection>
      </View>
    </ScrollView>
  );
}

function AvenSettingsScreen({ theme, layout, host }: PluginSurfaceProps) {
  const styles = useMemo(() => createSettingsStyles(theme, layout.compact), [theme, layout.compact]);
  const display = useSettings(avenDisplaySettings);
  const prompts = useSettings(avenPromptsSettings);
  const launch = useSettings(avenLaunchSettings);

  if (display.status !== "ready" || prompts.status !== "ready" || launch.status !== "ready") {
    const errors = [display, prompts, launch].flatMap((state) =>
      state.status === "error" || state.status === "invalid" ? [state.error] : [],
    );
    const loading =
      display.status === "loading" ||
      prompts.status === "loading" ||
      launch.status === "loading";
    const hasInvalid =
      display.status === "invalid" ||
      prompts.status === "invalid" ||
      launch.status === "invalid";

    return (
      <View style={styles.screen}>
        <View style={styles.content}>
          <View style={styles.column}>
            {errors.length === 0 && loading ? (
              <View style={styles.inlineEdit}>
                <ActivityIndicator color={theme.colors.foregroundMuted} />
                <Text style={styles.muted}>Loading Aven settings…</Text>
              </View>
            ) : (
              <View style={styles.banner}>
                <Icon name="AlertTriangle" size={16} color={theme.colors.statusDanger} />
                <Text style={styles.bannerText}>
                  {errors.length > 0 ? errors.join("\n") : "Could not load Aven settings."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reload Aven settings"
                  onPress={() => {
                    void Promise.all([display.reload(), prompts.reload(), launch.reload()]);
                  }}
                >
                  <Text style={styles.link}>Reload settings</Text>
                </Pressable>
                {hasInvalid ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reset invalid settings"
                    onPress={() => {
                      void Promise.all([
                        display.status === "invalid" ? display.reset() : Promise.resolve(true),
                        prompts.status === "invalid" ? prompts.reset() : Promise.resolve(true),
                        launch.status === "invalid" ? launch.reset() : Promise.resolve(true),
                      ]).then(() => Promise.all([display.reload(), prompts.reload(), launch.reload()]));
                    }}
                  >
                    <Text style={styles.link}>Reset invalid settings</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <AvenSettingsContent
      theme={theme}
      layout={layout}
      host={host}
      display={display}
      prompts={prompts}
      launch={launch}
    />
  );
}

export { AvenSettingsScreen };
