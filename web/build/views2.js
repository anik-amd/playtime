function metaChipHtml(iconName, text) {
  return `<span class="meta-chip">${icon(iconName, "icon-sm")}<span>${esc(text)}</span></span>`;
}

let detailTab = "stats";
let detailTabGame = "";

function applyStatusUi(view, status) {
  view.querySelectorAll(".status-options [data-status]").forEach(b => {
    const on = b.dataset.status === status;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const holder = view.querySelector("#detail-status-tag");
  if (holder) holder.innerHTML = statusTag(status);
}

function renderDetail(view, id) {
  const g = gameById(id);
  if (!g) {
    view.innerHTML = `<div class="panel">${emptyHtml("library", "Game not found")}</div>`;
    return;
  }
  if (detailTabGame !== id) {
    detailTab = "stats";
    detailTabGame = id;
  }
  const tab = detailTab === "timeline" ? "timeline" : "stats";
  const segs = S.segments.filter(s => s.gameId === id).sort((a, b) => new Date(b.start) - new Date(a.start));
  const journals = S.journals.filter(j => j.gameId === id).sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const timelineEvents = historyEvents().filter(e => e.gameId === id);
  const total = segs.reduce((a, s) => a + s.seconds, 0);
  const longest = segs.reduce((a, s) => Math.max(a, s.seconds), 0);
  const avg = segs.length ? Math.round(total / segs.length) : 0;
  const cover = g.metadata && g.metadata.coverFile ? `<img src="/covers/${esc(g.metadata.coverFile)}" alt="">` : esc(gameInitials(g.name));
  const meta = g.metadata || {};
  const metaChips = [];
  if (meta.released) metaChips.push(metaChipHtml("calendar", meta.released.slice(0, 4)));
  if (meta.developer) metaChips.push(metaChipHtml("building", meta.developer));
  if (meta.publisher && meta.publisher !== meta.developer) metaChips.push(metaChipHtml("building", meta.publisher));
  if (meta.genres && meta.genres.length) metaChips.push(metaChipHtml("tag", meta.genres.join(", ")));
  if (meta.platforms && meta.platforms.length) metaChips.push(metaChipHtml("monitor", meta.platforms.join(", ")));

  const dateChips = [];
  if (g.startedAt) dateChips.push(metaChipHtml("calendar", "Started " + fmtDate(g.startedAt)));
  if (g.endedAt) dateChips.push(metaChipHtml("calendar", "Ended " + fmtDate(g.endedAt)));

  const statusIcons = { playing: "play", completed: "check", paused: "pause", abandoned: "close", wishlist: "bookmark" };
  const statusOrder = ["playing", "completed", "paused", "abandoned", "wishlist"];
  const statusBtns = statusOrder.map((s, i) => `<button type="button" class="status-btn ${g.status === s ? "on" : ""}" style="--i:${i}" data-status="${s}" aria-pressed="${g.status === s}">${icon(statusIcons[s], "icon-sm")}${statusLabel(s)}</button>`).join("");
  const statusPicker = `<div class="status-picker" id="status-picker"><div class="status-options">${statusBtns}</div></div>`;

  const daily = daySeries(30).map(s => ({ date: s.date, label: s.date.slice(5), seconds: 0 }));
  const dmap = {}; daily.forEach(d => dmap[d.date] = d);
  segs.forEach(s => { const k = dayKey(s.start); if (dmap[k]) dmap[k].seconds += s.seconds; });
  const dailyForGame = daily.map(d => ({ date: d.date, label: d.label, seconds: dmap[d.date].seconds }));

  const sourceLine = meta.source === "tgdb"
    ? `<div class="sub">Game data from <a href="https://thegamesdb.net" target="_blank" rel="noopener noreferrer">TheGamesDB</a></div>`
    : meta.source === "steam"
      ? `<div class="sub">Game data from <a href="https://store.steampowered.com" target="_blank" rel="noopener noreferrer">Steam</a></div>`
      : "";

  const headerHtml = `
    <div class="detail-head">
      <div class="detail-cover">${cover}</div>
      <div class="detail-info">
        <div class="detail-title"><h1>${esc(g.name)}</h1><span id="detail-status-tag">${statusTag(g.status)}</span></div>
        ${metaChips.length ? `<div class="meta-chips">${metaChips.join("")}</div>` : ""}
        ${meta.description ? `<p class="detail-desc">${esc(meta.description)}</p>` : ""}
        ${sourceLine}
        <div class="editor">
          <div class="editor-block">
            <span class="editor-label">Rating</span>
            <span class="stars" id="rating-stars">${starHtml(g.rating || 0)}</span>
          </div>
          <div class="editor-block">
            <span class="editor-label">Status</span>
            ${statusPicker}
          </div>
        </div>
        <div class="detail-actions">
          ${g.exePath ? `<button class="btn" id="launch-btn">${icon("play")}Launch</button>` : ""}
          <button class="btn btn-ghost" id="add-entry-btn">${icon("plus")}Entry</button>
          <button class="btn btn-ghost btn-icon" id="refresh-meta-btn" aria-label="Refresh metadata and cover" title="Refresh metadata and cover">${icon("refresh")}</button>
          <button class="btn btn-ghost" id="edit-btn">${icon("edit")}Edit</button>
        </div>
        ${dateChips.length ? `<div class="meta-chips">${dateChips.join("")}</div>` : ""}
      </div>
    </div>`;

  const tabsHtml = `<div class="detail-tabs" role="tablist" aria-label="Game">
    <button type="button" class="detail-tab ${tab === "stats" ? "on" : ""}" role="tab" aria-selected="${tab === "stats"}" data-detail-tab="stats">${icon("insights", "icon-sm")}Stats</button>
    <button type="button" class="detail-tab ${tab === "timeline" ? "on" : ""}" role="tab" aria-selected="${tab === "timeline"}" data-detail-tab="timeline">${icon("sessions", "icon-sm")}Timeline<span class="lib-tab-count">${timelineEvents.length}</span></button>
  </div>`;

  const statsHtml = `
    <div class="kpis">
      ${kpi("Total", fmtDur(total), "", "timer")}
      ${kpi("Sessions", String(segs.length), "", "sessions")}
      ${kpi("Average", fmtDur(avg), "", "activity")}
      ${kpi("Longest", fmtDur(longest), "", "trophy")}
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("insights", "Last 30 days")}</div>
      <div id="detail-bars"></div>
    </div>`;

  const timelineHtml = `<div id="detail-timeline"></div>`;

  view.innerHTML = `
    <a class="back-link" data-nav="#/library" role="link" tabindex="0">${icon("arrowLeft", "icon-sm")}Library</a>
    ${headerHtml}
    ${tabsHtml}
    ${tab === "stats" ? statsHtml : timelineHtml}`;

  view.querySelectorAll("[data-detail-tab]").forEach(b => b.addEventListener("click", () => {
    detailTab = b.dataset.detailTab;
    renderDetail(view, id);
  }));

  const starsRow = view.querySelector("#rating-stars");
  view.querySelectorAll("#rating-stars .star").forEach(st => st.addEventListener("click", async () => {
    const r = Number(st.dataset.star);
    const next = g.rating === r ? 0 : r;
    const prev = g.rating;
    g.rating = next;
    applyStars(starsRow, next);
    try {
      const saved = await api("POST", "/api/games", { ...g, rating: g.rating });
      g.rating = saved.rating;
      applyStars(starsRow, g.rating);
    } catch (err) {
      g.rating = prev;
      applyStars(starsRow, prev);
      alert(err.message);
    }
  }));
  if (starsRow) {
    starsRow.querySelectorAll(".star").forEach(st => st.addEventListener("mouseenter", () => {
      const n = Number(st.dataset.star);
      starsRow.querySelectorAll(".star").forEach(x => x.classList.toggle("hot", Number(x.dataset.star) <= n));
    }));
    starsRow.addEventListener("mouseleave", () => starsRow.querySelectorAll(".star").forEach(x => x.classList.remove("hot")));
  }
  view.querySelectorAll("[data-status]").forEach(b => b.addEventListener("click", async () => {
    const s = b.dataset.status;
    if (g.status === s) return;
    const previous = g.status;
    g.status = s;
    const body = { ...g, status: s };
    if ((s === "completed" || s === "abandoned") && !g.endedAt) body.endedAt = new Date().toISOString();
    applyStatusUi(view, g.status);
    try {
      const saved = await api("POST", "/api/games", body);
      g.status = saved.status;
      if (saved.endedAt) g.endedAt = saved.endedAt;
    } catch (err) {
      g.status = previous;
      applyStatusUi(view, g.status);
      alert(err.message);
    }
  }));
  view.querySelector("#edit-btn").addEventListener("click", () => openGameDialog(g));
  view.querySelector("#add-entry-btn").addEventListener("click", () => openEntryDialog(g.id));
  const refreshBtn = view.querySelector("#refresh-meta-btn");
  if (refreshBtn) refreshBtn.addEventListener("click", async () => {
    refreshBtn.disabled = true;
    try {
      await api("POST", "/api/games/" + g.id + "/refresh", {});
      await load();
    } catch (err) {
      refreshBtn.disabled = false;
      alert(err.message);
    }
  });
  const launch = view.querySelector("#launch-btn");
  if (launch) launch.addEventListener("click", async () => {
    try { await api("POST", "/api/launch", { gameId: g.id }); } catch (e) { alert(e.message); }
  });

  if (tab === "stats") {
    CH.bars(view.querySelector("#detail-bars"), dailyForGame);
    return;
  }

  renderTimelineList(view.querySelector("#detail-timeline"), timelineEvents);
}
