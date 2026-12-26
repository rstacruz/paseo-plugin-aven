import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { AvenErrorCode, AvenErrorData, ExportTables } from "../../shared/types";

export const DEFAULT_AVEN_TIMEOUT_MS = 15_000;

export class AvenError extends Error implements AvenErrorData {
  readonly code: AvenErrorCode;
  readonly stderr?: string;
  readonly exitCode?: number;

  constructor(data: AvenErrorData) {
    super(data.message);
    this.name = "AvenError";
    this.code = data.code;
    this.stderr = data.stderr;
    this.exitCode = data.exitCode;
  }

  toJSON(): AvenErrorData {
    return {
      code: this.code,
      message: this.message,
      stderr: this.stderr,
      exitCode: this.exitCode,
    };
  }
}

export type RunAvenResult =
  | { readonly ok: true; readonly stdout: string; readonly stderr: string }
  | { readonly ok: false; readonly error: AvenError };

export type ExportTablesResult =
  | { readonly ok: true; readonly tables: ExportTables }
  | { readonly ok: false; readonly error: AvenError };

export interface RunAvenOptions {
  /** Executable to run; defaults to AVEN_BIN, then `aven` from PATH. */
  readonly bin?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly cwd?: string;
  readonly timeoutMs?: number;
  /** Human label for error messages, eg `aven export`. */
  readonly label?: string;
}

export interface ExportTablesOptions extends RunAvenOptions {
  readonly workspace?: string | null;
  /** Parent directory for the temporary export file; defaults to os.tmpdir(). */
  readonly tempRoot?: string;
}

const flagSchema = z.union([z.number(), z.boolean()]);

const projectRowSchema = z.object({
  id: z.string(),
  key: z.string().optional(),
  name: z.string(),
  prefix: z.string(),
  deleted: flagSchema.optional(),
});

const taskRowSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  status: z.string(),
  priority: z.string(),
  is_epic: flagSchema.optional(),
  available_at: z.string().nullable().optional(),
  due_on: z.string().nullable().optional(),
  queue_activity_at: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted: flagSchema.optional(),
  source: z.string().optional(),
});

const exportTablesSchema = z.object({
  projects: z.array(projectRowSchema),
  tasks: z.array(taskRowSchema),
  metadata_fields: z
    .array(
      z.object({
        id: z.string(),
        key: z.string(),
      }),
    )
    .default([]),
  task_metadata: z
    .array(
      z.object({
        task_id: z.string(),
        field_id: z.string(),
        value: z.string(),
        created_at: z.string().optional(),
        updated_at: z.string().optional(),
      }),
    )
    .default([]),
  labels: z.array(z.object({ name: z.string() })).default([]),
  task_labels: z.array(z.object({ task_id: z.string(), label: z.string() })).default([]),
  notes: z
    .array(
      z.object({
        id: z.string().optional(),
        task_id: z.string(),
        body: z.string(),
        created_at: z.string(),
        change_id: z.string().optional(),
      }),
    )
    .default([]),
  task_epic_links: z
    .array(
      z.object({
        child_task_id: z.string(),
        epic_task_id: z.string(),
        created_at: z.string().optional(),
      }),
    )
    .default([]),
  task_related_links: z
    .array(
      z.object({
        task_a_id: z.string(),
        task_b_id: z.string(),
        linked: flagSchema,
      }),
    )
    .default([]),
  task_dependencies: z
    .array(
      z.object({
        task_id: z.string(),
        depends_on_task_id: z.string(),
        created_at: z.string().optional(),
      }),
    )
    .default([]),
  task_attachments: z
    .array(
      z.object({
        attachment_id: z.string(),
        task_id: z.string(),
        sha256: z.string(),
        byte_size: z.number().optional(),
        media_type: z.string(),
        filename: z.string().nullable().optional(),
        alt_text: z.string().nullable().optional(),
        width: z.number().nullable().optional(),
        height: z.number().nullable().optional(),
        created_at: z.string().optional(),
        deleted: flagSchema.optional(),
      }),
    )
    .default([]),
  changes: z
    .array(
      z.object({
        change_id: z.string(),
        created_at: z.string(),
        entity_type: z.string().optional(),
        entity_id: z.string().optional(),
        field: z.string().nullable().optional(),
      }),
    )
    .default([]),
  field_versions: z
    .array(
      z.object({
        entity_type: z.string(),
        entity_id: z.string(),
        field: z.string(),
        version: z.string(),
      }),
    )
    .default([]),
  conflicts: z
    .array(
      z.object({
        id: z.number().optional(),
        task_id: z.string().nullable().optional(),
        entity_type: z.string().optional(),
        entity_id: z.string().nullable().optional(),
        field: z.string(),
        local_value: z.string().optional(),
        remote_value: z.string().optional(),
        resolved: flagSchema.optional(),
        created_at: z.string().optional(),
      }),
    )
    .default([]),
});

export const exportFileSchema = z.object({
  tables: exportTablesSchema,
});

/** Spawn `aven` with explicit argv (never a shell), optional timeout, and captured stdout/stderr. */
export function runAven(args: string[], options: RunAvenOptions = {}) {
  const env = options.env ?? process.env;
  const bin = options.bin?.trim() || env.AVEN_BIN?.trim() || "aven";
  const timeoutMs = options.timeoutMs ?? DEFAULT_AVEN_TIMEOUT_MS;
  const label = options.label ?? "aven";
  const { promise, resolve } = Promise.withResolvers<RunAvenResult>();
  let settled = false;
  let timer: NodeJS.Timeout | undefined;
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];

  const finish = (result: RunAvenResult) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    resolve(result);
  };

  let child;
  try {
    child = spawn(bin, args, {
      cwd: options.cwd,
      env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    finish({
      ok: false,
      error: new AvenError({
        code: "unknown",
        message: `Could not run ${bin}: ${error instanceof Error ? error.message : String(error)}`,
      }),
    });
    return promise;
  }

  child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));

  child.on("error", (error: NodeJS.ErrnoException) => {
    const trimmed = Buffer.concat(stderr).toString("utf8").trim();
    const missing = error.code === "ENOENT";
    const code: AvenErrorCode = missing ? "missing-binary" : "unknown";
    const message = missing
      ? `Could not run ${bin}: executable not found (ENOENT)`
      : `Could not run ${bin}: ${error.message}`;
    const data: AvenErrorData = { code, message };
    if (trimmed) data.stderr = trimmed;
    finish({ ok: false, error: new AvenError(data) });
  });

  child.on("close", (code, signal) => {
    const stdoutText = Buffer.concat(stdout).toString("utf8");
    const stderrText = Buffer.concat(stderr).toString("utf8");
    if (code === 0) {
      finish({ ok: true, stdout: stdoutText, stderr: stderrText });
      return;
    }
    const trimmed = stderrText.trim();
    const reason = code !== null ? `exit ${code}` : `signal ${signal ?? "unknown"}`;
    const message = `${label} failed (${reason})${trimmed ? `: ${trimmed}` : ""}`;
    const data: AvenErrorData = { code: "exit", message };
    if (trimmed) data.stderr = trimmed;
    if (code !== null) data.exitCode = code;
    finish({ ok: false, error: new AvenError(data) });
  });

  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      if (settled) return;
      const trimmed = Buffer.concat(stderr).toString("utf8").trim();
      const message = `${label} timed out after ${timeoutMs}ms${trimmed ? `: ${trimmed}` : ""}`;
      const data: AvenErrorData = { code: "timeout", message };
      if (trimmed) data.stderr = trimmed;
      try {
        child.kill("SIGKILL");
      } catch {
        // The process already exited.
      }
      finish({ ok: false, error: new AvenError(data) });
    }, timeoutMs);
  }

  return promise;
}

/** Run `aven export --output <tmp>` and parse its tables; the temp directory is always removed. */
export async function exportTables(options: ExportTablesOptions = {}) {
  const workspace = options.workspace?.trim() || undefined;
  let dir: string;
  try {
    dir = await mkdtemp(join(options.tempRoot ?? tmpdir(), "paseo-aven-export-"));
  } catch (error) {
    return {
      ok: false,
      error: new AvenError({
        code: "unknown",
        message: `Could not create a temporary directory: ${error instanceof Error ? error.message : String(error)}`,
      }),
    } satisfies ExportTablesResult;
  }

  try {
    const output = join(dir, "export.json");
    const args = ["export", "--output", output];
    if (workspace) args.push("--workspace", workspace);
    const run = await runAven(args, { ...options, label: options.label ?? "aven export" });
    if (!run.ok) return run;

    let raw: string;
    try {
      raw = await readFile(output, "utf8");
    } catch (error) {
      const trimmed = run.stderr.trim();
      const message = `aven export did not write ${output}: ${error instanceof Error ? error.message : String(error)}`;
      const data: AvenErrorData = { code: "invalid-output", message };
      if (trimmed) data.stderr = trimmed;
      return { ok: false, error: new AvenError(data) } satisfies ExportTablesResult;
    }

    try {
      const parsed = exportFileSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        const trimmed = run.stderr.trim();
        const message = `aven export returned unexpected output: ${parsed.error.message}`;
        const data: AvenErrorData = { code: "invalid-output", message };
        if (trimmed) data.stderr = trimmed;
        return { ok: false, error: new AvenError(data) } satisfies ExportTablesResult;
      }
      return { ok: true, tables: parsed.data.tables } satisfies ExportTablesResult;
    } catch (error) {
      const trimmed = run.stderr.trim();
      const message = `aven export wrote invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
      const data: AvenErrorData = { code: "parse", message };
      if (trimmed) data.stderr = trimmed;
      return { ok: false, error: new AvenError(data) } satisfies ExportTablesResult;
    }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
