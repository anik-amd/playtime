function daySeries(days) {
  const out = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    out.push({ date: localDateKey(d), seconds: 0 });
  }
  const map = {};
  out.forEach(o => map[o.date] = o);
  S.segments.forEach(s => {
    const k = dayKey(s.start);
    if (map[k]) map[k].seconds += s.seconds;
  });
  return out;
}

function totals() {
  const t = { today: 0, week: 0, month: 0, allTime: 0, backfill: 0 };
  const now = new Date();
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfDay);
  startOfWeek.setDate(startOfDay.getDate() - ((startOfDay.getDay() + 6) % 7));
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  S.segments.forEach(s => {
    if (s.source === "backfill") t.backfill += s.seconds;
    const d = new Date(s.start);
    t.allTime += s.seconds;
    if (d >= startOfDay) t.today += s.seconds;
    if (d >= startOfWeek) t.week += s.seconds;
    if (d >= startOfMonth) t.month += s.seconds;
  });
  return t;
}

function streak() {
  const days = {};
  S.segments.forEach(s => { days[dayKey(s.start)] = true; });
  let n = 0;
  const d = new Date(); d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 3660; i++) {
    const k = localDateKey(d);
    if (!days[k]) {
      if (i === 0) { d.setDate(d.getDate() - 1); continue; }
      break;
    }
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function longestStreak() {
  const days = {};
  S.segments.forEach(s => { days[dayKey(s.start)] = true; });
  const keys = Object.keys(days).sort();
  let best = 0, run = 0, prev = null;
  keys.forEach(k => {
    if (!prev) run = 1;
    else {
      const d = new Date(prev + "T12:00:00");
      d.setDate(d.getDate() + 1);
      run = localDateKey(d) === k ? run + 1 : 1;
    }
    prev = k;
    if (run > best) best = run;
  });
  return best;
}

function coverCardHtml(g, i) {
  const art = g.metadata && g.metadata.coverFile
    ? `<img src="/covers/${esc(g.metadata.coverFile)}" alt="" loading="lazy">`
    : esc(gameInitials(g.name));
  const live = S.now && S.now.gameId === g.id;
  const launch = g.exePath
    ? `<span class="cover-launch" role="button" tabindex="0" data-launch="${esc(g.id)}" aria-label="Launch ${esc(g.name)}" title="Launch ${esc(g.name)}">${icon("play", "icon-sm")}</span>`
    : "";
  return `<a class="cover-card${live ? " is-live" : ""}" data-nav="#/game/${esc(g.id)}" role="link" tabindex="0" style="animation-delay:${Math.min(i * 45, 270)}ms">
    <span class="cover-art">${art}${live ? `<span class="cover-live" aria-hidden="true"></span>` : ""}${launch}</span>
    <span class="cover-name" title="${esc(g.name)}">${esc(g.name)}</span>
    <span class="cover-time">${fmtDur(g.totalSeconds || 0)}</span>
  </a>`;
}

let playtimeDays = 14;

function playtimePanelHtml() {
  return `<div class="panel">
    <div class="panel-head">${panelTitle("insights", "Playtime")}<div class="seg" data-playtime-seg role="group" aria-label="Period">
      ${[7, 14, 30].map(d => `<button type="button" data-days="${d}" class="${d === playtimeDays ? "on" : ""}" aria-pressed="${d === playtimeDays}">${d} days</button>`).join("")}
    </div></div>
    <div data-playtime-bars></div>
  </div>`;
}

function bindPlaytimePanel(view) {
  const draw = n => {
    CH.bars(view.querySelector("[data-playtime-bars]"), daySeries(n).map(s => ({
      date: s.date, label: s.date.slice(5), seconds: s.seconds
    })));
  };
  draw(playtimeDays);
  view.querySelectorAll("[data-playtime-seg] button").forEach(b => b.addEventListener("click", () => {
    playtimeDays = Number(b.dataset.days);
    view.querySelectorAll("[data-playtime-seg] button").forEach(x => {
      x.classList.toggle("on", x === b);
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    draw(playtimeDays);
  }));
}

function renderOverview(view) {
  const t = totals();
  const st = streak();
  const top = [...S.games]
    .map(g => ({ g, secs: g.totalSeconds || 0 }))
    .filter(x => x.secs > 0)
    .sort((a, b) => b.secs - a.secs)
    .slice(0, 5);
  const recentGames = S.games
    .filter(g => g.status === "playing")
    .sort((a, b) => (b.lastPlayed ? new Date(b.lastPlayed) : 0) - (a.lastPlayed ? new Date(a.lastPlayed) : 0));
  const recent = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start)).slice(0, 8);
  const streakHtml = st > 0 ? `<span class="streak">${icon("flame", "icon-sm")}${st}-day streak</span>` : "No active streak";

  view.innerHTML = `
    ${pageHead("overview", "Overview", streakHtml)}
    <div class="kpis">
      ${kpi("Today", fmtDur(t.today), "", "clock")}
      ${kpi("This week", fmtDur(t.week), "", "calendar")}
      ${kpi("This month", fmtDur(t.month), "", "insights")}
      ${kpi("All time", fmtDur(t.allTime), "", "stack")}
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("play", "Playing")}${recentGames.length ? `<a class="panel-link" data-nav="#/library" role="link" tabindex="0">Library${icon("chevronRight", "icon-sm")}</a>` : ""}</div>
      ${recentGames.length ? `<div class="cover-strip">${recentGames.map(coverCardHtml).join("")}</div>` : emptyHtml("library", "No games in progress")}
    </div>
    ${playtimePanelHtml()}
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head">${panelTitle("trophy", "Top games")}${top.length ? `<a class="panel-link" data-nav="#/library" role="link" tabindex="0">Library${icon("chevronRight", "icon-sm")}</a>` : ""}</div>
        <div class="row-list" id="top-games"></div>
      </div>
      <div class="panel">
        <div class="panel-head">${panelTitle("sessions", "Recent sessions")}${recent.length ? `<a class="panel-link" data-nav="#/timeline" role="link" tabindex="0">All sessions${icon("chevronRight", "icon-sm")}</a>` : ""}</div>
        <div class="row-list" id="recent-sessions"></div>
      </div>
    </div>`;

  bindPlaytimePanel(view);

  view.querySelectorAll("[data-launch]").forEach(b => b.addEventListener("click", async e => {
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.busy) return;
    b.dataset.busy = "1";
    try { await api("POST", "/api/launch", { gameId: b.dataset.launch }); }
    catch (err) { alert(err.message); }
    finally { delete b.dataset.busy; }
  }));
  view.querySelectorAll("[data-launch]").forEach(b => b.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    b.click();
  }));

  const topEl = view.querySelector("#top-games");
  if (!top.length) topEl.innerHTML = emptyHtml("trophy", "No sessions yet");
  else topEl.innerHTML = top.map((x, i) => `
    <div class="row row-click" data-game="${esc(x.g.id)}" tabindex="0" role="link">
      <div class="row-lead">
        <span class="rank">${i + 1}</span>
        ${gameThumb(x.g.id)}
        <span class="row-name">${esc(x.g.name)}</span>
      </div>
      <span class="row-num">${fmtDur(x.secs)}</span>
    </div>`).join("");
  bindActivate(topEl, "[data-game]", r => navTo("#/game/" + r.dataset.game));

  const recEl = view.querySelector("#recent-sessions");
  if (!recent.length) recEl.innerHTML = emptyHtml("sessions", "No sessions yet");
  else recEl.innerHTML = recent.map(s => {
    const name = gameName(s.gameId);
    return `
    <div class="row row-click" data-game="${esc(s.gameId)}" tabindex="0" role="link">
      <div class="row-lead">
        ${gameThumb(s.gameId, "game-thumb-sm")}
        <div class="row-main">
          <span class="row-name">${esc(name)}</span>
          <span class="row-sub">${esc(fmtDateTime(s.start))} · ${sourceLabel(s.source)}</span>
        </div>
      </div>
      <span class="row-num">${fmtDur(s.seconds)}</span>
    </div>`;
  }).join("");
  bindActivate(recEl, "[data-game]", r => navTo("#/game/" + r.dataset.game));

}

function sourceLabel(source) {
  if (source === "auto") return "Tracked";
  if (source === "backfill") return "Backfill";
  return "Manual";
}
