let historyTab = "timeline";
let historyQuery = "";

function dayHeading(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const long = new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  if (key === localDateKey(today)) return "Today · " + long;
  if (key === localDateKey(yesterday)) return "Yesterday · " + long;
  return long;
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

function timelineHtml(segs) {
  const days = historyDays(segs);
  if (!days.length) return `<div class="panel">${emptyHtml("sessions", "No sessions yet")}</div>`;
  const max = Math.max.apply(null, days.map(d => d.seconds));
  const first = days[days.length - 1].date;
  return `<div class="panel"><div class="timeline">${days.map((d, i) => {
    const badges = [];
    if (d.seconds === max && days.length > 1) badges.push(`<span class="tag st-completed">Longest day</span>`);
    if (d.date === first) badges.push(`<span class="tag">First played</span>`);
    return `<div class="timeline-item">
      <div class="timeline-rail"><span class="timeline-dot${i === 0 ? " now" : ""}"></span>${i < days.length - 1 ? `<span class="timeline-line"></span>` : ""}</div>
      <div class="timeline-body">
        <div class="timeline-head">
          <span class="timeline-date">${esc(dayHeading(d.date))}</span>
          <span class="timeline-total">Played ${fmtDur(d.seconds)}</span>
          ${badges.join("")}
        </div>
        <div class="timeline-sub">${d.count} ${d.count === 1 ? "session" : "sessions"} · ${esc(fmtTime(d.first))} – ${esc(fmtTime(d.last))}</div>
      </div>
    </div>`;
  }).join("")}</div></div>`;
}

function renderSessionsTab(body, segs) {
  const groups = {};
  segs.forEach(s => { const k = dayKey(s.start); (groups[k] = groups[k] || []).push(s); });
  const keys = Object.keys(groups).sort().reverse();
  if (!keys.length) { body.innerHTML = `<div class="panel">${emptyHtml("sessions", "No sessions yet")}</div>`; return; }
  body.innerHTML = `<div id="sessions-groups">${keys.map(k => {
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
  }).join("")}</div>`;
  bindActivate(body, "[data-goto]", r => navTo("#/game/" + r.dataset.goto));
  body.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
    const seg = segs.find(x => x.id === b.dataset.edit);
    if (seg) openEntryDialog(seg.gameId, { session: seg });
  }));
}

function renderJournalTab(body, journals) {
  body.innerHTML = `<div class="journal-tools">
    <div class="search-box">${icon("search")}<input class="input" id="journal-q" placeholder="Search notes" value="${esc(historyQuery)}" aria-label="Search notes"></div>
  </div>
  <div class="journal-list" id="journal-list"></div>`;
  const q = body.querySelector("#journal-q");
  const draw = () => {
    const needle = historyQuery.trim().toLowerCase();
    const list = journals.filter(j => !needle || (j.body || "").toLowerCase().includes(needle) || gameName(j.gameId).toLowerCase().includes(needle));
    const el = body.querySelector("#journal-list");
    if (!list.length) {
      el.innerHTML = `<div class="panel">${emptyHtml("journal", needle ? "No notes match" : "No journal entries")}</div>`;
      return;
    }
    el.innerHTML = list.map(j => `
      <article class="panel journal-card" data-goto="${esc(j.gameId)}" tabindex="0" role="link">
        <div class="journal-meta">
          <span class="journal-game">${gameThumb(j.gameId, "game-thumb-sm")}${esc(gameName(j.gameId))}</span>
          <span class="journal-date">${icon("calendar", "icon-sm")}${esc(fmtDate(j.datePlayed))} · ${esc(fmtTime(j.datePlayed))}</span>
          <button class="btn btn-ghost btn-icon btn-sm journal-edit" data-edit-journal="${esc(j.id)}" aria-label="Edit journal entry" title="Edit journal entry">${icon("edit", "icon-sm")}</button>
        </div>
        <div class="md-body">${MD.render(j.body || "")}</div>
      </article>`).join("");
    bindActivate(el, "[data-goto]", n => navTo("#/game/" + n.dataset.goto));
    el.querySelectorAll("[data-edit-journal]").forEach(b => b.addEventListener("click", e => {
      e.stopPropagation();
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
