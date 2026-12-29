const fs = require("fs");
const path = require("path");
const { DATA_DIR, writeSecretJson } = require("./tokens");
const { msfFetch } = require("./auth");
const { getConfig } = require("./env");
const { getFakeRoster } = require("./fake-data");

const CACHE_PATH = path.join(DATA_DIR, "roster-cache.json");
const PAGE_DELAY_MS = 250;
const ROSTER_PER_PAGE = 25;
const CHARACTER_PER_PAGE = 50;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readCache() {
  if (!fs.existsSync(CACHE_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  } catch {
    return null;
  }
}

function traitList(traits) {
  if (!Array.isArray(traits)) return [];
  return traits
    .map((trait) => {
      if (!trait) return null;
      if (typeof trait === "string") return { id: trait, name: trait };
      return { id: trait.id || trait.name, name: trait.name || trait.id };
    })
    .filter((trait) => trait && trait.id);
}

const ISO8_PIP_FIELDS = ["health", "damage", "armor", "focus", "resist"];
// Spec lists green/blue/purple; live data also returns orange. Players know these as T1–T4.
const ISO8_TIER_LABELS = {
  green: "T1",
  blue: "T2",
  purple: "T3",
  orange: "T4",
};

function iso8Equipped(iso8) {
  if (!iso8 || typeof iso8 !== "object") return false;
  if (iso8.matrix || iso8.active) return true;
  return ISO8_PIP_FIELDS.some((field) => iso8[field] != null);
}

function isoMatrixTierLabel(matrix) {
  if (!matrix) return null;
  return ISO8_TIER_LABELS[matrix] || matrix;
}

function isoMatrixLevel(iso8) {
  if (!iso8 || typeof iso8 !== "object") return null;
  // Spec defaults omitted pips to 0. Matrix level is the completed crystal level.
  const pips = ISO8_PIP_FIELDS.map((field) => (iso8[field] == null ? 0 : Number(iso8[field])));
  return Math.min(...pips);
}

function isoMatrixLabel(matrix, matrixLevel) {
  // Orange with no T4 crystals equipped is the API's way of reporting completed T3.
  // Official Orange Iso-8 starts at Level 1, so Level 0 is T3 Level 5.
  if (matrix === "orange" && matrixLevel === 0) return "T3 Level 5";
  const tier = isoMatrixTierLabel(matrix);
  if (!tier) return null;
  if (matrixLevel == null) return tier;
  return `${tier} Level ${matrixLevel}`;
}

function isoSummary(iso8) {
  if (!iso8) return null;
  if (typeof iso8 === "string") {
    return {
      raw: iso8,
      classId: null,
      classLevel: null,
      matrix: null,
      matrixLevel: null,
      matrixLabel: null,
      pips: null,
    };
  }
  const classId = iso8.active || null;
  const equipped = iso8Equipped(iso8);
  // Spec: matrix defaults to green when omitted.
  const matrix = iso8.matrix || (equipped ? "green" : null);
  const pips = {};
  if (equipped) {
    for (const field of ISO8_PIP_FIELDS) {
      pips[field] = iso8[field] == null ? 0 : Number(iso8[field]);
    }
  }
  const matrixLevel = equipped ? isoMatrixLevel(iso8) : null;
  return {
    classId,
    classLevel: classId ? Number(iso8[classId] || 0) : null,
    matrix,
    matrixLevel,
    matrixLabel: isoMatrixLabel(matrix, matrixLevel),
    pips: equipped ? pips : null,
  };
}

function redStarLabel(activeRed) {
  if (activeRed == null) return null;
  if (activeRed >= 8) return `${activeRed - 7} diamond${activeRed - 7 === 1 ? "" : "s"}`;
  return `${activeRed} red`;
}

function toDisplayModel(entry, catalog) {
  const info = catalog.get(entry.id) || entry.info || {};
  const traits = traitList(info.traits || entry.info?.traits);
  return {
    id: entry.id,
    name: info.name || entry.info?.name || entry.id,
    power: entry.power ?? null,
    level: entry.level ?? null,
    yellowStars: entry.activeYellow ?? null,
    redStars: entry.activeRed ?? null,
    redStarLabel: redStarLabel(entry.activeRed),
    gearTier: entry.gearTier ?? null,
    gearSlots: Array.isArray(entry.gearSlots) ? entry.gearSlots : null,
    abilities: {
      basic: entry.basic ?? null,
      special: entry.special ?? null,
      ultimate: entry.ultimate ?? null,
      passive: entry.passive ?? null,
    },
    iso8: isoSummary(entry.iso8),
    traits,
    favorite: Boolean(entry.favorite),
    locked: entry.level == null && entry.power == null,
  };
}

async function readJsonResponse(response) {
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return json;
}

async function fetchPage(pathname, { tokenType, query }) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await msfFetch(pathname, { tokenType, query });
    if (response.status === 502 || response.status === 552 || response.status === 553) {
      lastError = new Error(`MSF API unavailable (${response.status})`);
      lastError.status = response.status;
      lastError.code = "API_UNAVAILABLE";
      await sleep(500 * (attempt + 1));
      continue;
    }
    const json = await readJsonResponse(response);
    return { response, json };
  }
  throw lastError;
}

async function fetchAllPages(pathname, { tokenType, query, perPage }) {
  let pageSize = perPage;
  while (pageSize >= 1) {
    const items = [];
    let page = 1;
    let perTotal = null;
    let tooLarge = false;

    while (true) {
      const { response, json } = await fetchPage(pathname, {
        tokenType,
        query: { ...query, page, perPage: pageSize },
      });

      if (response.status === 472) {
        tooLarge = true;
        break;
      }

      if (response.status === 401 || response.status === 403) {
        const error = new Error("Access revoked or token rejected");
        error.code = "REVOKED";
        error.status = response.status;
        throw error;
      }

      if (!response.ok) {
        const error = new Error(
          (json && (json.message || json.error || json.gatewayError)) ||
            `MSF API request failed (${response.status})`
        );
        error.code = "API_ERROR";
        error.status = response.status;
        throw error;
      }

      const pageItems = Array.isArray(json?.data) ? json.data : [];
      items.push(...pageItems);
      perTotal = Number(json?.meta?.perTotal);
      const reachedEnd =
        pageItems.length === 0 ||
        (Number.isFinite(perTotal) && items.length >= perTotal) ||
        pageItems.length < pageSize;

      if (reachedEnd) {
        return { items, perTotal: Number.isFinite(perTotal) ? perTotal : items.length, pageSize };
      }

      page += 1;
      await sleep(PAGE_DELAY_MS);
    }

    if (tooLarge) {
      pageSize = Math.floor(pageSize / 2);
      await sleep(PAGE_DELAY_MS);
      continue;
    }
  }

  const error = new Error("MSF API response remained too large even at the smallest page size");
  error.code = "RESPONSE_TOO_LARGE";
  error.status = 472;
  throw error;
}

async function fetchCharacterCatalog() {
  const result = await fetchAllPages("/game/v1/characters", {
    tokenType: "client",
    perPage: CHARACTER_PER_PAGE,
    query: {
      status: "playable",
      traitFormat: "object",
      charInfo: "full",
    },
  });
  const catalog = new Map();
  for (const character of result.items) {
    if (character && character.id) catalog.set(character.id, character);
  }
  return { catalog, pageSize: result.pageSize, count: result.items.length };
}

async function fetchLiveRoster() {
  const rosterPages = await fetchAllPages("/player/v1/roster", {
    tokenType: "player",
    perPage: ROSTER_PER_PAGE,
    query: {
      charInfo: "full",
      traitFormat: "object",
    },
  });

  await sleep(PAGE_DELAY_MS);
  const { catalog, pageSize: characterPageSize, count: catalogCount } =
    await fetchCharacterCatalog();

  const characters = rosterPages.items
    .map((entry) => toDisplayModel(entry, catalog))
    .sort((a, b) => (b.power || 0) - (a.power || 0) || a.name.localeCompare(b.name));

  const payload = {
    fetchedAt: new Date().toISOString(),
    source: "official-api",
    fromCache: false,
    count: characters.length,
    unlockedCount: characters.filter((character) => !character.locked).length,
    paging: {
      rosterPerPage: rosterPages.pageSize,
      characterPerPage: characterPageSize,
      catalogCount,
    },
    characters,
  };

  writeSecretJson(CACHE_PATH, payload);
  return payload;
}

async function getRoster({ refresh = false } = {}) {
  if (getConfig().fakeData) {
    return getFakeRoster();
  }
  if (!refresh) {
    const cached = readCache();
    if (cached && Array.isArray(cached.characters)) {
      return { ...cached, fromCache: true };
    }
  }
  return fetchLiveRoster();
}

module.exports = {
  CACHE_PATH,
  getRoster,
  readCache,
  fetchAllPages,
  isoSummary,
  isoMatrixLabel,
};
