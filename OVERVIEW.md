# Aven

Aven brings your task workspace into Paseo. It adds an Aven sidebar entry and screen where you can browse tasks with Aven's views and queue bands, filter by project, open a task's full detail and image attachments, and start a Paseo agent on the task in one step.

## How it works

The plugin runs the `aven` CLI on the Paseo daemon host. It reads a snapshot from `aven export`, maps tasks, projects, metadata, labels, notes, dependencies, conflicts, and attachment metadata into the plugin's own view, and keeps the snapshot fresh for 10 seconds per workspace and closed-days window. An open screen also watches for changes about every 20 seconds and updates only when task data changes. The sidebar row reuses that cached snapshot for its open-task count and respects the saved workspace and hidden projects.

Task detail comes from `aven show <ref> --full --json`; attachment bytes are fetched lazily with `aven attachment get` using the selected workspace, and cached on the daemon by checksum. Non-image attachments download on click in the desktop/web client. Start agent reads `aven project path list` and `aven project list`, matches those paths with registered Paseo project roots, and creates a new Paseo workspace and agent with the rendered prompt. The plugin appends an Aven task card to the new agent's timeline.

## Setup

Requires Paseo `0.22.4` or newer, the `aven` CLI on the daemon host, and an Aven workspace that the daemon user can read. Tested with Aven `0.1.58`. The plugin works with the default Aven workspace or a named workspace selected in Settings.

Settings are stored per Paseo host. They cover the Aven workspace, how many days of closed tasks to include in snapshots (default 7), a default Paseo project used when an Aven project has no path match, the first-message prompt template with `{ref}`, `{title}`, and `{project}` placeholders, and launch defaults saved after a successful start. Project path mappings are managed in Aven with `aven project path add`.

## Capabilities and limits

The screen offers Ready, Queue, and Inbox tabs plus Upcoming, Overdue, Blocked, Epics, Done, All, Open, Active, Todo, Backlog, and Conflicts under More. Ready shows unblocked available work excluding Backlog. Group headers collapse and expand. It supports grouping, sorting, search, a project filter, compact layouts, a resizable detail panel, a Markdown description and notes, an image gallery with lightbox, and an editable Start agent dialog with project matching, isolation, model, thinking, and permission-mode choices.

The plugin does not write to Aven in this version. It never creates, edits, completes, or deletes tasks, notes, or attachments; the only writes are Paseo workspaces, agents, launch settings, and the timeline card. Attachment downloads share a 12 MiB limit; files over the limit report an error. Launch matching depends on Aven's project paths and Paseo project roots and normalizes `~` and real paths before comparing.

Data stays on the Paseo daemon host. The plugin sends no task data to external services and makes no network requests of its own; the `aven` CLI's own configuration and sync behavior control any remote Aven access. The plugin does not modify task data on disk. Its snapshot cache and attachment cache are in memory and reset when the plugin reloads.

Known limits: exports and CLI output can change between Aven versions, so a future format change may need a parser update. Compact and mobile support depends on the Paseo client version. Only the daemon host that runs the `aven` CLI can read that workspace; remote hosts need their own Aven installation and configuration.
