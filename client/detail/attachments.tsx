import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { copyText, Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import {
  avenAttachment,
  type AvenAttachmentInput,
  type AvenAttachmentPayload,
  type AvenIssueAttachment,
} from "../../shared/contract";
import { createAvenStyles } from "../theme/styles";
import { avenTokens } from "../theme/tokens";
import {
  attachmentAspectRatio,
  attachmentDataUri,
  attachmentDimensionsLabel,
  attachmentDisplayName,
  attachmentPreviewKey,
  formatAttachmentMeta,
  formatByteSize,
  isImageAttachment,
} from "./format";
import { downloadBase64File } from "./web";

type AttachmentLoader = (input: AvenAttachmentInput) => Promise<AvenAttachmentPayload>;

type ImageState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly uri: string }
  | { readonly status: "error"; readonly message: string };

export interface AttachmentPreview {
  readonly attachmentId: string;
  readonly uri: string;
  readonly filename: string;
  readonly altText: string | null;
  readonly width: number | null;
  readonly height: number | null;
}

const previewCache = new Map<string, string>();
const previewRequests = new Map<string, Promise<string>>();

function loadPreview(load: AttachmentLoader, attachmentId: string, workspace?: string) {
  const key = attachmentPreviewKey(attachmentId, workspace);
  const cached = previewCache.get(key);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = previewRequests.get(key);
  if (pending !== undefined) return pending;
  const input: AvenAttachmentInput = workspace ? { attachmentId, workspace } : { attachmentId };
  const request = load(input)
    .then((payload) => {
      const uri = attachmentDataUri(payload);
      previewCache.set(key, uri);
      return uri;
    })
    .finally(() => {
      previewRequests.delete(key);
    });
  previewRequests.set(key, request);
  return request;
}

function AttachmentImageCard({
  theme,
  compact,
  attachment,
  workspace,
  onOpenPreview,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly attachment: AvenIssueAttachment;
  readonly workspace?: string;
  onOpenPreview(preview: AttachmentPreview): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const fetchAttachment = useRpc(avenAttachment);
  const previewKey = attachmentPreviewKey(attachment.attachmentId, workspace);
  const [imageState, setImageState] = useState<ImageState>(() => {
    if (!attachment.hasBlob) return { status: "error", message: "Image blob is missing" };
    const cached = previewCache.get(previewKey);
    return cached !== undefined
      ? { status: "ready", uri: cached }
      : { status: "loading" };
  });
  const [decodeFailed, setDecodeFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setDecodeFailed(false);
    if (!attachment.hasBlob) {
      setImageState({ status: "error", message: "Image blob is missing" });
      return () => {
        active = false;
      };
    }
    const cached = previewCache.get(previewKey);
    if (cached !== undefined) {
      setImageState({ status: "ready", uri: cached });
      return () => {
        active = false;
      };
    }
    setImageState({ status: "loading" });
    void loadPreview(fetchAttachment, attachment.attachmentId, workspace).then(
      (uri) => {
        if (active) setImageState({ status: "ready", uri });
      },
      (reason) => {
        if (!active) return;
        setImageState({
          status: "error",
          message: reason instanceof Error ? reason.message : String(reason),
        });
      },
    );
    return () => {
      active = false;
    };
  }, [fetchAttachment, attachment.attachmentId, attachment.hasBlob, previewKey, workspace]);

  const name = attachmentDisplayName(attachment);
  const altText = attachment.altText?.trim() ?? "";
  const label = altText.length > 0 ? altText : name;
  const imageMeta = [
    attachmentDimensionsLabel(attachment.width, attachment.height),
    formatByteSize(attachment.byteSize),
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(" · ");
  const ratio = attachmentAspectRatio(attachment.width, attachment.height);
  const ready = imageState.status === "ready" && !decodeFailed;

  let frameContent;
  if (ready && imageState.status === "ready") {
    frameContent = (
      <Image
        source={{ uri: imageState.uri }}
        style={styles.attachmentImage}
        resizeMode="contain"
        accessibilityLabel={label}
        onError={() => setDecodeFailed(true)}
      />
    );
  } else if (imageState.status === "error" || decodeFailed) {
    frameContent = (
      <View
        style={styles.attachmentPlaceholder}
        accessibilityLabel={`Image unavailable: ${name}`}
      >
        <Icon name="AlertTriangle" size={16} color={tokens.faint} />
        <Text style={styles.attachmentPlaceholderText}>Image unavailable</Text>
      </View>
    );
  } else {
    frameContent = (
      <View style={styles.attachmentPlaceholder} accessibilityLabel={`Loading ${name}`}>
        <ActivityIndicator size="small" color={tokens.accent} />
        <Text style={styles.attachmentPlaceholderText}>Loading image…</Text>
      </View>
    );
  }

  const cardContent = (
    <>
      <View style={[styles.attachmentFrame, { aspectRatio: ratio }]}>{frameContent}</View>
      <View style={styles.attachmentCaption}>
        <Text style={styles.attachmentName} numberOfLines={1}>
          {name}
        </Text>
        {altText.length > 0 && altText !== name ? (
          <Text style={styles.attachmentAlt} numberOfLines={2}>
            {altText}
          </Text>
        ) : null}
        <Text style={styles.attachmentMeta} numberOfLines={1}>
          {imageMeta}
        </Text>
      </View>
    </>
  );

  if (!ready || imageState.status !== "ready") {
    return (
      <View style={styles.attachmentCard} accessibilityLabel={`${name}, ${imageMeta}`}>
        {cardContent}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Enlarge image ${name}${altText.length > 0 && altText !== name ? ` — ${altText}` : ""}`}
      onPress={() =>
        onOpenPreview({
          attachmentId: attachment.attachmentId,
          uri: imageState.uri,
          filename: name,
          altText: attachment.altText,
          width: attachment.width,
          height: attachment.height,
        })
      }
      style={({ pressed }) => [
        styles.attachmentCard,
        pressed && styles.attachmentCardPressed,
      ]}
    >
      {cardContent}
    </Pressable>
  );
}

export function DetailAttachments({
  theme,
  compact,
  attachments,
  workspace,
  onOpenPreview,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly attachments: readonly AvenIssueAttachment[];
  readonly workspace?: string;
  onOpenPreview(preview: AttachmentPreview): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const fetchAttachment = useRpc(avenAttachment);
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const images = attachments.filter((attachment) => isImageAttachment(attachment.mediaType));
  const files = attachments.filter((attachment) => !isImageAttachment(attachment.mediaType));

  const downloadFile = async (attachment: AvenIssueAttachment) => {
    if (busyId !== null) return;
    const name = attachmentDisplayName(attachment);
    setBusyId(attachment.attachmentId);
    try {
      const payload = await fetchAttachment({
        attachmentId: attachment.attachmentId,
        allowNonImage: true,
        ...(workspace !== undefined && { workspace }),
      });
      if (downloadBase64File(payload, name)) {
        toast.show(`Downloaded ${name}`, { variant: "success" });
        return;
      }
      const command = `aven attachment get ${attachment.attachmentId} --output ${JSON.stringify(name)}${workspace === undefined ? "" : ` --workspace ${workspace}`}`;
      await copyText(command);
      toast.show("Download unavailable here; copied the aven command.", { variant: "info" });
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusyId((current) => (current === attachment.attachmentId ? null : current));
    }
  };

  return (
    <View style={styles.detailAttachmentBlock}>
      {images.length > 0 ? (
        <View style={styles.attachmentGallery}>
          {images.map((attachment) => (
            <AttachmentImageCard
              key={`${workspace ?? ""}:${attachment.attachmentId}`}
              theme={theme}
              compact={compact}
              attachment={attachment}
              workspace={workspace}
              onOpenPreview={onOpenPreview}
            />
          ))}
        </View>
      ) : null}
      {files.length > 0 ? (
        <View style={styles.detailAttachmentList}>
          {files.map((attachment, index) => {
            const name = attachmentDisplayName(attachment);
            const meta = formatAttachmentMeta(attachment);
            const busy = busyId === attachment.attachmentId;
            return (
              <Pressable
                key={attachment.attachmentId}
                accessibilityRole="button"
                accessibilityLabel={`Download ${name}, ${meta}`}
                accessibilityState={{ busy, disabled: busy }}
                disabled={busy}
                onPress={() => void downloadFile(attachment)}
                style={({ pressed }) => [
                  styles.detailAttachmentRow,
                  index === 0 && styles.detailAttachmentRowFirst,
                  (pressed || busy) && styles.detailAttachmentRowPressed,
                ]}
              >
                <Icon name="FileText" size={13} color={tokens.muted} />
                <Text style={styles.detailAttachmentName} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.detailAttachmentMeta} numberOfLines={1}>
                  {meta}
                </Text>
                {busy ? (
                  <ActivityIndicator size="small" color={tokens.muted} />
                ) : (
                  <Icon name="Download" size={12} color={tokens.muted} />
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function AttachmentLightbox({
  theme,
  compact,
  preview,
  onClose,
}: {
  readonly theme: PluginTheme;
  readonly compact: boolean;
  readonly preview: AttachmentPreview;
  onClose(): void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const tokens = useMemo(() => avenTokens(theme), [theme]);
  const altText = preview.altText?.trim() ?? "";
  const caption = [
    preview.filename,
    altText.length > 0 && altText !== preview.filename ? altText : null,
    attachmentDimensionsLabel(preview.width, preview.height),
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(" · ");

  return (
    <View
      role="dialog"
      aria-modal
      accessibilityViewIsModal
      accessibilityLabel="Attachment preview"
      style={styles.lightbox}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close image preview"
        onPress={onClose}
        style={styles.lightboxBackdrop}
      />
      <View style={styles.lightboxBody} pointerEvents="box-none">
        <Image
          source={{ uri: preview.uri }}
          style={styles.lightboxImage}
          resizeMode="contain"
          accessibilityLabel={altText.length > 0 ? altText : preview.filename}
        />
        {caption.length > 0 ? (
          <Text style={styles.lightboxCaption} numberOfLines={2}>
            {caption}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close image preview"
        onPress={onClose}
        style={({ pressed }) => [
          styles.lightboxClose,
          pressed && styles.lightboxClosePressed,
        ]}
      >
        <Icon name="X" size={16} color={tokens.ink} />
      </Pressable>
    </View>
  );
}
