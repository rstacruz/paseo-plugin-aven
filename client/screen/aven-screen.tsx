import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings, useSubscription } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import {
  avenSnapshot,
  avenWatch,
  type AvenIssue,
  type AvenSnapshot,
  type AvenStartAgent,
} from "../../shared/contract";
import {
  hiddenProjectList,
  projectTaskCounts,
  selectNoProjects,
  toggleHiddenProject,
} from "../../shared/filter";
import { SCREEN_IDS } from "../../shared/routes";
import { avenDisplaySettings } from "../../shared/settings";
import { DEFAULT_CLOSED_DAYS, type Task } from "../../shared/types";
import {
  buildSections,
  epicRollups,
  isGroupId,
  isSortId,
  isViewId,
  viewCounts,
  type GroupId,
  type SortId,
  type ViewId,
} from "../../shared/views";
import { AvenDetailPanel } from "../detail/detail-panel";
import { StartAgentDialog } from "../launch/start-agent-dialog";
import { AvenListToolbar, type ToolbarMenu } from "../list/list-toolbar";
import { avenErrorText, formatAsOf } from "../list/format";
import { AvenTaskList } from "../list/task-list";
import { createAvenStyles } from "../theme/styles";
import { rememberSnapshot, snapshotCacheKey } from "../snapshot-cache";
import { AvenScreenHeader } from "./screen-header";
import { ErrorState, LoadingState } from "./states";

const DEFAULT_VIEW: ViewId = "ready";
const DEFAULT_GROUP: GroupId = "queue";
const DEFAULT_SORT: SortId = "queue";
const CLOCK_TICK_MS = 30_000;
const SEARCH_DEBOUNCE_MS = 150;
const SAVE_DEBOUNCE_MS = 150;
const NO_HIDDEN_PROJECTS: readonly string[] = [];

interface KeyTarget {
  readonly addEventListener?: (
    type: string,
    listener: (event: { readonly key?: string }) => void,
  ) => void;
  readonly removeEventListener?: (
    type: string,
    listener: (event: { readonly key?: string }) => void,
  ) => void;
}

function AvenScreen({ theme, layout, openScreen, host, navigation }: PluginScreenProps) {
  const compact = layout.compact;
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const settings = useSettings(avenDisplaySettings);
  const fetchSnapshot = useRpc(avenSnapshot);

  const [snapshot, setSnapshot] = useState<AvenSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [view, setView] = useState<ViewId>(DEFAULT_VIEW);
  const [group, setGroup] = useState<GroupId>(DEFAULT_GROUP);
  const [sort, setSort] = useState<SortId>(DEFAULT_SORT);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [launchTask, setLaunchTask] = useState<Task | null>(null);
  const [openMenu, setOpenMenu] = useState<ToolbarMenu | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const [screenWidth, setScreenWidth] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const requestRef = useRef(0);
  const loadingRef = useRef(false);
  const writingRef = useRef(false);
  const hydratedRef = useRef(false);
  const touchedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const savedView = settings.status === "ready" ? settings.values.view : null;
  const savedGroup = settings.status === "ready" ? settings.values.group : null;
  const savedSort = settings.status === "ready" ? settings.values.sort : null;
  const savedRevision = settings.status === "ready" ? settings.revision : null;
  const settingsRef = useRef(settings);
  const pendingSaveRef = useRef<{ view: ViewId; group: GroupId; sort: SortId } | null>(null);
  const detailCacheRef = useRef(new Map<string, AvenIssue>());

  const rememberIssue = useCallback((issue: AvenIssue) => {
    detailCacheRef.current.set(issue.ref, issue);
  }, []);

  const closeDetail = useCallback(() => setSelectedRef(null), []);
  const closeLaunch = useCallback(() => setLaunchTask(null), []);
  const handleLaunched = useCallback(
    (result: AvenStartAgent) => {
      setLaunchTask(null);
      navigation?.openAgent({ agentId: result.agentId });
    },
    [navigation],
  );

  const handleWidthFractionChange = useCallback((fraction: number) => {
    const current = settingsRef.current;
    if (current.status !== "ready") return;
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    void current
      .save(
        {
          ...current.values,
          ...(pending ?? {}),
          detailWidthFraction: fraction,
        },
        current.revision,
      )
      .then((saved) => {
        if (!saved) void current.reload();
      });
  }, []);

  useEffect(() => {
    settingsRef.current = settings;
  });

  useEffect(() => {
    if (savedView === null || hydratedRef.current) return;
    hydratedRef.current = true;
    if (touchedRef.current) return;
    if (isViewId(savedView)) setView(savedView);
    if (savedGroup !== null && isGroupId(savedGroup)) setGroup(savedGroup);
    if (savedSort !== null && isSortId(savedSort)) setSort(savedSort);
  }, [savedView, savedGroup, savedSort]);

  useEffect(() => {
    if (settings.status !== "ready" || !hydratedRef.current) return;
    const values = settings.values;
    if (values.view === view && values.group === group && values.sort === sort) {
      pendingSaveRef.current = null;
      return;
    }
    pendingSaveRef.current = { view, group, sort };
    const timer = setTimeout(() => {
      const pending = pendingSaveRef.current;
      const current = settingsRef.current;
      if (pending === null || current.status !== "ready") return;
      pendingSaveRef.current = null;
      void current.save({ ...current.values, ...pending }, current.revision).then((saved) => {
        if (!saved) void current.reload();
      });
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [view, group, sort, savedView, savedGroup, savedSort, savedRevision, settings.status]);

  useEffect(() => {
    return () => {
      const pending = pendingSaveRef.current;
      const current = settingsRef.current;
      if (pending === null || current.status !== "ready") return;
      pendingSaveRef.current = null;
      void current.save({ ...current.values, ...pending }, current.revision);
    };
  }, []);

  useEffect(() => {
    if (query.trim().length === 0) {
      setDebouncedQuery("");
      return;
    }
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (openMenu === null) return;
    const target = globalThis as KeyTarget;
    const addListener = target.addEventListener;
    if (addListener === undefined) return;
    const onKeyDown = (event: { readonly key?: string }) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    addListener.call(target, "keydown", onKeyDown);
    return () => {
      target.removeEventListener?.call(target, "keydown", onKeyDown);
    };
  }, [openMenu]);

  const settingsSettled = settings.status !== "loading";
  const workspace =
    settings.status === "ready" ? settings.values.workspace ?? undefined : undefined;
  const closedDays =
    settings.status === "ready" ? settings.values.closedDays : DEFAULT_CLOSED_DAYS;
  const hiddenProjects =
    settings.status === "ready" ? settings.values.hiddenProjects : NO_HIDDEN_PROJECTS;
  const hiddenProjectSet = useMemo(() => new Set(hiddenProjects), [hiddenProjects]);

  const load = useCallback(
    async (force: boolean, showRefreshing: boolean) => {
      const requestId = ++requestRef.current;
      loadingRef.current = true;
      if (showRefreshing) setRefreshing(true);
      else setLoading(true);
      try {
        const result = await fetchSnapshot({ workspace, force, closedDays });
        if (!mountedRef.current || requestId !== requestRef.current) return;
        setSnapshot(result);
        rememberSnapshot(snapshotCacheKey({ workspace, closedDays }), result);
        setError(null);
        setTick(Date.now());
      } catch (reason) {
        if (!mountedRef.current || requestId !== requestRef.current) return;
        setError(avenErrorText(reason instanceof Error ? reason : String(reason)));
      } finally {
        if (requestId === requestRef.current) loadingRef.current = false;
        if (mountedRef.current && requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [closedDays, fetchSnapshot, workspace],
  );

  const handleWritingChange = useCallback(
    (writing: boolean) => {
      writingRef.current = writing;
      if (!writing && mountedRef.current) void load(true, false);
    },
    [load],
  );

  useEffect(() => {
    if (!settingsSettled) return;
    void load(false, false);
  }, [load, settingsSettled]);

  const watchInput = useMemo(() => {
    const input: { workspace?: string; closedDays: number } = { closedDays };
    if (workspace !== undefined) input.workspace = workspace;
    return input;
  }, [closedDays, workspace]);

  useSubscription(avenWatch, watchInput, (nextSnapshot) => {
    if (!mountedRef.current || !settingsSettled || loadingRef.current || writingRef.current) {
      return;
    }
    if (snapshot !== null && snapshot.generatedAt > nextSnapshot.generatedAt) return;
    setSnapshot(nextSnapshot);
    rememberSnapshot(snapshotCacheKey({ workspace, closedDays }), nextSnapshot);
    setError(null);
    setLoading(false);
    setRefreshing(false);
    setTick(Date.now());
  });

  const nowMs = tick;
  const nowSeconds = Math.floor(nowMs / 1000);

  const counts = useMemo(
    () =>
      viewCounts(snapshot?.tasks ?? [], {
        search: debouncedQuery,
        hiddenProjects,
        nowSeconds,
      }),
    [snapshot, debouncedQuery, hiddenProjects, nowSeconds],
  );

  const sections = useMemo(
    () =>
      snapshot === null
        ? []
        : buildSections(snapshot.tasks, {
            view,
            group,
            sort,
            search: debouncedQuery,
            hiddenProjects,
            projects: snapshot.projects,
            nowSeconds,
          }),
    [snapshot, view, group, sort, debouncedQuery, hiddenProjects, nowSeconds],
  );

  const projectCounts = useMemo(
    () =>
      snapshot === null
        ? new Map<string, number>()
        : projectTaskCounts(snapshot.tasks, view, {
            search: debouncedQuery,
            nowSeconds,
          }),
    [snapshot, view, debouncedQuery, nowSeconds],
  );

  const rollups = useMemo(
    () => (snapshot === null ? new Map() : epicRollups(snapshot.tasks)),
    [snapshot],
  );

  const selectedTask = useMemo(
    () =>
      selectedRef === null || snapshot === null
        ? null
        : snapshot.tasks.find((task) => task.id === selectedRef) ?? null,
    [selectedRef, snapshot],
  );

  const epicTask = useMemo(() => {
    if (selectedTask?.epicId === null || selectedTask?.epicId === undefined || snapshot === null) {
      return null;
    }
    return snapshot.tasks.find((task) => task.id === selectedTask.epicId) ?? null;
  }, [selectedTask, snapshot]);

  const canOpenTask = useCallback(
    (ref: string) => snapshot?.tasks.some((task) => task.ref === ref) ?? false,
    [snapshot],
  );

  const openTaskByRef = useCallback(
    (ref: string) => {
      const target = snapshot?.tasks.find((task) => task.ref === ref);
      if (target !== undefined) setSelectedRef(target.id);
    },
    [snapshot],
  );

  const startSelectedAgent = useCallback(() => {
    if (selectedTask !== null) setLaunchTask(selectedTask);
  }, [selectedTask]);

  const handleIssueChanged = useCallback((issue: AvenIssue) => {
    detailCacheRef.current.set(issue.ref, issue);
    setSnapshot((current) => {
      if (current === null) return current;
      const existing = current.tasks.find((task) => task.ref === issue.ref);
      if (existing === undefined) return current;
      const project = current.projects.find((item) => item.key === issue.projectKey);
      const epicId = issue.epicParent?.id ?? null;
      if (
        existing.title === issue.title &&
        existing.status === issue.status &&
        existing.priority === issue.priority &&
        existing.projectKey === issue.projectKey &&
        existing.project === (project?.name ?? existing.project) &&
        existing.availableAt === issue.availableAt &&
        existing.dueOn === issue.dueOn &&
        existing.epicId === epicId
      ) {
        return current;
      }
      return {
        ...current,
        tasks: current.tasks.map((task) =>
          task.ref === issue.ref
            ? {
                ...task,
                title: issue.title,
                status: issue.status,
                priority: issue.priority,
                projectKey: issue.projectKey,
                project: project?.name ?? task.project,
                availableAt: issue.availableAt,
                dueOn: issue.dueOn,
                epicId,
              }
            : task,
        ),
      };
    });
  }, []);

  const asOf = formatAsOf(snapshot?.generatedAt ?? null, nowMs);
  const hasFilters =
    debouncedQuery.trim().length > 0 || hiddenProjects.length > 0;

  const handleViewChange = (next: ViewId) => {
    touchedRef.current = true;
    setView(next);
  };
  const handleGroupChange = (next: GroupId) => {
    touchedRef.current = true;
    setGroup(next);
  };
  const handleSortChange = (next: SortId) => {
    touchedRef.current = true;
    setSort(next);
  };

  const saveHiddenProjects = (next: ReadonlySet<string>) => {
    const current = settingsRef.current;
    if (current.status !== "ready") return;
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    void current
      .save(
        {
          ...current.values,
          ...(pending ?? {}),
          hiddenProjects: hiddenProjectList(next),
        },
        current.revision,
      )
      .then((saved) => {
        if (!saved) void current.reload();
      });
  };

  const toggleProject = (key: string) => {
    const current = settingsRef.current;
    const hidden =
      current.status === "ready" ? current.values.hiddenProjects : hiddenProjects;
    saveHiddenProjects(toggleHiddenProject(new Set(hidden), key));
  };
  const showAllProjects = () => saveHiddenProjects(new Set<string>());
  const hideAllProjects = () =>
    saveHiddenProjects(selectNoProjects(snapshot?.projects ?? []));

  const clearFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    const current = settingsRef.current;
    if (hiddenProjects.length > 0 && current.status === "ready") {
      const pending = pendingSaveRef.current;
      pendingSaveRef.current = null;
      void current
        .save(
          { ...current.values, ...(pending ?? {}), hiddenProjects: [] },
          current.revision,
        )
        .then((saved) => {
          if (!saved) void current.reload();
        });
    }
  };

  return (
    <View
      style={styles.screen}
      onLayout={(event) => setScreenWidth(event.nativeEvent.layout.width)}
    >
      <AvenScreenHeader
        theme={theme}
        compact={compact}
        query={query}
        onQueryChange={setQuery}
        onOpenSettings={() => openScreen({ screenId: SCREEN_IDS.settings })}
        asOfLabel={asOf.label}
        asOfTimestamp={asOf.full}
        onRefresh={() => void load(true, true)}
        refreshing={refreshing || loading}
      />
      {error !== null ? (
        <View style={styles.body}>
          <ErrorState
            theme={theme}
            compact={compact}
            message={error}
            onRetry={() => void load(true, false)}
            retrying={loading}
          />
        </View>
      ) : (
        <>
          <AvenListToolbar
            theme={theme}
            compact={compact}
            view={view}
            onViewChange={handleViewChange}
            group={group}
            onGroupChange={handleGroupChange}
            sort={sort}
            onSortChange={handleSortChange}
            counts={counts}
            query={query}
            onQueryChange={setQuery}
            projects={snapshot?.projects ?? []}
            hiddenProjects={hiddenProjectSet}
            projectCounts={projectCounts}
            onToggleProject={toggleProject}
            onSelectAllProjects={showAllProjects}
            onSelectNoneProjects={hideAllProjects}
            openMenu={openMenu}
            onOpenMenuChange={setOpenMenu}
          />
          <View style={styles.body}>
            {snapshot === null ? (
              <LoadingState theme={theme} compact={compact} />
            ) : (
              <AvenTaskList
                key={`${view}:${group}:${sort}`}
                theme={theme}
                compact={compact}
                sections={sections}
                rollups={rollups}
                nowSeconds={nowSeconds}
                selectedRef={selectedRef}
                onSelectTask={(task) => setSelectedRef(task.id)}
                hasFilters={hasFilters}
                onClearFilters={clearFilters}
              />
            )}
          </View>
        </>
      )}
      {openMenu !== null && !compact ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={() => setOpenMenu(null)}
          style={styles.menuScrim}
        />
      ) : null}
      {selectedTask === null ? null : (
        <AvenDetailPanel
          key={selectedTask.id}
          theme={theme}
          compact={compact}
          task={selectedTask}
          epicTask={epicTask}
          projectName={selectedTask.project}
          nowMs={nowMs}
          workspace={workspace}
          initialIssue={detailCacheRef.current.get(selectedTask.ref) ?? null}
          projects={snapshot?.projects ?? []}
          tasks={snapshot?.tasks ?? []}
          widthFraction={settings.status === "ready" ? settings.values.detailWidthFraction : null}
          containerWidth={screenWidth}
          onStartAgent={selectedTask === null ? undefined : startSelectedAgent}
          onIssueLoaded={rememberIssue}
          onWritingChange={handleWritingChange}
          onIssueChanged={handleIssueChanged}
          onWidthFractionChange={handleWidthFractionChange}
          onClose={closeDetail}
          onOpenTask={openTaskByRef}
          canOpenTask={canOpenTask}
        />
      )}
      {launchTask === null ? null : (
        <StartAgentDialog
          key={launchTask.id}
          theme={theme}
          compact={compact}
          hostLabel={host.label}
          workspace={workspace}
          task={launchTask}
          onCancel={closeLaunch}
          onLaunched={handleLaunched}
        />
      )}
    </View>
  );
}

export { AvenScreen };
