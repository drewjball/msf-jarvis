const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { isoSummary } = require("../server/roster");

describe("Iso-8 display rules", () => {
  it("shows empty Iso-8 as unequipped", () => {
    const summary = isoSummary({});
    assert.equal(summary.matrix, null);
    assert.equal(summary.matrixLabel, null);
    assert.equal(summary.pips, null);
  });

  it("treats an omitted matrix as T1 while equipped", () => {
    const summary = isoSummary({
      health: 2,
      damage: 2,
      armor: 3,
      focus: 2,
      resist: 4,
    });
    assert.equal(summary.matrix, "green");
    assert.equal(summary.matrixLabel, "T1 Level 2");
  });

  it("maps matrix colours to the decided tier labels", () => {
    assert.equal(isoSummary({ matrix: "green", health: 1, damage: 1, armor: 1, focus: 1, resist: 1 }).matrixLabel, "T1 Level 1");
    assert.equal(isoSummary({ matrix: "blue", health: 2, damage: 2, armor: 2, focus: 2, resist: 2 }).matrixLabel, "T2 Level 2");
    assert.equal(isoSummary({ matrix: "purple", health: 3, damage: 3, armor: 3, focus: 3, resist: 3 }).matrixLabel, "T3 Level 3");
    assert.equal(isoSummary({ matrix: "orange", health: 1, damage: 1, armor: 1, focus: 1, resist: 1 }).matrixLabel, "T4 Level 1");
  });

  it("uses the lowest of the five pips as matrix level", () => {
    const summary = isoSummary({
      matrix: "blue",
      health: 5,
      damage: 4,
      armor: 3,
      focus: 4,
      resist: 5,
    });
    assert.equal(summary.matrixLevel, 3);
    assert.equal(summary.matrixLabel, "T2 Level 3");
  });

  it("labels orange with no T4 crystals as T3 Level 5", () => {
    const summary = isoSummary({
      matrix: "orange",
      health: 0,
      damage: 0,
      armor: 0,
      focus: 0,
      resist: 0,
    });
    assert.equal(summary.matrixLevel, 0);
    assert.equal(summary.matrixLabel, "T3 Level 5");
  });
});

describe("client Iso-8 fallback", () => {
  it("follows the server orange rule and never renders Level 0", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "public", "app.js"), "utf8");
    assert.match(source, /matrix === "orange" && iso8\.matrixLevel === 0\) return "T3 Level 5"/);
    assert.doesNotMatch(source, /Level 0/);
    assert.match(source, /green: "T1"/);
    assert.match(source, /blue: "T2"/);
    assert.match(source, /purple: "T3"/);
    assert.match(source, /orange: "T4"/);
  });
});
