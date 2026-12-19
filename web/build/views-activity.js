function dayHeading(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const long = new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  if (key === localDateKey(today)) return "Today · " + long;
  if (key === localDateKey(yesterday)) return "Yesterday · " + long;
  return long;
}

function openJournalDialog(gameId, existing) {
  const j = existing || {};
  const dateVal = j.datePlayed ? new Date(j.datePlayed).toISOString().slice(0, 10) : localDateKey(new Date());
  const timeVal = j.datePlayed ? new Date(j.datePlayed).toTimeString().slice(0, 5) : new Date().toTimeString().slice(0, 5);
  openDialog("Edit journal", `
    <div class="grid-2">
      <div class="field"><label>Date played</label><input class="input" name="datePlayed" type="date" required value="${dateVal}"></div>
      <div class="field"><label>Time</label><input class="input" name="time" type="time" value="${timeVal}"></div>
    </div>
    <div class="field"><label>Body</label><textarea class="textarea" name="body" rows="8">${esc(j.body || "")}</textarea></div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="dlg-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn">${icon("check")}Save</button>
    </div>`, async fd => {
    const date = String(fd.get("datePlayed"));
    const time = String(fd.get("time") || "00:00");
    const body = {
      id: j.id || "",
      datePlayed: new Date(date + "T" + time + ":00").toISOString(),
      body: String(fd.get("body") || ""),
      createdAt: j.createdAt,
    };
    await api("POST", `/api/games/${gameId}/journal`, body);
    await load();
  }, { icon: "edit" });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
}

function renderJournal(view) {
  const entries = [...S.journals].sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const addBtn = `<button class="btn" id="add-entry-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Entry</button>`;
  view.innerHTML = `
    ${pageHead("journal", "Journal", `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`, addBtn)}
    <div id="journal-list"></div>`;
  const add = view.querySelector("#add-entry-btn");
  if (add) add.addEventListener("click", () => openEntryDialog());
  const el = view.querySelector("#journal-list");
  if (!entries.length) { el.innerHTML = `<div class="panel">${emptyHtml("journal", "No journal entries")}</div>`; return; }
  el.innerHTML = entries.map(j => {
    const name = gameName(j.gameId);
    return `
    <article class="panel journal-card" data-goto="${esc(j.gameId)}" tabindex="0" role="link">
      <div class="journal-meta">
        <span class="journal-game">${gameThumb(j.gameId, "game-thumb-sm")}${esc(name)}</span>
        <span class="journal-date">${icon("calendar", "icon-sm")}${esc(fmtDate(j.datePlayed))} · ${esc(fmtTime(j.datePlayed))}</span>
      </div>
      <div class="md-body">${MD.render(j.body || "")}</div>
    </article>`;
  }).join("");
  bindActivate(el, "[data-goto]", n => navTo("#/game/" + n.dataset.goto));
}

function renderSessions(view) {
  const segs = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start));
  const groups = {};
  segs.forEach(s => { const k = dayKey(s.start); (groups[k] = groups[k] || []).push(s); });
  const keys = Object.keys(groups).sort().reverse();
  const totalSecs = segs.reduce((a, s) => a + s.seconds, 0);
  const sub = `${segs.length} ${segs.length === 1 ? "session" : "sessions"} · ${fmtDur(totalSecs)} total`;
  const addBtn = `<button class="btn" id="add-entry-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Entry</button>`;
  view.innerHTML = `${pageHead("sessions", "Sessions", sub, addBtn)}<div id="sessions-groups"></div>`;
  const add = view.querySelector("#add-entry-btn");
  if (add) add.addEventListener("click", () => openEntryDialog());
  const root = view.querySelector("#sessions-groups");
  if (!keys.length) { root.innerHTML = `<div class="panel">${emptyHtml("sessions", "No sessions yet")}</div>`; return; }
  root.innerHTML = keys.map(k => {
    const dayTotal = groups[k].reduce((a, s) => a + s.seconds, 0);
    const count = `${groups[k].length} ${groups[k].length === 1 ? "session" : "sessions"}`;
    return `<div class="panel">
      <div class="panel-head">${panelTitle("calendar", dayHeading(k))}<span class="sub">${count} · ${fmtDur(dayTotal)}</span></div>
      <div class="row-list">${groups[k].map(s => {
        const name = gameName(s.gameId);
        return `
        <div class="row">
          <div class="row-lead">
            ${gameThumb(s.gameId, "game-thumb-sm")}
            <div class="row-main">
              <span class="row-name row-link" data-goto="${esc(s.gameId)}" tabindex="0" role="link">${esc(name)}</span>
              <span class="row-sub">${icon("clock", "icon-sm")}${esc(fmtDateTime(s.start))}<span class="sep">·</span>${sourceLabel(s.source)}</span>
            </div>
          </div>
          <div class="row-end">
            <span class="row-num">${fmtDur(s.seconds)}</span>
            <button class="btn btn-ghost btn-icon btn-sm" data-del="${esc(s.id)}" aria-label="Delete session" title="Delete session">${icon("trash", "icon-sm")}</button>
          </div>
        </div>`;
      }).join("")}</div>
    </div>`;
  }).join("");
  bindActivate(root, "[data-goto]", r => navTo("#/game/" + r.dataset.goto));
  root.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    const seg = segs.find(x => x.id === b.dataset.del);
    confirmDialog("Delete session", "This session will be removed from your playtime totals.", "Delete", async () => {
      await api("DELETE", "/api/sessions/" + b.dataset.del);
      await load();
    }, seg ? [fmtDateTime(seg.start), fmtDur(seg.seconds)] : []);
  }));
}
