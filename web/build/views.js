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

function kpi(label, value, unit) {
  return `<div class="kpi"><div class="kpi-label">${esc(label)}</div>
    <div class="kpi-value">${esc(value)}${unit ? `<span class="unit">${esc(unit)}</span>` : ""}</div></div>`;
}

function coverHtml(g, cls) {
  if (g.metadata && g.metadata.coverFile) return `<img src="/covers/${esc(g.metadata.coverFile)}" alt="">`;
  return esc(gameInitials(g.name));
}

function renderOverview(view) {
  const t = totals();
  const st = streak();
  const series = daySeries(14);
  const top = [...S.games]
    .map(g => ({ g, secs: g.totalSeconds || 0 }))
    .filter(x => x.secs > 0)
    .sort((a, b) => b.secs - a.secs)
    .slice(0, 5);
  const recent = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start)).slice(0, 8);

  let nowHtml = "";
  if (S.now) {
    const g = gameById(S.now.gameId);
    nowHtml = `<div class="panel" id="now-card">
      <div class="panel-head"><span class="panel-title">Now playing</span><span class="tag playing">Live</span></div>
      <div class="row" style="border:none;padding:0;min-height:64px">
        <div style="display:flex;gap:14px;align-items:center;min-width:0">
          <div class="tile-cover" style="width:46px;height:60px;aspect-ratio:auto;font-size:16px;border-radius:6px">${g ? coverHtml(g) : esc(gameInitials(S.now.name))}</div>
          <div class="row-main">
            <div class="row-name" style="font-size:16px;font-weight:600">${esc(S.now.name)}</div>
            <div class="row-sub">Session started ${esc(fmtDateTime(S.now.startedAt))}</div>
          </div>
        </div>
        <div class="row-num" style="font-size:22px" id="now-card-elapsed"></div>
      </div>
    </div>`;
  }

  view.innerHTML = `
    <div class="title-row">
      <div><h1>Overview</h1><div class="sub">${st > 0 ? st + (st === 1 ? " day streak" : " day streak") : "No active streak"}</div></div>
      <button class="btn" id="add-game-btn">Add game</button>
    </div>
    ${nowHtml}
    <div class="kpis">
      ${kpi("Today", fmtDur(t.today))}
      ${kpi("This week", fmtDur(t.week))}
      ${kpi("This month", fmtDur(t.month))}
      ${kpi("All time", fmtDur(t.allTime))}
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Last 14 days</span><span class="sub">${t.backfill > 0 ? fmtDur(t.backfill) + " backfilled" : ""}</span></div>
      <div id="overview-bars"></div>
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Top games</span></div>
        <div class="row-list" id="top-games"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Recent sessions</span><a class="sub" href="#/sessions">All sessions</a></div>
        <div class="row-list" id="recent-sessions"></div>
      </div>
    </div>`;

  CH.bars(view.querySelector("#overview-bars"), series.map(s => ({
    date: s.date, label: s.date.slice(5), seconds: s.seconds
  })));

  const topEl = view.querySelector("#top-games");
  if (!top.length) topEl.innerHTML = `<div class="empty">No sessions yet</div>`;
  else topEl.innerHTML = top.map(x => `
    <div class="row" data-game="${esc(x.g.id)}" style="cursor:pointer">
      <div class="row-main"><span class="row-name">${esc(x.g.name)}</span></div>
      <span class="row-num">${fmtDur(x.secs)}</span>
    </div>`).join("");
  topEl.querySelectorAll("[data-game]").forEach(r => r.addEventListener("click", () => navTo("#/game/" + r.dataset.game)));

  const recEl = view.querySelector("#recent-sessions");
  if (!recent.length) recEl.innerHTML = `<div class="empty">No sessions yet</div>`;
  else recEl.innerHTML = recent.map(s => `
    <div class="row">
      <div class="row-main">
        <span class="row-name">${esc(gameName(s.gameId))}</span>
        <span class="row-sub">${esc(fmtDateTime(s.start))} · ${sourceLabel(s.source)}</span>
      </div>
      <span class="row-num">${fmtDur(s.seconds)}</span>
    </div>`).join("");

  view.querySelector("#add-game-btn").addEventListener("click", () => openGameDialog());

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
