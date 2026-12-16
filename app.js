const STORAGE_KEY = "mcpvp.players.v1";
const LEGACY_KEY = "blocktier.entries.v1";
const tiers = ["HT1", "LT1", "HT2", "LT2", "HT3", "LT3", "HT4", "LT4", "HT5", "LT5"];
const modes = [
  { id: "vanilla", label: "Vanilla", icon: "⬡" },
  { id: "uhc", label: "UHC", icon: "♥" },
  { id: "pot", label: "Pot", icon: "⚗" },
  { id: "nethpot", label: "NethPot", icon: "◉" },
  { id: "smp", label: "SMP", icon: "✦" },
  { id: "sword", label: "Sword", icon: "⚔" },
  { id: "axe", label: "Axe", icon: "⚒" },
  { id: "mace", label: "Mace", icon: "♜" },
  { id: "spear", label: "Spear", icon: "⌁" },
  { id: "crystal", label: "Crystal", icon: "◇" },
  { id: "other", label: "Other", icon: "⋯" }
];

const dialog = document.querySelector("#player-dialog");
const form = document.querySelector("#player-form");
const rows = document.querySelector("#player-rows");
const tableHead = document.querySelector("#table-head");
const emptyState = document.querySelector("#empty-state");
const searchInput = document.querySelector("#search-input");
const modeTabs = document.querySelector("#mode-tabs");
let selectedMode = "overall";
let players = loadPlayers();

function isPlayer(player) {
  return player && typeof player.id === "string" &&
    typeof player.username === "string" && player.tiers &&
    typeof player.tiers === "object" && typeof player.createdAt === "string";
}

function loadPlayers() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(saved)) return saved.filter(isPlayer);

    const oldEntries = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    if (!Array.isArray(oldEntries)) return [];
    const migrated = new Map();
    oldEntries.forEach(entry => {
      if (!entry || typeof entry.username !== "string" || !tiers.includes(entry.tier)) return;
      const key = entry.username.trim().toLocaleLowerCase("de");
      if (!key) return;
      if (!migrated.has(key)) {
        migrated.set(key, {
          id: crypto.randomUUID(),
          username: entry.username.trim(),
          region: "",
          discord: entry.discord || "",
          tiers: {},
          createdAt: entry.createdAt || new Date().toISOString()
        });
      }
      const mode = modes.find(item => item.label === entry.mode);
      if (mode) migrated.get(key).tiers[mode.id] = entry.tier;
    });
    const result = [...migrated.values()];
    if (result.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    return result;
  } catch (error) {
    console.error("Could not load saved MCPVP rankings:", error);
    return [];
  }
}

function savePlayers() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(players));
  } catch (error) {
    console.error("Could not save MCPVP rankings:", error);
    alert("Die Änderungen konnten nicht gespeichert werden. Prüfe bitte den Speicherplatz im Browser.");
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function tierValue(tier) {
  const index = tiers.indexOf(tier);
  return index < 0 ? 0 : tiers.length - index;
}

function score(player) {
  return Object.values(player.tiers).reduce((total, tier) => total + tierValue(tier), 0);
}

function comparePlayers(a, b) {
  if (selectedMode !== "overall") {
    return tierValue(b.tiers[selectedMode]) - tierValue(a.tiers[selectedMode]) ||
      a.username.localeCompare(b.username, "de");
  }
  return score(b) - score(a) || a.username.localeCompare(b.username, "de");
}

function playerList() {
  const query = searchInput.value.trim().toLocaleLowerCase("de");
  return players.filter(player => {
    const matchesQuery = !query ||
      `${player.username} ${player.discord || ""}`.toLocaleLowerCase("de").includes(query);
    return matchesQuery && (selectedMode === "overall" || Boolean(player.tiers[selectedMode]));
  }).sort(comparePlayers);
}

function renderTabs() {
  modeTabs.innerHTML = [
    { id: "overall", label: "Overall", icon: "🏆" },
    ...modes
  ].map(mode => `
    <button class="mode-tab${selectedMode === mode.id ? " selected" : ""}" type="button" data-mode="${mode.id}" aria-pressed="${selectedMode === mode.id}">
      <span class="tab-icon">${mode.icon}</span><span>${mode.label}</span>
    </button>`).join("");
}

function renderHead() {
  if (selectedMode === "overall") {
    tableHead.innerHTML = `<tr><th class="rank-heading">#</th><th>SPIELER</th><th>REGION</th><th>TIERS</th><th class="action-heading"><span class="sr-only">Aktionen</span></th></tr>`;
    return;
  }
  tableHead.innerHTML = `<tr><th class="rank-heading">#</th><th>SPIELER</th><th>REGION</th><th>${escapeHtml(modes.find(mode => mode.id === selectedMode).label.toUpperCase())} TIER</th><th class="action-heading"><span class="sr-only">Aktionen</span></th></tr>`;
}

function tierBadge(mode, tier) {
  const value = tier || "—";
  return `<span class="tier-item${tier ? "" : " tier-empty"}" title="${escapeHtml(mode.label)}${tier ? ` · ${escapeHtml(tier)}` : " · Kein Tier"}">
    <span class="tier-icon">${mode.icon}</span><span class="tier-label${tier ? ` tier-${tier.toLowerCase()}` : ""}">${escapeHtml(value)}</span>
  </span>`;
}

function renderRows() {
  const filtered = playerList();
  rows.innerHTML = filtered.map((player, index) => {
    const tierContent = selectedMode === "overall"
      ? `<div class="tier-list">${modes.map(mode => tierBadge(mode, player.tiers[mode.id])).join("")}</div>`
      : tierBadge(modes.find(mode => mode.id === selectedMode), player.tiers[selectedMode]);
    const subtitle = selectedMode === "overall"
      ? `${score(player)} Tier-Punkte`
      : `${escapeHtml(modes.find(mode => mode.id === selectedMode).label)} Ranking`;
    return `<tr>
      <td class="rank-cell"><span class="rank-number${index < 3 ? ` rank-${index + 1}` : ""}">${index + 1}</span></td>
      <td><div class="player-cell"><span class="player-avatar">${escapeHtml([...player.username.trim()].slice(0, 2).join("").toUpperCase())}</span><div><strong>${escapeHtml(player.username)}</strong><small>${subtitle}</small></div></div></td>
      <td><span class="region-badge region-${escapeHtml((player.region || "NA").toLowerCase())}">${escapeHtml(player.region || "—")}</span></td>
      <td>${tierContent}</td>
      <td class="row-action"><button class="delete-button" type="button" data-delete="${escapeHtml(player.id)}" aria-label="${escapeHtml(player.username)} entfernen" title="Spieler entfernen">×</button></td>
    </tr>`;
  }).join("");

  emptyState.classList.toggle("visible", filtered.length === 0);
  document.querySelector("#result-count").textContent =
    `${filtered.length} ${filtered.length === 1 ? "Spieler" : "Spieler"}`;
  document.querySelector("#board-title").textContent = selectedMode === "overall"
    ? "Overall Ranking"
    : `${modes.find(mode => mode.id === selectedMode).label} Ranking`;
  document.querySelector("#board-description").textContent = selectedMode === "overall"
    ? "Tier-Punkte: HT1 = 10 · LT5 = 1"
    : `Spieler mit eingetragenem Tier im Modus ${modes.find(mode => mode.id === selectedMode).label}`;
}

function render() {
  renderTabs();
  renderHead();
  renderRows();
}

function openDialog() {
  form.reset();
  document.querySelector("#tier-inputs").innerHTML = modes.map(mode => `
    <label class="tier-input">
      <span><i>${mode.icon}</i>${mode.label}</span>
      <select name="tier-${mode.id}" aria-label="${mode.label} Tier">
        <option value="">—</option>${tiers.map(tier => `<option>${tier}</option>`).join("")}
      </select>
    </label>`).join("");
  dialog.showModal();
  form.elements.username.focus();
}

document.querySelector("#add-player-button").addEventListener("click", openDialog);
document.querySelector("#mobile-add-button").addEventListener("click", openDialog);
document.querySelector("#empty-add-button").addEventListener("click", openDialog);
document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});

modeTabs.addEventListener("click", event => {
  const button = event.target.closest("[data-mode]");
  if (!button) return;
  selectedMode = button.dataset.mode;
  render();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const username = String(data.get("username") || "").trim();
  if (!username) return;
  const playerTiers = Object.fromEntries(modes
    .map(mode => [mode.id, String(data.get(`tier-${mode.id}`) || "")])
    .filter(([, tier]) => tiers.includes(tier)));
  const key = username.toLocaleLowerCase("de");
  const existing = players.find(player => player.username.toLocaleLowerCase("de") === key);
  if (existing) {
    existing.region = String(data.get("region") || existing.region || "");
    existing.discord = String(data.get("discord") || existing.discord || "").trim();
    existing.tiers = { ...existing.tiers, ...playerTiers };
  } else {
    players.push({
      id: crypto.randomUUID(),
      username,
      region: String(data.get("region") || ""),
      discord: String(data.get("discord") || "").trim(),
      tiers: playerTiers,
      createdAt: new Date().toISOString()
    });
  }
  savePlayers();
  render();
  dialog.close();
});

rows.addEventListener("click", event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  players = players.filter(player => player.id !== button.dataset.delete);
  savePlayers();
  render();
});

searchInput.addEventListener("input", renderRows);

document.querySelector("#export-button").addEventListener("click", () => {
  if (!players.length) {
    alert("Es gibt noch keine Spieler zum Exportieren.");
    return;
  }
  const columns = ["Minecraft Name", "Region", "Discord", ...modes.map(mode => mode.label)];
  const csvCell = value => `"${String(value).replaceAll('"', '""')}"`;
  const csv = [columns, ...players.map(player => [
    player.username, player.region || "", player.discord || "",
    ...modes.map(mode => player.tiers[mode.id] || "")
  ])].map(row => row.map(csvCell).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "mcpvp-rankings.csv";
  link.click();
  URL.revokeObjectURL(url);
});

document.querySelector("#copy-server-button").addEventListener("click", async event => {
  try {
    await navigator.clipboard.writeText("mcpvp.de");
    event.currentTarget.innerHTML = "Kopiert! <span>✓</span>";
    setTimeout(() => { event.currentTarget.innerHTML = "mcpvp.de <span>▢</span>"; }, 1500);
  } catch (error) {
    console.error("Could not copy server address:", error);
    alert("Kopieren nicht möglich. Serveradresse: mcpvp.de");
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "/" && !dialog.open && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

render();
