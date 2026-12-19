let searchState = { query: "", results: [], selected: null, detail: null, detailLoading: false, exePath: "", loading: false, searched: false, error: "", timer: null, seq: 0, busy: false };

const ADD_STATUSES = [
  ["wishlist", "bookmark", "Wishlist"],
  ["playing", "play", "Playing"],
  ["completed", "check", "Completed"],
  ["paused", "pause", "Paused"],
  ["abandoned", "close", "Abandoned"]
];

function emptySearchState() {
  return { query: "", results: [], selected: null, detail: null, detailLoading: false, exePath: "", loading: false, searched: false, error: "", timer: null, seq: 0, busy: false };
}

function libraryGameFor(r) {
  return S.games.find(g => g.metadata && g.metadata.source === r.source && Number(g.metadata.sourceId) === Number(r.sourceId));
}

function metadataSourceLabel(r) {
  return r.source === "tgdb" ? "TheGamesDB" : "Steam";
}

function metadataResultMeta(r) {
  return [
    r.released ? r.released.slice(0, 4) : "",
    r.developer || "",
    (r.platforms || []).slice(0, 2).join(", ")
  ].filter(Boolean).join(" · ");
}

function metadataCoverHtml(r, cls) {
  const img = r.coverUrl ? `<img src="${esc(r.coverUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "";
  return `<div class="${cls}"><span>${esc(gameInitials(r.name))}</span>${img}</div>`;
}

function mergeDetail(base, detail) {
  if (!detail || detail.source !== base.source || Number(detail.sourceId) !== Number(base.sourceId)) return base;
  const out = { ...base };
  ["name", "description", "developer", "publisher", "released", "coverUrl"].forEach(key => {
    if (detail[key]) out[key] = detail[key];
  });
  ["genres", "platforms"].forEach(key => {
    if (detail[key] && detail[key].length) out[key] = detail[key];
  });
  return out;
}

function searchDetailInfo(r) {
  return mergeDetail(r, searchState.detail);
}

function openSearchDialog() {
  const existing = document.querySelector(".search-dialog");
  if (existing) {
    const input = existing.querySelector(".search-input");
    if (input) { input.focus(); input.select(); }
    return;
  }
  closeDialog();
  if (searchState.timer) clearTimeout(searchState.timer);
  searchState = emptySearchState();
  const bd = document.createElement("div");
  bd.className = "dialog-backdrop";
  bd.innerHTML = `<div class="search-dialog" role="dialog" aria-modal="true" aria-label="Search games">
    <div class="search-box-row">
      <span class="search-field-icon">${icon("search")}</span>
      <input class="search-input" id="search-input" type="text" inputmode="search" placeholder="Search games" aria-label="Search games" autocomplete="off" spellcheck="false">
      <button type="button" class="btn btn-ghost btn-icon btn-sm" id="search-close" aria-label="Close search">${icon("close", "icon-sm")}</button>
    </div>
    <div class="search-body" id="search-body"></div>
    <div class="search-foot">
      <span class="sub">${icon("check", "icon-sm")}Steam${S.settings.tgdbConfigured ? " + TheGamesDB" : ""}</span>
      <span class="sub">${S.settings.tgdbConfigured ? "Retro and emulated games included" : "Add a free TheGamesDB key in Settings for retro games"}</span>
    </div>
  </div>`;
  document.body.appendChild(bd);
  bd.addEventListener("mousedown", e => { if (e.target === bd) closeSearchDialog(); });
  bd.querySelector("#search-close").addEventListener("click", closeSearchDialog);
  dialogKey = e => { if (e.key === "Escape") closeSearchDialog(); };
  document.addEventListener("keydown", dialogKey);
  const input = bd.querySelector("#search-input");
  input.addEventListener("input", onSearchInput);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (searchState.timer) clearTimeout(searchState.timer);
      runSearch();
    }
  });
  renderSearchBody();
  input.focus();
}

function closeSearchDialog() {
  if (searchState.timer) clearTimeout(searchState.timer);
  searchState.timer = null;
  searchState.seq++;
  closeDialog();
  const btn = document.getElementById("open-search");
  if (btn) btn.focus();
}

function onSearchInput(e) {
  searchState.query = e.target.value;
  searchState.selected = null;
  searchState.detail = null;
  searchState.detailLoading = false;
  searchState.exePath = "";
  if (searchState.timer) clearTimeout(searchState.timer);
  searchState.seq++;
  const q = searchState.query.trim();
  if (!q) {
    searchState.results = [];
    searchState.loading = false;
    searchState.searched = false;
    searchState.error = "";
    renderSearchBody();
    return;
  }
  searchState.loading = false;
  searchState.searched = false;
  searchState.error = "";
  renderSearchBody();
  searchState.timer = setTimeout(runSearch, 280);
}

async function runSearch() {
  const q = searchState.query.trim();
  if (!q) return;
  const id = ++searchState.seq;
  searchState.loading = true;
  searchState.searched = false;
  searchState.error = "";
  searchState.selected = null;
  searchState.detail = null;
  renderSearchBody();
  try {
    const res = await api("GET", "/api/steam/search?q=" + encodeURIComponent(q));
    if (id !== searchState.seq) return;
    searchState.loading = false;
    searchState.searched = true;
    searchState.results = res.results || [];
  } catch (err) {
    if (id !== searchState.seq) return;
    searchState.loading = false;
    searchState.searched = true;
    searchState.error = err.message || "Search failed";
    searchState.results = [];
  }
  renderSearchBody();
}

async function loadSearchDetail(r) {
  const id = searchState.seq;
  searchState.detail = null;
  searchState.detailLoading = true;
  renderSearchBody();
  let detail = null;
  try {
    detail = await api("GET", "/api/steam/detail?source=" + encodeURIComponent(r.source) + "&id=" + encodeURIComponent(r.sourceId));
  } catch {}
  if (id !== searchState.seq || searchState.selected !== r) return;
  searchState.detail = detail;
  searchState.detailLoading = false;
  renderSearchBody();
}
