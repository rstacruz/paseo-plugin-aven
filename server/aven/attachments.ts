import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { AvenErrorCode, AvenErrorData } from "../../shared/types";
import { AvenError, runAven, type RunAvenOptions, type RunAvenResult } from "./run";

/** Images above this size are rejected before their bytes are read or returned. */
export const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024;

export interface AttachmentData {
  readonly encoding: "base64";
  readonly mimeType: string;
  readonly content: string;
  readonly filename: string | null;
  readonly altText: string | null;
  readonly width: number | null;
  readonly height: number | null;
}

export interface AttachmentRunnerInput {
  readonly attachmentId: string;
  readonly outputPath: string;
  readonly workspace?: string;
}

export type AttachmentRunner = (input: AttachmentRunnerInput) => Promise<RunAvenResult>;

export interface CachedAttachmentContent {
  readonly mimeType: string;
  readonly content: string;
  readonly byteSize: number;
}

export interface AttachmentFetchOptions extends Omit<RunAvenOptions, "label"> {
  readonly runner?: AttachmentRunner;
  readonly tempRoot?: string;
  readonly maxBytes?: number;
  readonly label?: string;
  readonly contentCache?: ReadonlyMap<string, CachedAttachmentContent>;
  readonly workspace?: string | null;
  readonly allowNonImage?: boolean;
}

export type AttachmentResult =
  | {
      readonly ok: true;
      readonly attachment: AttachmentData;
      readonly sha256: string;
      readonly byteSize: number;
    }
  | { readonly ok: false; readonly error: AvenError };

const flagSchema = z.union([z.number(), z.boolean()]);

const attachmentMetadataSchema = z.object({
  attachment_id: z.string().optional(),
  task_id: z.string().optional(),
  sha256: z.string().optional(),
  byte_size: z.number().int().nonnegative().optional().default(0),
  media_type: z.string(),
  filename: z.string().nullable().optional(),
  alt_text: z.string().nullable().optional(),
  width: z.number().int().nullable().optional(),
  height: z.number().int().nullable().optional(),
  deleted: flagSchema.optional(),
  has_blob: flagSchema.optional(),
});

function fail(
  code: AvenErrorCode,
  message: string,
  extras: { readonly stderr?: string; readonly exitCode?: number } = {},
): AttachmentResult {
  const trimmed = extras.stderr?.trim();
  const data: AvenErrorData = { code, message };
  if (trimmed) data.stderr = trimmed;
  if (extras.exitCode !== undefined) data.exitCode = extras.exitCode;
  return { ok: false, error: new AvenError(data) };
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isNotFound(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function classifyCliError(error: AvenError, attachmentId: string): AvenError {
  if (error.code !== "exit") return error;
  const stderr = error.stderr ?? error.message;
  if (/error attachment-not-found\b/.test(stderr)) {
    return new AvenError({
      code: "not-found",
      message: `Attachment ${attachmentId} was not found.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error attachment-deleted\b/.test(stderr)) {
    return new AvenError({
      code: "not-found",
      message: `Attachment ${attachmentId} was deleted.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  if (/error attachment-blob-missing\b/.test(stderr)) {
    return new AvenError({
      code: "missing-blob",
      message: `Attachment ${attachmentId} is missing its stored image bytes.`,
      stderr: error.stderr,
      exitCode: error.exitCode,
    });
  }
  return error;
}

function runAttachmentCli(
  attachmentId: string,
  outputPath: string,
  workspace: string | undefined,
  options: AttachmentFetchOptions,
) {
  const args = ["attachment", "get", attachmentId, "--output", outputPath, "--json"];
  if (workspace !== undefined) args.push("--workspace", workspace);
  return runAven(args, {
    env: options.env,
    bin: options.bin,
    cwd: options.cwd,
    timeoutMs: options.timeoutMs,
    label: options.label ?? "aven attachment get",
  });
}

/** Fetches one image attachment's metadata and bytes through `aven attachment get`. */
export async function fetchAttachmentImage(
  attachmentIdInput: string,
  options: AttachmentFetchOptions = {},
): Promise<AttachmentResult> {
  const attachmentId = attachmentIdInput.trim();
  if (attachmentId.length === 0) {
    return fail("invalid-attachment", "An attachment id is required.");
  }
  const maxBytes = options.maxBytes ?? MAX_ATTACHMENT_BYTES;
  const workspace = options.workspace?.trim() || undefined;
  const allowNonImage = options.allowNonImage === true;

  let dir: string;
  try {
    dir = await mkdtemp(join(options.tempRoot ?? tmpdir(), "paseo-aven-attachment-"));
  } catch (error) {
    return fail(
      "unknown",
      `Could not create a temporary directory: ${errorText(error)}`,
    );
  }

  try {
    const outputPath = join(dir, "attachment.bin");
    const run =
      options.runner !== undefined
        ? await options.runner({ attachmentId, outputPath, workspace })
        : await runAttachmentCli(attachmentId, outputPath, workspace, options);
    if (!run.ok) return { ok: false, error: classifyCliError(run.error, attachmentId) };

    let parsed: z.output<typeof attachmentMetadataSchema>;
    try {
      const raw: unknown = JSON.parse(run.stdout);
      const result = attachmentMetadataSchema.safeParse(raw);
      if (!result.success) {
        return fail(
          "invalid-output",
          `aven attachment get returned unexpected output: ${result.error.message}`,
          { stderr: run.stderr },
        );
      }
      parsed = result.data;
    } catch (error) {
      return fail(
        "parse",
        `aven attachment get returned invalid JSON: ${errorText(error)}`,
        { stderr: run.stderr },
      );
    }

    const mimeType = parsed.media_type.trim();
    if (!allowNonImage && !/^image\/[a-z0-9.+-]+$/i.test(mimeType)) {
      return fail(
        "unsupported-media",
        `Attachment ${attachmentId} is not an image (${mimeType || "unknown type"}).`,
        { stderr: run.stderr },
      );
    }
    const resolvedMimeType = mimeType || "application/octet-stream";
    if (Boolean(parsed.deleted)) {
      return fail("not-found", `Attachment ${attachmentId} was deleted.`, {
        stderr: run.stderr,
      });
    }
    if (parsed.has_blob !== undefined && !parsed.has_blob) {
      return fail(
        "missing-blob",
        `Attachment ${attachmentId} has no stored ${allowNonImage ? "file" : "image"} bytes.`,
        { stderr: run.stderr },
      );
    }
    if (parsed.byte_size > maxBytes) {
      return fail(
        "too-large",
        `Attachment ${attachmentId} is ${parsed.byte_size} bytes, over the ${maxBytes}-byte limit.`,
      );
    }

    const metadataSha = parsed.sha256?.trim();
    const cachedContent = metadataSha ? options.contentCache?.get(metadataSha) : undefined;
    let sha256: string;
    let content: string;
    let byteSize: number;
    if (
      cachedContent !== undefined &&
      metadataSha !== undefined &&
      cachedContent.mimeType === resolvedMimeType
    ) {
      if (cachedContent.byteSize > maxBytes) {
        return fail(
          "too-large",
          `Attachment ${attachmentId} is ${cachedContent.byteSize} bytes, over the ${maxBytes}-byte limit.`,
        );
      }
      sha256 = metadataSha;
      content = cachedContent.content;
      byteSize = cachedContent.byteSize;
    } else {
      let fileSize: number;
      try {
        fileSize = (await stat(outputPath)).size;
      } catch (error) {
        if (isNotFound(error)) {
          return fail(
            "missing-blob",
            `Attachment ${attachmentId} has no ${allowNonImage ? "file" : "image"} bytes to read.`,
            { stderr: run.stderr },
          );
        }
        return fail(
          "invalid-output",
          `Could not read attachment ${attachmentId}: ${errorText(error)}`,
          { stderr: run.stderr },
        );
      }
      if (fileSize > maxBytes) {
        return fail(
          "too-large",
          `Attachment ${attachmentId} is ${fileSize} bytes, over the ${maxBytes}-byte limit.`,
        );
      }

      let bytes: Buffer;
      try {
        bytes = await readFile(outputPath);
      } catch (error) {
        if (isNotFound(error)) {
          return fail(
            "missing-blob",
            `Attachment ${attachmentId} has no ${allowNonImage ? "file" : "image"} bytes to read.`,
            { stderr: run.stderr },
          );
        }
        return fail(
          "invalid-output",
          `Could not read attachment ${attachmentId}: ${errorText(error)}`,
          { stderr: run.stderr },
        );
      }
      if (bytes.length > maxBytes) {
        return fail(
          "too-large",
          `Attachment ${attachmentId} is ${bytes.length} bytes, over the ${maxBytes}-byte limit.`,
        );
      }
      sha256 = metadataSha || createHash("sha256").update(bytes).digest("hex");
      content = bytes.toString("base64");
      byteSize = bytes.length;
    }

    const attachment: AttachmentData = {
      encoding: "base64",
      mimeType: resolvedMimeType,
      content,
      filename: parsed.filename?.trim() || null,
      altText: parsed.alt_text?.trim() || null,
      width: parsed.width ?? null,
      height: parsed.height ?? null,
    };
    return { ok: true, attachment, sha256, byteSize };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export interface AvenAttachmentServiceOptions extends AttachmentFetchOptions {}

export interface AttachmentServiceFetchOptions {
  readonly workspace?: string | null;
  readonly allowNonImage?: boolean;
}

/** Lazy attachment loader with a daemon-lifetime sha256 cache and per-id single-flight. */
export class AvenAttachmentService {
  private readonly options: AttachmentFetchOptions;
  private readonly byId = new Map<string, { attachment: AttachmentData; sha256: string }>();
  private readonly contentBySha256 = new Map<string, CachedAttachmentContent>();
  private readonly inFlight = new Map<string, Promise<AttachmentResult>>();

  constructor(options: AvenAttachmentServiceOptions = {}) {
    this.options = options;
  }

  async fetch(
    attachmentIdInput: string,
    options: AttachmentServiceFetchOptions = {},
  ): Promise<AttachmentResult> {
    const attachmentId = attachmentIdInput.trim();
    if (attachmentId.length === 0) {
      return fail("invalid-attachment", "An attachment id is required.");
    }
    const workspace = (options.workspace ?? this.options.workspace)?.trim() || undefined;
    const allowNonImage =
      options.allowNonImage ?? this.options.allowNonImage ?? false;
    const cacheKey = `${workspace ?? ""}\u0000${allowNonImage ? "file" : "image"}\u0000${attachmentId}`;
    const cached = this.byId.get(cacheKey);
    if (cached !== undefined) {
      return {
        ok: true,
        attachment: cached.attachment,
        sha256: cached.sha256,
        byteSize:
          this.contentBySha256.get(cached.sha256)?.byteSize ??
          Buffer.byteLength(cached.attachment.content, "base64"),
      };
    }

    const pending = this.inFlight.get(cacheKey);
    if (pending !== undefined) return pending;

    const load = fetchAttachmentImage(attachmentId, {
      ...this.options,
      workspace,
      allowNonImage,
      contentCache: this.contentBySha256,
    }).then((result) => {
      if (result.ok) {
        this.byId.set(cacheKey, {
          attachment: result.attachment,
          sha256: result.sha256,
        });
        this.contentBySha256.set(result.sha256, {
          mimeType: result.attachment.mimeType,
          content: result.attachment.content,
          byteSize: result.byteSize,
        });
      }
      return result;
    });
    this.inFlight.set(cacheKey, load);
    try {
      return await load;
    } finally {
      if (this.inFlight.get(cacheKey) === load) this.inFlight.delete(cacheKey);
    }
  }

  clear() {
    this.byId.clear();
    this.contentBySha256.clear();
    this.inFlight.clear();
  }
}
