import type { PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { SCREEN_IDS } from "../shared/routes";

function AvenSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  const active = currentScreen?.screenId === SCREEN_IDS.aven;

  return (
    <SidebarRow
      icon="ListTodo"
      label="Aven"
      active={active}
      onPress={() => openScreen({ screenId: SCREEN_IDS.aven })}
    />
  );
}

export { AvenSidebarItem };
