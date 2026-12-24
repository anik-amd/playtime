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

function nowCardHtml() {
  const g = gameById(S.now.gameId);
  return `<div class="panel now-card" id="now-card">
    <div class="panel-head">${panelTitle("play", "Now playing")}<span class="tag playing"><span class="tag-dot"></span>Live</span></div>
    <div class="now-body">
      <div class="now-cover">${g ? coverHtml(g) : esc(gameInitials(S.now.name))}</div>
      <div class="row-main">
        <div class="now-name">${esc(S.now.name)}</div>
        <div class="row-sub">Started ${esc(fmtDateTime(S.now.startedAt))}</div>
      </div>
      <div class="now-elapsed" id="now-card-elapsed"></div>
    </div>
  </div>`;
}

function coverCardHtml(g, i) {
  const art = g.metadata && g.metadata.coverFile
    ? `<img src="/covers/${esc(g.metadata.coverFile)}" alt="" loading="lazy">`
    : esc(gameInitials(g.name));
  return `<a class="cover-card" data-nav="#/game/${esc(g.id)}" role="link" tabindex="0" style="animation-delay:${Math.min(i * 45, 270)}ms">
    <span class="cover-art">${art}</span>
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
    .filter(g => g.status === "playing" && g.lastPlayed)
    .sort((a, b) => new Date(b.lastPlayed) - new Date(a.lastPlayed))
    .slice(0, 6);
  const recent = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start)).slice(0, 8);
  const streakHtml = st > 0 ? `<span class="streak">${icon("flame", "icon-sm")}${st}-day streak</span>` : "No active streak";

  view.innerHTML = `
    ${pageHead("overview", "Overview", streakHtml)}
    ${S.now ? nowCardHtml() : ""}
    <div class="kpis">
      ${kpi("Today", fmtDur(t.today), "", "clock")}
      ${kpi("This week", fmtDur(t.week), "", "calendar")}
      ${kpi("This month", fmtDur(t.month), "", "insights")}
      ${kpi("All time", fmtDur(t.allTime), "", "stack")}
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("library", "Jump back in")}${recentGames.length ? `<a class="panel-link" data-nav="#/library" role="link" tabindex="0">Library${icon("chevronRight", "icon-sm")}</a>` : ""}</div>
      ${recentGames.length ? `<div class="cover-strip">${recentGames.map(coverCardHtml).join("")}</div>` : emptyHtml("library", "No games played yet")}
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

  if (S.now) {
    const el = document.getElementById("now-card-elapsed");
    const tick = () => {
      if (!el || !document.body.contains(el)) return;
      el.textContent = fmtDur(Math.floor((Date.now() - new Date(S.now.startedAt).getTime()) / 1000));
    };
    tick();
    const iv = setInterval(tick, 1000);
    setTimeout(() => clearInterval(iv), 3600000);
  }
}

function sourceLabel(source) {
  if (source === "auto") return "Tracked";
  if (source === "backfill") return "Backfill";
  return "Manual";
}
