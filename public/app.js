const stateEl = document.getElementById("connection-state");
const errorEl = document.getElementById("error-text");
const loadingEl = document.getElementById("loading-text");
const syncTimeEl = document.getElementById("sync-time");
const connectButton = document.getElementById("connect-button");
const disconnectButton = document.getElementById("disconnect-button");
const syncButton = document.getElementById("sync-button");
const rosterPanel = document.getElementById("roster-panel");
const rosterBody = document.getElementById("roster-body");
const rosterSummary = document.getElementById("roster-summary");
const emptyText = document.getElementById("empty-text");
const filterName = document.getElementById("filter-name");
const filterTrait = document.getElementById("filter-trait");
const filterGear = document.getElementById("filter-gear");
const filterPower = document.getElementById("filter-power");
const sortBy = document.getElementById("sort-by");
const viewTabs = document.getElementById("view-tabs");
const tabRoster = document.getElementById("tab-roster");
const tabTeams = document.getElementById("tab-teams");
const teamsPanel = document.getElementById("teams-panel");
const teamTrait = document.getElementById("team-trait");
const teamTraitText = document.getElementById("team-trait-text");
const analyseTeamsButton = document.getElementById("analyse-teams");
const teamsStatus = document.getElementById("teams-status");
const teamsResults = document.getElementById("teams-results");
const tabUpgrades = document.getElementById("tab-upgrades");
const upgradesPanel = document.getElementById("upgrades-panel");
const upgradeTrait = document.getElementById("upgrade-trait");
const upgradeTraitText = document.getElementById("upgrade-trait-text");
const analyseUpgradesButton = document.getElementById("analyse-upgrades");
const upgradesStatus = document.getElementById("upgrades-status");
const upgradesResults = document.getElementById("upgrades-results");
const readoutEl = document.getElementById("system-readout");
const fakeDataBanner = document.getElementById("fake-data-banner");

let roster = [];
let activeView = "roster";
let csrfToken = "";

function setReadout(message) {
  if (readoutEl) readoutEl.textContent = message;
}

function setError(message) {
  if (!message) {
    errorEl.hidden = true;
    errorEl.textContent = "";
    return;
  }
  errorEl.hidden = false;
  errorEl.textContent = message;
}

function setLoading(isLoading) {
  loadingEl.hidden = !isLoading;
  syncButton.disabled = isLoading;
}

function formatSyncTime(value) {
  if (!value) return "Roster telemetry offline";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Roster telemetry offline";
  return `Last telemetry sync: ${date.toLocaleString()}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function abilityText(abilities) {
  if (!abilities) return "—";
  return [abilities.basic, abilities.special, abilities.ultimate, abilities.passive]
    .map((value) => (value == null ? "-" : value))
    .join("/");
}

function isoMatrixLabel(iso8) {
  if (!iso8) return null;
  if (iso8.matrixLabel) return iso8.matrixLabel;
  const tiers = { green: "T1", blue: "T2", purple: "T3", orange: "T4" };
  const matrix = iso8.matrix || (iso8.classId || iso8.pips ? "green" : null);
  // Orange with no T4 crystals is completed T3. Official orange starts at Level 1.
  if (matrix === "orange" && iso8.matrixLevel === 0) return "T3 Level 5";
  const tier = matrix ? tiers[matrix] || matrix : null;
  if (!tier) return null;
  if (iso8.matrixLevel == null) return tier;
  return `${tier} Level ${iso8.matrixLevel}`;
}

function isoText(iso8) {
  if (!iso8 || (!iso8.classId && !iso8.matrix && !iso8.matrixLabel && !iso8.pips)) return "—";
  const classLabel = iso8.classId
    ? `${iso8.classId}${iso8.classLevel != null ? ` ${iso8.classLevel}` : ""}`
    : "no class";
  const matrixLabel = isoMatrixLabel(iso8);
  return matrixLabel ? `${classLabel} · ${matrixLabel}` : classLabel;
}

function populateTraits(characters) {
  const selected = filterTrait.value;
  const traits = new Map();
  for (const character of characters) {
    for (const trait of character.traits || []) {
      if (trait && trait.id) traits.set(trait.id, trait.name || trait.id);
    }
  }
  filterTrait.innerHTML = '<option value="">All traits</option>';
  [...traits.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(([id, name]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = name;
      filterTrait.appendChild(option);
    });
  filterTrait.value = traits.has(selected) ? selected : "";

  const teamSelected = teamTrait.value;
  teamTrait.innerHTML = '<option value="">Choose a trait</option>';
  [...traits.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(([id, name]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = name;
      teamTrait.appendChild(option);
    });
  teamTrait.value = traits.has(teamSelected) ? teamSelected : "";

  const upgradeSelected = upgradeTrait.value;
  upgradeTrait.innerHTML = '<option value="">Choose a trait</option>';
  [...traits.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .forEach(([id, name]) => {
      const option = document.createElement("option");
      option.value = id;
      option.textContent = name;
      upgradeTrait.appendChild(option);
    });
  upgradeTrait.value = traits.has(upgradeSelected) ? upgradeSelected : "";
}

function showView(view) {
  activeView = view;
  const signedInRoster = roster.length > 0;
  rosterPanel.hidden = !(signedInRoster && view === "roster");
  teamsPanel.hidden = !(signedInRoster && view === "teams");
  upgradesPanel.hidden = !(signedInRoster && view === "upgrades");
  tabRoster.classList.toggle("active", view === "roster");
  tabTeams.classList.toggle("active", view === "teams");
  tabUpgrades.classList.toggle("active", view === "upgrades");
}

function costText(costs) {
  if (!costs || !costs.length) return "No official cost listed.";
  return costs.map((cost) => `${cost.item} × ${cost.quantity}`).join(", ");
}

function renderUpgrades(payload) {
  upgradesResults.innerHTML = "";
  if (payload.emptyReason) {
    upgradesStatus.textContent = payload.emptyReason;
    return;
  }
  const teamNames = (payload.team || []).map((member) => member.name).join(", ");
  upgradesStatus.textContent = `Recommended team for ${payload.traitLabel}: ${teamNames}.`;
  for (const note of payload.notes || []) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = note;
    upgradesResults.appendChild(p);
  }
  const list = document.createElement("ol");
  for (const spend of payload.spends || []) {
    const item = document.createElement("li");
    item.innerHTML = `<strong>${escapeHtml(spend.label)}</strong> · affordability ${escapeHtml(
      spend.affordability
    )}<br />${escapeHtml(spend.detail)}<br />Cost: ${escapeHtml(costText(spend.costs))}`;
    list.appendChild(item);
  }
  upgradesResults.appendChild(list);
}

async function loadUpgrades() {
  const trait = upgradeTraitText.value.trim() || upgradeTrait.value;
  if (!trait) {
    upgradesStatus.textContent = "Choose a trait to rank the next spends for that recommended team.";
    upgradesResults.innerHTML = "";
    return;
  }
  analyseUpgradesButton.disabled = true;
  upgradesStatus.textContent = "Ranking upgrades…";
  setReadout("Consulting official upgrade tables, Sir.");
  upgradesResults.innerHTML = "";
  try {
    const response = await fetch(`/api/upgrades?trait=${encodeURIComponent(trait)}`);
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      upgradesStatus.textContent = payload.error || "Could not rank upgrades.";
      if (response.status === 401) await loadSession();
      return;
    }
    renderUpgrades(payload);
    setReadout(`Upgrade ranking complete, Sir. ${(payload.spends || []).length} candidate spends prepared.`);
  } catch {
    upgradesStatus.textContent = "Could not reach the local server.";
  } finally {
    analyseUpgradesButton.disabled = false;
  }
}

function renderTeams(payload) {
  teamsResults.innerHTML = "";
  if (payload.emptyReason) {
    teamsStatus.textContent = payload.emptyReason;
    return;
  }
  teamsStatus.textContent = `${payload.ownedMatches} owned characters match ${payload.traitLabel}.`;
  for (const squad of payload.squads || []) {
    const article = document.createElement("article");
    article.className = "squad";
    const members = (squad.members || [])
      .map((member) => {
        const kit = (member.kit || []).join("; ");
        return `<li>${escapeHtml(member.name)} · ${member.power == null ? "—" : member.power.toLocaleString()} power${
          kit ? ` · ${escapeHtml(kit)}` : ""
        }</li>`;
      })
      .join("");
    const missing = (squad.missing || [])
      .map((label) => `<li>${escapeHtml(label)}</li>`)
      .join("");
    article.innerHTML = `
      <h2>Squad ${squad.rank}</h2>
      <p>${escapeHtml(squad.explanation)}</p>
      <ul>${members}${missing}</ul>
    `;
    teamsResults.appendChild(article);
  }
}

async function loadTeams() {
  const trait = teamTraitText.value.trim() || teamTrait.value;
  if (!trait) {
    teamsStatus.textContent = "Choose a trait to build squads from owned characters.";
    teamsResults.innerHTML = "";
    return;
  }
  analyseTeamsButton.disabled = true;
  teamsStatus.textContent = "Analysing teams…";
  setReadout("Compiling owned squad options, Sir.");
  teamsResults.innerHTML = "";
  try {
    const response = await fetch(`/api/teams?trait=${encodeURIComponent(trait)}`);
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      teamsStatus.textContent = payload.error || "Could not analyse teams.";
      if (response.status === 401) await loadSession();
      return;
    }
    renderTeams(payload);
    setReadout(`Team analysis complete, Sir. ${payload.ownedMatches || 0} matching characters found.`);
  } catch {
    teamsStatus.textContent = "Could not reach the local server.";
  } finally {
    analyseTeamsButton.disabled = false;
  }
}

function visibleRoster() {
  const nameQuery = filterName.value.trim().toLowerCase();
  const trait = filterTrait.value;
  const minGear = Number(filterGear.value);
  const minPower = Number(filterPower.value);
  const rows = roster.filter((character) => {
    if (nameQuery && !character.name.toLowerCase().includes(nameQuery)) return false;
    if (trait && !(character.traits || []).some((item) => item.id === trait)) return false;
    if (filterGear.value && (character.gearTier || 0) < minGear) return false;
    if (filterPower.value && (character.power || 0) < minPower) return false;
    return true;
  });

  const key = sortBy.value;
  rows.sort((a, b) => {
    if (key === "name") return a.name.localeCompare(b.name);
    if (key === "level") return (b.level || 0) - (a.level || 0) || a.name.localeCompare(b.name);
    if (key === "gear") return (b.gearTier || 0) - (a.gearTier || 0) || a.name.localeCompare(b.name);
    return (b.power || 0) - (a.power || 0) || a.name.localeCompare(b.name);
  });
  return rows;
}

function renderRoster() {
  const rows = visibleRoster();
  rosterBody.innerHTML = "";
  for (const character of rows) {
    const tr = document.createElement("tr");
    const stars = character.yellowStars == null ? "—" : `${character.yellowStars}★`;
    tr.innerHTML = `
      <td>${escapeHtml(character.name)}</td>
      <td>${character.power == null ? "—" : character.power.toLocaleString()}</td>
      <td>${character.level ?? "—"}</td>
      <td>${stars}</td>
      <td>${escapeHtml(character.redStarLabel || "—")}</td>
      <td>${character.gearTier ?? "—"}</td>
      <td>${escapeHtml(abilityText(character.abilities))}</td>
      <td>${escapeHtml(isoText(character.iso8))}</td>
    `;
    rosterBody.appendChild(tr);
  }
  rosterSummary.textContent = `${rows.length} of ${roster.length} characters`;
  emptyText.hidden = rows.length !== 0;
}

function renderSession(session) {
  const params = new URLSearchParams(window.location.search);
  const queryError = params.get("error");
  if (fakeDataBanner) fakeDataBanner.hidden = !session.fakeData;

  if (!session.configured) {
    stateEl.textContent = "Systems unconfigured";
    setReadout("I cannot proceed without credentials, Sir.");
    connectButton.hidden = false;
    connectButton.disabled = false;
    syncButton.hidden = true;
    disconnectButton.hidden = true;
    viewTabs.hidden = true;
    rosterPanel.hidden = true;
    teamsPanel.hidden = true;
    upgradesPanel.hidden = true;
    setError(
      queryError ||
        session.error ||
        (session.missingFile
          ? "Not configured: .env is missing. Copy .env.example to .env and add your Scopely credentials."
          : `Not configured: missing ${session.missingKeys.join(", ")}`)
    );
    return;
  }

  if (session.revoked) {
    stateEl.textContent = "Access revoked";
    setReadout("Scopely has rejected the current session, Sir. Reauthorisation is required.");
    connectButton.hidden = false;
    connectButton.disabled = false;
    syncButton.hidden = true;
    disconnectButton.hidden = true;
    viewTabs.hidden = true;
    rosterPanel.hidden = true;
    teamsPanel.hidden = true;
    upgradesPanel.hidden = true;
    setError(queryError || session.error || "Access revoked. Connect again to restore access.");
    return;
  }

  if (session.signedIn) {
    stateEl.textContent = session.fakeData ? "Fake-data mode" : "Link established";
    setReadout(
      session.fakeData
        ? "Fake-data mode is active, Sir. Roster, teams, and upgrades are using workshop fixtures."
        : "Welcome back, Sir. Roster, teams, and upgrades are at your disposal."
    );
    connectButton.hidden = true;
    syncButton.hidden = false;
    disconnectButton.hidden = Boolean(session.fakeData);
    setError(queryError);
    return;
  }

  stateEl.textContent = "Awaiting authorisation";
  setReadout("Standing by for Scopely authentication, Sir.");
  connectButton.hidden = false;
  connectButton.disabled = false;
  syncButton.hidden = true;
  disconnectButton.hidden = true;
  viewTabs.hidden = true;
  rosterPanel.hidden = true;
  teamsPanel.hidden = true;
  upgradesPanel.hidden = true;
  setError(queryError);
}

async function loadSession() {
  const response = await fetch("/api/session");
  const session = await response.json();
  csrfToken = session.csrfToken || "";
  renderSession(session);
  return session;
}

async function loadRoster({ refresh = false } = {}) {
  setLoading(true);
  setError("");
  setReadout(refresh ? "Refreshing live roster telemetry, Sir." : "Loading cached roster telemetry, Sir.");
  try {
    const response = await fetch(refresh ? "/api/roster?refresh=1" : "/api/roster");
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      roster = [];
      viewTabs.hidden = true;
      rosterPanel.hidden = true;
      teamsPanel.hidden = true;
      upgradesPanel.hidden = true;
      setError(payload.error || "Could not load the roster.");
      if (response.status === 401) {
        await loadSession();
      }
      return;
    }
    roster = payload.characters || [];
    viewTabs.hidden = roster.length === 0;
    showView(activeView);
    syncTimeEl.textContent = formatSyncTime(payload.fetchedAt);
    populateTraits(roster);
    renderRoster();
    setReadout(`Roster online, Sir. ${roster.length} characters available.`);
    if (!roster.length) {
      emptyText.hidden = false;
      emptyText.textContent = "The roster is empty.";
    } else {
      emptyText.textContent = "No characters match the current filters.";
    }
  } catch {
    rosterPanel.hidden = true;
    setError("Could not reach the local server.");
  } finally {
    setLoading(false);
  }
}

connectButton.addEventListener("click", () => {
  window.location.href = "/auth/login";
});

disconnectButton.addEventListener("click", async () => {
  await fetch("/auth/logout", {
    method: "POST",
    headers: { "x-csrf-token": csrfToken },
  });
  window.location.href = "/";
});

syncButton.addEventListener("click", () => {
  loadRoster({ refresh: true });
});

tabRoster.addEventListener("click", () => showView("roster"));
tabTeams.addEventListener("click", () => showView("teams"));
tabUpgrades.addEventListener("click", () => showView("upgrades"));
analyseTeamsButton.addEventListener("click", loadTeams);
analyseUpgradesButton.addEventListener("click", loadUpgrades);
upgradeTrait.addEventListener("change", () => {
  if (upgradeTrait.value) upgradeTraitText.value = "";
});
teamTrait.addEventListener("change", () => {
  if (teamTrait.value) teamTraitText.value = "";
});

[filterName, filterTrait, filterGear, filterPower, sortBy].forEach((element) => {
  element.addEventListener("input", renderRoster);
  element.addEventListener("change", renderRoster);
});

loadSession()
  .then((session) => {
    if (session.signedIn) return loadRoster();
    return null;
  })
  .catch(() => {
    stateEl.textContent = "Session unread";
    setReadout("I could not read the local session, Sir.");
    setError("Could not read the local session.");
  });
