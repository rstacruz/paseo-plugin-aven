import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { copyText, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, View } from "react-native";
import { avenIssue, type AvenIssue } from "../../shared/contract";
import type { Task } from "../../shared/types";
import { avenErrorText } from "../list/format";
import { createAvenStyles } from "../theme/styles";
import { AttachmentLightbox, type AttachmentPreview } from "./attachments";
import { DetailBody } from "./detail-body";
import { DetailHeader } from "./detail-header";
import { listenForEscape, trackPointerOnDocument } from "./web";

const DEFAULT_DETAIL_WIDTH = 480;
const MIN_DETAIL_WIDTH = 320;
const LIST_KEEP_WIDTH = 180;
const FALLBACK_CONTAINER_WIDTH = 960;

function panelWidthFor(fraction: number | null, containerWidth: number | null) {
  const basis =
    containerWidth !== null && containerWidth > 0 ? containerWidth : FALLBACK_CONTAINER_WIDTH;
  const min = Math.min(MIN_DETAIL_WIDTH, basis);
  const max = Math.max(min, Math.min(basis, basis - LIST_KEEP_WIDTH));
  const desired = fraction === null ? DEFAULT_DETAIL_WIDTH : fraction * basis;
  return Math.round(Math.min(max, Math.max(min, desired)));
}

export interface AvenDetailPanelProps {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly task: Task;
  readonly epicTask: Task | null;
  readonly projectName: string;
  readonly nowMs: number;
  readonly workspace?: string;
  readonly initialIssue: AvenIssue | null;
  readonly widthFraction: number | null;
  readonly containerWidth: number | null;
  /** Opens the Start agent dialog for this task. */
  readonly onStartAgent?: () => void;
  onIssueLoaded(issue: AvenIssue): void;
  onWidthFractionChange(fraction: number): void;
  onClose(): void;
  onOpenTask(ref: string): void;
  canOpenTask(ref: string): boolean;
}

export function AvenDetailPanel({
  theme,
  compact,
  task,
  epicTask,
  projectName,
  nowMs,
  workspace,
  initialIssue,
  widthFraction,
  containerWidth,
  onStartAgent,
  onIssueLoaded,
  onWidthFractionChange,
  onClose,
  onOpenTask,
  canOpenTask,
}: AvenDetailPanelProps) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const fetchIssue = useRpc(avenIssue);
  const toast = useToast();

  const [issue, setIssue] = useState<AvenIssue | null>(initialIssue);
  const [loading, setLoading] = useState(initialIssue === null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localFraction, setLocalFraction] = useState<number | null>(widthFraction);
  const [resizing, setResizing] = useState(false);
  const [preview, setPreview] = useState<AttachmentPreview | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const issueRef = useRef<AvenIssue | null>(initialIssue);
  const previewRef = useRef<AttachmentPreview | null>(preview);
  previewRef.current = preview;
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const requestRef = useRef(0);
  const onIssueLoadedRef = useRef(onIssueLoaded);
  onIssueLoadedRef.current = onIssueLoaded;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    const hasIssue = issueRef.current !== null;
    setError(null);
    if (hasIssue) setRefreshing(true);
    else setLoading(true);
    try {
      const input = workspace ? { ref: task.ref, workspace } : { ref: task.ref };
      const result = await fetchIssue(input);
      if (requestId !== requestRef.current) return;
      issueRef.current = result;
      setIssue(result);
      onIssueLoadedRef.current(result);
    } catch (reason) {
      if (requestId !== requestRef.current) return;
      setError(avenErrorText(reason instanceof Error ? reason : String(reason)));
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [fetchIssue, task.ref, workspace]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (preview === null || issue === null) return;
    if (issue.attachments.some((attachment) => attachment.attachmentId === preview.attachmentId)) {
      return;
    }
    setPreview(null);
  }, [issue, preview]);

  useEffect(
    () =>
      listenForEscape(() => {
        if (menuOpenRef.current) {
          setMenuOpen(false);
          return;
        }
        if (previewRef.current !== null) {
          setPreview(null);
          return;
        }
        onCloseRef.current();
      }),
    [],
  );

  const copyRef = useCallback(() => {
    const ref = issueRef.current?.ref ?? task.ref;
    void copyText(ref).then(
      () => toast.show(`Copied ${ref}`, { variant: "success" }),
      () => toast.error("Could not copy task ref"),
    );
  }, [task.ref, toast]);

  const openLink = useCallback((url: string) => {
    void openExternalUrl(url);
  }, []);

  const draggingRef = useRef(false);
  const dragStartRef = useRef<{ width: number; basis: number } | null>(null);
  const latestFractionRef = useRef<number | null>(null);
  const stopTrackingRef = useRef<() => void>(() => {});
  const containerWidthRef = useRef(containerWidth);
  containerWidthRef.current = containerWidth;
  const localFractionRef = useRef(localFraction);
  localFractionRef.current = localFraction;
  const onWidthRef = useRef(onWidthFractionChange);
  onWidthRef.current = onWidthFractionChange;
  const applyDeltaRef = useRef<(dx: number) => void>(() => {});
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!draggingRef.current) setLocalFraction(widthFraction);
  }, [widthFraction]);

  useEffect(() => () => stopTrackingRef.current(), []);

  const applyResizeDelta = (dx: number) => {
    const start = dragStartRef.current;
    if (start === null) return;
    const min = Math.min(MIN_DETAIL_WIDTH, start.basis);
    const max = Math.max(min, Math.min(start.basis, start.basis - LIST_KEEP_WIDTH));
    const next = Math.min(max, Math.max(min, start.width - dx));
    const fraction = next / start.basis;
    latestFractionRef.current = fraction;
    setLocalFraction(fraction);
  };

  const finishResize = () => {
    if (dragStartRef.current === null) return;
    dragStartRef.current = null;
    draggingRef.current = false;
    stopTrackingRef.current();
    stopTrackingRef.current = () => {};
    setResizing(false);
    if (latestFractionRef.current !== null) {
      onWidthRef.current(Math.min(1, Math.max(0, latestFractionRef.current)));
    }
  };

  applyDeltaRef.current = applyResizeDelta;
  finishRef.current = finishResize;

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (event) => {
          const measured = containerWidthRef.current;
          const basis =
            measured !== null && measured > 0 ? measured : FALLBACK_CONTAINER_WIDTH;
          const width = panelWidthFor(localFractionRef.current, measured);
          const x = event.nativeEvent.pageX;
          dragStartRef.current = { width, basis };
          draggingRef.current = true;
          latestFractionRef.current = null;
          setResizing(true);
          stopTrackingRef.current = trackPointerOnDocument(
            (clientX) => applyDeltaRef.current(clientX - x),
            () => finishRef.current(),
          );
        },
        onPanResponderMove: (_event, gesture) => applyDeltaRef.current(gesture.dx),
        onPanResponderRelease: () => finishRef.current(),
        onPanResponderTerminate: () => finishRef.current(),
      }),
    [],
  );

  const panelWidth = compact ? null : panelWidthFor(localFraction, containerWidth);
  const busy = loading || refreshing;

  return (
    <>
      {compact ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details"
          onPress={onClose}
          style={styles.detailScrim}
        />
      )}
      <View
        accessibilityLabel="Task details"
        style={[
          styles.detailPanel,
          compact && styles.detailPanelCompact,
          panelWidth === null ? null : { width: panelWidth },
        ]}
      >
        {!compact && menuOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close actions menu"
            onPress={() => setMenuOpen(false)}
            style={styles.detailMenuScrim}
          />
        ) : null}
        {compact ? null : (
          <View
            accessibilityRole="adjustable"
            accessibilityLabel="Resize task details"
            accessibilityHint="Drag left to widen, right to narrow"
            style={styles.detailResizeHandle}
            {...responder.panHandlers}
          >
            <View
              style={[styles.detailResizeGrip, resizing && styles.detailResizeGripActive]}
            />
          </View>
        )}
        <DetailHeader
          theme={theme}
          compact={compact}
          refText={issue?.ref ?? task.ref}
          priority={issue?.priority ?? task.priority}
          status={issue?.status ?? task.status}
          busy={busy}
          menuOpen={menuOpen}
          onMenuOpenChange={setMenuOpen}
          onStartAgent={onStartAgent}
          onRefresh={() => void load()}
          onClose={onClose}
          onCopyRef={copyRef}
        />
        <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailBody}>
          <DetailBody
            theme={theme}
            compact={compact}
            task={task}
            epicTask={epicTask}
            issue={issue}
            projectName={projectName}
            workspace={workspace}
            loading={loading}
            error={error}
            nowSeconds={Math.floor(nowMs / 1000)}
            onOpenTask={onOpenTask}
            canOpenTask={canOpenTask}
            onOpenLink={openLink}
            onRetry={() => void load()}
            onPreviewAttachment={setPreview}
          />
        </ScrollView>
      </View>
      {preview === null ? null : (
        <AttachmentLightbox
          theme={theme}
          compact={compact}
          preview={preview}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}
