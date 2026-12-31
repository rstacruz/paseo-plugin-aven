import { z } from "zod";
import { AvenError, runAven, type RunAvenOptions } from "./run";

export type ListLabelsResult =
  | { readonly ok: true; readonly labels: string[] }
  | { readonly ok: false; readonly error: AvenError };

export type CreateLabelResult =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly error: AvenError };

export interface LabelOptions extends Omit<RunAvenOptions, "label"> {
  readonly workspace?: string | null;
}

export interface ListLabelsOptions extends LabelOptions {
  readonly search?: string | null;
  readonly limit?: number | null;
}

const labelListSchema = z.array(z.string());

function runOptions(options: LabelOptions) {
  return {
    ...(options.env !== undefined && { env: options.env }),
    ...(options.bin !== undefined && { bin: options.bin }),
    ...(options.cwd !== undefined && { cwd: options.cwd }),
    ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs }),
  };
}

function errorOutput(run: { readonly stderr: string }, code: AvenError["code"], message: string) {
  const stderr = run.stderr.trim();
  return { ok: false as const, error: new AvenError(stderr ? { code, message, stderr } : { code, message }) };
}

export async function listLabels(options: ListLabelsOptions = {}): Promise<ListLabelsResult> {
  const workspace = options.workspace?.trim() || undefined;
  const search = options.search?.trim() || undefined;
  const args = ["label", "list", "--json"];
  if (search) args.push("--search", search);
  if (options.limit !== undefined && options.limit !== null && options.limit > 0) {
    args.push("--limit", String(options.limit));
  }
  if (workspace) args.push("--workspace", workspace);

  const run = await runAven(args, { ...runOptions(options), label: "aven label list" });
  if (!run.ok) return run;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(run.stdout);
  } catch (error) {
    return errorOutput(
      run,
      "parse",
      `aven label list returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const parsed = labelListSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return errorOutput(
      run,
      "invalid-output",
      `aven label list returned unexpected output: ${parsed.error.message}`,
    );
  }
  return { ok: true, labels: parsed.data };
}

export async function createLabel(
  nameInput: string,
  options: LabelOptions = {},
): Promise<CreateLabelResult> {
  const name = nameInput.trim();
  if (name.length === 0) {
    return {
      ok: false,
      error: new AvenError({ code: "invalid-input", message: "A label name is required." }),
    };
  }
  const workspace = options.workspace?.trim() || undefined;
  const args = ["label", "create", name];
  if (workspace) args.push("--workspace", workspace);

  const run = await runAven(args, { ...runOptions(options), label: "aven label create" });
  if (!run.ok) return run;

  const match = /^created-label\s+(\S+)\s*$/m.exec(run.stdout);
  const created = match?.[1];
  if (created === undefined) {
    return errorOutput(run, "invalid-output", "aven label create returned unexpected output.");
  }
  return { ok: true, name: created };
}
