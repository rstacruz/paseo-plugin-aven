# Aven for Paseo

A [Paseo](https://paseo.sh) plugin that brings your [Aven](https://github.com/raine/aven) task workspace into Paseo.

- Browse tasks with Aven's views and queue bands.
- Search, sort, and filter by project.
- Open details, notes, dependencies, and image attachments.
- Start a Paseo agent on a task in one click.

See [OVERVIEW.md](OVERVIEW.md) for full behavior.

![Aven for Paseo demo](demo/aven-demo.png)

*Demo UI ([`demo/aven-demo.html`](demo/aven-demo.html)) with illustrative contents.*

## Install

Requires Paseo 0.22.4 or newer and the `aven` CLI on the daemon host (tested with Aven 0.1.58).

```bash
paseo plugin add git:rstacruz/paseo-plugin-aven
```

Open **Aven** in the sidebar, or run **Aven: Open tasks** from the Command Center. Settings live under **Settings → Plugins → Aven** and the gear in the Aven screen header. No build step: the plugin uses only libraries Paseo provides.

## Highlights

### Aven's views and queue bands

Ready, Queue, and Inbox tabs show counts that follow your search and project filter. Tasks group by Aven's attention order — Needs action, Available, Focus, Medium priority, Triage, Blocked, and Later — with reason cues such as `Blocked by 2`, `Conflict`, `Due today`, and `No activity for 9d`.

![Ready view with Aven's queue bands](assets/screenshot-overview.png)

### Every Aven view, one click away

Open **⋯ More** for Upcoming, Overdue, Blocked, Epics, Done, All, Open, Active, Todo, Backlog, and Conflicts. Group by queue, epic, status, priority, project, or none; sort by queue order, priority, due date, availability, created, updated, project, or title.

![More views menu with every Aven view](assets/screenshot-views.png)

### Filter by project. Find anything.

The project filter has All/None, search, per-project counts, and checkboxes. Hidden projects stay hidden across reloads. Search matches title, ref, labels, metadata, notes, and related tasks.

![Project filter popover with per-project counts](assets/screenshot-projects.png)

### Task details and attachments, in place

Click a task to open a side panel with metadata, links, safe Markdown description and notes, dependencies, related tasks, epic parent and children, dates, and attachments. Image attachments open in a lightbox; other files download on the desktop/web client (other clients copy the `aven attachment get` command). Drag the panel edge to resize.

![Task detail panel with description, dependencies, and image attachments](assets/screenshot-detail.png)

### Start an agent on the task

**Start agent** matches the Aven project to Paseo projects using `aven project path list`. Edit the first message from your template, choose isolation, model, thinking effort, and permission mode, then create the workspace and agent. The new agent opens in Paseo with an Aven task card in its timeline.

![New workspace dialog with project match, prompt, and agent choices](assets/screenshot-start-agent.png)

## Development

```bash
npm install
npm run typecheck
npm test
```

`npm run demo` regenerates the demo pages. Install a local checkout with `paseo plugin install <path>` and reload after edits with `paseo plugin reload paseo-aven`. Set `AVEN_BIN` to point at an alternate or missing `aven` binary.
