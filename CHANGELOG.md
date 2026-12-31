# Changelog

## 0.2.0

### Added

- **Task editing**: Edit task FAB opens a batched edit form for title, status, priority, project, epic, available date, and due date, with conflict and failure handling.
- **Labels editor**: Add, remove, search, and create Aven labels from task detail chips.
- **Detail controls**: Status and priority pickers, overflow menu (start agent, refresh, close), and project › epic breadcrumb in the task detail header.
- **Copy task ref**: Clicking a task ref chip in the list copies its ID.

### Changed

- **Task detail header**: Flat icon buttons, status and priority moved right, and the as-of timestamp removed.
- **List**: Backlog is now a primary tab in place of Inbox; toolbar spacing and tab row refined.
- **Edit form**: Status, priority, project, and epic pickers float above the form and close on outside tap; label rows are full-width tap targets; Available/Due fields, action buttons, and calendar icon are aligned, with a native web date picker.
- **Forms and inputs**: 8px input border radius.
- **Settings screen**: improved layout padding and section rhythm; pill-shaped action buttons, consistent 32px input and button heights, a ghost Reset to default action with an icon, project mapping help hidden behind Show help by default, and section info icons aligned with titles.

## 0.1.0

First npm release as `@rstacruz/paseo-aven`.

### Added

- **Aven workspace in Paseo**: Ready, Queue, and Inbox views with queue bands, counts, grouping, sorting, and every Aven view from the More menu.
- **Search and project filter**: Search titles, refs, labels, metadata, notes, and related tasks; filter projects with per-project counts.
- **Task details and attachments**: Metadata, Markdown description and notes, dependencies, related tasks, dates, and attachments with image lightbox.
- **Start agent**: Match Aven projects to Paseo projects, edit the prompt, choose isolation, model, thinking effort, and permission mode, then open the agent in Paseo.
- **Settings**: Aven workspace, closed-days window, default Paseo project, and prompt template.
- GitHub Actions CI and tag-driven release workflow using npm trusted publishing.
- MIT licence.
