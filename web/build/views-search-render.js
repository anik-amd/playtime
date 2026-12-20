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
  const info = searchDetailInfo(r);
  const lib = libraryGameFor(r);
  const chips = [];
  if (info.released) chips.push(metaChipHtml("calendar", info.released.slice(0, 4)));
  if (info.developer) chips.push(metaChipHtml("building", info.developer));
  if (info.publisher && info.publisher !== info.developer) chips.push(metaChipHtml("building", info.publisher));
  if (info.genres && info.genres.length) chips.push(metaChipHtml("tag", info.genres.join(", ")));
  if (info.platforms && info.platforms.length) chips.push(metaChipHtml("monitor", info.platforms.join(", ")));
  const source = r.source === "tgdb"
    ? `<div class="sub">Game data from <a href="https://thegamesdb.net" target="_blank" rel="noopener noreferrer">TheGamesDB</a></div>`
    : `<div class="sub">Game data from <a href="https://store.steampowered.com" target="_blank" rel="noopener noreferrer">Steam</a></div>`;
  const added = lib
    ? `<div class="added-row">${lib.status ? statusTag(lib.status) : `<span class="tag">${icon("check", "icon-sm")}In library</span>`}<span class="sub">Already in library</span><button type="button" class="btn btn-ghost btn-sm" id="search-open-game" data-game="${esc(lib.id)}">Open game${icon("chevronRight", "icon-sm")}</button></div>`
    : `<div class="field search-exe-field">
         <label for="search-exe">Executable to monitor (optional)</label>
         <div class="input-row">
           <input class="input" id="search-exe" placeholder="C:\\Games\\Game\\game.exe" value="${esc(searchState.exePath)}">
           <button type="button" class="btn btn-ghost" id="search-exe-browse">${icon("folder")}Browse</button>
         </div>
       </div>
       <div class="field search-exe-field">
         <label for="search-title">Window title contains (optional)</label>
         <input class="input" id="search-title" placeholder="e.g. ULUS10007 or the game title" value="${esc(searchState.titlePattern)}">
         <label class="check-row"><input type="checkbox" id="search-title-regex" ${searchState.titleRegex ? "checked" : ""}>Advanced: treat as regex</label>
       </div>
       <span class="add-actions-label">Add to library</span>
       <div class="add-actions">${ADD_STATUSES.map(([status, ic, label]) => `<button type="button" class="btn btn-ghost btn-sm" data-add-status="${status}" ${searchState.busy ? "disabled" : ""}>${icon(ic, "icon-sm")}${label}</button>`).join("")}</div>`;
  return `<button type="button" class="btn btn-ghost btn-sm search-back" id="search-back">${icon("arrowLeft", "icon-sm")}Results</button>
    <div class="search-detail">
      ${metadataCoverHtml(info, "search-detail-cover")}
      <div class="search-detail-info">
        <h2>${esc(info.name)}</h2>
        ${chips.length ? `<div class="meta-chips">${chips.join("")}</div>` : ""}
        ${searchState.detailLoading ? `<div class="sub">Loading details…</div>` : ""}
        ${info.description ? `<p class="search-detail-desc">${esc(info.description)}</p>` : ""}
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
  if (back) back.addEventListener("click", () => {
    searchState.selected = null;
    searchState.detail = null;
    searchState.detailLoading = false;
    renderSearchBody();
  });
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
    searchState.exePath = "";
    searchState.titlePattern = "";
    searchState.titleRegex = false;
    loadSearchDetail(r);
  }));
  body.querySelectorAll("[data-quick]").forEach(btn => btn.addEventListener("click", () => {
    const r = searchState.results[Number(btn.dataset.quick)];
    if (r) addMetadataResult(r, "wishlist", "");
  }));
  body.querySelectorAll("[data-add-status]").forEach(btn => btn.addEventListener("click", () => {
    if (!searchState.selected) return;
    const raw = searchState.titlePattern.trim();
    const pattern = raw ? (searchState.titleRegex ? raw : "(?i)" + escapeRegex(raw)) : "";
    addMetadataResult(searchState.selected, btn.dataset.addStatus, searchState.exePath, pattern);
  }));
  const exeInput = body.querySelector("#search-exe");
  if (exeInput) exeInput.addEventListener("input", () => { searchState.exePath = exeInput.value; });
  const titleInput = body.querySelector("#search-title");
  if (titleInput) titleInput.addEventListener("input", () => { searchState.titlePattern = titleInput.value; });
  const titleRegex = body.querySelector("#search-title-regex");
  if (titleRegex) titleRegex.addEventListener("change", () => { searchState.titleRegex = titleRegex.checked; });
  const browse = body.querySelector("#search-exe-browse");
  if (browse) browse.addEventListener("click", async () => {
    try {
      const picked = await api("POST", "/api/pick-exe", {});
      if (picked && picked.path) {
        searchState.exePath = picked.path;
        if (exeInput) exeInput.value = picked.path;
        if (isEmulatorPath(picked.path) && titleInput && !titleInput.value.trim()) {
          searchState.titlePattern = searchDetailInfo(searchState.selected).name;
          searchState.titleRegex = false;
          titleInput.value = searchState.titlePattern;
          if (titleRegex) titleRegex.checked = false;
        }
      }
    } catch (err) { alert(err.message); }
  });
}

async function addMetadataResult(result, status, exePath, titlePattern) {
  if (searchState.busy) return;
  searchState.busy = true;
  const wasDetail = searchState.selected === result;
  renderSearchBody();
  try {
    await api("POST", "/api/steam/add", { result, status, exePath: exePath || "", titlePattern: titlePattern || "" });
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
