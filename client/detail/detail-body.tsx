import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useMemo, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { AvenIssue } from "../../shared/contract";
import { DetailAttachments, type AttachmentPreview } from "./attachments";
import type { Task } from "../../shared/types";
import { formatAge } from "../list/format";
import { createAvenStyles } from "../theme/styles";
import { avenTokens, projectColor } from "../theme/tokens";
import { DetailTaskRow } from "./detail-rows";
import { formatDateLabel, partitionMetadata } from "./format";
import { LabelEditor } from "./label-editor";
import { MarkdownBody } from "./markdown";

export function DetailBody({
  theme,
  compact,
  task,
  epicTask,
  issue,
  labels,
  projectName,
  workspace,
  loading,
  labelsDisabled,
  labelsSaving,
  labelsOpen,
  onLabelsOpenChange,
  onRemoveLabel,
  onApplyLabels,
  error,
  nowSeconds,
  onOpenTask,
  canOpenTask,
  onOpenLink,
  onRetry,
  onPreviewAttachment,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly task: Task;
  readonly epicTask: Task | null;
  readonly issue: AvenIssue | null;
  readonly labels: readonly string[];
  readonly projectName: string;
  readonly workspace?: string;
  readonly loading: boolean;
  readonly labelsDisabled: boolean;
  readonly labelsSaving: boolean;
  readonly labelsOpen: boolean;
  onLabelsOpenChange(open: boolean): void;
  onRemoveLabel(label: string): void;
  onApplyLabels(add: string[], remove: string[]): void;
  readonly error: string | null;
  readonly nowSeconds: number;
  onOpenTask(ref: string): void;
  canOpenTask(ref: string): boolean;
  onOpenLink(url: string): void;
  onRetry(): void;
  onPreviewAttachment(preview: AttachmentPreview): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);

  const epic =
    issue !== null
      ? issue.epicParent === null
        ? null
        : { ref: issue.epicParent.ref, title: issue.epicParent.title }
      : epicTask === null
        ? null
        : { ref: epicTask.ref, title: epicTask.title };
  const title = issue?.title ?? task.title;
  const tags = issue?.tags ?? task.tags;
  const project = projectName.length > 0 ? projectName : task.project || task.projectKey;
  const isEpic = issue?.isEpic ?? task.isEpic;

  const section = (heading: string, children: ReactNode, count?: number) => (
    <View style={styles.detailSection}>
      <View style={styles.detailSectionHead}>
        <Text style={styles.detailSectionTitle}>{heading}</Text>
        {count === undefined ? null : (
          <Text style={styles.detailSectionCount}>· {count}</Text>
        )}
      </View>
      {children}
    </View>
  );

  const renderIssue = (data: AvenIssue) => {
    const { rows: metadataRows, links } = partitionMetadata(data.metadata);
    const deps = data.dependencies;
    const hasDeps =
      deps.dependsOn.length > 0 ||
      deps.blocks.length > 0 ||
      data.blockedBy > 0 ||
      data.blocks > 0;

    return (
      <>
        {error === null ? null : (
          <View style={styles.detailErrorBanner}>
            <Text style={styles.detailErrorBannerText}>{error}</Text>
          </View>
        )}

        {metadataRows.length > 0
          ? section(
              "Metadata",
              <View style={styles.detailKvTable}>
                {metadataRows.map(([key, value], index) => (
                  <View
                    key={key}
                    style={[styles.detailKvRow, index === 0 && styles.detailKvRowFirst]}
                  >
                    <Text style={styles.detailKvKey} numberOfLines={1}>
                      {key}
                    </Text>
                    <Text style={styles.detailKvValue}>{value}</Text>
                  </View>
                ))}
              </View>,
            )
          : null}

        {links.length > 0
          ? section(
              "Links",
              <View style={styles.detailKvTable}>
                {links.map(([key, value], index) => (
                  <View
                    key={key}
                    style={[styles.detailKvRow, index === 0 && styles.detailKvRowFirst]}
                  >
                    <Text style={styles.detailKvKey} numberOfLines={1}>
                      {key}
                    </Text>
                    <Text
                      accessibilityRole="link"
                      style={styles.detailKvLink}
                      onPress={() => onOpenLink(value)}
                    >
                      {value.replace(/^https?:\/\//i, "")}
                    </Text>
                  </View>
                ))}
              </View>,
            )
          : null}

        {section(
          "Description",
          data.description.trim().length > 0 ? (
            <View style={styles.mdBox}>
              <MarkdownBody
                source={data.description}
                theme={theme}
                compact={compact}
                onOpenLink={onOpenLink}
              />
            </View>
          ) : (
            <Text style={styles.detailPlaceholder}>No description.</Text>
          ),
        )}

        {hasDeps
          ? section(
              "Dependencies",
              <>
                {deps.dependsOn.length > 0 || data.blockedBy > 0 ? (
                  <>
                    <Text style={styles.detailSubhead}>
                      Blocked by{deps.dependsOnOpen > 0 ? ` · ${deps.dependsOnOpen} open` : ""}
                    </Text>
                    {deps.dependsOn.length > 0 ? (
                      <View style={styles.detailTaskList}>
                        {deps.dependsOn.map((item, index) => {
                          const openable = !item.deleted && canOpenTask(item.ref);
                          return (
                            <DetailTaskRow
                              key={item.id}
                              theme={theme}
                              compact={compact}
                              title={item.title}
                              refText={item.ref}
                              status={item.status}
                              priority={item.priority}
                              muted={item.deleted}
                              unresolved={item.unresolved}
                              first={index === 0}
                              onPress={openable ? () => onOpenTask(item.ref) : undefined}
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </>
                ) : null}
                {deps.blocks.length > 0 || data.blocks > 0 ? (
                  <>
                    <Text style={styles.detailSubhead}>
                      Blocks{deps.blocksOpen > 0 ? ` · ${deps.blocksOpen} open` : ""}
                    </Text>
                    {deps.blocks.length > 0 ? (
                      <View style={styles.detailTaskList}>
                        {deps.blocks.map((item, index) => {
                          const openable = !item.deleted && canOpenTask(item.ref);
                          return (
                            <DetailTaskRow
                              key={item.id}
                              theme={theme}
                              compact={compact}
                              title={item.title}
                              refText={item.ref}
                              status={item.status}
                              priority={item.priority}
                              muted={item.deleted}
                              unresolved={item.unresolved}
                              first={index === 0}
                              onPress={openable ? () => onOpenTask(item.ref) : undefined}
                            />
                          );
                        })}
                      </View>
                    ) : null}
                  </>
                ) : null}
              </>,
            )
          : null}

        {isEpic || data.epicChildren.length > 0
          ? section(
              "Tasks",
              data.epicChildren.length > 0 ? (
                <View style={styles.detailTaskList}>
                  {data.epicChildren.map((child, index) => {
                    const openable = canOpenTask(child.ref);
                    return (
                      <DetailTaskRow
                        key={child.id}
                        theme={theme}
                        compact={compact}
                        title={child.title}
                        refText={child.ref}
                        status={child.status}
                        priority={child.priority}
                        first={index === 0}
                        onPress={openable ? () => onOpenTask(child.ref) : undefined}
                      />
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.detailPlaceholder}>No tasks in this epic.</Text>
              ),
              data.epicChildren.length,
            )
          : null}

        {data.notes.length > 0
          ? section(
              "Notes",
              <>
                {data.notes.map((note, index) => {
                  const age = formatAge(note.createdAt, nowSeconds);
                  const when = age === "now" ? "just now" : `${age} ago`;
                  return (
                    <View
                      key={note.id.length > 0 ? note.id : `${note.createdAt}-${index}`}
                      style={styles.detailNote}
                    >
                      <Text
                        style={styles.detailNoteWhen}
                        accessibilityLabel={formatDateLabel(note.createdAt)}
                      >
                        {when}
                      </Text>
                      <MarkdownBody
                        source={note.body}
                        theme={theme}
                        compact={compact}
                        onOpenLink={onOpenLink}
                      />
                    </View>
                  );
                })}
              </>,
              data.notes.length,
            )
          : null}

        {data.related.length > 0
          ? section(
              "Related",
              <View style={styles.detailRelatedList}>
                {data.related.map((item) => {
                  const openable = !item.deleted && canOpenTask(item.ref);
                  return (
                    <DetailTaskRow
                      key={item.id}
                      theme={theme}
                      compact={compact}
                      title={item.title}
                      refText={item.ref}
                      status={item.status}
                      priority={item.priority}
                      muted={item.deleted}
                      plain
                      onPress={openable ? () => onOpenTask(item.ref) : undefined}
                    />
                  );
                })}
              </View>,
              data.related.length,
            )
          : null}

        {data.attachments.length > 0
          ? section(
              "Attachments",
              <DetailAttachments
                theme={theme}
                compact={compact}
                attachments={data.attachments}
                workspace={workspace}
                onOpenPreview={onPreviewAttachment}
              />,
              data.attachments.length,
            )
          : null}

        {section(
          "Dates",
          <View style={styles.detailDateGrid}>
            <View style={styles.detailDateRow}>
              <Text style={styles.detailDateLabel}>Created</Text>
              <Text style={styles.detailDateValue}>{formatDateLabel(data.createdAt)}</Text>
            </View>
            <View style={styles.detailDateRow}>
              <Text style={styles.detailDateLabel}>Updated</Text>
              <Text style={styles.detailDateValue}>
                {formatDateLabel(data.updatedAt)} ·{" "}
                {formatAge(data.updatedAt, nowSeconds) === "now"
                  ? "just now"
                  : `${formatAge(data.updatedAt, nowSeconds)} ago`}
              </Text>
            </View>
            {data.availableAt === null ? null : (
              <View style={styles.detailDateRow}>
                <Text style={styles.detailDateLabel}>Available</Text>
                <Text style={styles.detailDateValue}>
                  {formatDateLabel(data.availableAt)}
                </Text>
              </View>
            )}
            {data.dueOn === null ? null : (
              <View style={styles.detailDateRow}>
                <Text style={styles.detailDateLabel}>Due</Text>
                <Text style={styles.detailDateValue}>{formatDateLabel(data.dueOn)}</Text>
              </View>
            )}
          </View>,
        )}
      </>
    );
  };

  return (
    <>
      <View style={styles.detailTop}>
        <View style={styles.detailBreadcrumb}>
          <View
            style={[
              styles.detailBreadcrumbDot,
              { backgroundColor: projectColor(task.projectKey, tokens.dark) },
            ]}
          />
          <Text style={styles.detailBreadcrumbProject} numberOfLines={1}>
            {project}
          </Text>
          <Text style={styles.detailBreadcrumbSep}>›</Text>
          {epic === null ? (
            <Text style={[styles.detailBreadcrumbEpic, styles.detailBreadcrumbEpicMuted]}>
              no epic
            </Text>
          ) : canOpenTask(epic.ref) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open epic ${epic.title}`}
              onPress={() => onOpenTask(epic.ref)}
              style={({ pressed }) => [
                styles.detailBreadcrumbEpicPress,
                pressed && styles.detailBreadcrumbEpicPressed,
              ]}
            >
              <Text style={styles.detailBreadcrumbEpic} numberOfLines={1}>
                {epic.title}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.detailBreadcrumbEpic} numberOfLines={1}>
              {epic.title}
            </Text>
          )}
        </View>
        <Text accessibilityRole="header" style={styles.detailTitle}>
          {title}
        </Text>
        <View style={styles.detailChips}>
          {tags.map((tag) => (
            <View key={`tag-${tag}`} style={styles.chip}>
              <Text style={[styles.chipText, styles.chipTagText]}>{tag}</Text>
            </View>
          ))}
          {labels.map((label) => (
            <View key={`label-${label}`} style={styles.chip}>
              <Text style={[styles.chipText, styles.chipTagText]}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove label ${label}`}
                accessibilityState={{ disabled: labelsDisabled }}
                disabled={labelsDisabled}
                hitSlop={6}
                onPress={() => onRemoveLabel(label)}
                style={({ pressed }) => [
                  styles.chipRemove,
                  pressed && !labelsDisabled && styles.chipRemovePressed,
                  labelsDisabled && styles.chipRemoveDisabled,
                ]}
              >
                <Icon name="X" size={10} color={tokens.faint} />
              </Pressable>
            </View>
          ))}
          <LabelEditor
            theme={theme}
            compact={compact}
            open={labelsOpen}
            onOpenChange={onLabelsOpenChange}
            labels={labels}
            disabled={labelsDisabled}
            saving={labelsSaving}
            workspace={workspace}
            onApply={onApplyLabels}
          />
        </View>
      </View>

      {issue !== null ? (
        renderIssue(issue)
      ) : error !== null ? (
        <View style={styles.detailStateCard}>
          <View style={styles.errorTitle}>
            <Icon name="AlertTriangle" size={16} color={tokens.bad} />
            <Text style={styles.errorTitleText}>Could not load task details</Text>
          </View>
          <Text style={styles.errorBody} selectable>
            {error}
          </Text>
          <View style={styles.errorActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading task details"
              onPress={onRetry}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && { backgroundColor: tokens.fillH },
              ]}
            >
              <Text style={styles.primaryButtonText}>Retry</Text>
            </Pressable>
          </View>
        </View>
      ) : loading ? (
        <View style={styles.detailLoading}>
          <ActivityIndicator size="small" color={tokens.accent} />
          <Text style={styles.detailLoadingText}>Loading task details…</Text>
        </View>
      ) : null}
    </>
  );
}

