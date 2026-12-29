const FAKE_FETCHED_AT = "2026-12-29T12:00:00.000Z";

function trait(id, name) {
  return { id, name };
}

function character(partial) {
  return {
    favorite: false,
    locked: false,
    gearSlots: [],
    ...partial,
  };
}

const CHARACTERS = [
  character({
    id: "FAKE_ALPHA",
    name: "Workshop Dummy Alpha",
    power: 82000,
    level: 75,
    yellowStars: 6,
    redStars: 5,
    redStarLabel: "5 red",
    gearTier: 14,
    abilities: { basic: 7, special: 7, ultimate: 7, passive: 5 },
    iso8: {
      classId: "skirmisher",
      classLevel: 3,
      matrix: "blue",
      matrixLevel: 3,
      matrixLabel: "T2 Level 3",
      pips: { health: 3, damage: 4, armor: 3, focus: 5, resist: 3 },
    },
    traits: [trait("cosmic", "Cosmic"), trait("hero", "Hero")],
  }),
  character({
    id: "FAKE_BRAVO",
    name: "Workshop Dummy Bravo",
    power: 79000,
    level: 74,
    yellowStars: 6,
    redStars: 4,
    redStarLabel: "4 red",
    gearTier: 13,
    abilities: { basic: 7, special: 6, ultimate: 7, passive: 4 },
    iso8: {
      classId: "striker",
      classLevel: 2,
      matrix: "green",
      matrixLevel: 2,
      matrixLabel: "T1 Level 2",
      pips: { health: 2, damage: 2, armor: 3, focus: 2, resist: 4 },
    },
    traits: [trait("cosmic", "Cosmic"), trait("hero", "Hero")],
  }),
  character({
    id: "FAKE_CHARLIE",
    name: "Workshop Dummy Charlie",
    power: 76000,
    level: 73,
    yellowStars: 5,
    redStars: 4,
    redStarLabel: "4 red",
    gearTier: 13,
    abilities: { basic: 6, special: 6, ultimate: 6, passive: 4 },
    iso8: {
      classId: "raider",
      classLevel: 2,
      matrix: "purple",
      matrixLevel: 3,
      matrixLabel: "T3 Level 3",
      pips: { health: 3, damage: 3, armor: 3, focus: 3, resist: 3 },
    },
    traits: [trait("cosmic", "Cosmic"), trait("villain", "Villain")],
  }),
  character({
    id: "FAKE_DELTA",
    name: "Workshop Dummy Delta",
    power: 71000,
    level: 72,
    yellowStars: 5,
    redStars: 3,
    redStarLabel: "3 red",
    gearTier: 12,
    abilities: { basic: 6, special: 6, ultimate: 6, passive: 4 },
    iso8: {
      classId: "fortifier",
      classLevel: 1,
      matrix: "orange",
      matrixLevel: 0,
      matrixLabel: "T3 Level 5",
      pips: { health: 0, damage: 0, armor: 0, focus: 0, resist: 0 },
    },
    traits: [trait("cosmic", "Cosmic"), trait("hero", "Hero")],
  }),
  character({
    id: "FAKE_ECHO",
    name: "Workshop Dummy Echo",
    power: 68000,
    level: 71,
    yellowStars: 5,
    redStars: 3,
    redStarLabel: "3 red",
    gearTier: 12,
    abilities: { basic: 6, special: 5, ultimate: 6, passive: 4 },
    iso8: {
      classId: null,
      classLevel: null,
      matrix: null,
      matrixLevel: null,
      matrixLabel: null,
      pips: null,
    },
    traits: [trait("cosmic", "Cosmic"), trait("villain", "Villain")],
  }),
  character({
    id: "FAKE_FOXTROT",
    name: "Workshop Dummy Foxtrot",
    power: 54000,
    level: 65,
    yellowStars: 4,
    redStars: 2,
    redStarLabel: "2 red",
    gearTier: 11,
    abilities: { basic: 6, special: 6, ultimate: 4, passive: 4 },
    iso8: {
      classId: "healer",
      classLevel: 1,
      matrix: "green",
      matrixLevel: 1,
      matrixLabel: "T1 Level 1",
      pips: { health: 1, damage: 1, armor: 1, focus: 1, resist: 1 },
    },
    traits: [trait("mystic", "Mystic"), trait("hero", "Hero")],
  }),
  character({
    id: "FAKE_LOCKED",
    name: "Workshop Dummy Locked",
    power: null,
    level: null,
    yellowStars: null,
    redStars: null,
    redStarLabel: null,
    gearTier: null,
    abilities: { basic: null, special: null, ultimate: null, passive: null },
    iso8: null,
    traits: [trait("cosmic", "Cosmic"), trait("hero", "Hero")],
    locked: true,
  }),
];

const KITS = {
  FAKE_ALPHA: {
    basic: { name: "Practice Strike" },
    special: { name: "Lab Sweep" },
    ultimate: { name: "Fixture Burst" },
    passive: { name: "Dummy Protocol" },
  },
  FAKE_BRAVO: {
    basic: { name: "Bench Jab" },
    special: { name: "Test Pattern" },
    ultimate: { name: "Mock Finisher" },
    passive: { name: "Stand-in Guard" },
  },
  FAKE_CHARLIE: {
    basic: { name: "Sample Shot" },
    special: { name: "Placeholder Hex" },
    ultimate: { name: "Canned Nova" },
    passive: { name: "Scripted Aura" },
  },
  FAKE_DELTA: {
    basic: { name: "Foam Shield" },
    special: { name: "Training Wall" },
    ultimate: { name: "Paper Fortress" },
    passive: { name: "Quiet Stance" },
  },
  FAKE_ECHO: {
    basic: { name: "Echo Tap" },
    special: { name: "Repeat Cue" },
    ultimate: { name: "Loop Break" },
    passive: { name: "Soft Copy" },
  },
  FAKE_FOXTROT: {
    basic: { name: "Herb Toss" },
    special: { name: "Calm Field" },
    ultimate: { name: "Group Mend" },
    passive: { name: "Steady Hands" },
  },
};

const INVENTORY_ITEMS = [
  { item: "SC", quantity: 250000 },
  { item: "CONSUMABLE_XP_LARGE", quantity: 40 },
  { item: "ABILITY_MAT_BLUE", quantity: 80 },
  { item: "ISO8_MAT_BLUE", quantity: 30 },
  { item: "FAKE_GEAR_ALPHA_15", quantity: 1 },
  { item: "FAKE_GEAR_BRAVO_14", quantity: 0 },
];

const UPGRADE_DATA = {
  characterLevelTotalXp: {
    71: 71000,
    72: 74000,
    73: 77000,
    74: 80000,
    75: 84000,
    76: 88000,
  },
  characterXpCosts: [
    {
      xpReward: 1000,
      cost: [
        { item: "CONSUMABLE_XP_LARGE", quantity: 1 },
        { item: "SC", quantity: 500 },
      ],
    },
  ],
  abilityUpgradeCosts: {
    basic: { 7: [{ item: "ABILITY_MAT_BLUE", quantity: 12 }], 8: [{ item: "ABILITY_MAT_BLUE", quantity: 16 }] },
    special: { 6: [{ item: "ABILITY_MAT_BLUE", quantity: 10 }], 7: [{ item: "ABILITY_MAT_BLUE", quantity: 12 }], 8: [{ item: "ABILITY_MAT_BLUE", quantity: 16 }] },
    ultimate: { 5: [{ item: "ABILITY_MAT_BLUE", quantity: 14 }], 7: [{ item: "ABILITY_MAT_BLUE", quantity: 18 }], 8: [{ item: "ABILITY_MAT_BLUE", quantity: 22 }] },
    passive: { 5: [{ item: "ABILITY_MAT_BLUE", quantity: 14 }], 6: [{ item: "ABILITY_MAT_BLUE", quantity: 18 }] },
  },
  abilityLevelRequirements: {
    basic: { 8: 75 },
    special: { 8: 75 },
    ultimate: { 8: 75 },
    passive: { 6: 75 },
  },
  iso8AbilityUpgradeCosts: {
    skirmisher: { 4: [{ item: "ISO8_MAT_BLUE", quantity: 8 }] },
    striker: { 3: [{ item: "ISO8_MAT_BLUE", quantity: 6 }] },
    raider: { 3: [{ item: "ISO8_MAT_BLUE", quantity: 6 }] },
    fortifier: { 2: [{ item: "ISO8_MAT_BLUE", quantity: 4 }] },
    healer: { 2: [{ item: "ISO8_MAT_BLUE", quantity: 4 }] },
  },
  iso8MatrixUpgradeCosts: {
    1: [{ item: "ISO8_MAT_BLUE", quantity: 3 }],
    3: [{ item: "ISO8_MAT_BLUE", quantity: 5 }],
    4: [{ item: "ISO8_MAT_BLUE", quantity: 7 }],
  },
  iso8MatrixLevelRequirements: {
    4: 70,
  },
};

const GEAR_PIECES = {
  FAKE_ALPHA: [{ id: "FAKE_GEAR_ALPHA_15", name: "Dummy Alpha Plate", requiredLevel: 75 }],
  FAKE_BRAVO: [{ id: "FAKE_GEAR_BRAVO_14", name: "Dummy Bravo Plate", requiredLevel: 74 }],
  FAKE_CHARLIE: [{ id: "FAKE_GEAR_CHARLIE_14", name: "Dummy Charlie Plate", requiredLevel: 73 }],
  FAKE_DELTA: [{ id: "FAKE_GEAR_DELTA_13", name: "Dummy Delta Plate", requiredLevel: 72 }],
  FAKE_ECHO: [{ id: "FAKE_GEAR_ECHO_13", name: "Dummy Echo Plate", requiredLevel: 71 }],
  FAKE_FOXTROT: [{ id: "FAKE_GEAR_FOXTROT_12", name: "Dummy Foxtrot Plate", requiredLevel: 65 }],
};

function getFakeRoster() {
  const characters = CHARACTERS.map((entry) => ({ ...entry, traits: entry.traits.map((item) => ({ ...item })) }));
  return {
    fetchedAt: FAKE_FETCHED_AT,
    source: "fake-data",
    fromCache: false,
    count: characters.length,
    unlockedCount: characters.filter((entry) => !entry.locked).length,
    paging: {
      rosterPerPage: characters.length,
      characterPerPage: characters.length,
      catalogCount: characters.length,
    },
    characters,
  };
}

function getFakeInventory() {
  return {
    fetchedAt: FAKE_FETCHED_AT,
    fromCache: false,
    count: INVENTORY_ITEMS.length,
    items: INVENTORY_ITEMS.map((item) => ({ ...item })),
  };
}

function getFakeUpgradeData() {
  return {
    fetchedAt: FAKE_FETCHED_AT,
    fromCache: false,
    data: JSON.parse(JSON.stringify(UPGRADE_DATA)),
  };
}

function getFakeKit(characterId) {
  const kit = KITS[characterId];
  return kit ? JSON.parse(JSON.stringify(kit)) : null;
}

function getFakeGearSlots(characterIds) {
  const found = new Map();
  for (const id of characterIds) {
    found.set(id, []);
  }
  return found;
}

function getFakeGearPieces(characterId) {
  return (GEAR_PIECES[characterId] || []).map((piece) => ({ ...piece }));
}

function fakeJsonResponse(status, body) {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
    async text() {
      return text;
    },
  };
}

async function fakeMsfFetch(pathname) {
  const pathOnly = String(pathname || "").split("?")[0];
  const characterMatch = pathOnly.match(/^\/game\/v1\/characters\/([^/]+)$/);
  if (characterMatch) {
    const id = decodeURIComponent(characterMatch[1]);
    return fakeJsonResponse(200, {
      data: {
        id,
        abilityKit: getFakeKit(id),
        gearTiers: {
          12: { slots: getFakeGearPieces(id).map((piece) => ({ piece, level: piece.requiredLevel })) },
          13: { slots: getFakeGearPieces(id).map((piece) => ({ piece, level: piece.requiredLevel })) },
          14: { slots: getFakeGearPieces(id).map((piece) => ({ piece, level: piece.requiredLevel })) },
          15: { slots: getFakeGearPieces(id).map((piece) => ({ piece, level: piece.requiredLevel })) },
        },
      },
    });
  }
  if (pathOnly === "/game/v1/characters") {
    return fakeJsonResponse(200, {
      data: CHARACTERS.map((entry) => ({
        id: entry.id,
        name: entry.name,
        traits: entry.traits,
      })),
      meta: { perTotal: CHARACTERS.length },
    });
  }
  if (pathOnly === "/player/v1/roster") {
    return fakeJsonResponse(200, {
      data: CHARACTERS.map((entry) => ({
        id: entry.id,
        power: entry.power,
        level: entry.level,
        gearSlots: [],
      })),
      meta: { perTotal: CHARACTERS.length },
    });
  }
  if (pathOnly === "/player/v1/inventory") {
    return fakeJsonResponse(200, {
      data: INVENTORY_ITEMS,
      meta: { perTotal: INVENTORY_ITEMS.length },
    });
  }
  if (pathOnly === "/game/v1/upgradeData") {
    return fakeJsonResponse(200, { data: UPGRADE_DATA });
  }
  return fakeJsonResponse(404, { error: "Fake-data mode has no fixture for that path." });
}

module.exports = {
  FAKE_FETCHED_AT,
  getFakeRoster,
  getFakeInventory,
  getFakeUpgradeData,
  getFakeKit,
  getFakeGearSlots,
  getFakeGearPieces,
  fakeMsfFetch,
};
