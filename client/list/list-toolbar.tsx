import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView } from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import {
  GROUP_DEFS,
  MORE_VIEW_GROUPS,
  PRIMARY_VIEWS,
  SORT_DEFS,
  isGroupId,
  isSortId,
  viewDef,
  type GroupId,
  type SortId,
  type ViewDef,
  type ViewId,
} from "../../shared/views";
import type { Project } from "../../shared/types";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";
import { ProjectFilter } from "./project-filter";
import { AvenSearchField } from "./search-field";

export type ToolbarMenu = "more" | "group" | "sort" | "projects";

export interface AvenListToolbarProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly view: ViewId;
  onViewChange(view: ViewId): void;
  readonly group: GroupId;
  onGroupChange(group: GroupId): void;
  readonly sort: SortId;
  onSortChange(sort: SortId): void;
  readonly counts: Record<ViewId, number>;
  readonly query: string;
  onQueryChange(value: string): void;
  readonly projects: readonly Project[];
  readonly hiddenProjects: ReadonlySet<string>;
  readonly projectCounts: ReadonlyMap<string, number>;
  onToggleProject(key: string): void;
  onSelectAllProjects(): void;
  onSelectNoneProjects(): void;
  readonly openMenu: ToolbarMenu | null;
  onOpenMenuChange(menu: ToolbarMenu | null): void;
}

interface OptionItem {
  readonly id: string;
  readonly label: string;
}

function OptionMenu({
  items,
  value,
  onSelect,
  theme,
  compact,
}: {
  readonly items: readonly OptionItem[];
  readonly value: string;
  onSelect(value: string): void;
  readonly theme: PluginTheme;
  readonly compact: boolean;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);

  return (
    <>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="menuitem"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onSelect(item.id)}
            style={({ pressed }) => [
              styles.menuItem,
              selected && styles.menuItemSelected,
              pressed && styles.menuItemPressed,
            ]}
          >
            <Text style={[styles.menuItemText, selected && styles.menuItemTextSelected]}>
              {item.label}
            </Text>
            {selected ? <Text style={styles.menuItemCheck}>✓</Text> : null}
          </Pressable>
        );
      })}
    </>
  );
}

function MoreMenuContent({
  view,
  counts,
  onSelect,
  theme,
  compact,
}: {
  readonly view: ViewId;
  readonly counts: Record<ViewId, number>;
  onSelect(view: ViewId): void;
  readonly theme: PluginTheme;
  readonly compact: boolean;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const groups: { readonly title: string; readonly items: ViewDef[] }[] = [];
  for (const group of MORE_VIEW_GROUPS) {
    const items = group.items.filter((def) => def.id !== view);
    if (items.length > 0) groups.push({ title: group.title, items });
  }

  return (
    <>
      {groups.map((group, index) => (
        <View
          key={group.title}
          style={[styles.moreSection, index > 0 && styles.moreSectionDivider]}
        >
          <Text style={styles.moreSectionTitle}>{group.title}</Text>
          {group.items.map((def) => (
            <Pressable
              key={def.id}
              accessibilityRole="menuitem"
              accessibilityLabel={`${def.label}, ${counts[def.id]}`}
              accessibilityHint={def.about}
              onPress={() => onSelect(def.id)}
              style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
            >
              <Text style={styles.menuItemText}>{def.label}</Text>
              <Text style={styles.menuItemCount}>{counts[def.id]}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </>
  );
}

export function AvenListToolbar({
  theme,
  compact,
  view,
  onViewChange,
  group,
  onGroupChange,
  sort,
  onSortChange,
  counts,
  query,
  onQueryChange,
  projects,
  hiddenProjects,
  projectCounts,
  onToggleProject,
  onSelectAllProjects,
  onSelectNoneProjects,
  openMenu,
  onOpenMenuChange,
}: AvenListToolbarProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const tabs: readonly ViewDef[] = PRIMARY_VIEWS.some((def) => def.id === view)
    ? PRIMARY_VIEWS
    : [...PRIMARY_VIEWS, viewDef(view)];
  const groupLabel = GROUP_DEFS.find((def) => def.id === group)?.label ?? "By queue";
  const sortLabel = SORT_DEFS.find((def) => def.id === sort)?.label ?? "Queue order";

  const chooseView = (next: ViewId) => {
    onViewChange(next);
    onOpenMenuChange(null);
  };
  const chooseGroup = (next: string) => {
    if (!isGroupId(next)) return;
    onGroupChange(next);
    onOpenMenuChange(null);
  };
  const chooseSort = (next: string) => {
    if (!isSortId(next)) return;
    onSortChange(next);
    onOpenMenuChange(null);
  };
  const toggleMenu = (menu: ToolbarMenu) => {
    onOpenMenuChange(openMenu === menu ? null : menu);
  };
  const projectFilter = (
    <ProjectFilter
      theme={theme}
      compact={compact}
      projects={projects}
      hidden={hiddenProjects}
      counts={projectCounts}
      open={openMenu === "projects"}
      onOpenChange={(open) => onOpenMenuChange(open ? "projects" : null)}
      onToggleProject={onToggleProject}
      onSelectAll={onSelectAllProjects}
      onSelectNone={onSelectNoneProjects}
    />
  );

  const tabButtons = tabs.map((def) => {
    const active = def.id === view;
    return (
      <Pressable
        key={def.id}
        accessibilityRole="tab"
        accessibilityLabel={`${def.label}, ${counts[def.id]}`}
        accessibilityState={{ selected: active }}
        aria-selected={active}
        accessibilityHint={def.about}
        onPress={() => chooseView(def.id)}
        style={({ pressed }) => [
          styles.tab,
          compact && styles.tabCompact,
          active && styles.tabActive,
          pressed && styles.tabPressed,
        ]}
      >
        <Text
          style={[styles.tabText, active && styles.tabTextActive]}
          numberOfLines={1}
        >
          {def.label}
        </Text>
        <Text style={[styles.tabCount, active && styles.tabCountActive]}>
          {counts[def.id]}
        </Text>
      </Pressable>
    );
  });

  const moreButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="More views"
      accessibilityState={{ expanded: openMenu === "more" }}
      aria-expanded={openMenu === "more"}
      onPress={() => toggleMenu("more")}
      style={({ pressed }) => [
        styles.moreButton,
        compact && styles.moreButtonCompact,
        pressed && styles.moreButtonPressed,
      ]}
    >
      <Text style={styles.moreGlyph}>⋯</Text>
    </Pressable>
  );

  if (compact) {
    return (
      <View style={styles.toolbarCompact}>
        <View style={styles.compactTabsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsCompactContent}
          >
            {tabButtons}
          </ScrollView>
          {moreButton}
        </View>
        <View style={styles.compactSearchRow}>
          <AvenSearchField
            theme={theme}
            compact
            value={query}
            onChangeText={onQueryChange}
          />
        </View>
        <View style={styles.filterRowCompact}>
          {projectFilter}
          <View style={[styles.dropdownWrap, styles.compactControlWrap]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Group by, ${groupLabel}`}
              accessibilityState={{ expanded: openMenu === "group" }}
              aria-expanded={openMenu === "group"}
              onPress={() => toggleMenu("group")}
              style={({ pressed }) => [
                styles.controlButton,
                styles.compactControlButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.controlText} numberOfLines={1}>
                {groupLabel}
              </Text>
              <Icon name="ChevronDown" size={16} color={tokens.faint} />
            </Pressable>
          </View>
          <View style={[styles.dropdownWrap, styles.compactControlWrap]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort by, ${sortLabel}`}
              accessibilityState={{ expanded: openMenu === "sort" }}
              aria-expanded={openMenu === "sort"}
              onPress={() => toggleMenu("sort")}
              style={({ pressed }) => [
                styles.controlButton,
                styles.compactControlButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.controlText} numberOfLines={1}>
                {sortLabel}
              </Text>
              <Icon name="ChevronDown" size={16} color={tokens.faint} />
            </Pressable>
          </View>
        </View>
        <Modal
          title="More views"
          open={openMenu === "more"}
          onOpenChange={(open) => {
            if (!open) onOpenMenuChange(null);
          }}
        >
          <Modal.Content contentContainerStyle={styles.modalSheetContent}>
            <MoreMenuContent
              view={view}
              counts={counts}
              onSelect={chooseView}
              theme={theme}
              compact
            />
          </Modal.Content>
        </Modal>
        <Modal
          title="Group by"
          open={openMenu === "group"}
          onOpenChange={(open) => {
            if (!open) onOpenMenuChange(null);
          }}
        >
          <Modal.Content contentContainerStyle={styles.modalSheetContent}>
            <OptionMenu
              items={GROUP_DEFS}
              value={group}
              onSelect={chooseGroup}
              theme={theme}
              compact
            />
          </Modal.Content>
        </Modal>
        <Modal
          title="Sort"
          open={openMenu === "sort"}
          onOpenChange={(open) => {
            if (!open) onOpenMenuChange(null);
          }}
        >
          <Modal.Content contentContainerStyle={styles.modalSheetContent}>
            <OptionMenu
              items={SORT_DEFS}
              value={sort}
              onSelect={chooseSort}
              theme={theme}
              compact
            />
          </Modal.Content>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.toolbar}>
      <View style={styles.tabsRow}>
        <View style={styles.tabs}>
          {tabButtons}
          <View style={styles.moreWrap}>
            {moreButton}
            {openMenu === "more" ? (
              <View style={styles.moreMenu}>
                <MoreMenuContent
                  view={view}
                  counts={counts}
                  onSelect={chooseView}
                  theme={theme}
                  compact={false}
                />
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.filterControls}>
          {projectFilter}
          <View style={styles.dropdownWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Group by, ${groupLabel}`}
              accessibilityState={{ expanded: openMenu === "group" }}
              aria-expanded={openMenu === "group"}
              onPress={() => toggleMenu("group")}
              style={({ pressed }) => [
                styles.controlButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.controlText} numberOfLines={1}>
                {groupLabel}
              </Text>
              <Icon name="ChevronDown" size={16} color={tokens.faint} />
            </Pressable>
            {openMenu === "group" ? (
              <View style={styles.dropdownMenu}>
                <OptionMenu
                  items={GROUP_DEFS}
                  value={group}
                  onSelect={chooseGroup}
                  theme={theme}
                  compact={false}
                />
              </View>
            ) : null}
          </View>
          <View style={styles.dropdownWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort by, ${sortLabel}`}
              accessibilityState={{ expanded: openMenu === "sort" }}
              aria-expanded={openMenu === "sort"}
              onPress={() => toggleMenu("sort")}
              style={({ pressed }) => [
                styles.controlButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.controlText} numberOfLines={1}>
                {sortLabel}
              </Text>
              <Icon name="ChevronDown" size={16} color={tokens.faint} />
            </Pressable>
            {openMenu === "sort" ? (
              <View style={styles.dropdownMenu}>
                <OptionMenu
                  items={SORT_DEFS}
                  value={sort}
                  onSelect={chooseSort}
                  theme={theme}
                  compact={false}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}
