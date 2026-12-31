import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  applyLabelChange,
  filterLabels,
  hasExactLabel,
  labelChangeToast,
  labelDiff,
} from "../shared/labels";

describe("label helpers", () => {
  it("diffs current and next label sets", () => {
    assert.deepEqual(labelDiff(["a", "b"], ["b", "c"]), {
      labelsAdd: ["c"],
      labelsRemove: ["a"],
    });
    assert.deepEqual(labelDiff(["a"], ["a"]), { labelsAdd: [], labelsRemove: [] });
    assert.deepEqual(labelDiff([], ["a"]), { labelsAdd: ["a"], labelsRemove: [] });
  });

  it("applies adds and removes without duplicating labels", () => {
    assert.deepEqual(applyLabelChange(["a", "b"], ["b", "c"], ["a"]), ["b", "c"]);
    assert.deepEqual(applyLabelChange(["a"], [], ["missing"]), ["a"]);
    assert.deepEqual(applyLabelChange([], ["a"], []), ["a"]);
  });

  it("filters labels case-insensitively and detects exact matches", () => {
    const labels = ["frontend-work", "Security", "ready-for-agent"];
    assert.deepEqual(filterLabels(labels, "  SEC "), ["Security"]);
    assert.deepEqual(filterLabels(labels, "  "), labels);
    assert.deepEqual(filterLabels(labels, "zzz"), []);
    assert.equal(hasExactLabel(labels, " security "), true);
    assert.equal(hasExactLabel(labels, "sec"), false);
    assert.equal(hasExactLabel(labels, "  "), false);
  });

  it("formats toast copy for label changes", () => {
    assert.equal(labelChangeToast([], ["ready-for-agent"]), 'Removed label "ready-for-agent"');
    assert.equal(labelChangeToast(["backend"], []), 'Added label "backend"');
    assert.equal(labelChangeToast(["a", "b"], []), "Added 2 labels");
    assert.equal(labelChangeToast([], ["a", "b"]), "Removed 2 labels");
    assert.equal(
      labelChangeToast(["backend"], ["ready-for-agent"]),
      'Added label "backend" and Removed label "ready-for-agent"',
    );
  });
});
