import type { PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { avenSnapshot, type AvenSnapshot } from "../shared/contract";
import { SCREEN_IDS } from "../shared/routes";
import { avenDisplaySettings } from "../shared/settings";
import { DEFAULT_CLOSED_DAYS } from "../shared/types";
import { countTasks } from "../shared/views";
import {
  cachedSnapshot,
  rememberSnapshot,
  snapshotCacheKey,
  subscribeSnapshotCache,
} from "./snapshot-cache";

interface CachedSidebarSnapshot {
  readonly key: string;
  readonly snapshot: AvenSnapshot | null;
}

function AvenSidebarItem({ theme, currentScreen, openScreen }: PluginSidebarItemProps) {
  const active = currentScreen?.screenId === SCREEN_IDS.aven;
  const settings = useSettings(avenDisplaySettings);
  const fetchSnapshot = useRpc(avenSnapshot);
  const workspace =
    settings.status === "ready" ? settings.values.workspace ?? undefined : undefined;
  const closedDays =
    settings.status === "ready" ? settings.values.closedDays : DEFAULT_CLOSED_DAYS;
  const hiddenProjects =
    settings.status === "ready" ? settings.values.hiddenProjects : [];
  const key = snapshotCacheKey({ workspace, closedDays });
  const [cached, setCached] = useState<CachedSidebarSnapshot>(() => ({
    key,
    snapshot: cachedSnapshot(key),
  }));

  useEffect(() => {
    if (settings.status !== "ready") {
      setCached({ key, snapshot: null });
      return;
    }
    let activeRequest = true;
    const sync = () => {
      if (activeRequest) setCached({ key, snapshot: cachedSnapshot(key) });
    };
    sync();
    const unsubscribe = subscribeSnapshotCache(sync);
    const input = {
      closedDays,
      force: false,
      ...(workspace !== undefined && { workspace }),
    };
    fetchSnapshot(input)
      .then((snapshot) => {
        if (activeRequest) rememberSnapshot(key, snapshot);
      })
      .catch(() => undefined);
    return () => {
      activeRequest = false;
      unsubscribe();
    };
  }, [closedDays, fetchSnapshot, key, settings.status, workspace]);

  const snapshot = cached.key === key ? cached.snapshot : cachedSnapshot(key);
  const openCount =
    snapshot === null
      ? null
      : countTasks(snapshot.tasks, "open", {
          hiddenProjects,
          nowSeconds: Math.floor(Date.now() / 1000),
        });

  return (
    <SidebarRow
      icon="ListTodo"
      label="Aven"
      active={active}
      onPress={() => openScreen({ screenId: SCREEN_IDS.aven })}
      trailing={
        openCount === null ? undefined : (
          <Text
            accessibilityLabel={`${openCount} open ${openCount === 1 ? "task" : "tasks"}`}
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: 11,
              lineHeight: 16,
              fontVariant: ["tabular-nums"],
            }}
          >
            {openCount}
          </Text>
        )
      }
    />
  );
}

export { AvenSidebarItem };
