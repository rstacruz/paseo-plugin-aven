# Aven — Overview

A [Paseo](https://paseo.sh) plugin that brings your [Aven](https://github.com/raine/aven) task workspace into Paseo.

- Browse tasks with Aven's views and queue bands.
- Search, sort, and filter by project.
- Open details, notes, dependencies, and image attachments.
- Start a Paseo agent on a task in one click.

![Aven for Paseo demo](demo/aven-demo.png)

## How it works

The plugin runs the `aven` CLI on the Paseo daemon host. It reads `aven export` snapshots for the selected workspace and maps projects, tasks, labels, metadata, notes, dependencies, conflicts, and attachment metadata into the Aven screen. Task detail comes from `aven show <ref> --full --json`; attachment bytes load on demand with `aven attachment get`. Start agent reads `aven project path list` and `aven project list`, matches those paths with Paseo project roots, and creates a Paseo workspace and agent with the rendered prompt.

Data stays on the daemon host. The plugin makes no network requests of its own; the `aven` CLI's own configuration and sync behavior control any remote Aven access. Starting an agent sends the rendered prompt to the selected Paseo agent provider under Paseo's existing provider settings.

## Setup

- Paseo 0.22.4 or newer.
- The `aven` CLI on the daemon host, with an Aven workspace the daemon user can read. Tested with Aven 0.1.58.
- The default Aven workspace, or a named workspace selected under Settings → Plugins → Aven.
- Project path mappings are managed in Aven with `aven project path add <project> <path>`.
- No build step is needed; the plugin uses libraries Paseo provides. See [README.md](README.md) for installation and local development commands.

## Highlights

### Aven's views and queue bands

- Ready, Queue, and Inbox tabs show counts that follow your search and project filter.
- Tasks group by Aven's attention order: Needs action, Available, Focus, Medium priority, Triage, Blocked, and Later.
- Reason cues include Blocked by N, Conflict, Due today, and No activity for Nd.

![Ready view with Aven's queue bands](assets/screenshot-overview.png)

### Every Aven view, one click away

- Open **⋯ More** for Upcoming, Overdue, Blocked, Epics, Done, All, Open, Active, Todo, Backlog, and Conflicts.
- Group by queue, epic, status, priority, project, or none.
- Sort by queue order, priority, due date, availability, created, updated, project, or title.

![More views menu with every Aven view](assets/screenshot-views.png)

### Filter by project. Find anything.

- The project filter has All/None, search, per-project counts, and checkboxes.
- Hidden projects stay hidden across reloads; new projects start selected.
- Search matches title, ref, labels, metadata, notes, and related tasks.

![Project filter popover with per-project counts](assets/screenshot-projects.png)

### Task details and attachments, in place

- Click a task to open a side panel with metadata, links, safe Markdown description and notes, dependencies, related tasks, epic parent and children, dates, and attachments.
- Image attachments load in a gallery and open in a lightbox.
- Other files download on the desktop/web client; other clients copy the `aven attachment get` command.
- Drag the panel edge to resize; the width persists.

![Task detail panel with description, dependencies, and image attachments](assets/screenshot-detail.png)

### Start an agent on the task

- **Start agent** matches the Aven project to Paseo projects using `aven project path list`.
- Edit the first message from your template, choose isolation, model, thinking effort, and permission mode.
- The new agent opens in Paseo with an Aven task card in its timeline.

![New workspace dialog with project match, prompt, and agent choices](assets/screenshot-start-agent.png)

## Views and grouping

- **Ready**: unblocked and available open tasks, excluding Backlog and epics.
- **Queue**: open tasks available now, including Backlog; ordered by queue bands and excluding epics.
- **Inbox**: captured tasks not yet decided.
- **More**: Upcoming, Overdue, Blocked, Epics, Done, All, Open, Active, Todo, Backlog, and Conflicts.
- Group by queue, epic, status, priority, project, or none.
- Sort by queue order, priority, due date, availability, created, updated, project, or title.
- Group headers collapse and expand. Tab counts follow the current search and hidden projects.
- Queue bands follow Aven's attention order: Needs action, Available, Focus, Medium priority, Triage, Blocked, Later, Epics, Done, and Canceled.

## Rows

- Priority and status glyphs, title, ref, project, labels, reason cues, epic progress, image count, and relative age.
- Reason cues include Conflict, No activity for Nd, Blocked or Blocked by N, Available since …, Deferred in …, Due today, Due tomorrow, Due in Nd, and Nd overdue.
- Compact layouts move chips below the title and keep age on the title line.
- Colours derive from the active Paseo host theme; project colours use Aven's fixed 14-colour palette.

## Project filter

- All and None actions, search, checkbox rows, and per-project counts.
- Counts follow the current view and search.
- Hidden projects stay hidden, and new projects start selected.
- Hidden projects are saved per host.

## Task detail

- Opens as a resizable right-hand panel on wide layouts, or a full-screen overlay on compact layouts; panel width persists.
- Shows metadata, links, safe Markdown description and notes, dependencies, related tasks, epic parent and children, dates, and attachments.
- Markdown supports headings, paragraphs, lists, code, quotes, emphasis, and links; only http(s) and mailto links open.
- Image attachments load lazily in a gallery and open in a lightbox. Other files download on the desktop/web client; other clients copy the `aven attachment get` command.
- Attachments share a 12 MiB size cap.

## Start agent

- Matches Aven project paths from `aven project path list` against Paseo project roots, expanding `~` and resolving real paths.
- One match is preselected; several matches show only those projects; no match lists all Paseo projects and preselects the default project from Settings.
- Isolation is New worktree when the project supports it, otherwise Current checkout.
- The first message renders from the prompt template with `{ref}`, `{title}`, and `{project}` placeholders and is editable for that launch.
- Model, thinking effort, and permission mode come from Paseo's live provider snapshot for the target project; stale choices fall back to host defaults. Choices are saved after a successful launch.
- Starting creates a Paseo workspace and agent, appends an `aven-task` timeline card to the agent, and opens the new agent.

## Settings and commands

- Settings live under Settings → Plugins → Aven, or the gear in the Aven screen header.
- Choose the Aven workspace, closed-days window (0–365, default 7), default Paseo project for unmatched tasks, and the prompt template with placeholder legend and live preview. Clearing the prompt restores the default.
- The Aven sidebar row shows the open-task count and respects the saved workspace and hidden projects.
- Command Center has **Aven: Open tasks** with keywords aven, tasks, issues, tickets, and board.
- An open Aven screen refreshes when opened, on Refresh, and about every 20 seconds when task data changes.

## Notes and limits

- Read-only for Aven: the plugin never creates, edits, completes, or deletes Aven tasks, notes, or attachments. The only writes are Paseo workspaces, agents, launch settings, and the timeline card.
- Start agent leaves the Aven task unchanged; agents can run the `aven` CLI themselves after launch.
- Snapshots and attachment downloads are cached in memory on the daemon host; the plugin does not save task data to disk.
- All plugin data comes from the daemon host that runs the `aven` CLI; remote hosts need their own Aven installation and configuration.
- Compact and mobile support depends on the Paseo client version.
- A future Aven format change may need a parser update; tested with Aven 0.1.58.
