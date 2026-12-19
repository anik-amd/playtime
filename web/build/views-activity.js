function shortDay(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (key === localDateKey(today)) return "Today";
  if (key === localDateKey(yesterday)) return "Yesterday";
  return new Date(key + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function historyEvents() {
  const events = [];
  S.segments.forEach(s => events.push({ kind: "session", at: s.start, id: s.id, gameId: s.gameId, seconds: s.seconds }));
  S.journals.forEach(j => events.push({ kind: "journal", at: j.datePlayed, id: j.id, gameId: j.gameId, body: j.body || "" }));
  return events.sort((a, b) => new Date(b.at) - new Date(a.at));
}

function historyDays(events) {
  const map = {};
  events.forEach(e => {
    const k = dayKey(e.at);
    const d = map[k] || (map[k] = { date: k, seconds: 0, sessions: 0, notes: 0, items: [] });
    d.items.push(e);
    if (e.kind === "session") { d.seconds += e.seconds; d.sessions++; } else d.notes++;
  });
  return Object.values(map).sort((a, b) => b.date.localeCompare(a.date));
}

function timelineItemHtml(e) {
  if (e.kind === "session") {
    return `<div class="tl-item">
      <span class="tl-time">${esc(fmtTime(e.at))}</span>
      ${gameThumb(e.gameId, "game-thumb-sm")}
      <span class="tl-text">${esc(gameName(e.gameId))}</span>
      <span class="tl-dur">${fmtDur(e.seconds)}</span>
      <button class="btn btn-ghost btn-icon btn-sm" data-edit-session="${esc(e.id)}" aria-label="Edit session" title="Edit session">${icon("edit", "icon-sm")}</button>
    </div>`;
  }
  return `<div class="tl-item">
    <span class="tl-time">${esc(fmtTime(e.at))}</span>
    ${gameThumb(e.gameId, "game-thumb-sm")}
    <div class="tl-text tl-note"><span class="tl-game">${esc(gameName(e.gameId))}</span><div class="md-body">${MD.render(e.body)}</div></div>
    <button class="btn btn-ghost btn-icon btn-sm" data-edit-journal="${esc(e.id)}" aria-label="Edit journal entry" title="Edit journal entry">${icon("edit", "icon-sm")}</button>
  </div>`;
}

function renderTimelineList(container, events) {
  const days = historyDays(events);
  if (!days.length) { container.innerHTML = emptyHtml("sessions", "No activity yet"); return; }
  container.innerHTML = `<div class="tl">${days.map((d, i) => `
    <div class="tl-day">
      <div class="tl-rail"><span class="history-dot${i === 0 ? " now" : ""}"></span>${i < days.length - 1 ? `<span class="history-line"></span>` : ""}</div>
      <div class="tl-day-body">
        <div class="tl-day-head">
          <span class="tl-date">${esc(shortDay(d.date))}</span>
          <span class="history-total">Played ${fmtDur(d.seconds)}</span>
          <span class="history-span">${d.sessions} ${d.sessions === 1 ? "session" : "sessions"}${d.notes ? " · " + d.notes + (d.notes === 1 ? " note" : " notes") : ""}</span>
        </div>
        <div class="tl-items">${d.items.map(timelineItemHtml).join("")}</div>
      </div>
    </div>`).join("")}</div>`;
  container.querySelectorAll("[data-edit-session]").forEach(b => b.addEventListener("click", () => {
    const seg = S.segments.find(x => x.id === b.dataset.editSession);
    if (seg) openEntryDialog(seg.gameId, { session: seg });
  }));
  container.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", () => {
    const j = S.journals.find(x => x.id === b.dataset.editJournal);
    if (j) openEntryDialog(j.gameId, { journal: j });
  }));
}

function renderTimeline(view) {
  const events = historyEvents();
  const segs = events.filter(e => e.kind === "session");
  const totalSecs = segs.reduce((a, s) => a + s.seconds, 0);
  const firstDate = events.length ? events[events.length - 1].at : null;
  const sub = events.length
    ? `${segs.length} ${segs.length === 1 ? "session" : "sessions"} · ${fmtDur(totalSecs)} total${firstDate ? " since " + fmtDate(firstDate) : ""}`
    : "No activity yet";
  const addBtn = `<button class="btn" id="add-entry-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Entry</button>`;
  view.innerHTML = `
    ${pageHead("sessions", "Timeline", sub, addBtn)}
    <div id="timeline-body"></div>`;
  view.querySelector("#add-entry-btn").addEventListener("click", () => openEntryDialog());
  renderTimelineList(view.querySelector("#timeline-body"), events);
}
