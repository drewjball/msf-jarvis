const { getRoster } = require("./roster");
const { msfFetch } = require("./auth");
const { getConfig } = require("./env");
const { getFakeKit } = require("./fake-data");

const PAGE_DELAY_MS = 200;
const SQUAD_SIZE = 5;
const MAX_SQUADS = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function abilityScore(abilities) {
  if (!abilities) return 0;
  const values = [abilities.basic, abilities.special, abilities.ultimate, abilities.passive];
  const present = values.filter((value) => Number(value) > 0).length;
  const total = values.reduce((sum, value) => sum + (Number(value) || 0), 0);
  return present * 100 + total;
}

function completeAbilities(abilities) {
  if (!abilities) return false;
  return [abilities.basic, abilities.special, abilities.ultimate, abilities.passive].every(
    (value) => Number(value) > 0
  );
}

function traitEquals(trait, needle) {
  return normalize(trait.id) === needle || normalize(trait.name) === needle;
}

function traitContains(trait, needle) {
  return normalize(trait.id).includes(needle) || normalize(trait.name).includes(needle);
}

function matchingCharacters(characters, constraint) {
  const needle = normalize(constraint);
  if (!needle) return [];
  const exact = characters.filter((character) =>
    (character.traits || []).some((trait) => traitEquals(trait, needle))
  );
  if (exact.length) return exact;
  return characters.filter((character) =>
    (character.traits || []).some((trait) => traitContains(trait, needle))
  );
}

function sortCandidates(characters) {
  return [...characters].sort((a, b) => {
    const completeDelta = Number(completeAbilities(b.abilities)) - Number(completeAbilities(a.abilities));
    if (completeDelta) return completeDelta;
    const abilityDelta = abilityScore(b.abilities) - abilityScore(a.abilities);
    if (abilityDelta) return abilityDelta;
    const powerDelta = (b.power || 0) - (a.power || 0);
    if (powerDelta) return powerDelta;
    return a.name.localeCompare(b.name);
  });
}

function kitSummary(kit) {
  if (!kit) return [];
  return ["basic", "special", "ultimate", "passive"]
    .map((slot) => {
      const ability = kit[slot];
      if (!ability || !ability.name) return null;
      return `${slot}: ${ability.name}`;
    })
    .filter(Boolean);
}

async function fetchKit(characterId) {
  if (getConfig().fakeData) return getFakeKit(characterId);
  const response = await msfFetch(`/game/v1/characters/${encodeURIComponent(characterId)}`, {
    tokenType: "client",
    query: { abilityKits: "noLevels" },
  });
  if (!response.ok) return null;
  const json = await response.json();
  return json?.data?.abilityKit || null;
}

function explainSquad({ traitLabel, members, missingCount }) {
  const names = members.map((member) => member.name).join(", ");
  const completeCount = members.filter((member) => completeAbilities(member.abilities)).length;
  const power = members.reduce((sum, member) => sum + (member.power || 0), 0);
  const subject =
    members.length === 1
      ? `${names} is an owned character who shares the ${traitLabel} trait. This character was ranked by complete ability sets first, then by ability levels and power, for a combined power of ${power.toLocaleString()}.`
      : `${names} are owned characters who share the ${traitLabel} trait. They were ranked by complete ability sets first, then by ability levels and power, for a combined power of ${power.toLocaleString()}.`;
  let text = subject;
  if (completeCount < members.length) {
    text += ` ${completeCount} of ${members.length} currently have all four abilities unlocked.`;
  }
  if (missingCount) {
    text += ` ${missingCount} squad slot${missingCount === 1 ? " is" : "s are"} not on roster.`;
  }
  return text;
}

async function buildTeams({ trait, refreshRoster = false } = {}) {
  const roster = await getRoster({ refresh: refreshRoster });
  const constraint = String(trait || "").trim();
  if (!constraint) {
    const error = new Error("Choose a trait or tag before building teams.");
    error.code = "BAD_REQUEST";
    error.status = 400;
    throw error;
  }

  const owned = (roster.characters || []).filter((character) => !character.locked);
  const matches = sortCandidates(matchingCharacters(owned, constraint));
  const needle = normalize(constraint);
  const traitLabel =
    matches[0]?.traits?.find((item) => traitEquals(item, needle))?.name ||
    matches[0]?.traits?.find((item) => traitContains(item, needle))?.name ||
    constraint;

  const squads = [];
  for (let index = 0; index < MAX_SQUADS; index += 1) {
    const slice = matches.slice(index * SQUAD_SIZE, index * SQUAD_SIZE + SQUAD_SIZE);
    if (!slice.length) break;

    const members = [];
    for (const character of slice) {
      const kit = await fetchKit(character.id);
      await sleep(PAGE_DELAY_MS);
      members.push({
        id: character.id,
        name: character.name,
        power: character.power,
        level: character.level,
        gearTier: character.gearTier,
        abilities: character.abilities,
        traits: character.traits,
        kit: kitSummary(kit),
        completeAbilities: completeAbilities(character.abilities),
      });
    }

    const missingCount = Math.max(0, SQUAD_SIZE - members.length);
    squads.push({
      rank: index + 1,
      members,
      missing: Array.from({ length: missingCount }, () => "not on roster"),
      combinedPower: members.reduce((sum, member) => sum + (member.power || 0), 0),
      explanation: explainSquad({ traitLabel, members, missingCount }),
    });

    if (members.length < SQUAD_SIZE) break;
  }

  return {
    fetchedAt: roster.fetchedAt,
    trait: constraint,
    traitLabel,
    ownedMatches: matches.length,
    squads,
    emptyReason:
      matches.length === 0
        ? `No owned characters match “${constraint}”. Missing pieces are not on roster.`
        : null,
  };
}

module.exports = {
  buildTeams,
};
