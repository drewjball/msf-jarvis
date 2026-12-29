const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { getFakeRoster, getFakeKit, getFakeUpgradeData } = require("../server/fake-data");

describe("fake-data fixtures", () => {
  it("returns labelled workshop characters and no live source", () => {
    const roster = getFakeRoster();
    assert.equal(roster.source, "fake-data");
    assert.equal(roster.characters.length >= 5, true);
    assert.equal(roster.characters.every((character) => String(character.id).startsWith("FAKE_")), true);
    assert.equal(getFakeKit("FAKE_ALPHA").basic.name, "Practice Strike");
    assert.equal(typeof getFakeUpgradeData().data.characterLevelTotalXp, "object");
  });
});
