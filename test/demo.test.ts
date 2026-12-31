import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  fixture,
  issueFixture,
  NOW,
  renderCataloguePage,
  renderDemoPage,
  renderDetailPage,
  renderScreen,
} from "../demo/render";
import { buildSections, viewCounts } from "../shared/views";

const source = (relativePath: string) =>
  readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");

describe("Aven demo", () => {
  const demo = renderDemoPage();
  const catalogue = renderCataloguePage();
  const nowSeconds = Math.floor(NOW / 1000);

  it("renders the Ready view with Aven's queue bands", () => {
    const sections = buildSections(fixture.tasks, {
      view: "ready",
      group: "queue",
      sort: "queue",
      projects: fixture.projects,
      nowSeconds,
    });
    const labels = sections.map((section) => section.label);
    assert.deepEqual(labels, ["Needs action", "Available", "Focus", "Medium priority", "Triage"]);
    for (const label of labels) {
      assert.ok(demo.includes(label), `demo is missing queue band: ${label}`);
    }
    for (const title of [
      "Resolve pricing table sync conflict",
      "Add rate limiting to the upload endpoint",
      "Fix flaky login test on Android",
    ]) {
      assert.ok(demo.includes(title), `demo is missing task title: ${title}`);
    }
    assert.ok(demo.includes("Aven"), "demo uses the Aven name");
    assert.ok(demo.includes("Search title, ref, labels, metadata…"), "demo shows search");
    assert.ok(demo.includes("as of just now"), "demo shows the snapshot time");
    assert.ok(demo.includes("Conflict"), "demo shows the conflict cue");
    assert.ok(demo.includes("Due today"), "demo shows the due cue");
    assert.ok(demo.includes("No activity for 9d"), "demo shows the stale cue");
    assert.ok(demo.includes("Available since 2h"), "demo shows the available cue");
    assert.ok(demo.includes("All projects"), "demo shows the project filter label");
    assert.ok(demo.includes("By queue"), "demo shows the group control label");
    assert.ok(demo.includes("Queue order"), "demo shows the sort control label");
  });

  it("keeps demo counts in step with the shared view helpers", () => {
    const counts = viewCounts(fixture.tasks, { nowSeconds });
    assert.equal(counts.ready, 9);
    assert.equal(counts.queue, 11);
    assert.equal(counts.backlog, 1);
    assert.ok(demo.includes('class="tab-count active">9<'), "demo shows the Ready count");
    assert.ok(demo.includes(">11<"), "demo shows the Queue count");
    assert.ok(demo.includes(">1<"), "demo shows the Backlog count");
  });

  it("guards visible labels against the plugin sources", () => {
    const views = source("shared/views.ts");
    const toolbar = source("client/list/list-toolbar.tsx");
    const projectFilter = source("client/list/project-filter.tsx");
    const detailBody = source("client/detail/detail-body.tsx");
    const detailHeader = source("client/detail/detail-header.tsx");
    const launchDialog = source("client/launch/start-agent-dialog.tsx");
    const queue = source("shared/queue.ts");

    for (const label of ["Upcoming", "Overdue", "Blocked", "Epics", "Done", "Conflicts", "By queue", "Queue order"]) {
      assert.ok(views.includes(label), `shared views are missing label: ${label}`);
    }
    for (const label of ["Needs action", "Available", "Focus", "Medium priority", "Triage", "Blocked", "Later"]) {
      assert.ok(queue.includes(label), `queue bands are missing label: ${label}`);
    }
    assert.ok(toolbar.includes("ChevronDown"), "toolbar controls use chevron icons");
    const filter = source("shared/filter.ts");
    for (const label of ["All projects", "projects"]) {
      assert.ok(filter.includes(label), `filter summary is missing label: ${label}`);
    }
    const projectFilterText = projectFilter.replace(/\s+/g, " ");
    for (const label of [
      "Filter projects…",
      "Counts follow the current view and search. Hidden projects stay hidden, and new projects start selected.",
    ]) {
      assert.ok(projectFilterText.includes(label), `project filter is missing label: ${label}`);
      assert.ok(catalogue.includes(label), `catalogue is missing project filter label: ${label}`);
    }
    for (const label of ["Metadata", "Links", "Description", "Dependencies", "Notes", "Related", "Attachments", "Dates"]) {
      assert.ok(detailBody.includes(label), `detail body is missing section: ${label}`);
    }
    for (const label of ["More actions", "Start agent", "Refresh"]) {
      assert.ok(detailHeader.includes(label), `detail header is missing label: ${label}`);
    }
    const fullDetail = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      nowSeconds,
    });
    for (const label of ["Metadata", "Links", "Description", "Dependencies", "Notes", "Related", "Attachments", "Dates"]) {
      assert.ok(fullDetail.includes(label), `full detail is missing section: ${label}`);
    }
    for (const label of ["New workspace", "Target project", "Isolation", "New worktree", "Current checkout", "First message", "Start agent"]) {
      assert.ok(launchDialog.includes(label), `start agent dialog is missing label: ${label}`);
      assert.ok(catalogue.includes(label), `catalogue is missing start agent label: ${label}`);
    }
  });

  it("renders the detail overflow menu only when opened", () => {
    const closed = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      nowSeconds,
    });
    const open = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      detailMenu: true,
      nowSeconds,
    });
    assert.ok(!closed.includes("detail-more-menu"), "closed detail has no menu");
    assert.ok(!closed.includes("detail-actions"), "detail has no action row");
    assert.ok(!closed.includes("detail-copy-button"), "detail has no Copy ref pill");
    assert.ok(open.includes("detail-more-menu"), "open detail renders the menu");
    assert.ok(open.includes("detail-ref-text"), "detail shows the ref as plain mono text");
    assert.ok(!open.includes("detail-ref-chip"), "detail has no ref chip");
    for (const label of ["Start agent", "Refresh"]) {
      assert.ok(open.includes(label), `detail menu is missing: ${label}`);
    }
    assert.ok(!open.includes("Copy ref"), "detail menu has no Copy ref item");
    assert.ok(open.includes('aria-label="More actions"'), "menu button has an accessible label");
  });

  it("renders the tappable priority glyph and opens the priority picker", () => {
    const detail = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      nowSeconds,
    });
    const picker = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      priorityPicker: true,
      nowSeconds,
    });
    assert.ok(detail.includes('aria-label="Priority: High"'), "detail shows the priority button");
    assert.ok(detail.includes("detail-priority-button"), "priority glyph is a tappable button");
    assert.ok(!detail.includes("priority-popover"), "closed priority button has no picker");
    assert.ok(picker.includes("priority-popover"), "open priority picker renders");
    assert.ok(picker.includes('aria-label="Priority: High" aria-expanded="true"'), "open button is expanded");
    for (const label of ["None", "Low", "Medium", "High", "Urgent"]) {
      assert.ok(picker.includes(`aria-label="${label}"`), `priority picker is missing row: ${label}`);
    }
    assert.ok(
      picker.includes('class="priority-option" role="menuitem" aria-label="High" aria-checked="true"'),
      "current priority is selected",
    );
  });

  it("renders the status pill and opens the status picker", () => {
    const detail = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      nowSeconds,
    });
    const picker = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      statusPicker: true,
      nowSeconds,
    });
    assert.ok(detail.includes('aria-label="Status: Todo"'), "detail shows the status pill");
    assert.ok(!detail.includes("status-popover"), "closed status pill has no picker");
    assert.ok(picker.includes("status-popover"), "open status picker renders");
    for (const hint of [
      "Captured, not triaged yet",
      "Parked for later",
      "Ready to start",
      "In progress",
      "Finished",
      "Won't do",
    ]) {
      assert.ok(picker.includes(hint), `status picker is missing hint: ${hint}`);
    }
    assert.ok(picker.includes('aria-checked="true"'), "current status is selected");
  });

  it("renders label chips with remove buttons and the staged label sheet", () => {
    const detail = renderScreen(fixture, {
      selectedRef: "API-83",
      issue: issueFixture,
      nowSeconds,
    });
    assert.ok(detail.includes('aria-label="Remove label security"'), "label chip has a remove button");
    assert.ok(detail.includes('aria-label="Add label"'), "detail has an add label button");
    assert.ok(detail.includes(">+ Label<"), "add label chip shows its label");
    assert.ok(!detail.includes("label-popover"), "closed label editor has no popover");

    const compact = renderScreen(fixture, {
      compact: true,
      selectedRef: "API-83",
      issue: { ...issueFixture, labels: ["incident-triage", "security"], notes: [], related: [] },
    });
    assert.ok(compact.includes('aria-label="Remove label incident-triage"'));
    assert.ok(compact.includes('aria-label="Remove label security"'));
    assert.ok(compact.includes(">+ Label<"));
    assert.ok(!compact.includes('class="label-sheet"'), "closed label editor has no sheet");

    const sheet = renderScreen(fixture, {
      compact: true,
      selectedRef: "API-83",
      issue: { ...issueFixture, labels: ["incident-triage", "security"], notes: [], related: [] },
      labelSheet: true,
      labelQuery: "incident",
    });
    assert.ok(sheet.includes('class="label-sheet"'), "open label sheet renders");
    assert.ok(sheet.includes('class="label-search label-search-value"'), "search shows the query");
    assert.ok(sheet.includes("Create 'incident'"), "sheet offers creating the missing label");
    assert.ok(sheet.includes('aria-label="Apply label changes"'), "sheet has an apply button");
    assert.ok(sheet.includes('aria-label="Cancel"'), "sheet has a cancel button");
    assert.ok(sheet.includes('aria-checked="true"'), "current label is checked");
  });

  it("covers every catalogue frame and the project filter", () => {
    for (const id of [
      "overview",
      "views",
      "projects",
      "detail",
      "detail-menu",
      "status-picker",
      "status-saved",
      "priority-picker",
      "priority-saved",
      "edit-form",
      "start-agent",
      "label-compact",
      "label-sheet",
    ]) {
      assert.ok(catalogue.includes(`id="${id}"`), `catalogue is missing frame: ${id}`);
    }
    assert.ok(catalogue.includes("Every Aven view, one click away"), "catalogue shows the views frame");
    assert.ok(catalogue.includes("Rare actions, one click away"), "catalogue shows the detail menu frame");
    assert.ok(catalogue.includes("Filter by project. Find anything."), "catalogue shows the project filter frame");
    assert.ok(catalogue.includes("2/3 projects"), "catalogue shows the filtered project summary");
    assert.ok(catalogue.includes("Web App"), "catalogue lists Web App");
    assert.ok(catalogue.includes("API Server"), "catalogue lists API Server");
    assert.ok(catalogue.includes("Mobile"), "catalogue lists Mobile");
    assert.ok(catalogue.includes("rate-limit-chart.png"), "catalogue shows the chart attachment");
    assert.ok(catalogue.includes("429-response.png"), "catalogue shows the response attachment");
    assert.ok(catalogue.includes("429 Too Many Requests"), "catalogue renders the attachment art");
    assert.ok(catalogue.includes("Reliability hardening"), "catalogue shows the epic pill");
    assert.ok(catalogue.includes('aria-label="Edit task"'), "catalogue shows the edit FAB");
    assert.ok(catalogue.includes("Edit mode: one form, one save"), "catalogue shows the edit form frame");
    for (const label of [
      "Edit task",
      "Project · Epic",
      "Available",
      "Due",
      "Save changes",
      "Discard",
      "● 2 unsaved changes",
    ]) {
      assert.ok(catalogue.includes(label), `catalogue edit form is missing: ${label}`);
    }
    assert.ok(catalogue.includes("Claude · Sonnet 5.5"), "catalogue shows the model picker chip");
    assert.ok(catalogue.includes("Extended thinking"), "catalogue shows the thinking chip");
    assert.ok(catalogue.includes("Work on API-83 Add rate limiting to the upload endpoint."), "catalogue renders the prompt template");
  });

  it("renders compact, wide and edit detail views in the detail page", () => {
    const detail = renderDetailPage();
    for (const mode of ["compact", "wide", "edit"]) {
      assert.ok(detail.includes(`data-mode="${mode}"`), `detail page is missing mode: ${mode}`);
    }
    assert.ok(detail.includes('aria-label="Edit task"'), "detail views show the edit FAB");
    for (const label of ["Project · Epic", "Available", "Due", "Save changes"]) {
      assert.ok(detail.includes(label), `detail edit form is missing: ${label}`);
    }
  });

  it("makes task ref chips copy the ref without opening the row", () => {
    const chips = source("client/list/chips.tsx");
    assert.ok(chips.includes("useCopyRef"), "ref chip copies through the clipboard helper");
    assert.ok(chips.includes("event.stopPropagation()"), "ref chip stops the row press");
    assert.ok(chips.includes("accessibilityLabel={`Copy ${task.ref}`}"), "ref chip names the copy action");
    assert.ok(demo.includes('aria-label="Copy WEB-142"'), "demo marks the ref chip as a copy control");
  });

  it("keeps fixture contents generic", () => {
    for (const text of [demo, catalogue]) {
      assert.ok(!text.toLowerCase().includes("blood"), "fixture stays generic");
      assert.ok(!text.includes("rstacruz"), "fixture has no personal paths");
    }
  });
});
