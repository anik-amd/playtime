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
  const tab = detailTab === "journal" ? "journal" : "stats";
  const segs = S.segments.filter(s => s.gameId === id).sort((a, b) => new Date(b.start) - new Date(a.start));
  const journals = S.journals.filter(j => j.gameId === id).sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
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
          <button class="btn btn-ghost" id="edit-btn">${icon("edit")}Edit</button>
          <button class="btn btn-ghost" id="add-session-btn">${icon("timer")}Add session</button>
          <button class="btn btn-ghost" id="add-journal-btn">${icon("journal")}Add journal</button>
        </div>
        ${dateChips.length ? `<div class="meta-chips">${dateChips.join("")}</div>` : ""}
      </div>
    </div>`;

  const tabsHtml = `<div class="detail-tabs" role="tablist" aria-label="Game">
    <button type="button" class="detail-tab ${tab === "stats" ? "on" : ""}" role="tab" aria-selected="${tab === "stats"}" data-detail-tab="stats">${icon("insights", "icon-sm")}Stats</button>
    <button type="button" class="detail-tab ${tab === "journal" ? "on" : ""}" role="tab" aria-selected="${tab === "journal"}" data-detail-tab="journal">${icon("journal", "icon-sm")}Journal<span class="lib-tab-count">${journals.length}</span></button>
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
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("sessions", "Sessions")}<span class="sub">${segs.length === 1 ? "1 session" : segs.length + " sessions"}</span></div>
      <div id="detail-sessions"></div>
    </div>`;

  const journalHtml = `
    <div class="panel">
      <div class="panel-head">${panelTitle("journal", "Journal")}<span class="sub">${journals.length} ${journals.length === 1 ? "entry" : "entries"}</span></div>
      <div id="detail-journal"></div>
    </div>`;

  view.innerHTML = `
    <a class="back-link" href="#/library">${icon("arrowLeft", "icon-sm")}Library</a>
    ${headerHtml}
    ${tabsHtml}
    ${tab === "stats" ? statsHtml : journalHtml}`;

  view.querySelectorAll("[data-detail-tab]").forEach(b => b.addEventListener("click", () => {
    detailTab = b.dataset.detailTab;
    renderDetail(view, id);
  }));

  view.querySelectorAll("#rating-stars .star").forEach(st => st.addEventListener("click", async () => {
    const r = Number(st.dataset.star);
    await api("POST", "/api/games", { ...g, rating: g.rating === r ? 0 : r });
    await load();
  }));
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
  view.querySelector("#add-session-btn").addEventListener("click", () => openSessionDialog(g.id));
  view.querySelector("#add-journal-btn").addEventListener("click", () => openJournalDialog(g.id));
  const launch = view.querySelector("#launch-btn");
  if (launch) launch.addEventListener("click", async () => {
    try { await api("POST", "/api/launch", { gameId: g.id }); } catch (e) { alert(e.message); }
  });

  if (tab === "stats") {
    CH.bars(view.querySelector("#detail-bars"), dailyForGame);
    const sEl = view.querySelector("#detail-sessions");
    if (!segs.length) sEl.innerHTML = emptyHtml("sessions", "No sessions yet");
    else sEl.innerHTML = segs.slice(0, 50).map(s => `
      <div class="row">
        <div class="row-main">
          <span class="row-name">${esc(fmtDateTime(s.start))}</span>
          <span class="row-sub">${sourceLabel(s.source)}</span>
        </div>
        <div class="row-end">
          <span class="row-num">${fmtDur(s.seconds)}</span>
          <button class="btn btn-ghost btn-icon btn-sm" data-del-session="${esc(s.id)}" aria-label="Delete session" title="Delete session">${icon("trash", "icon-sm")}</button>
        </div>
      </div>`).join("");
    sEl.querySelectorAll("[data-del-session]").forEach(b => b.addEventListener("click", () => {
      const seg = segs.find(x => x.id === b.dataset.delSession);
      confirmDialog("Delete session", seg ? `${fmtDateTime(seg.start)} · ${fmtDur(seg.seconds)}` : "This session will be removed.", "Delete", async () => {
        await api("DELETE", "/api/sessions/" + b.dataset.delSession);
        await load();
      });
    }));
    return;
  }

  const jEl = view.querySelector("#detail-journal");
  if (!journals.length) jEl.innerHTML = emptyHtml("journal", "No journal entries");
  else jEl.innerHTML = journals.map(j => `
    <div class="journal-entry">
      <div class="journal-date">${icon("calendar", "icon-sm")}${esc(fmtDate(j.datePlayed))}</div>
      ${j.title ? `<div class="journal-title">${esc(j.title)}</div>` : ""}
      <div class="md-body">${MD.render(j.body || "")}</div>
      <div class="journal-actions">
        <button class="btn btn-ghost btn-sm" data-edit-journal="${esc(j.id)}">${icon("edit", "icon-sm")}Edit</button>
        <button class="btn btn-ghost btn-sm btn-danger" data-del-journal="${esc(j.id)}">${icon("trash", "icon-sm")}Delete</button>
      </div>
    </div>`).join("");
  jEl.querySelectorAll("[data-del-journal]").forEach(b => b.addEventListener("click", () => {
    confirmDialog("Delete journal entry", "This entry will be removed. This can't be undone.", "Delete", async () => {
      await api("DELETE", "/api/journal/" + b.dataset.delJournal);
      await load();
    });
  }));
  jEl.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", () => {
    const j = journals.find(x => x.id === b.dataset.editJournal);
    openJournalDialog(g.id, j);
  }));
}
