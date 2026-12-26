import { unixSeconds } from "../../shared/queue";

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

export function formatAgeSeconds(seconds: number) {
  const value = Math.max(0, seconds);
  if (value < MINUTE) return "now";
  if (value < HOUR) return `${Math.max(1, Math.round(value / MINUTE))}m`;
  if (value < DAY) return `${Math.max(1, Math.round(value / HOUR))}h`;
  return `${Math.max(1, Math.round(value / DAY))}d`;
}

export function formatAge(updatedAt: string | null | undefined, nowSeconds: number) {
  const at = unixSeconds(updatedAt?.trim() ?? "");
  if (at === null) return "now";
  return formatAgeSeconds(nowSeconds - at);
}

export function formatElapsedSeconds(seconds: number) {
  if (Math.max(0, seconds) < MINUTE) return "just now";
  return formatAgeSeconds(seconds);
}

export function formatRemaining(seconds: number) {
  const value = Math.max(1, seconds);
  if (value < MINUTE) return "1m";
  if (value < HOUR) return `${Math.max(1, Math.round(value / MINUTE))}m`;
  if (value < DAY) return `${Math.max(1, Math.round(value / HOUR))}h`;
  return `${Math.max(1, Math.round(value / DAY))}d`;
}

export function formatAsOf(generatedAt: string | null | undefined, nowMs: number) {
  const time = generatedAt ? Date.parse(generatedAt) : Number.NaN;
  if (Number.isNaN(time)) return { label: "as of —", full: null };
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - time) / 1000));
  const full = new Date(time).toLocaleString();
  if (elapsedSeconds < MINUTE) return { label: "as of just now", full };
  if (elapsedSeconds < HOUR) {
    return { label: `as of ${Math.round(elapsedSeconds / MINUTE)}m ago`, full };
  }
  if (elapsedSeconds < DAY) {
    return { label: `as of ${Math.round(elapsedSeconds / HOUR)}h ago`, full };
  }
  const date = new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { label: `as of ${date}`, full };
}

function isPresentString(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

interface ErrorWithStderr {
  readonly stderr?: string;
  readonly data?: { readonly stderr?: string };
}

function extractStderr(error: Error) {
  if (!("stderr" in error) && !("data" in error)) return null;
  const holder = error as Error & ErrorWithStderr;
  if (isPresentString(holder.stderr)) return holder.stderr.trim();
  if (holder.data !== undefined && isPresentString(holder.data.stderr)) {
    return holder.data.stderr.trim();
  }
  return null;
}

export function avenErrorText(reason: string | Error) {
  if (reason instanceof Error) {
    const stderr = extractStderr(reason);
    if (stderr !== null && !reason.message.includes(stderr)) {
      return `${reason.message}\n${stderr}`;
    }
    return reason.message;
  }
  return reason;
}
