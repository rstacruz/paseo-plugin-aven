import { settingsRpc } from "@getpaseo/plugin";
import { avenDisplaySettings, avenLaunchSettings, avenPromptsSettings } from "./settings";

export const AVEN_RPC_PREFIX = "aven";

export const avenDisplaySettingsRpc = settingsRpc(avenDisplaySettings.id);
export const avenDisplaySettingsRead = avenDisplaySettingsRpc.read;
export const avenDisplaySettingsWrite = avenDisplaySettingsRpc.write;
export const avenDisplaySettingsReset = avenDisplaySettingsRpc.reset;

export const avenPromptsSettingsRpc = settingsRpc(avenPromptsSettings.id);
export const avenPromptsSettingsRead = avenPromptsSettingsRpc.read;
export const avenPromptsSettingsWrite = avenPromptsSettingsRpc.write;
export const avenPromptsSettingsReset = avenPromptsSettingsRpc.reset;

export const avenLaunchSettingsRpc = settingsRpc(avenLaunchSettings.id);
export const avenLaunchSettingsRead = avenLaunchSettingsRpc.read;
export const avenLaunchSettingsWrite = avenLaunchSettingsRpc.write;
export const avenLaunchSettingsReset = avenLaunchSettingsRpc.reset;
