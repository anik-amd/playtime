let historyTab = "timeline";
let historyQuery = "";

function shortDay(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (key === localDateKey(today)) return "Today";
  if (key === localDateKey(yesterday)) return "Yesterday";
  return new Date(key + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function historyDays(segs) {
  const byDay = {};
  segs.forEach(s => {
    const k = dayKey(s.start);
    const d = byDay[k] || (byDay[k] = { date: k, seconds: 0, count: 0, first: s.start, last: s.start });
    d.seconds += s.seconds;
    d.count++;
    if (new Date(s.start) < new Date(d.first)) d.first = s.start;
    if (new Date(s.start) > new Date(d.last)) d.last = s.start;
  });
  return Object.values(byDay).sort((a, b) => b.date.localeCompare(a.date));
}

function historyRail(i, count, extra) {
  return `<div class="history-rail"><span class="history-dot${i === 0 ? " now" : ""}"></span>${i < count - 1 ? `<span class="history-line"></span>` : ""}${extra || ""}</div>`;
}

function timelineHtml(segs) {
  const days = historyDays(segs);
  if (!days.length) return emptyHtml("sessions", "No sessions yet");
  const max = Math.max.apply(null, days.map(d => d.seconds));
  const first = days[days.length - 1].date;
  return `<div class="history-list">${days.map((d, i) => {
    const badges = [];
    if (d.seconds === max && days.length > 1) badges.push(`<span class="tag st-completed">Longest day</span>`);
    if (d.date === first) badges.push(`<span class="tag">First played</span>`);
    return `<div class="history-row">
      <div class="history-date">${esc(shortDay(d.date))}<span class="history-sub">${d.count} ${d.count === 1 ? "session" : "sessions"}</span></div>
      ${historyRail(i, days.length)}
      <div class="history-body">
        <div class="history-main"><span class="history-total">Played ${fmtDur(d.seconds)}</span>${badges.join("")}<span class="history-span">${esc(fmtTime(d.first))} – ${esc(fmtTime(d.last))}</span></div>
      </div>
    </div>`;
  }).join("")}</div>`;
}

function renderSessionsTab(body, segs) {
  if (!segs.length) { body.innerHTML = emptyHtml("sessions", "No sessions yet"); return; }
  body.innerHTML = `<div class="history-entries">${segs.map(s => `
    <div class="history-entry">
      ${gameThumb(s.gameId, "game-thumb-sm")}
      <div class="history-entry-main">
        <span class="history-name">${esc(gameName(s.gameId))}</span>
        <span class="history-when">${esc(fmtDateTime(s.start))} · ${sourceLabel(s.source)}</span>
      </div>
      <span class="history-dur">${fmtDur(s.seconds)}</span>
      <button class="btn btn-ghost btn-icon btn-sm" data-edit="${esc(s.id)}" aria-label="Edit session" title="Edit session">${icon("edit", "icon-sm")}</button>
    </div>`).join("")}</div>`;
  body.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
    const seg = segs.find(x => x.id === b.dataset.edit);
    if (seg) openEntryDialog(seg.gameId, { session: seg });
  }));
}

function renderJournalTab(body, journals) {
  body.innerHTML = `<div class="journal-tools">
    <div class="search-box">${icon("search")}<input class="input" id="journal-q" placeholder="Search notes" value="${esc(historyQuery)}" aria-label="Search notes"></div>
  </div>
  <div class="history-list" id="journal-list"></div>`;
  const q = body.querySelector("#journal-q");
  const draw = () => {
    const needle = historyQuery.trim().toLowerCase();
    const list = journals.filter(j => !needle || (j.body || "").toLowerCase().includes(needle) || gameName(j.gameId).toLowerCase().includes(needle));
    const el = body.querySelector("#journal-list");
    if (!list.length) {
      el.innerHTML = emptyHtml("journal", needle ? "No notes match" : "No journal entries");
      return;
    }
    el.innerHTML = list.map((j, i) => `<div class="history-row journal-row">
      <div class="history-date">${esc(shortDay(dayKey(j.datePlayed)))}<span class="history-sub">${esc(fmtTime(j.datePlayed))}</span></div>
      ${historyRail(i, list.length)}
      <div class="history-body">
        <div class="journal-game" data-goto="${esc(j.gameId)}" tabindex="0" role="link">${gameThumb(j.gameId, "game-thumb-sm")}${esc(gameName(j.gameId))}</div>
        <div class="md-body journal-note">${MD.render(j.body || "")}</div>
      </div>
      <button class="btn btn-ghost btn-icon btn-sm" data-edit-journal="${esc(j.id)}" aria-label="Edit journal entry" title="Edit journal entry">${icon("edit", "icon-sm")}</button>
    </div>`).join("");
    bindActivate(el, "[data-goto]", n => navTo("#/game/" + n.dataset.goto));
    el.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", () => {
      const j = list.find(x => x.id === b.dataset.editJournal);
      if (j) openEntryDialog(j.gameId, { journal: j });
    }));
  };
  q.addEventListener("input", () => { historyQuery = q.value; draw(); });
  draw();
}

function renderHistory(view, tab) {
  if (tab === "sessions" || tab === "journal" || tab === "timeline") historyTab = tab;
  const tabName = ["timeline", "sessions", "journal"].includes(historyTab) ? historyTab : "timeline";
  const segs = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start));
  const journals = [...S.journals].sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const totalSecs = segs.reduce((a, s) => a + s.seconds, 0);
  const firstDate = segs.length ? segs[segs.length - 1].start : null;
  const sub = segs.length
    ? `${segs.length} ${segs.length === 1 ? "session" : "sessions"} · ${fmtDur(totalSecs)} total${firstDate ? " since " + fmtDate(firstDate) : ""}`
    : "No sessions yet";
  const addBtn = `<button class="btn" id="add-entry-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Entry</button>`;
  const tabs = `<div class="lib-tabs" role="tablist" aria-label="History">
    ${[["timeline", "Timeline"], ["sessions", "Sessions"], ["journal", "Journal"]].map(([v, l]) => `<button type="button" class="lib-tab ${tabName === v ? "on" : ""}" role="tab" aria-selected="${tabName === v}" data-history-tab="${v}">${l}</button>`).join("")}
  </div>`;
  view.innerHTML = `
    ${pageHead("sessions", "History", sub, addBtn)}
    ${tabs}
    <div id="history-body"></div>`;
  view.querySelector("#add-entry-btn").addEventListener("click", () => openEntryDialog());
  view.querySelectorAll("[data-history-tab]").forEach(b => b.addEventListener("click", () => {
    historyTab = b.dataset.historyTab;
    view.classList.remove("view-enter");
    renderHistory(view);
  }));
  const body = view.querySelector("#history-body");
  if (tabName === "sessions") renderSessionsTab(body, segs);
  else if (tabName === "journal") renderJournalTab(body, journals);
  else body.innerHTML = timelineHtml(segs);
}
