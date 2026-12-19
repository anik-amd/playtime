function renderDetail(view, id) {
  const g = gameById(id);
  if (!g) {
    view.innerHTML = `<div class="empty">Game not found</div>`;
    return;
  }
  const segs = S.segments.filter(s => s.gameId === id).sort((a, b) => new Date(b.start) - new Date(a.start));
  const journals = S.journals.filter(j => j.gameId === id).sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const total = segs.reduce((a, s) => a + s.seconds, 0);
  const longest = segs.reduce((a, s) => Math.max(a, s.seconds), 0);
  const avg = segs.length ? Math.round(total / segs.length) : 0;
  const cover = g.metadata && g.metadata.coverFile ? `<img src="/covers/${esc(g.metadata.coverFile)}" alt="">` : esc(gameInitials(g.name));
  const meta = g.metadata || {};
  const metaBits = [];
  if (meta.released) metaBits.push(meta.released.slice(0, 4));
  if (meta.developer) metaBits.push(meta.developer);
  if (meta.genres && meta.genres.length) metaBits.push(meta.genres.join(", "));
  if (meta.platforms && meta.platforms.length) metaBits.push(meta.platforms.join(", "));

  const statuses = ["playing", "completed", "paused", "abandoned"];
  const statusBtns = statuses.map(s => `<button class="btn btn-ghost btn-sm ${g.status === s ? "on" : ""}" data-status="${s}" style="${g.status === s ? "border-color:var(--hue-data);color:var(--hue-data)" : ""}">${s}</button>`).join("");

  const daily = daySeries(30).map(s => ({ date: s.date, label: s.date.slice(5), seconds: 0 }));
  const dmap = {}; daily.forEach(d => dmap[d.date] = d);
  segs.forEach(s => { const k = dayKey(s.start); if (dmap[k]) dmap[k].seconds += s.seconds; });
  const dailyForGame = daily.map(d => ({ date: d.date, label: d.label, seconds: dmap[d.date].seconds }));

  view.innerHTML = `
    <div class="title-row"><div><a class="sub" href="#/library">← Library</a></div></div>
    <div class="detail-head">
      <div class="detail-cover">${cover}</div>
      <div class="detail-info">
        <h1>${esc(g.name)}</h1>
        <div class="meta-lines">${metaBits.map(b => `<span>${esc(b)}</span>`).join("")}</div>
        ${meta.summary ? `<p class="detail-summary">${esc(meta.summary)}</p>` : ""}
        ${meta.igdbId ? `<div class="sub">Game data from <a href="https://www.igdb.com" target="_blank" rel="noopener noreferrer">IGDB.com</a></div>` : ""}
        <div class="editor" style="margin-top:14px">
          <span class="stars" id="rating-stars">${starHtml(g.rating || 0)}</span>
          ${statusBtns}
        </div>
        <div class="detail-actions">
          ${g.exePath ? `<button class="btn" id="launch-btn">Launch</button>` : ""}
          <button class="btn btn-ghost" id="edit-btn">Edit</button>
          <button class="btn btn-ghost" id="add-session-btn">Add session</button>
          <button class="btn btn-ghost" id="add-journal-btn">Add journal</button>
        </div>
        ${g.startedAt ? `<div class="meta-lines"><span>Started ${esc(fmtDate(g.startedAt))}</span>${g.endedAt ? `<span>Ended ${esc(fmtDate(g.endedAt))}</span>` : ""}</div>` : ""}
      </div>
    </div>
    <div class="kpis">
      ${kpi("Total", fmtDur(total))}
      ${kpi("Sessions", String(segs.length))}
      ${kpi("Average", fmtDur(avg))}
      ${kpi("Longest", fmtDur(longest))}
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Last 30 days</span></div>
      <div id="detail-bars"></div>
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Journal</span><span class="sub">${journals.length} ${journals.length === 1 ? "entry" : "entries"}</span></div>
        <div id="detail-journal"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Sessions</span></div>
        <div id="detail-sessions"></div>
      </div>
    </div>`;

  CH.bars(view.querySelector("#detail-bars"), dailyForGame);

  view.querySelectorAll("#rating-stars .star").forEach(st => st.addEventListener("click", async () => {
    const r = Number(st.dataset.star);
    await api("POST", "/api/games", { ...g, rating: g.rating === r ? 0 : r });
    await load();
  }));
  view.querySelectorAll("[data-status]").forEach(b => b.addEventListener("click", async () => {
    const s = b.dataset.status;
    const body = { ...g, status: g.status === s ? "" : s };
    if ((s === "completed" || s === "abandoned") && !g.endedAt) body.endedAt = new Date().toISOString();
    await api("POST", "/api/games", body);
    await load();
  }));
  view.querySelector("#edit-btn").addEventListener("click", () => openGameDialog(g));
  view.querySelector("#add-session-btn").addEventListener("click", () => openSessionDialog(g.id));
  view.querySelector("#add-journal-btn").addEventListener("click", () => openJournalDialog(g.id));
  const launch = view.querySelector("#launch-btn");
  if (launch) launch.addEventListener("click", async () => {
    try { await api("POST", "/api/launch", { gameId: g.id }); } catch (e) { alert(e.message); }
  });

  const jEl = view.querySelector("#detail-journal");
  if (!journals.length) jEl.innerHTML = `<div class="empty">No journal entries</div>`;
  else jEl.innerHTML = journals.map(j => `
    <div class="journal-entry">
      <div class="journal-date">${esc(fmtDate(j.datePlayed))}</div>
      ${j.title ? `<div style="font-weight:600;margin:4px 0">${esc(j.title)}</div>` : ""}
      <div class="md-body">${MD.render(j.body || "")}</div>
      <div style="display:flex;gap:8px;margin-top:6px">
        <button class="btn btn-ghost btn-sm" data-edit-journal="${esc(j.id)}">Edit</button>
        <button class="btn btn-ghost btn-sm" data-del-journal="${esc(j.id)}">Delete</button>
      </div>
    </div>`).join("");
  jEl.querySelectorAll("[data-del-journal]").forEach(b => b.addEventListener("click", async () => {
    await api("DELETE", "/api/journal/" + b.dataset.delJournal);
    await load();
  }));
  jEl.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", () => {
    const j = journals.find(x => x.id === b.dataset.editJournal);
    openJournalDialog(g.id, j);
  }));

  const sEl = view.querySelector("#detail-sessions");
  if (!segs.length) sEl.innerHTML = `<div class="empty">No sessions yet</div>`;
  else sEl.innerHTML = segs.slice(0, 20).map(s => `
    <div class="row">
      <div class="row-main">
        <span class="row-name">${esc(fmtDateTime(s.start))}</span>
        <span class="row-sub">${sourceLabel(s.source)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="row-num">${fmtDur(s.seconds)}</span>
        <button class="btn btn-ghost btn-sm" data-del-session="${esc(s.id)}" aria-label="Delete session">×</button>
      </div>
    </div>`).join("");
  sEl.querySelectorAll("[data-del-session]").forEach(b => b.addEventListener("click", async () => {
    await api("DELETE", "/api/sessions/" + b.dataset.delSession);
    await load();
  }));
}

function openSessionDialog(gameId) {
  openDialog("Add session", `
    <div class="field"><label>Date</label><input class="input" name="date" type="date" required value="${localDateKey(new Date())}"></div>
    <div class="field"><label>Start time</label><input class="input" name="time" type="time" value="20:00"></div>
    <div class="field"><label>Duration (minutes)</label><input class="input" name="minutes" type="number" min="1" required value="60"></div>
    <div class="field"><label>Source</label><select class="select" name="source">
      <option value="manual">Manual session</option>
      <option value="backfill">Backfill</option>
    </select></div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="dlg-cancel">Cancel</button>
      <button type="submit" class="btn">Add session</button>
    </div>`, async fd => {
    const date = String(fd.get("date"));
    const time = String(fd.get("time") || "00:00");
    const start = new Date(date + "T" + time + ":00");
    const minutes = Number(fd.get("minutes"));
    await api("POST", `/api/games/${gameId}/sessions`, {
      start: start.toISOString(),
      seconds: Math.round(minutes * 60),
      source: String(fd.get("source") || "manual"),
    });
    await load();
  });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
}

function openJournalDialog(gameId, existing) {
  const j = existing || {};
  const dateVal = j.datePlayed ? new Date(j.datePlayed).toISOString().slice(0, 10) : localDateKey(new Date());
  openDialog(existing ? "Edit journal" : "Add journal", `
    <div class="field"><label>Title</label><input class="input" name="title" value="${esc(j.title || "")}"></div>
    <div class="field"><label>Date played</label><input class="input" name="datePlayed" type="date" required value="${dateVal}"></div>
    <div class="field"><label>Body</label><textarea class="textarea" name="body" rows="8">${esc(j.body || "")}</textarea></div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="dlg-cancel">Cancel</button>
      <button type="submit" class="btn">${existing ? "Save" : "Add entry"}</button>
    </div>`, async fd => {
    const body = {
      id: j.id || "",
      title: String(fd.get("title") || ""),
      datePlayed: new Date(String(fd.get("datePlayed")) + "T12:00:00").toISOString(),
      body: String(fd.get("body") || ""),
      createdAt: j.createdAt,
    };
    await api("POST", `/api/games/${gameId}/journal`, body);
    await load();
  });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
}

function renderJournal(view) {
  const entries = [...S.journals].sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  view.innerHTML = `
    <div class="title-row">
      <div><h1>Journal</h1><div class="sub">${entries.length} ${entries.length === 1 ? "entry" : "entries"}</div></div>
    </div>
    <div class="panel" id="journal-list"></div>`;
  const el = view.querySelector("#journal-list");
  if (!entries.length) { el.innerHTML = `<div class="empty">No journal entries</div>`; return; }
  el.innerHTML = entries.map(j => `
    <div class="journal-entry" style="cursor:pointer" data-goto="${esc(j.gameId)}">
      <div class="journal-date">${esc(fmtDate(j.datePlayed))} · ${esc(gameName(j.gameId))}</div>
      ${j.title ? `<div style="font-weight:600;margin:4px 0">${esc(j.title)}</div>` : ""}
      <div class="md-body">${MD.render(j.body || "")}</div>
    </div>`).join("");
  el.querySelectorAll("[data-goto]").forEach(r => r.addEventListener("click", () => navTo("#/game/" + r.dataset.goto)));
}

function renderSessions(view) {
  const segs = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start));
  const groups = {};
  segs.forEach(s => { const k = dayKey(s.start); (groups[k] = groups[k] || []).push(s); });
  const keys = Object.keys(groups).sort().reverse();
  view.innerHTML = `
    <div class="title-row"><div><h1>Sessions</h1><div class="sub">${segs.length} sessions</div></div></div>
    <div id="sessions-groups"></div>`;
  const root = view.querySelector("#sessions-groups");
  if (!keys.length) { root.innerHTML = `<div class="panel"><div class="empty">No sessions yet</div></div>`; return; }
  root.innerHTML = keys.map(k => {
    const dayTotal = groups[k].reduce((a, s) => a + s.seconds, 0);
    return `<div class="panel">
      <div class="panel-head"><span class="panel-title">${esc(k)}</span><span class="sub">${fmtDur(dayTotal)}</span></div>
      <div class="row-list">${groups[k].map(s => `
        <div class="row">
          <div class="row-main">
            <span class="row-name" data-goto="${esc(s.gameId)}" style="cursor:pointer">${esc(gameName(s.gameId))}</span>
            <span class="row-sub">${esc(fmtDateTime(s.start))} · ${sourceLabel(s.source)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span class="row-num">${fmtDur(s.seconds)}</span>
            <button class="btn btn-ghost btn-sm" data-del="${esc(s.id)}" aria-label="Delete session">×</button>
          </div>
        </div>`).join("")}</div>
    </div>`;
  }).join("");
  root.querySelectorAll("[data-goto]").forEach(r => r.addEventListener("click", () => navTo("#/game/" + r.dataset.goto)));
  root.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    await api("DELETE", "/api/sessions/" + b.dataset.del);
    await load();
  }));
}
