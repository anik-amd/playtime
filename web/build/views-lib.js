let libraryFilter = { tab: "playing", q: "", installed: "all", status: "", rating: "", sort: "name", genre: "", platform: "", year: "", developer: "" };

function readLibraryLayout() {
  try { return localStorage.getItem("pt-library-layout") === "list" ? "list" : "grid"; } catch { return "grid"; }
}

function saveLibraryLayout(layout) {
  try { localStorage.setItem("pt-library-layout", layout); } catch {}
}

let libraryLayout = readLibraryLayout();

const LIB_TABS = [
  ["playing", "Playing"],
  ["played", "Played"],
  ["wishlist", "Wishlist"]
];

const PLAYED_STATUSES = ["completed", "paused", "abandoned"];

function inLibraryTab(g, tab) {
  const s = g.status || "";
  if (tab === "playing") return s === "playing" || s === "";
  if (tab === "played") return PLAYED_STATUSES.includes(s);
  return s === "wishlist";
}

function tabEmptyMessage(tab) {
  if (tab === "playing") return "No games in progress";
  if (tab === "played") return "No played games yet";
  return "No wishlist games yet";
}

function collectMetaFacets() {
  const genres = new Set(), platforms = new Set(), years = new Set(), developers = new Set();
  S.games.forEach(g => {
    const m = g.metadata || {};
    (m.genres || []).forEach(x => genres.add(x));
    (m.platforms || []).forEach(x => platforms.add(x));
    if (m.released) years.add(m.released.slice(0, 4));
    if (m.developer) developers.add(m.developer);
  });
  const sorted = set => [...set].sort((a, b) => a.localeCompare(b));
  return { genres: sorted(genres), platforms: sorted(platforms), years: sorted(years).reverse(), developers: sorted(developers) };
}

function tileHtml(g) {
  const time = g.totalSeconds ? `<span class="tile-rating">${icon("clock", "icon-sm")}<span>${fmtDur(g.totalSeconds)}</span></span>` : `<span class="tile-none">No playtime</span>`;
  const rating = g.rating ? `<span class="tile-rating star-on">${icon("star", "icon-sm")}<span>${g.rating}</span></span>` : "";
  const status = g.status ? statusTag(g.status) : `<span class="tile-nostatus">No status</span>`;
  return `<div class="tile" data-id="${esc(g.id)}" tabindex="0" role="link">
    <div class="tile-cover">${coverHtml(g)}</div>
    <div class="tile-body">
      <div class="tile-name" title="${esc(g.name)}">${esc(g.name)}</div>
      <div class="tile-meta">${time}${rating}</div>
      <div class="tile-foot">${status}${g.installed ? "" : `<span class="tile-missing">${icon("monitor", "icon-sm")}Not installed</span>`}</div>
    </div>
  </div>`;
}

function listRowHtml(g) {
  const status = g.status ? statusTag(g.status) : `<span class="tile-nostatus">No status</span>`;
  const rating = g.rating ? `<span class="tile-rating star-on">${icon("star", "icon-sm")}<span>${g.rating}</span></span>` : `<span class="tile-none">—</span>`;
  const last = g.lastPlayed ? esc(fmtDate(g.lastPlayed)) : `<span class="tile-none">Never</span>`;
  return `<div class="game-list-row" data-id="${esc(g.id)}" tabindex="0" role="link">
    <span class="game-list-game">${gameThumb(g.id)}<span class="row-main"><span class="row-name">${esc(g.name)}</span>${g.installed ? "" : `<span class="row-sub">${icon("monitor", "icon-sm")}Not installed</span>`}</span></span>
    <span class="game-list-cell">${status}</span>
    <span class="game-list-cell">${rating}</span>
    <span class="game-list-cell">${last}</span>
    <span class="game-list-cell num">${fmtDur(g.totalSeconds || 0)}</span>
  </div>`;
}

function renderLibrary(view) {
  if (!LIB_TABS.some(t => t[0] === libraryFilter.tab)) libraryFilter.tab = "playing";
  const facets = collectMetaFacets();
  const tab = libraryFilter.tab;
  const statuses = tab === "played" ? PLAYED_STATUSES : [];
  if (tab === "played" && libraryFilter.status && !PLAYED_STATUSES.includes(libraryFilter.status)) libraryFilter.status = "";
  const counts = {};
  LIB_TABS.forEach(([value]) => { counts[value] = S.games.filter(g => inLibraryTab(g, value)).length; });
  const installedCount = S.games.filter(g => g.installed).length;
  const opts = (list, label) => `<option value="">${label}</option>` + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  const stored = libraryFilter;
  const sub = `${S.games.length} ${S.games.length === 1 ? "game" : "games"} · ${installedCount} installed`;
  const layoutSeg = `<div class="seg layout-seg" id="layout-seg" role="group" aria-label="Layout">
    <button type="button" data-layout="grid" class="${libraryLayout === "grid" ? "on" : ""}" aria-pressed="${libraryLayout === "grid"}" aria-label="Grid view" title="Grid view">${icon("overview", "icon-sm")}</button>
    <button type="button" data-layout="list" class="${libraryLayout === "list" ? "on" : ""}" aria-pressed="${libraryLayout === "list"}" aria-label="List view" title="List view">${icon("stack", "icon-sm")}</button>
  </div>`;
  const tabsHtml = `<div class="lib-tabs" role="tablist" aria-label="Library">
    ${LIB_TABS.map(([value, label]) => `<button type="button" class="lib-tab ${tab === value ? "on" : ""}" role="tab" aria-selected="${tab === value}" data-tab="${value}">${esc(label)}<span class="lib-tab-count">${counts[value]}</span></button>`).join("")}
  </div>`;
  view.innerHTML = `
    ${pageHead("library", "Library", sub, layoutSeg)}
    ${tabsHtml}
    <div class="filters">
      <div class="search-box">${icon("search")}<input class="input" id="f-q" placeholder="Search games" value="${esc(stored.q)}" aria-label="Search games"></div>
      <button type="button" class="btn btn-ghost filters-toggle" id="filters-toggle" aria-expanded="false">${icon("settings", "icon-sm")}Filters</button>
      <select class="select" id="f-installed" aria-label="Install state">
        <option value="all">All</option>
        <option value="installed">Installed</option>
        <option value="not">Not installed</option>
      </select>
      ${statuses.length ? `<select class="select" id="f-status" aria-label="Status"><option value="">Any status</option>${statuses.map(s => `<option value="${s}">${statusLabel(s)}</option>`).join("")}</select>` : ""}
      <select class="select" id="f-rating" aria-label="Rating">
        <option value="">Any rating</option>
        ${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} star${n > 1 ? "s" : ""}</option>`).join("")}
        <option value="unrated">Unrated</option>
      </select>
      <select class="select" id="f-sort" aria-label="Sort by">
        <option value="name">Name</option>
        <option value="playtime">Playtime</option>
        <option value="last">Last played</option>
        <option value="rating">Rating</option>
        <option value="added">Date added</option>
      </select>
      ${facets.genres.length ? `<select class="select" id="f-genre" aria-label="Genre">${opts(facets.genres, "Any genre")}</select>` : ""}
      ${facets.platforms.length ? `<select class="select" id="f-platform" aria-label="Platform">${opts(facets.platforms, "Any platform")}</select>` : ""}
      ${facets.years.length ? `<select class="select" id="f-year" aria-label="Year">${opts(facets.years, "Any year")}</select>` : ""}
      ${facets.developers.length ? `<select class="select" id="f-developer" aria-label="Developer">${opts(facets.developers, "Any developer")}</select>` : ""}
    </div>
    <div id="lib-grid"></div>`;

  const q = view.querySelector("#f-q");
  const inst = view.querySelector("#f-installed");
  const stat = view.querySelector("#f-status");
  const rate = view.querySelector("#f-rating");
  const sort = view.querySelector("#f-sort");
  const genre = view.querySelector("#f-genre");
  const platform = view.querySelector("#f-platform");
  const year = view.querySelector("#f-year");
  const developer = view.querySelector("#f-developer");
  inst.value = stored.installed;
  if (stat) stat.value = [...stat.options].some(o => o.value === stored.status) ? stored.status : "";
  rate.value = stored.rating;
  sort.value = stored.sort;
  if (genre) genre.value = stored.genre;
  if (platform) platform.value = stored.platform;
  if (year) year.value = stored.year;
  if (developer) developer.value = stored.developer;

  function draw() {
    libraryFilter.q = q.value;
    libraryFilter.installed = inst.value;
    libraryFilter.status = stat ? stat.value : "";
    libraryFilter.rating = rate.value;
    libraryFilter.sort = sort.value;
    libraryFilter.genre = genre ? genre.value : "";
    libraryFilter.platform = platform ? platform.value : "";
    libraryFilter.year = year ? year.value : "";
    libraryFilter.developer = developer ? developer.value : "";
    const f = libraryFilter;
    const needle = f.q.trim().toLowerCase();
    const list = S.games.filter(g => {
      const m = g.metadata || {};
      if (!inLibraryTab(g, f.tab)) return false;
      if (needle && !g.name.toLowerCase().includes(needle) && !(m.developer || "").toLowerCase().includes(needle)) return false;
      if (f.installed === "installed" && !g.installed) return false;
      if (f.installed === "not" && g.installed) return false;
      if (f.status && g.status !== f.status) return false;
      if (f.rating === "unrated" && g.rating) return false;
      if (f.rating && f.rating !== "unrated" && g.rating !== Number(f.rating)) return false;
      if (f.genre && !(m.genres || []).includes(f.genre)) return false;
      if (f.platform && !(m.platforms || []).includes(f.platform)) return false;
      if (f.year && !(m.released || "").startsWith(f.year)) return false;
      if (f.developer && m.developer !== f.developer) return false;
      return true;
    });
    const sortBy = f.sort;
    list.sort((a, b) => {
      if (sortBy === "playtime") return (b.totalSeconds || 0) - (a.totalSeconds || 0);
      if (sortBy === "last") return new Date(b.lastPlayed || 0) - new Date(a.lastPlayed || 0);
      if (sortBy === "rating") return (b.rating || 0) - (a.rating || 0);
      if (sortBy === "added") return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      return a.name.localeCompare(b.name);
    });
    const grid = view.querySelector("#lib-grid");
    grid.className = libraryLayout === "list" ? "game-list" : "lib-grid";
    if (!list.length) {
      grid.innerHTML = counts[f.tab]
        ? emptyHtml("search", "No games match these filters")
        : emptyHtml("library", tabEmptyMessage(f.tab));
      return;
    }
    grid.innerHTML = libraryLayout === "list"
      ? `<div class="game-list-head"><span>Game</span><span>Status</span><span>Rating</span><span>Last played</span><span class="num">Playtime</span></div>` + list.map(listRowHtml).join("")
      : list.map(tileHtml).join("");
    bindActivate(grid, "[data-id]", t => navTo("#/game/" + t.dataset.id));
  }

  view.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => {
    libraryFilter.tab = b.dataset.tab;
    libraryFilter.status = "";
    view.classList.remove("view-enter");
    renderLibrary(view);
  }));
  [q, inst, stat, rate, sort, genre, platform, year, developer].forEach(el => {
    if (!el) return;
    el.addEventListener(el === q ? "input" : "change", draw);
  });
  const filtersToggle = view.querySelector("#filters-toggle");
  if (filtersToggle) filtersToggle.addEventListener("click", () => {
    const open = view.querySelector(".filters").classList.toggle("open");
    filtersToggle.setAttribute("aria-expanded", open ? "true" : "false");
    filtersToggle.innerHTML = `${icon("settings", "icon-sm")}${open ? "Hide filters" : "Filters"}`;
  });
  view.querySelectorAll("#layout-seg [data-layout]").forEach(b => b.addEventListener("click", () => {
    libraryLayout = b.dataset.layout;
    saveLibraryLayout(libraryLayout);
    view.querySelectorAll("#layout-seg [data-layout]").forEach(x => {
      const on = x.dataset.layout === libraryLayout;
      x.classList.toggle("on", on);
      x.setAttribute("aria-pressed", on ? "true" : "false");
    });
    draw();
  }));
  draw();
}
