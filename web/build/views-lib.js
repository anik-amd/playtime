function starHtml(rating) {
  let out = "";
  for (let i = 1; i <= 5; i++) out += `<span class="star ${i <= rating ? "on" : ""}" data-star="${i}">★</span>`;
  return out;
}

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

function renderLibrary(view) {
  const igdb = !!S.settings.igdbConfigured;
  const facets = igdb ? collectMetaFacets() : { genres: [], platforms: [], years: [], developers: [] };
  const statuses = ["playing", "completed", "paused", "abandoned"];
  const opts = (list, label) => `<option value="">${label}</option>` + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
  const stored = libraryFilter;
  view.innerHTML = `
    <div class="title-row">
      <div><h1>Library</h1><div class="sub">${S.games.length} ${S.games.length === 1 ? "game" : "games"}</div></div>
      <button class="btn" id="add-game-btn">Add game</button>
    </div>
    <div class="filters">
      <input class="input" id="f-q" placeholder="Search" value="${esc(stored.q)}">
      <select class="select" id="f-installed">
        <option value="all">All</option>
        <option value="installed">Installed</option>
        <option value="not">Not installed</option>
      </select>
      <select class="select" id="f-status">${opts(statuses, "Any status")}</select>
      <select class="select" id="f-rating">
        <option value="">Any rating</option>
        ${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} star${n > 1 ? "s" : ""}</option>`).join("")}
        <option value="unrated">Unrated</option>
      </select>
      <select class="select" id="f-sort">
        <option value="name">Name</option>
        <option value="playtime">Playtime</option>
        <option value="last">Last played</option>
        <option value="rating">Rating</option>
        <option value="added">Date added</option>
      </select>
      ${igdb
        ? `<select class="select" id="f-genre">${opts(facets.genres, "Any genre")}</select>
           <select class="select" id="f-platform">${opts(facets.platforms, "Any platform")}</select>
           <select class="select" id="f-year">${opts(facets.years, "Any year")}</select>
           <select class="select" id="f-developer">${opts(facets.developers, "Any developer")}</select>`
        : `<div class="sub" style="flex-basis:100%">Add IGDB keys in Settings to filter by genre, platform, year, or developer.</div>`}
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
    const needle = f.q.toLowerCase();
    let list = S.games.filter(g => {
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
      grid.innerHTML = `<div class="empty">${S.games.length ? "No games match these filters" : "No games yet"}</div>`;
      return;
    }
    grid.innerHTML = list.map(g => `
      <div class="tile" data-id="${esc(g.id)}">
        <div class="tile-cover">${coverHtml(g)}</div>
        <div class="tile-body">
          <div class="tile-name">${esc(g.name)}</div>
          <div class="tile-meta">
            <span>${g.totalSeconds ? fmtDur(g.totalSeconds) : "—"}</span>
            <span class="tile-stars">${g.rating ? "★".repeat(g.rating) : ""}</span>
          </div>
          <div class="tile-meta" style="margin-top:4px"><span class="tag ${g.status === "playing" ? "playing" : ""}">${esc(g.status || "none")}</span></div>
        </div>
      </div>`).join("");
    grid.querySelectorAll("[data-id]").forEach(t => t.addEventListener("click", () => navTo("#/game/" + t.dataset.id)));
  }

  [q, inst, stat, rate, sort, genre, platform, year, developer].forEach(el => {
    if (!el) return;
    el.addEventListener(el === q ? "input" : "change", draw);
  });
  view.querySelector("#add-game-btn").addEventListener("click", () => openGameDialog());
  draw();
}