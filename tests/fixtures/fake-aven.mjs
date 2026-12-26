#!/usr/bin/env node
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const argsFile = process.env.FAKE_AVEN_ARGS_FILE;
if (argsFile) writeFileSync(argsFile, JSON.stringify(args));

if (args[0] === "project") {
  if (args[1] === "path" && args[2] === "list") {
    if (process.env.FAKE_AVEN_PROJECT_PATHS_MODE === "fail") {
      process.stderr.write("error project-path-list-failed\n");
      process.exit(2);
    }
    const key = args[3];
    const rows = JSON.parse(process.env.FAKE_AVEN_PROJECT_PATHS ?? "[]");
    for (const row of rows) {
      if (key === undefined || row.project === key) {
        process.stdout.write(`${row.project} path="${row.path}"\n`);
      }
    }
    process.exit(0);
  }
  if (args[1] === "list") {
    if (process.env.FAKE_AVEN_PROJECT_LIST_MODE === "fail") {
      process.stderr.write("error project-list-failed\n");
      process.exit(2);
    }
    const projects = JSON.parse(process.env.FAKE_AVEN_PROJECTS ?? "[]");
    process.stdout.write(JSON.stringify(projects));
    process.exit(0);
  }
  process.stderr.write("error unknown-project-command\n");
  process.exit(1);
}

if (args[0] === "show") {
  const showMode = process.env.FAKE_AVEN_SHOW_MODE ?? "success";
  if (showMode === "fail") {
    process.stderr.write("error show-failed: cannot read task\n");
    process.exit(4);
  }
  if (showMode === "not-found") {
    process.stderr.write("Error: error unknown-ref input=NOPE-XXXX\n");
    process.exit(1);
  }
  if (showMode === "invalid-ref") {
    process.stderr.write("Error: error ref-too-short input=x minimum=3\n");
    process.exit(1);
  }
  if (showMode === "ambiguous-ref") {
    process.stderr.write("Error: error ambiguous-ref input=HOM-A3 candidate=HOM-A3F9\n");
    process.exit(1);
  }
  if (showMode === "timeout") {
    setTimeout(() => {}, 60_000);
  } else if (showMode === "invalid-json") {
    process.stdout.write("not json");
  } else if (showMode === "bad-shape") {
    process.stdout.write(JSON.stringify({ task: { id: "only-id" } }));
  } else {
    process.stdout.write(readFileSync(process.env.FAKE_AVEN_SHOW_FIXTURE, "utf8"));
  }
} else {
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
}
