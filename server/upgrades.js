const fs = require("fs");
const path = require("path");
const { DATA_DIR, writeSecretJson } = require("./tokens");
const { getRoster, fetchAllPages } = require("./roster");
const { buildTeams } = require("./teams");
const { msfFetch } = require("./auth");
const { getConfig } = require("./env");
const {
  getFakeInventory,
  getFakeUpgradeData,
  getFakeGearSlots,
  getFakeGearPieces,
} = require("./fake-data");

const INVENTORY_CACHE = path.join(DATA_DIR, "inventory-cache.json");
const UPGRADE_CACHE = path.join(DATA_DIR, "upgrade-cache.json");
const PAGE_DELAY_MS = 250;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readCache(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function costList(costs) {
  if (!Array.isArray(costs)) return [];
  return costs.map((cost) => ({
    item: cost.item,
    quantity: Number(cost.quantity) || 1,
  }));
}

function inventoryMap(items) {
  const map = new Map();
  for (const row of items) {
    if (row && row.item) map.set(row.item, Number(row.quantity) || 0);
  }
  return map;
}

function assessCosts(costs, inventory, inventoryAvailable) {
  if (!inventoryAvailable) {
    return {
      affordable: null,
      affordability: "unknown",
      missing: [],
      unknownItems: costs.map((cost) => cost.item),
    };
  }

  const missing = [];
  const unknownItems = [];
  for (const cost of costs) {
    if (!inventory.has(cost.item) && (cost.item === "SC" || String(cost.item).startsWith("ISO8-TIER-"))) {
      unknownItems.push(cost.item);
      continue;
    }
    const have = inventory.get(cost.item) || 0;
    if (have < cost.quantity) {
      missing.push({ item: cost.item, need: cost.quantity, have });
    }
  }

  if (missing.length) {
    return { affordable: false, affordability: "no", missing, unknownItems };
  }
  if (unknownItems.length) {
    return { affordable: null, affordability: "unknown", missing, unknownItems };
  }
  return { affordable: true, affordability: "yes", missing, unknownItems };
}

async function getInventory({ refresh = false } = {}) {
  if (getConfig().fakeData) return getFakeInventory();
  if (!refresh) {
    const cached = readCache(INVENTORY_CACHE);
    if (cached && Array.isArray(cached.items)) return { ...cached, fromCache: true };
  }
  const result = await fetchAllPages("/player/v1/inventory", {
    tokenType: "player",
    perPage: 50,
    query: { itemFormat: "id" },
  });
  const payload = {
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    count: result.items.length,
    items: result.items,
  };
  writeSecretJson(INVENTORY_CACHE, payload);
  return payload;
}

async function getUpgradeData({ refresh = false } = {}) {
  if (getConfig().fakeData) return getFakeUpgradeData();
  if (!refresh) {
    const cached = readCache(UPGRADE_CACHE);
    if (cached && cached.data) return { ...cached, fromCache: true };
  }
  const response = await msfFetch("/game/v1/upgradeData", {
    tokenType: "client",
    query: { itemFormat: "id" },
  });
  const json = await response.json();
  if (response.status === 401 || response.status === 403) {
    const error = new Error("Access revoked or token rejected");
    error.code = "REVOKED";
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("Could not read official upgrade data");
    error.code = "API_ERROR";
    error.status = response.status;
    throw error;
  }
  const payload = {
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    data: json.data || {},
  };
  writeSecretJson(UPGRADE_CACHE, payload);
  return payload;
}

async function gearSlotsFor(characterIds) {
  if (getConfig().fakeData) return getFakeGearSlots(characterIds);
  const wanted = new Set(characterIds);
  const found = new Map();
  const result = await fetchAllPages("/player/v1/roster", {
    tokenType: "player",
    perPage: 25,
    query: { charInfo: "none" },
  });
  for (const entry of result.items) {
    if (wanted.has(entry.id)) {
      found.set(entry.id, Array.isArray(entry.gearSlots) ? entry.gearSlots : null);
    }
  }
  return found;
}

async function nextGearPieces(characterId, nextTier) {
  if (getConfig().fakeData) return getFakeGearPieces(characterId);
  const response = await msfFetch(`/game/v1/characters/${encodeURIComponent(characterId)}`, {
    tokenType: "client",
    query: { gearTiers: "full", itemFormat: "object", pieceInfo: "full" },
  });
  if (!response.ok) return [];
  const json = await response.json();
  const tier = json?.data?.gearTiers?.[String(nextTier)];
  if (!tier || !Array.isArray(tier.slots)) return [];
  return tier.slots.map((slot) => ({
    id: slot.piece?.id || slot.piece,
    name: slot.piece?.name || slot.piece?.id || slot.piece,
    requiredLevel: slot.level ?? null,
  }));
}

function maxLevel(totalXp) {
  return Math.max(...Object.keys(totalXp || {}).map((key) => Number(key)).filter(Number.isFinite));
}

function nextAbilitySpend(character, upgradeData, inventory, inventoryAvailable) {
  const slots = ["passive", "ultimate", "special", "basic"];
  for (const slot of slots) {
    const current = Number(character.abilities?.[slot] || 0);
    const next = current + 1;
    const costs = costList(upgradeData.abilityUpgradeCosts?.[slot]?.[String(next)]);
    if (!costs.length) continue;
    const requiredLevel = upgradeData.abilityLevelRequirements?.[slot]?.[String(next)];
    if (requiredLevel && character.level < requiredLevel) {
      return {
        type: "ability",
        characterId: character.id,
        characterName: character.name,
        label: `${character.name}: raise ${slot} to ${next}`,
        detail: `Official data requires character level ${requiredLevel} for ${slot} ${next}.`,
        costs,
        impact: 40,
        ...assessCosts(costs, inventory, inventoryAvailable),
      };
    }
    return {
      type: "ability",
      characterId: character.id,
      characterName: character.name,
      label: `${character.name}: raise ${slot} to ${next}`,
      detail: `Next ${slot} upgrade from official abilityUpgradeCosts.`,
      costs,
      impact: 40,
      ...assessCosts(costs, inventory, inventoryAvailable),
    };
  }
  return null;
}

function nextIsoSpend(character, upgradeData, inventory, inventoryAvailable) {
  const classId = character.iso8?.classId;
  const classLevel = Number(character.iso8?.classLevel || 0);
  if (classId && classLevel > 0) {
    const next = classLevel + 1;
    const costs = costList(upgradeData.iso8AbilityUpgradeCosts?.[classId]?.[String(next)]);
    if (costs.length) {
      return {
        type: "iso8-class",
        characterId: character.id,
        characterName: character.name,
        label: `${character.name}: raise ${classId} Iso-8 class to ${next}`,
        detail: "Next Iso-8 class upgrade from official iso8AbilityUpgradeCosts.",
        costs,
        impact: 30,
        ...assessCosts(costs, inventory, inventoryAvailable),
      };
    }
  }

  const matrixLevel = character.iso8?.matrixLevel;
  if (matrixLevel != null) {
    const next = matrixLevel + 1;
    const costs = costList(upgradeData.iso8MatrixUpgradeCosts?.[String(next)]);
    const requiredLevel = upgradeData.iso8MatrixLevelRequirements?.[String(next)];
    if (costs.length) {
      return {
        type: "iso8-matrix",
        characterId: character.id,
        characterName: character.name,
        label: `${character.name}: raise Iso-8 matrix to level ${next}`,
        detail: requiredLevel
          ? `Official matrix requirements list character level ${requiredLevel} for matrix level ${next}.`
          : "Next Iso-8 matrix upgrade from official iso8MatrixUpgradeCosts.",
        costs,
        impact: 25,
        ...assessCosts(costs, inventory, inventoryAvailable),
      };
    }
  }
  return null;
}

function nextLevelSpend(character, upgradeData, inventory, inventoryAvailable) {
  const current = Number(character.level || 0);
  const cap = maxLevel(upgradeData.characterLevelTotalXp);
  if (!current || current >= cap) return null;
  const next = current + 1;
  const currentXp = Number(upgradeData.characterLevelTotalXp?.[String(current)] || 0);
  const nextXp = Number(upgradeData.characterLevelTotalXp?.[String(next)] || 0);
  const needed = Math.max(0, nextXp - currentXp);
  const xpItems = (upgradeData.characterXpCosts || []).map((entry) => ({
    item: entry.cost?.find((cost) => String(cost.item).startsWith("CONSUMABLE_XP"))?.item,
    xpReward: entry.xpReward,
    gold: entry.cost?.find((cost) => cost.item === "SC"),
  }));
  const best = [...xpItems].reverse().find((entry) => entry.item);
  const potionsNeeded = best ? Math.ceil(needed / best.xpReward) : null;
  const costs = [];
  if (best && potionsNeeded != null) {
    costs.push({ item: best.item, quantity: potionsNeeded });
    if (best.gold) costs.push({ item: "SC", quantity: (Number(best.gold.quantity) || 1) * potionsNeeded });
  }
  return {
    type: "level",
    characterId: character.id,
    characterName: character.name,
    label: `${character.name}: raise level to ${next}`,
    detail: `Official level table requires ${needed.toLocaleString()} more XP for level ${next}.`,
    costs,
    impact: 10,
    ...assessCosts(costs, inventory, inventoryAvailable),
  };
}

async function nextGearSpend(character, slots, inventory, inventoryAvailable) {
  const current = Number(character.gearTier || 0);
  if (!current) return null;
  const next = current + 1;
  const pieces = await nextGearPieces(character.id, next);
  await sleep(PAGE_DELAY_MS);
  if (!pieces.length) return null;
  const targets = pieces;
  const costs = targets.map((piece) => ({ item: piece.id, quantity: 1 }));
  return {
    type: "gear",
    characterId: character.id,
    characterName: character.name,
    label: `${character.name}: advance gear toward tier ${next}`,
    detail: `Official gear tier ${next} lists ${targets.map((piece) => piece.name).join(", ")}.`,
    costs,
    impact: 20,
    pieces: targets,
    ...assessCosts(costs, inventory, inventoryAvailable),
  };
}

function rankSpends(spends) {
  const score = { yes: 0, unknown: 1, no: 2 };
  return spends.sort((a, b) => {
    const afford = score[a.affordability] - score[b.affordability];
    if (afford) return afford;
    if (b.impact !== a.impact) return b.impact - a.impact;
    return a.characterName.localeCompare(b.characterName);
  });
}

async function buildUpgrades({ trait, refresh = false } = {}) {
  const teams = await buildTeams({ trait });
  const squad = teams.squads[0];
  if (!squad || !squad.members.length) {
    return {
      trait: teams.trait,
      traitLabel: teams.traitLabel,
      team: [],
      spends: [],
      emptyReason: teams.emptyReason || "No recommended team is available for that trait.",
      inventoryAvailable: false,
      notes: [],
    };
  }

  const roster = await getRoster();
  const byId = new Map((roster.characters || []).map((character) => [character.id, character]));
  const members = squad.members
    .map((member) => byId.get(member.id))
    .filter(Boolean);

  let inventoryAvailable = true;
  let inventoryNote = null;
  let inventory;
  try {
    inventory = await getInventory({ refresh });
  } catch (error) {
    if (error.code === "REVOKED") throw error;
    inventoryAvailable = false;
    inventoryNote = "Inventory could not be read, so affordability is unknown.";
    inventory = { items: [], fetchedAt: null, fromCache: false };
  }

  const upgradeData = await getUpgradeData({ refresh });
  const inventoryLookup = inventoryMap(inventory.items || []);
  const slotsById = await gearSlotsFor(members.map((member) => member.id));

  const spends = [];
  for (const character of members) {
    const ability = nextAbilitySpend(character, upgradeData.data, inventoryLookup, inventoryAvailable);
    if (ability) spends.push(ability);
    const iso = nextIsoSpend(character, upgradeData.data, inventoryLookup, inventoryAvailable);
    if (iso) spends.push(iso);
    const gear = await nextGearSpend(
      character,
      slotsById.get(character.id),
      inventoryLookup,
      inventoryAvailable
    );
    if (gear) spends.push(gear);
    const level = nextLevelSpend(character, upgradeData.data, inventoryLookup, inventoryAvailable);
    if (level) spends.push(level);
  }

  const notes = [];
  if (!inventoryAvailable) notes.push(inventoryNote);
  if (inventoryAvailable && !inventoryLookup.has("SC")) {
    notes.push("The official inventory response does not list gold (SC), so gold affordability is unknown.");
  }
  if (inventoryAvailable && ![...inventoryLookup.keys()].some((id) => String(id).startsWith("ISO8-TIER-"))) {
    notes.push("The official inventory response does not list ISO8-TIER currency items named in upgrade data, so those Iso-8 currency costs have unknown affordability.");
  }

  return {
    trait: teams.trait,
    traitLabel: teams.traitLabel,
    team: members.map((character) => ({
      id: character.id,
      name: character.name,
      power: character.power,
      level: character.level,
      gearTier: character.gearTier,
    })),
    explanation: squad.explanation,
    spends: rankSpends(spends),
    inventoryAvailable,
    inventoryFetchedAt: inventory.fetchedAt,
    upgradeFetchedAt: upgradeData.fetchedAt,
    notes,
    emptyReason: spends.length ? null : "No further official upgrade targets were found for this team.",
  };
}

module.exports = {
  buildUpgrades,
};
