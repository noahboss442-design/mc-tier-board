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
const syncStatus = document.querySelector("#sync-status");
const submitButton = form.querySelector('button[type="submit"]');
let selectedMode = "overall";
let players = [];
let cloudEnabled = false;

const cloudConfig = window.MCPVP_SUPABASE || {};
const cloudUrl = String(cloudConfig.url || "").replace(/\/+$/, "");
const cloudKey = String(cloudConfig.anonKey || "");
const cloudConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cloudUrl) &&
  cloudKey.length > 20 && !cloudKey.startsWith("YOUR_");

function isPlayer(player) {
  return player && typeof player.id === "string" &&
    typeof player.username === "string" && player.tiers &&
    typeof player.tiers === "object" && typeof player.createdAt === "string";
}

function loadLocalPlayers() {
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
    setSyncStatus("Lokale Einträge konnten nicht gelesen werden.", "error");
    return [];
  }
}

function saveLocalPlayers() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(players));
  } catch (error) {
    console.error("Could not cache MCPVP rankings:", error);
    setSyncStatus("Cloud gespeichert, aber lokaler Browser-Cache konnte nicht gespeichert werden.", "error");
  }
}

function setSyncStatus(message, state = "ready") {
  syncStatus.textContent = message;
  syncStatus.dataset.state = state;
  document.querySelector("#sync-footnote").textContent = state === "ready"
    ? "Einträge werden mit Besuchern geteilt."
    : state === "local"
      ? "Aktuell nur in diesem Browser gespeichert."
      : "Prüfe Datenbank-Verbindung und Einstellungen.";
}

function serializePlayer(player) {
  return {
    id: player.id,
    username: player.username,
    region: player.region || "",
    discord: player.discord || "",
    tiers: player.tiers || {},
    created_at: player.createdAt
  };
}

function deserializePlayer(player) {
  return {
    id: player.id,
    username: player.username,
    region: player.region || "",
    discord: player.discord || "",
    tiers: player.tiers || {},
    createdAt: player.created_at
  };
}

async function cloudRequest(method, path, body) {
  const headers = {
    apikey: cloudKey,
    Authorization: `Bearer ${cloudKey}`,
    Accept: "application/json"
  };
  if (body) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers.Prefer = "return=minimal";

  const response = await fetch(`${cloudUrl}/rest/v1/players${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Datenbankfehler (${response.status}): ${details.slice(0, 180)}`);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function syncLocalEntries(remotePlayers) {
  const localPlayers = loadLocalPlayers();
  for (const local of localPlayers) {
    const existing = remotePlayers.find(player =>
      player.username.toLocaleLowerCase("de") === local.username.toLocaleLowerCase("de"));
    if (existing) {
      const merged = {
        ...existing,
        region: existing.region || local.region || "",
        discord: existing.discord || local.discord || "",
        tiers: { ...local.tiers, ...existing.tiers }
      };
      if (JSON.stringify(merged.tiers) !== JSON.stringify(existing.tiers) ||
          merged.region !== existing.region || merged.discord !== existing.discord) {
        await cloudRequest("PATCH", `?id=eq.${encodeURIComponent(existing.id)}`, serializePlayer(merged));
        Object.assign(existing, merged);
      }
    } else {
      await cloudRequest("POST", "", serializePlayer(local));
      remotePlayers.push(local);
    }
  }
}

async function loadSharedPlayers() {
  if (!cloudConfigured) {
    cloudEnabled = false;
    players = loadLocalPlayers();
    setSyncStatus("Nur in diesem Browser · Cloud noch nicht eingerichtet", "local");
    render();
    return;
  }

  setSyncStatus("Verbinde mit gemeinsamer Rangliste…", "loading");
  try {
    const data = await cloudRequest("GET", "?select=id,username,region,discord,tiers,created_at&order=username.asc");
    const remotePlayers = Array.isArray(data) ? data.map(deserializePlayer) : [];
    await syncLocalEntries(remotePlayers);
    players = remotePlayers;
    cloudEnabled = true;
    saveLocalPlayers();
    setSyncStatus("Gemeinsam online · alle Besucher sehen dieselbe Liste", "ready");
    render();
  } catch (error) {
    console.error("Could not load shared MCPVP rankings:", error);
    cloudEnabled = false;
    players = loadLocalPlayers();
    setSyncStatus("Cloud-Verbindung fehlgeschlagen · Änderungen sind nicht geteilt", "error");
    render();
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
    const rank = index < 3 ? ` rank-ribbon-${index + 1}` : "";
    const avatar = `https://mc-heads.net/avatar/${encodeURIComponent(player.username)}/48`;
    return `<tr>
      <td class="rank-cell"><div class="rank-ribbon${rank}"><span class="rank-number">${index + 1}.</span><span class="player-skin"><span>${escapeHtml([...player.username.trim()].slice(0, 2).join("").toUpperCase())}</span><img src="${escapeHtml(avatar)}" alt="" loading="lazy"></span></div></td>
      <td><div class="player-cell"><strong>${escapeHtml(player.username)}</strong><small><span class="rank-gem">◇</span> MCPVP Tier Rank (${score(player)} points)</small></div></td>
      <td><span class="region-badge region-${escapeHtml((player.region || "NA").toLowerCase())}">${escapeHtml(player.region || "—")}</span></td>
      <td>${tierContent}</td>
      <td class="row-action"><button class="delete-button" type="button" data-delete="${escapeHtml(player.id)}" aria-label="${escapeHtml(player.username)} entfernen" title="Spieler entfernen">×</button></td>
    </tr>`;
  }).join("");

  emptyState.classList.toggle("visible", filtered.length === 0);
  document.querySelector("#result-count").textContent = `${filtered.length} Spieler`;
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

form.addEventListener("submit", async event => {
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
  const player = existing
    ? {
      ...existing,
      region: String(data.get("region") || existing.region || ""),
      discord: String(data.get("discord") || existing.discord || "").trim(),
      tiers: { ...existing.tiers, ...playerTiers }
    }
    : {
      id: crypto.randomUUID(),
      username,
      region: String(data.get("region") || ""),
      discord: String(data.get("discord") || "").trim(),
      tiers: playerTiers,
      createdAt: new Date().toISOString()
    };

  submitButton.disabled = true;
  submitButton.textContent = "Speichere…";
  try {
    if (cloudEnabled) {
      await cloudRequest(existing ? "PATCH" : "POST", existing ? `?id=eq.${encodeURIComponent(player.id)}` : "", serializePlayer(player));
    }
    players = existing
      ? players.map(current => current.id === player.id ? player : current)
      : [...players, player];
    saveLocalPlayers();
    render();
    dialog.close();
  } catch (error) {
    console.error("Could not save player:", error);
    alert(`Spieler konnte nicht gespeichert werden: ${error.message}`);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Eintrag speichern";
  }
});

rows.addEventListener("click", async event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const player = players.find(item => item.id === button.dataset.delete);
  if (!player || !confirm(`${player.username} wirklich aus dem Ranking entfernen?`)) return;
  button.disabled = true;
  try {
    if (cloudEnabled) await cloudRequest("DELETE", `?id=eq.${encodeURIComponent(player.id)}`);
    players = players.filter(item => item.id !== player.id);
    saveLocalPlayers();
    render();
  } catch (error) {
    console.error("Could not delete player:", error);
    alert(`Spieler konnte nicht entfernt werden: ${error.message}`);
    button.disabled = false;
  }
});

rows.addEventListener("error", event => {
  if (event.target.matches(".player-skin img")) event.target.remove();
}, true);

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
loadSharedPlayers();
