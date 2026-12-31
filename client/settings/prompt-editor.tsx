import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, SettingsCard, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { previewTaskPrompt, SAMPLE_TASK_PROMPT_VALUES } from "../../shared/launch";
import {
  DEFAULT_TASK_PROMPT,
  MAX_TASK_PROMPT_CHARS,
  TASK_PROMPT_PLACEHOLDERS,
  normalizePromptsSettings,
  promptsSettingsSchema,
  type AvenPromptsSettings,
} from "../../shared/settings";
import { createSettingsStyles } from "../theme/styles";
import { AvenSettingsSection } from "./section";

export interface PromptEditorSettings {
  readonly values: AvenPromptsSettings;
  readonly revision: string;
  readonly saving: boolean;
  readonly saveError: string | null;
  save(values: AvenPromptsSettings, revision: string): Promise<boolean>;
}

export interface PromptEditorProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly prompts: PromptEditorSettings;
}

function PromptEditor({ theme, compact, prompts }: PromptEditorProps) {
  const styles = useMemo(() => createSettingsStyles(theme, compact), [theme, compact]);
  const [draft, setDraft] = useState(prompts.values.taskPrompt);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savedRef = useRef(prompts.values.taskPrompt);

  useEffect(() => {
    if (savedRef.current === prompts.values.taskPrompt) return;
    savedRef.current = prompts.values.taskPrompt;
    setDraft(prompts.values.taskPrompt);
    setError(null);
  }, [prompts.values.taskPrompt]);

  const dirty = draft !== prompts.values.taskPrompt;
  const preview = useMemo(() => previewTaskPrompt(draft), [draft]);
  const busy = saving || prompts.saving;
  const shownError = error ?? prompts.saveError;

  const save = async () => {
    if (busy || !dirty) return;
    const normalized = normalizePromptsSettings({ taskPrompt: draft });
    const parsed = promptsSettingsSchema.safeParse(normalized);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "The prompt template is invalid.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await prompts.save(parsed.data, prompts.revision);
      if (!saved) {
        setError(prompts.saveError ?? "Could not save the prompt. Reload and try again.");
        return;
      }
      savedRef.current = parsed.data.taskPrompt;
      setDraft(parsed.data.taskPrompt);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = () => {
    setDraft(DEFAULT_TASK_PROMPT);
    setError(null);
  };

  return (
    <AvenSettingsSection
      theme={theme}
      compact={compact}
      title="Prompt template"
      info="First message prefilled in New workspace. Placeholders: {ref}, {title}, {project}."
    >
      <Text style={styles.sectionIntro}>
        The task prompt opens in the New workspace dialog and stays editable before sending.
        Unknown placeholders stay literal. Leave the field blank and save to reset to the default.
      </Text>
      <SettingsCard>
        <View style={styles.promptEditor}>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Template</Text>
            <View style={styles.placeholderRow}>
              {TASK_PROMPT_PLACEHOLDERS.map((placeholder) => (
                <View
                  key={placeholder.token}
                  style={styles.placeholderChip}
                  accessibilityLabel={`${placeholder.token}: ${placeholder.label}, for example ${placeholder.example}`}
                >
                  <Text style={styles.placeholderToken}>{placeholder.token}</Text>
                  <Text style={styles.placeholderText}>{placeholder.label}</Text>
                </View>
              ))}
            </View>
            <TextInput
              accessibilityLabel="Task prompt template"
              style={[styles.textArea, styles.promptInput]}
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                if (error !== null) setError(null);
              }}
              multiline
              placeholder={DEFAULT_TASK_PROMPT}
              placeholderTextColor={theme.colors.foregroundMuted}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
            />
            <Text style={styles.helper}>
              {draft.trim().length === 0
                ? "Blank uses the default prompt."
                : `${draft.length}/${MAX_TASK_PROMPT_CHARS} characters`}
            </Text>
          </View>

          <View style={styles.previewBox} accessibilityLabel="Prompt preview">
            <View style={styles.previewHeader}>
              <Text style={styles.previewLabel}>Live preview</Text>
              <Text style={styles.previewMeta}>
                sample: {SAMPLE_TASK_PROMPT_VALUES.ref} · {SAMPLE_TASK_PROMPT_VALUES.title} ·{" "}
                {SAMPLE_TASK_PROMPT_VALUES.project}
              </Text>
            </View>
            <Text style={styles.previewText} selectable>
              {preview}
            </Text>
          </View>

          {shownError !== null ? <Text style={styles.error}>{shownError}</Text> : null}

          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset prompt to the default template"
              accessibilityState={{ disabled: busy || draft === DEFAULT_TASK_PROMPT }}
              disabled={busy || draft === DEFAULT_TASK_PROMPT}
              onPress={resetToDefault}
              style={({ pressed }) => [
                styles.ghostButton,
                (busy || draft === DEFAULT_TASK_PROMPT) && styles.buttonDisabled,
                pressed && !busy && draft !== DEFAULT_TASK_PROMPT && styles.ghostButtonPressed,
              ]}
            >
              <Icon name="RotateCcw" size={13} color={theme.colors.foregroundMuted} />
              <Text style={styles.ghostButtonText}>Reset to default</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={busy ? "Saving prompt" : dirty ? "Save prompt" : "Prompt saved"}
              accessibilityState={{ disabled: !dirty || busy }}
              disabled={!dirty || busy}
              onPress={() => void save()}
              style={({ pressed }) => [
                styles.button,
                (!dirty || busy) && styles.buttonDisabled,
                pressed && dirty && !busy && styles.buttonPressed,
              ]}
            >
              <Text style={styles.buttonText}>
                {busy ? "Saving…" : dirty ? "Save prompt" : "Saved"}
              </Text>
            </Pressable>
          </View>
        </View>
      </SettingsCard>
    </AvenSettingsSection>
  );
}

export { PromptEditor };
