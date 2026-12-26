import type { ProviderSnapshotEntry } from "@getpaseo/protocol/agent-types";

export type ProviderEntry = ProviderSnapshotEntry;

export interface Choice {
  id: string;
  label: string;
  description: string | null;
}

export interface ModelChoice extends Choice {
  isDefault: boolean;
  thinkingOptions: readonly Choice[];
  defaultThinkingOptionId: string | null;
}

export interface ProviderChoice extends Choice {
  models: readonly ModelChoice[];
  modes: readonly Choice[];
  defaultModeId: string | null;
}

export interface LaunchConfiguration {
  provider: string;
  model: string;
  modeId: string | null;
  thinkingOptionId: string | null;
}

export interface DesiredLaunchConfiguration {
  provider: string | null;
  model: string | null;
  modeId: string | null;
  thinkingOptionId: string | null;
}

export function toChoice(option: {
  id: string;
  label: string;
  description?: string | undefined;
}) {
  return { id: option.id, label: option.label, description: option.description ?? null };
}

/** The providers this dialog can launch, in the host's own order. */
export function readProviders(entries: readonly ProviderEntry[]) {
  const providers: ProviderChoice[] = [];
  for (const entry of entries) {
    if (entry.enabled === false) continue;
    const models = (entry.models ?? []).flatMap((model) =>
      model.isSelectable === false
        ? []
        : [
            {
              ...toChoice(model),
              isDefault: model.isDefault === true,
              thinkingOptions: (model.thinkingOptions ?? []).map(toChoice),
              defaultThinkingOptionId: model.defaultThinkingOptionId ?? null,
            },
          ],
    );
    if (models.length === 0) continue;
    providers.push({
      id: entry.provider,
      label: entry.label ?? entry.provider,
      description: entry.description ?? null,
      models,
      modes: (entry.modes ?? []).map(toChoice),
      defaultModeId: entry.defaultModeId ?? null,
    });
  }
  return providers;
}

/**
 * Settles a saved or requested configuration against the live host snapshot,
 * falling back field by field when a value is no longer offered.
 */
export function resolveConfiguration(
  providers: readonly ProviderChoice[],
  desired: DesiredLaunchConfiguration,
) {
  const provider = providers.find((entry) => entry.id === desired.provider) ?? providers[0];
  if (provider === undefined) return null;
  const model =
    provider.models.find((entry) => entry.id === desired.model) ??
    provider.models.find((entry) => entry.isDefault) ??
    provider.models[0];
  if (model === undefined) return null;
  const thinking =
    model.thinkingOptions.find((option) => option.id === desired.thinkingOptionId) ??
    model.thinkingOptions.find((option) => option.id === model.defaultThinkingOptionId) ??
    model.thinkingOptions[0];
  const mode =
    provider.modes.find((option) => option.id === desired.modeId) ??
    provider.modes.find((option) => option.id === provider.defaultModeId) ??
    provider.modes[0];
  return {
    provider: provider.id,
    model: model.id,
    thinkingOptionId: thinking?.id ?? null,
    modeId: mode?.id ?? null,
  };
}
