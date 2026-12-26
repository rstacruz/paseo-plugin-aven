import type { PluginScreenProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { avenSnapshot, type AvenSnapshot } from "../../shared/contract";
import { SCREEN_IDS } from "../../shared/routes";
import {
  hiddenProjectList,
  projectFilterSummary,
  projectTaskCounts,
  selectNoProjects,
  toggleHiddenProject,
} from "../../shared/filter";
import { avenDisplaySettings } from "../../shared/settings";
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
import { AvenListToolbar, type ToolbarMenu } from "../list/list-toolbar";
import { avenErrorText, formatAsOf } from "../list/format";
import { AvenTaskList } from "../list/task-list";
import { createAvenStyles } from "../theme/styles";
import { AvenScreenHeader } from "./screen-header";
import { ErrorState, LoadingState } from "./states";

const DEFAULT_VIEW: ViewId = "queue";
const DEFAULT_GROUP: GroupId = "queue";
const DEFAULT_SORT: SortId = "queue";
const CLOCK_TICK_MS = 30_000;
const SEARCH_DEBOUNCE_MS = 150;
const SAVE_DEBOUNCE_MS = 150;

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

function AvenScreen({ theme, layout, openScreen }: PluginScreenProps) {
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
  const [hiddenProjects, setHiddenProjects] = useState<ReadonlySet<string>>(() => new Set());
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<ToolbarMenu | null>(null);
  const [tick, setTick] = useState(() => Date.now());

  const mountedRef = useRef(true);
  const requestRef = useRef(0);
  const hydratedRef = useRef(false);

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
  const savedHidden =
    settings.status === "ready" ? settings.values.hiddenProjects : null;
  const savedRevision = settings.status === "ready" ? settings.revision : null;

  useEffect(() => {
    if (savedView === null || hydratedRef.current) return;
    hydratedRef.current = true;
    if (isViewId(savedView)) setView(savedView);
    if (savedGroup !== null && isGroupId(savedGroup)) setGroup(savedGroup);
    if (savedSort !== null && isSortId(savedSort)) setSort(savedSort);
    if (savedHidden !== null) setHiddenProjects(new Set(savedHidden));
  }, [savedView, savedGroup, savedSort, savedHidden]);

  useEffect(() => {
    if (settings.status !== "ready" || !hydratedRef.current) return;
    const values = settings.values;
    const savedHiddenProjects = values.hiddenProjects;
    const sameHidden =
      savedHiddenProjects.length === hiddenProjects.size &&
      savedHiddenProjects.every((key) => hiddenProjects.has(key));
    if (
      values.view === view &&
      values.group === group &&
      values.sort === sort &&
      sameHidden
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (settings.status !== "ready") return;
      void settings.save(
        {
          ...settings.values,
          view,
          group,
          sort,
          hiddenProjects: hiddenProjectList(hiddenProjects),
        },
        settings.revision,
      );
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [
    view,
    group,
    sort,
    hiddenProjects,
    savedView,
    savedGroup,
    savedSort,
    savedRevision,
    settings.status,
  ]);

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

  useEffect(() => {
    if (query.trim().length === 0) {
      setDebouncedQuery("");
      return;
    }
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const workspace =
    settings.status === "ready" ? settings.values.workspace ?? undefined : undefined;

  const load = useCallback(
    async (force: boolean, showRefreshing: boolean) => {
      const requestId = ++requestRef.current;
      if (showRefreshing) setRefreshing(true);
      else setLoading(true);
      try {
        const result = await fetchSnapshot({ workspace, force });
        if (!mountedRef.current || requestId !== requestRef.current) return;
        setSnapshot(result);
        setError(null);
        setTick(Date.now());
      } catch (reason) {
        if (!mountedRef.current || requestId !== requestRef.current) return;
        setError(avenErrorText(reason instanceof Error ? reason : String(reason)));
      } finally {
        if (mountedRef.current && requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchSnapshot, workspace],
  );

  useEffect(() => {
    void load(false, false);
  }, [load]);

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

  const asOf = formatAsOf(snapshot?.generatedAt ?? null, nowMs);
  const projectSummary = useMemo(
    () => projectFilterSummary(snapshot?.projects ?? [], hiddenProjects),
    [snapshot, hiddenProjects],
  );
  const hasFilters =
    debouncedQuery.trim().length > 0 || projectSummary.hiddenCount > 0;

  const clearFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setHiddenProjects(new Set<string>());
    setOpenMenu(null);
  };
  const toggleProject = (key: string) => {
    setHiddenProjects((current) => toggleHiddenProject(current, key));
  };
  const showAllProjects = () => setHiddenProjects(new Set<string>());
  const hideAllProjects = () =>
    setHiddenProjects(selectNoProjects(snapshot?.projects ?? []));

  return (
    <View style={styles.screen}>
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
            onViewChange={setView}
            group={group}
            onGroupChange={setGroup}
            sort={sort}
            onSortChange={setSort}
            counts={counts}
            query={query}
            onQueryChange={setQuery}
            projects={snapshot?.projects ?? []}
            hiddenProjects={hiddenProjects}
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
    </View>
  );
}

export { AvenScreen };
