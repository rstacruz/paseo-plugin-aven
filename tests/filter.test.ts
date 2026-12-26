import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  filterProjects,
  hiddenProjectList,
  projectFilterSummary,
  projectTaskCounts,
  selectNoProjects,
  toggleHiddenProject,
} from "../shared/filter";
import { build } from "../shared/payload";
import type { Project } from "../shared/types";
import { buildSections, viewCounts } from "../shared/views";
import { exportFileSchema } from "../server/aven/run";

const NOW = Math.floor(Date.parse("2026-12-20T12:00:00Z") / 1000);
const TODAY = "2026-12-20";
const CONTEXT = { nowSeconds: NOW, today: TODAY };

const fixture = exportFileSchema.parse(
  JSON.parse(readFileSync(new URL("./fixtures/export.json", import.meta.url), "utf8")),
);
const snapshot = build(fixture.tables, 7, new Date(NOW * 1000));
const projects = snapshot.projects;

const newProject: Project = {
  id: "PRJNEW0000000004",
  key: "garden",
  name: "Garden",
  prefix: "GRD",
};

describe("project filter hidden set", () => {
  it("starts with all projects visible and labels the button All projects", () => {
    const summary = projectFilterSummary(projects, new Set());
    assert.equal(summary.label, "All projects");
    assert.equal(summary.selected, projects.length);
    assert.equal(summary.hiddenCount, 0);
    assert.equal(summary.allSelected, true);
    assert.deepEqual(
      summary.visibleProjects.map((project) => project.key),
      projects.map((project) => project.key),
    );
  });

  it("labels partially hidden projects as N/M projects and lists visible projects", () => {
    const hidden = new Set(["work"]);
    const summary = projectFilterSummary(projects, hidden);
    assert.equal(summary.label, "1/2 projects");
    assert.equal(summary.selected, 1);
    assert.equal(summary.hiddenCount, 1);
    assert.equal(summary.allSelected, false);
    assert.deepEqual(
      summary.visibleProjects.map((project) => project.key),
      ["home"],
    );
  });

  it("toggles a project key without mutating the previous hidden set", () => {
    const original = new Set(["home"]);
    const added = toggleHiddenProject(original, "work");
    assert.deepEqual([...added].sort(), ["home", "work"]);
    assert.deepEqual([...original], ["home"]);

    const removed = toggleHiddenProject(original, "home");
    assert.equal(removed.has("home"), false);
    assert.equal(removed.size, 0);
  });

  it("selects no projects by hiding every project key in the snapshot", () => {
    const hidden = selectNoProjects(projects);
    assert.deepEqual([...hidden].sort(), ["home", "work"]);
    assert.equal(projectFilterSummary(projects, hidden).label, "0/2 projects");
    assert.equal(projectFilterSummary(projects, hidden).selected, 0);
  });

  it("shows projects new to the snapshot even when others are hidden", () => {
    const hidden = new Set(["work"]);
    const grown = [...projects, newProject];
    const summary = projectFilterSummary(grown, hidden);
    assert.equal(summary.label, "2/3 projects");
    assert.deepEqual(
      summary.visibleProjects.map((project) => project.key),
      ["home", "garden"],
    );

    const noneHidden = selectNoProjects(projects);
    const afterNone = projectFilterSummary(grown, noneHidden);
    assert.equal(afterNone.selected, 1);
    assert.deepEqual(
      afterNone.visibleProjects.map((project) => project.key),
      ["garden"],
    );
  });

  it("ignores hidden keys for projects no longer in the snapshot", () => {
    const summary = projectFilterSummary(projects, new Set(["old"]));
    assert.equal(summary.hiddenCount, 0);
    assert.equal(summary.label, "All projects");
  });

  it("sorts and deduplicates hidden keys for persistence", () => {
    assert.deepEqual(hiddenProjectList(["work", "home", "work"]), ["home", "work"]);
    assert.deepEqual(hiddenProjectList([]), []);
  });
});

describe("project filter search", () => {
  it("filters project names case-insensitively and ignores blank queries", () => {
    assert.equal(filterProjects(projects, "   "), projects);
    assert.deepEqual(
      filterProjects(projects, " WOR ").map((project) => project.key),
      ["work"],
    );
    assert.deepEqual(
      filterProjects(projects, "home").map((project) => project.key),
      ["home"],
    );
    assert.equal(filterProjects(projects, "nope").length, 0);
  });
});

describe("project filter counts", () => {
  it("counts tasks per project for the active view", () => {
    const queueCounts = projectTaskCounts(snapshot.tasks, "queue", CONTEXT);
    assert.equal(queueCounts.get("home"), 7);
    assert.equal(queueCounts.get("work"), 5);

    const epicCounts = projectTaskCounts(snapshot.tasks, "epics", CONTEXT);
    assert.equal(epicCounts.get("home"), 1);
    assert.equal(epicCounts.get("work"), 1);
  });

  it("counts ignore the project filter while respecting search", () => {
    const counts = projectTaskCounts(snapshot.tasks, "queue", {
      ...CONTEXT,
      hiddenProjects: ["home"],
    });
    assert.equal(counts.get("home"), 7);
    assert.equal(counts.get("work"), 5);

    const searched = projectTaskCounts(snapshot.tasks, "queue", {
      ...CONTEXT,
      search: "garden",
      hiddenProjects: ["work"],
    });
    assert.equal(searched.get("home"), 1);
    assert.equal(searched.get("work") ?? 0, 0);
  });

  it("view counts and rows respect hidden projects while project counts do not", () => {
    const hiddenProjects = ["work"];
    assert.equal(viewCounts(snapshot.tasks, { ...CONTEXT, hiddenProjects }).queue, 7);

    const sections = buildSections(snapshot.tasks, {
      ...CONTEXT,
      view: "queue",
      group: "queue",
      sort: "queue",
      hiddenProjects,
    });
    const refs = sections.flatMap((section) => section.tasks.map((task) => task.ref));
    assert.equal(refs.length, 7);
    assert.equal(refs.every((ref) => ref.startsWith("HOM-")), true);

    const counts = projectTaskCounts(snapshot.tasks, "queue", {
      ...CONTEXT,
      hiddenProjects,
    });
    assert.equal((counts.get("home") ?? 0) + (counts.get("work") ?? 0), 12);
  });
});
