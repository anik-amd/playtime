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
  const paired = {};
  S.segments.forEach(s => {
    const j = pairedJournal(s);
    if (j) paired[j.id] = true;
    events.push({ kind: "session", at: s.start, id: s.id, gameId: s.gameId, seconds: s.seconds, source: s.source, note: j ? j.body || "" : "" });
  });
  S.journals.forEach(j => {
    if (!paired[j.id]) events.push({ kind: "journal", at: j.datePlayed, id: j.id, gameId: j.gameId, body: j.body || "" });
  });
  return events.sort((a, b) => new Date(b.at) - new Date(a.at));
}

function notePreview(body) {
  const tmp = document.createElement("div");
  tmp.innerHTML = MD.render(body || "");
  const text = (tmp.textContent || "").replace(/\s+/g, " ").trim();
  return text.length > 160 ? text.slice(0, 160).replace(/\s+\S*$/, "") + "…" : text;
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
  const time = `<span class="tl-time">${esc(fmtTime(e.at))}${e.kind === "session" ? `<span class="tl-time-dur">${fmtDur(e.seconds)}</span>` : ""}</span>`;
  const action = e.kind === "session"
    ? `<button class="btn btn-ghost btn-icon btn-sm" data-edit-session="${esc(e.id)}" aria-label="Edit session" title="Edit session">${icon("edit", "icon-sm")}</button>`
    : `<button class="btn btn-ghost btn-icon btn-sm" data-edit-journal="${esc(e.id)}" aria-label="Edit journal entry" title="Edit journal entry">${icon("edit", "icon-sm")}</button>`;
  const name = `<span class="tl-name"><a class="tl-game" data-nav="#/game/${esc(e.gameId)}" role="link" tabindex="0">${esc(gameName(e.gameId))}</a>${action}</span>`;
  const main = e.kind === "session"
    ? `<span class="tl-main">${name}<span class="tl-meta">${sourceLabel(e.source)}</span>${e.note ? `<span class="tl-preview">${esc(notePreview(e.note))}</span>` : ""}</span>`
    : `<span class="tl-main">${name}<span class="tl-preview">${esc(notePreview(e.body))}</span></span>`;
  return `<div class="tl-item">
    ${time}
    <div class="tl-rail"><span class="history-line"></span></div>
    <div class="tl-item-main">${gameThumb(e.gameId, "game-thumb-sm")}${main}</div>
  </div>`;
}

function renderTimelineList(container, events) {
  const days = historyDays(events);
  if (!days.length) { container.innerHTML = emptyHtml("sessions", "No activity yet"); return; }
  container.innerHTML = `<div class="tl">${days.map((d, i) => `
    <div class="tl-day">
      <div class="tl-date-col">${esc(shortDay(d.date))}</div>
      <div class="tl-rail"><span class="history-dot${i === 0 ? " now" : ""}"></span><span class="history-line"></span></div>
      <div class="tl-day-head">
        <span class="history-total">Played ${fmtDur(d.seconds)}</span>
        <span class="history-span">${d.sessions} ${d.sessions === 1 ? "session" : "sessions"}${d.notes ? " · " + d.notes + (d.notes === 1 ? " note" : " notes") : ""}</span>
      </div>
      ${d.items.map(timelineItemHtml).join("")}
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
