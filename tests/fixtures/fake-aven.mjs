#!/usr/bin/env node
import { copyFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const argsFile = process.env.FAKE_AVEN_ARGS_FILE;
if (argsFile) writeFileSync(argsFile, JSON.stringify(args));

const mode = process.env.FAKE_AVEN_MODE ?? "success";
if (mode === "fail") {
  process.stderr.write("error workspace-locked: cannot export\n");
  process.exit(3);
}

if (mode === "timeout") {
  setTimeout(() => {}, 60_000);
} else if (mode === "invalid-json") {
  const output = args[args.indexOf("--output") + 1];
  writeFileSync(output, "not json");
} else if (mode === "bad-rows") {
  const output = args[args.indexOf("--output") + 1];
  writeFileSync(output, JSON.stringify({ tables: { projects: [], tasks: [{ id: "only-id" }] } }));
} else if (mode === "no-file") {
  // Exit 0 without writing the requested output file.
} else {
  const output = args[args.indexOf("--output") + 1];
  copyFileSync(process.env.FAKE_AVEN_FIXTURE, output);
}
