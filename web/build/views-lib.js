let libraryFilter = { q: "", installed: "all", status: "", rating: "", sort: "name", genre: "", platform: "", year: "", developer: "" };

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

function renderLibrary(view) {
  const igdb = !!S.settings.igdbConfigured;
  const facets = igdb ? collectMetaFacets() : { genres: [], platforms: [], years: [], developers: [] };
  const statuses = ["playing", "completed", "paused", "abandoned"];
  const installedCount = S.games.filter(g => g.installed).length;
  const opts = (list, label) => `<option value="">${label}</option>` + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  const stored = libraryFilter;
  const addBtn = `<button class="btn" id="add-game-btn">${icon("plus")}Add game</button>`;
  const sub = `${S.games.length} ${S.games.length === 1 ? "game" : "games"} · ${installedCount} installed`;
  view.innerHTML = `
    ${pageHead("library", "Library", sub, addBtn)}
    <div class="filters">
      <div class="search-box">${icon("search")}<input class="input" id="f-q" placeholder="Search games" value="${esc(stored.q)}" aria-label="Search games"></div>
      <select class="select" id="f-installed" aria-label="Install state">
        <option value="all">All</option>
        <option value="installed">Installed</option>
        <option value="not">Not installed</option>
      </select>
      <select class="select" id="f-status" aria-label="Status">${opts(statuses, "Any status")}</select>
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
      ${igdb
        ? `<select class="select" id="f-genre" aria-label="Genre">${opts(facets.genres, "Any genre")}</select>
           <select class="select" id="f-platform" aria-label="Platform">${opts(facets.platforms, "Any platform")}</select>
           <select class="select" id="f-year" aria-label="Year">${opts(facets.years, "Any year")}</select>
           <select class="select" id="f-developer" aria-label="Developer">${opts(facets.developers, "Any developer")}</select>`
        : `<div class="filters-note">${icon("info", "icon-sm")}Add IGDB keys in Settings to filter by genre, platform, year, or developer.</div>`}
    </div>
    <div class="lib-grid" id="lib-grid"></div>`;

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
  stat.value = stored.status;
  rate.value = stored.rating;
  sort.value = stored.sort;
  if (genre) genre.value = stored.genre;
  if (platform) platform.value = stored.platform;
  if (year) year.value = stored.year;
  if (developer) developer.value = stored.developer;

  function draw() {
    libraryFilter.q = q.value;
    libraryFilter.installed = inst.value;
    libraryFilter.status = stat.value;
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
    if (!list.length) {
      grid.innerHTML = S.games.length
        ? emptyHtml("search", "No games match these filters")
        : emptyHtml("library", "No games yet");
      return;
    }
    grid.innerHTML = list.map(tileHtml).join("");
    bindActivate(grid, "[data-id]", t => navTo("#/game/" + t.dataset.id));
  }

  [q, inst, stat, rate, sort, genre, platform, year, developer].forEach(el => {
    if (!el) return;
    el.addEventListener(el === q ? "input" : "change", draw);
  });
  view.querySelector("#add-game-btn").addEventListener("click", () => openGameDialog());
  draw();
}
