# Aven overview

A [Paseo](https://paseo.sh) plugin that brings your [Aven](https://github.com/raine/aven) task workspace into Paseo.

- Browse tasks with Aven's views and queue bands.
- Search, filter by project, and open task details and attachments.
- Start a Paseo agent on a task in one click.

![Aven for Paseo demo](demo/aven-demo.png)

## Highlights

### Aven's views and queue bands

Ready, Queue, and Backlog tabs show counts that follow search and project filters. Tasks group by Aven's attention order with reason cues like Conflict, Due today, and Blocked.

![Aven Ready view with queue bands](assets/screenshot-overview.png)

### Every Aven view, one click away

**⋯ More** opens Upcoming, Overdue, Blocked, Epics, Done, All, Open, Active, Todo, Inbox, and Conflicts. Group and sort by queue, epic, status, priority, project, due date, or title.

![Aven views menu](assets/screenshot-views.png)

### Filter by project. Find anything.

Filter projects with All, None, search, and per-project counts. Hidden projects stay hidden, and search matches titles, refs, labels, metadata, notes, and related tasks.

![Aven project filter](assets/screenshot-projects.png)

### Task details and attachments, in place

Click a task for metadata, Markdown description and notes, dependencies, related tasks, dates, and attachments. Images open in a lightbox; other files download on desktop and web.

![Aven task detail panel with attachments](assets/screenshot-detail.png)

### Start an agent on the task

Start agent matches the Aven project to Paseo projects. Edit the prompt, choose isolation, model, thinking effort, and permission mode, then open the new agent in Paseo.

![Aven Start agent dialog](assets/screenshot-start-agent.png)

## Views and rows

- Ready shows unblocked available work excluding Backlog and epics; Queue shows available open work grouped by queue bands; Backlog shows non-epic work saved for later; Inbox shows captured tasks not yet decided.
- Group by queue, epic, status, priority, project, or none. Sort by queue order, priority, due date, availability, created, updated, project, or title.
- Rows show priority and status glyphs, ref, project, labels, reason cues, epic progress, image count, and relative age. Click the ref chip to copy its ID. Collapse groups to focus.
- Compact layouts move chips below the title and keep age on the title line.

## Task detail

- Opens as a resizable right-hand panel, or a full-screen overlay on compact layouts; panel width persists.
- Shows metadata, links, safe Markdown description and notes, dependencies, related tasks, epic parent and children, dates, and attachments.
- Image attachments load lazily and open in a lightbox. Other files download on desktop and web.
- Only http(s) and mailto links open from Markdown.

## Start agent

- Matches Aven project paths against Paseo project roots. One match is preselected; several matches show only those; no match lists all Paseo projects and preselects the default project from Settings.
- Isolation uses a new worktree when the project supports it, otherwise the current checkout.
- The first message renders from the prompt template with `{ref}`, `{title}`, and `{project}` placeholders and can be edited before launch.
- Model, thinking effort, and permission mode come from Paseo's live provider snapshot. Starting creates a Paseo workspace and agent, attaches an Aven task card to its timeline, and opens the new agent.

## Settings

- Settings live under Settings → Plugins → Aven or the gear in the Aven screen header.
- Choose the Aven workspace, closed-days window (0 to 365, default 7), default Paseo project for unmatched tasks, and the prompt template with live preview.
- The Aven sidebar row shows the open-task count and respects the saved workspace and hidden projects.
- Command Center has **Aven: Open tasks**. An open Aven screen refreshes on open, on Refresh, and about every 20 seconds when task data changes.

## Setup

- Paseo 0.22.4 or newer and the `aven` CLI on the daemon host, with an Aven workspace the daemon user can read. Tested with Aven 0.1.58.
- The default Aven workspace or a named workspace selected in Settings.
- Add project mappings in Aven with `aven project path add <project> <path>`.

## Notes and limits

Aven data stays on the Paseo daemon host. The plugin reads Aven through the `aven` CLI, makes no network requests of its own, and does not save task data to disk. Starting an agent sends the rendered prompt to the selected Paseo provider.

- Read-only for Aven: the plugin never creates, edits, completes, or deletes Aven tasks, notes, or attachments. The only writes are Paseo workspaces, agents, launch settings, and the timeline card.
- Start agent leaves the Aven task unchanged; agents can run the `aven` CLI themselves after launch.
- Attachments share a 12 MiB size cap.
- Data comes from the daemon host that runs the `aven` CLI; remote hosts need their own Aven installation and configuration.
- Compact and mobile support depends on the Paseo client version.
