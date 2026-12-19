function dayHeading(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const long = new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  if (key === localDateKey(today)) return "Today · " + long;
  if (key === localDateKey(yesterday)) return "Yesterday · " + long;
  return long;
}

function renderJournal(view) {
  const entries = [...S.journals].sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const addBtn = `<button class="btn" id="add-entry-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Entry</button>`;
  view.innerHTML = `
    ${pageHead("journal", "Journal", `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`, addBtn)}
    <div class="journal-list" id="journal-list"></div>`;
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
        <button class="btn btn-ghost btn-icon btn-sm journal-edit" data-edit-journal="${esc(j.id)}" aria-label="Edit journal entry" title="Edit journal entry">${icon("edit", "icon-sm")}</button>
      </div>
      <div class="md-body">${MD.render(j.body || "")}</div>
    </article>`;
  }).join("");
  bindActivate(el, "[data-goto]", n => navTo("#/game/" + n.dataset.goto));
  el.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", e => {
    e.stopPropagation();
    const j = entries.find(x => x.id === b.dataset.editJournal);
    if (j) openEntryDialog(j.gameId, { journal: j });
  }));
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
            <button class="btn btn-ghost btn-icon btn-sm" data-edit="${esc(s.id)}" aria-label="Edit session" title="Edit session">${icon("edit", "icon-sm")}</button>
          </div>
        </div>`;
      }).join("")}</div>
    </div>`;
  }).join("");
  bindActivate(root, "[data-goto]", r => navTo("#/game/" + r.dataset.goto));
  root.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
    const seg = segs.find(x => x.id === b.dataset.edit);
    if (seg) openEntryDialog(seg.gameId, { session: seg });
  }));
}
