const SIZE_UNITS = ["KiB", "MiB"] as const;

const IMAGE_MEDIA_TYPE = /^image\/[^\s/]+$/i;
const DEFAULT_ATTACHMENT_ASPECT_RATIO = 16 / 10;

/** Splits metadata into plain key/value rows and http(s) link rows. */
export function partitionMetadata(metadata: Record<string, string>) {
  const rows: [string, string][] = [];
  const links: [string, string][] = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (/^https?:\/\/[^\s]+$/i.test(value.trim())) links.push([key, value]);
    else rows.push([key, value]);
  }
  return { rows, links };
}

export function isImageAttachment(mediaType: string) {
  return IMAGE_MEDIA_TYPE.test(mediaType.trim());
}

export function attachmentDisplayName(attachment: {
  readonly filename?: string | null;
  readonly mediaType: string;
}) {
  const filename = attachment.filename?.trim() ?? "";
  if (filename.length > 0) return filename;
  return isImageAttachment(attachment.mediaType) ? "Untitled image" : "Untitled attachment";
}

export function attachmentDimensionsLabel(width: number | null, height: number | null) {
  if (width === null || height === null || width <= 0 || height <= 0) return null;
  return `${width}×${height}`;
}

export function attachmentAspectRatio(width: number | null, height: number | null) {
  if (width === null || height === null || width <= 0 || height <= 0) {
    return DEFAULT_ATTACHMENT_ASPECT_RATIO;
  }
  return width / height;
}

export function attachmentDataUri(payload: {
  readonly mimeType: string;
  readonly content: string;
}) {
  return `data:${payload.mimeType};base64,${payload.content}`;
}

export function attachmentPreviewKey(attachmentId: string, workspace?: string | null) {
  const trimmed = workspace?.trim() ?? "";
  return trimmed.length > 0 ? `${trimmed}\u0000${attachmentId}` : attachmentId;
}

export function formatByteSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${SIZE_UNITS[0]}`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${SIZE_UNITS[1]}`;
}

/** Formats a date-only `yyyy-mm-dd` value or an ISO timestamp for the Dates section. */
export function formatAttachmentMeta(attachment: {
  readonly mediaType: string;
  readonly byteSize: number;
  readonly width?: number | null;
  readonly height?: number | null;
}) {
  const parts = [
    attachment.mediaType,
    attachmentDimensionsLabel(attachment.width ?? null, attachment.height ?? null),
    formatByteSize(attachment.byteSize),
  ].filter((part): part is string => part !== null && part.length > 0);
  return parts.join(" · ");
}

export function formatDateLabel(value: string | null | undefined) {
  const trimmed = value?.trim() ?? "";
  if (trimmed.length === 0) return "";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const date =
    dateOnly === null
      ? new Date(trimmed)
      : new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
