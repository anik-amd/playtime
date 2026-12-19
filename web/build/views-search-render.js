function searchRowHtml(r, i) {
  const lib = libraryGameFor(r);
  const mixed = searchState.results.some(x => x.source !== r.source);
  const side = lib
    ? (lib.status ? statusTag(lib.status) : `<span class="tag">${icon("check", "icon-sm")}In library</span>`)
    : `<button type="button" class="btn btn-ghost btn-sm search-quick" data-quick="${i}" title="Add to Wishlist">${icon("plus", "icon-sm")}Wishlist</button>`;
  const meta = [metadataResultMeta(r), mixed ? metadataSourceLabel(r) : ""].filter(Boolean).join(" · ");
  return `<div class="search-row">
    <button type="button" class="search-row-main" data-row="${i}">
      ${metadataCoverHtml(r, "search-cover")}
      <span class="search-main">
        <span class="search-name">${esc(r.name)}</span>
        ${meta ? `<span class="search-meta">${esc(meta)}</span>` : ""}
      </span>
    </button>
    <div class="search-side">${side}</div>
  </div>`;
}

function searchDetailHtml(r) {
  const lib = libraryGameFor(r);
  const chips = [];
  if (r.released) chips.push(metaChipHtml("calendar", r.released.slice(0, 4)));
  if (r.developer) chips.push(metaChipHtml("building", r.developer));
  if (r.publisher && r.publisher !== r.developer) chips.push(metaChipHtml("building", r.publisher));
  if (r.genres && r.genres.length) chips.push(metaChipHtml("tag", r.genres.join(", ")));
  if (r.platforms && r.platforms.length) chips.push(metaChipHtml("monitor", r.platforms.join(", ")));
  const added = lib
    ? `<div class="added-row">${lib.status ? statusTag(lib.status) : `<span class="tag">${icon("check", "icon-sm")}In library</span>`}<span class="sub">Already in library</span><button type="button" class="btn btn-ghost btn-sm" id="search-open-game" data-game="${esc(lib.id)}">Open game${icon("chevronRight", "icon-sm")}</button></div>`
    : `<span class="add-actions-label">Add to library</span><div class="add-actions">${ADD_STATUSES.map(([status, ic, label]) => `<button type="button" class="btn btn-ghost btn-sm" data-add-status="${status}" ${searchState.busy ? "disabled" : ""}>${icon(ic, "icon-sm")}${label}</button>`).join("")}</div>`;
  const source = r.source === "tgdb"
    ? `<div class="sub">Game data from <a href="https://thegamesdb.net" target="_blank" rel="noopener noreferrer">TheGamesDB</a></div>`
    : `<div class="sub">Game data from <a href="https://store.steampowered.com" target="_blank" rel="noopener noreferrer">Steam</a></div>`;
  return `<button type="button" class="btn btn-ghost btn-sm search-back" id="search-back">${icon("arrowLeft", "icon-sm")}Results</button>
    <div class="search-detail">
      ${metadataCoverHtml(r, "search-detail-cover")}
      <div class="search-detail-info">
        <h2>${esc(r.name)}</h2>
        ${chips.length ? `<div class="meta-chips">${chips.join("")}</div>` : ""}
        ${source}
        ${added}
      </div>
    </div>`;
}

function renderSearchBody() {
  const body = document.getElementById("search-body");
  if (!body) return;
  if (searchState.selected) {
    body.innerHTML = searchDetailHtml(searchState.selected);
  } else if (searchState.loading) {
    body.innerHTML = `<div class="search-note">${icon("search")}<div>Searching…</div></div>`;
  } else if (searchState.error) {
    body.innerHTML = `<div class="search-note">${icon("info")}<div class="search-note-title">Search unavailable</div><div>${esc(searchState.error)}</div></div>`;
  } else if (!searchState.query.trim()) {
    body.innerHTML = `<div class="search-note">${icon("search")}<div>Search by game name</div></div>`;
  } else if (searchState.searched && searchState.results.length) {
    let last = "";
    body.innerHTML = searchState.results.map((r, i) => {
      const head = r.source === "tgdb" && last !== "tgdb" ? `<div class="search-section">Retro · TheGamesDB</div>` : "";
      last = r.source;
      return head + searchRowHtml(r, i);
    }).join("");
  } else if (searchState.searched) {
    body.innerHTML = `<div class="search-note">${icon("search")}<div>No games found</div></div>`;
  } else {
    body.innerHTML = `<div class="search-note">${icon("search")}<div>Searching…</div></div>`;
  }
  bindSearchBody(body);
}

function bindSearchBody(body) {
  body.querySelectorAll("img").forEach(img => img.addEventListener("error", () => img.remove()));
  const back = body.querySelector("#search-back");
  if (back) back.addEventListener("click", () => { searchState.selected = null; renderSearchBody(); });
  const open = body.querySelector("#search-open-game");
  if (open) open.addEventListener("click", () => {
    const id = open.dataset.game;
    closeSearchDialog();
    navTo("#/game/" + id);
  });
  body.querySelectorAll("[data-row]").forEach(btn => btn.addEventListener("click", () => {
    const r = searchState.results[Number(btn.dataset.row)];
    if (!r) return;
    searchState.selected = r;
    renderSearchBody();
  }));
  body.querySelectorAll("[data-quick]").forEach(btn => btn.addEventListener("click", () => {
    const r = searchState.results[Number(btn.dataset.quick)];
    if (r) addMetadataResult(r, "wishlist");
  }));
  body.querySelectorAll("[data-add-status]").forEach(btn => btn.addEventListener("click", () => {
    if (searchState.selected) addMetadataResult(searchState.selected, btn.dataset.addStatus);
  }));
}

async function addMetadataResult(result, status) {
  if (searchState.busy) return;
  searchState.busy = true;
  const wasDetail = searchState.selected === result;
  renderSearchBody();
  try {
    await api("POST", "/api/steam/add", { result, status });
    await load();
    searchState.busy = false;
    if (wasDetail) searchState.selected = result;
    renderSearchBody();
  } catch (err) {
    searchState.busy = false;
    renderSearchBody();
    alert(err.message || "Failed to add game");
  }
}

function initSearch() {
  const btn = document.getElementById("open-search");
  if (btn) btn.addEventListener("click", openSearchDialog);
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearchDialog();
    }
  });
}
