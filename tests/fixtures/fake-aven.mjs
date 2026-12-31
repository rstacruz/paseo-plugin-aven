#!/usr/bin/env node
import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const argsFile = process.env.FAKE_AVEN_ARGS_FILE;
if (argsFile) writeFileSync(argsFile, JSON.stringify(args));

if (args[0] === "edit") {
  const editArgsFile = process.env.FAKE_AVEN_EDIT_ARGS_FILE;
  if (editArgsFile) writeFileSync(editArgsFile, JSON.stringify(args));
  const mode = process.env.FAKE_AVEN_EDIT_MODE ?? "success";
  if (mode === "fail") {
    process.stderr.write("error edit-failed: cannot update task\n");
    process.exit(3);
  }
  if (mode === "invalid-status") {
    process.stderr.write("error invalid-status input=bogus\n");
    process.exit(1);
  }
  if (mode === "invalid-priority") {
    process.stderr.write("error invalid-priority input=bogus\n");
    process.exit(1);
  }
  if (mode === "unknown-project") {
    process.stderr.write("error unknown-project input=bogus\n");
    process.exit(1);
  }
  if (mode === "invalid-available-at") {
    process.stderr.write("error invalid-available-at value=bogus\n");
    process.exit(1);
  }
  if (mode === "invalid-due") {
    process.stderr.write("error invalid-due value=bogus\n");
    process.exit(1);
  }
  if (mode === "invalid-label") {
    process.stderr.write("error invalid-label label=bad\n");
    process.exit(1);
  }
  if (mode === "not-found") {
    process.stderr.write("Error: error unknown-ref input=NOPE-XXXX\n");
    process.exit(1);
  }
  if (mode === "task-not-found") {
    process.stderr.write("Error: error task-not-found ref=NOPE-XXXX\n");
    process.exit(1);
  }
  if (mode === "conflict") {
    process.stderr.write("error conflicted-field ref=HOM-A3F9 field=status hint=\"use conflict resolve\"\n");
    process.exit(1);
  }
  if (mode === "busy") {
    process.stderr.write("error workspace-busy: another process holds the lock\n");
    process.exit(1);
  }
  if (mode === "timeout") {
    setTimeout(() => {}, 60_000);
  } else {
    process.stdout.write(JSON.stringify({ ok: true }));
  }
} else if (args[0] === "epic") {
  const epicArgsFile = process.env.FAKE_AVEN_EPIC_ARGS_FILE;
  if (epicArgsFile) writeFileSync(epicArgsFile, JSON.stringify(args));
  const epicCallsFile = process.env.FAKE_AVEN_EPIC_CALLS_FILE;
  if (epicCallsFile) appendFileSync(epicCallsFile, `${JSON.stringify(args)}\n`);
  const mode = process.env.FAKE_AVEN_EPIC_MODE ?? "success";
  if (mode === "fail") {
    process.stderr.write("error epic-update-failed: cannot change epic\n");
    process.exit(3);
  }
  if (mode === "task-not-found") {
    process.stderr.write("Error: error task-not-found ref=NOPE-XXXX\n");
    process.exit(1);
  }
  if (mode === "conflict") {
    process.stderr.write("error conflicted-field ref=HOM-A3F9 field=epic_parent\n");
    process.exit(1);
  }
  if (process.env.FAKE_AVEN_EPIC_MARKER_FILE) {
    writeFileSync(process.env.FAKE_AVEN_EPIC_MARKER_FILE, "1");
  }
  process.stdout.write(JSON.stringify({ ok: true }));
} else if (args[0] === "attachment" && args[1] === "get") {
  const id = args[2] ?? "";
  const outputIndex = args.indexOf("--output");
  const output = outputIndex >= 0 ? args[outputIndex + 1] : "";
  const workspaceIndex = args.indexOf("--workspace");
  const workspace = workspaceIndex >= 0 ? args[workspaceIndex + 1] ?? "" : "";
  const requiredWorkspace = process.env.FAKE_AVEN_ATTACHMENT_REQUIRE_WORKSPACE;
  if (requiredWorkspace !== undefined && workspace !== requiredWorkspace) {
    process.stderr.write(`error workspace-mismatch expected=${requiredWorkspace} got=${workspace}\n`);
    process.exit(4);
  }
  const mode = process.env.FAKE_AVEN_ATTACHMENT_MODE ?? "success";
  const pngFixture = new URL("./attachment.png", import.meta.url);
  const metaFixture = new URL("./attachment.json", import.meta.url);
  const bytesPath = process.env.FAKE_AVEN_ATTACHMENT_FIXTURE;
  const metaPath = process.env.FAKE_AVEN_ATTACHMENT_META;
  if (mode === "fail") {
    process.stderr.write("error attachment-get-failed: cannot read bytes\n");
    process.exit(3);
  }
  if (mode === "not-found") {
    process.stderr.write(`Error: error attachment-not-found id=${id}\n`);
    process.exit(1);
  }
  if (mode === "deleted") {
    process.stderr.write(
      `Error: error attachment-deleted id=${id} hint="pass --all to include deleted attachments"\n`,
    );
    process.exit(1);
  }
  if (mode === "blob-missing") {
    process.stderr.write(
      `Error: error attachment-blob-missing attachment_id=${id} sha256=deadbeef\n`,
    );
    process.exit(1);
  }
  if (mode === "timeout") {
    setTimeout(() => {}, 60_000);
  } else if (mode === "invalid-json") {
    if (output) copyFileSync(bytesPath ? new URL(bytesPath) : pngFixture, output);
    process.stdout.write("not json");
  } else if (mode === "bad-shape") {
    process.stdout.write(JSON.stringify({ attachment_id: id }));
  } else if (mode === "no-file") {
    process.stdout.write(readFileSync(metaPath ?? metaFixture, "utf8"));
  } else if (mode === "oversize-file") {
    if (output) {
      writeFileSync(output, Buffer.alloc(Number(process.env.FAKE_AVEN_ATTACHMENT_BYTES ?? 128), 1));
    }
    process.stdout.write(readFileSync(metaPath ?? metaFixture, "utf8"));
  } else {
    if (output) copyFileSync(bytesPath ? new URL(bytesPath) : pngFixture, output);
    process.stdout.write(readFileSync(metaPath ?? metaFixture, "utf8"));
  }
} else if (args[0] === "workspace") {
  if (args[1] === "list") {
    if (process.env.FAKE_AVEN_WORKSPACES_MODE === "fail") {
      process.stderr.write("error workspace-list-failed\n");
      process.exit(2);
    }
    const raw = process.env.FAKE_AVEN_WORKSPACES;
    const lines = raw ? JSON.parse(raw) : ['default name="default"'];
    for (const line of lines) process.stdout.write(`${line}\n`);
    process.exit(0);
  }
  process.stderr.write("error unknown-workspace-command\n");
  process.exit(1);
} else if (args[0] === "project") {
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
} else if (args[0] === "label") {
  const labelArgsFile = process.env.FAKE_AVEN_LABEL_ARGS_FILE;
  if (labelArgsFile) writeFileSync(labelArgsFile, JSON.stringify(args));
  if (args[1] === "list") {
    const listMode = process.env.FAKE_AVEN_LABEL_LIST_MODE ?? "success";
    if (listMode === "fail") {
      process.stderr.write("error label-list-failed\n");
      process.exit(2);
    }
    if (listMode === "invalid-json") {
      process.stdout.write("not json");
    } else if (listMode === "bad-shape") {
      process.stdout.write(JSON.stringify({ labels: ["nope"] }));
    } else {
      const labels = JSON.parse(
        process.env.FAKE_AVEN_LABELS ??
          JSON.stringify(["frontend-work", "ready-for-agent", "security"]),
      );
      const searchIndex = args.indexOf("--search");
      const search = searchIndex >= 0 ? (args[searchIndex + 1] ?? "").toLowerCase() : "";
      const limitIndex = args.indexOf("--limit");
      const limit = limitIndex >= 0 ? Number(args[limitIndex + 1]) : undefined;
      const filtered =
        search.length > 0
          ? labels.filter((label) => String(label).toLowerCase().includes(search))
          : [...labels];
      const limited =
        limit !== undefined && Number.isFinite(limit) ? filtered.slice(0, limit) : filtered;
      process.stdout.write(JSON.stringify(limited));
    }
  } else if (args[1] === "create") {
    const createMode = process.env.FAKE_AVEN_LABEL_CREATE_MODE ?? "success";
    if (createMode === "fail") {
      process.stderr.write("error label-create-failed\n");
      process.exit(3);
    }
    if (createMode === "bad-shape") {
      process.stdout.write("label created");
    } else {
      const name = args[2] ?? "";
      const normalized =
        process.env.FAKE_AVEN_LABEL_CREATED ??
        name.trim().toLowerCase().replace(/\s+/g, "-");
      process.stdout.write(`created-label ${normalized}\n`);
    }
  } else {
    process.stderr.write("error unknown-label-command\n");
    process.exit(1);
  }
} else if (args[0] === "show") {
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
    const payload = JSON.parse(readFileSync(process.env.FAKE_AVEN_SHOW_FIXTURE, "utf8"));
    const status = process.env.FAKE_AVEN_SHOW_STATUS;
    if (status) payload.task.status = status;
    const priority = process.env.FAKE_AVEN_SHOW_PRIORITY;
    if (priority) payload.task.priority = priority;
    const title = process.env.FAKE_AVEN_SHOW_TITLE;
    if (title) payload.task.title = title;
    const project = process.env.FAKE_AVEN_SHOW_PROJECT;
    if (project) payload.task.project = project;
    const availableAt = process.env.FAKE_AVEN_SHOW_AVAILABLE_AT;
    if (availableAt !== undefined) payload.task.available_at = availableAt || null;
    const dueOn = process.env.FAKE_AVEN_SHOW_DUE_ON;
    if (dueOn !== undefined) payload.task.due_on = dueOn || null;
    const updatedAt = process.env.FAKE_AVEN_SHOW_UPDATED_AT;
    if (updatedAt) payload.task.updated_at = updatedAt;
    const epicRef = process.env.FAKE_AVEN_SHOW_EPIC_REF;
    if (epicRef !== undefined) {
      payload.task.epic_parent =
        epicRef === ""
          ? null
          : {
              ref: epicRef,
              id: `ID-${epicRef}`,
              title: `Epic ${epicRef}`,
              status: "active",
              priority: "medium",
              open: true,
            };
    }
    const epicMarker = process.env.FAKE_AVEN_EPIC_MARKER_FILE;
    if (epicMarker && existsSync(epicMarker)) {
      const afterRef = process.env.FAKE_AVEN_SHOW_EPIC_AFTER_REF ?? "";
      payload.task.epic_parent =
        afterRef === ""
          ? null
          : {
              ref: afterRef,
              id: `ID-${afterRef}`,
              title: `Epic ${afterRef}`,
              status: "active",
              priority: "medium",
              open: true,
            };
    }
    process.stdout.write(JSON.stringify(payload));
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
