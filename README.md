# Aven for Paseo

A [Paseo](https://paseo.sh) plugin that brings your [Aven](https://github.com/raine/aven) task workspace into Paseo.

- Browse tasks with Aven's views and queue bands.
- Search, filter by project, and open task details and attachments.
- Start a Paseo agent on a task in one click.

See [OVERVIEW.md](OVERVIEW.md) for full behavior.

![Aven for Paseo demo](demo/aven-demo.png)

## Install

Install from the [Paseo plugins registry](https://paseo.sh/plugins), then open **Aven** in the sidebar or run **Aven: Open tasks** from the Command Center.

```bash
paseo plugin add rstacruz/aven
```

Or install from npm or directly from Git:

```bash
paseo plugin add npm:@rstacruz/paseo-aven
```

```bash
paseo plugin add git:rstacruz/paseo-plugin-aven
```

- Needs Paseo 0.22.4+ and the `aven` CLI on the daemon host (tested with Aven 0.1.58).
- Settings live under **Settings → Plugins → Aven** or the gear in the Aven screen header.
- No build step: the plugin uses only libraries Paseo provides.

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

## Development

```bash
npm install
npm run typecheck
npm test
```

- `npm run demo` regenerates the demo pages.
- Local install: `paseo plugin install <path>`; reload with `paseo plugin reload paseo-aven`.
- Set `AVEN_BIN` to point at an alternate or missing `aven` binary.
