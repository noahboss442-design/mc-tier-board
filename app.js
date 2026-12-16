const STORAGE_KEY = "blocktier.entries.v1";
const tierOrder = ["HT1", "LT1", "HT2", "LT2", "HT3", "LT3", "HT4", "LT4", "HT5", "LT5"];

const dialog = document.querySelector("#player-dialog");
const form = document.querySelector("#player-form");
const rows = document.querySelector("#player-rows");
const emptyState = document.querySelector("#empty-state");
const searchInput = document.querySelector("#search-input");
const modeFilter = document.querySelector("#mode-filter");
const tierFilter = document.querySelector("#tier-filter");

let entries = loadEntries();

function loadEntries() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter(isEntry) : [];
  } catch (error) {
    console.error("Could not load saved tier entries:", error);
    return [];
  }
}

function isEntry(entry) {
  return entry && typeof entry.id === "string" &&
    typeof entry.username === "string" && typeof entry.mode === "string" &&
    tierOrder.includes(entry.tier) && typeof entry.createdAt === "string";
}

function saveEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error("Could not save tier entries:", error);
    alert("Deine Einträge konnten nicht gespeichert werden. Prüfe bitte den Speicherplatz im Browser.");
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function initials(name) {
  return [...name.trim()].slice(0, 2).join("").toUpperCase();
}

function formatDate(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function visibleEntries() {
  const query = searchInput.value.trim().toLocaleLowerCase("de");
  return entries.filter(entry => {
    const matchesText = !query || `${entry.username} ${entry.discord || ""}`.toLocaleLowerCase("de").includes(query);
    return matchesText &&
      (!modeFilter.value || entry.mode === modeFilter.value) &&
      (!tierFilter.value || entry.tier === tierFilter.value);
  }).sort((a, b) => tierOrder.indexOf(a.tier) - tierOrder.indexOf(b.tier) ||
    a.username.localeCompare(b.username, "de"));
}

function render() {
  const filtered = visibleEntries();
  rows.innerHTML = filtered.map(entry => `
    <tr>
      <td><div class="player-cell"><span class="player-avatar">${escapeHtml(initials(entry.username))}</span><span class="player-name">${escapeHtml(entry.username)}</span></div></td>
      <td><span class="mode-chip">${escapeHtml(entry.mode)}</span></td>
      <td><span class="tier-badge">${escapeHtml(entry.tier)}</span></td>
      <td class="discord-cell">${escapeHtml(entry.discord || "—")}</td>
      <td class="date-cell">${escapeHtml(formatDate(entry.createdAt))}</td>
      <td><button class="delete-button" type="button" data-delete="${escapeHtml(entry.id)}" aria-label="${escapeHtml(entry.username)} entfernen" title="Eintrag entfernen">×</button></td>
    </tr>`).join("");

  emptyState.classList.toggle("visible", filtered.length === 0);
  document.querySelector("#total-players").textContent = new Set(entries.map(entry => entry.username.toLocaleLowerCase("de"))).size;
  document.querySelector("#total-entries").textContent = entries.length;
  const bestTier = entries.reduce((best, entry) =>
    !best || tierOrder.indexOf(entry.tier) < tierOrder.indexOf(best) ? entry.tier : best, "");
  document.querySelector("#top-tier").textContent = bestTier || "—";
  document.querySelector("#visible-count").textContent = filtered.length;
  document.querySelector("#footer-count").textContent = `${filtered.length} ${filtered.length === 1 ? "Eintrag" : "Einträge"}`;
}

function openDialog() {
  form.reset();
  dialog.showModal();
  form.elements.username.focus();
}

document.querySelector("#add-player-button").addEventListener("click", openDialog);
document.querySelector("#empty-add-button").addEventListener("click", openDialog);
document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  const data = new FormData(form);
  const username = String(data.get("username")).trim();
  const mode = String(data.get("mode"));
  const tier = String(data.get("tier"));
  if (!username || !mode || !tier) return;

  entries.push({
    id: crypto.randomUUID(),
    username,
    mode,
    tier,
    discord: String(data.get("discord") || "").trim(),
    createdAt: new Date().toISOString()
  });
  saveEntries();
  render();
  dialog.close();
});

rows.addEventListener("click", event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  entries = entries.filter(entry => entry.id !== button.dataset.delete);
  saveEntries();
  render();
});

[searchInput, modeFilter, tierFilter].forEach(control => control.addEventListener("input", render));
document.querySelector("#export-button").addEventListener("click", () => {
  if (!entries.length) {
    alert("Es gibt noch keine Einträge zum Exportieren.");
    return;
  }
  const columns = ["Minecraft Name", "Spielmodus", "Tier", "Discord", "Hinzugefügt"];
  const csvCell = value => `"${String(value).replaceAll('"', '""')}"`;
  const csv = [columns, ...entries.map(entry => [
    entry.username, entry.mode, entry.tier, entry.discord || "", formatDate(entry.createdAt)
  ])].map(row => row.map(csvCell).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "minecraft-tier-board.csv";
  link.click();
  URL.revokeObjectURL(url);
});

document.addEventListener("keydown", event => {
  if (event.key === "/" && !dialog.open && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

render();
