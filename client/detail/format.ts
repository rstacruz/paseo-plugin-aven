const SIZE_UNITS = ["KiB", "MiB"] as const;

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

export function formatByteSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${SIZE_UNITS[0]}`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${SIZE_UNITS[1]}`;
}

/** Formats a date-only `yyyy-mm-dd` value or an ISO timestamp for the Dates section. */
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
