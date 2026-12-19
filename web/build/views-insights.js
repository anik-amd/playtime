const INSIGHT_PERIODS = [
  [30, "30 days"],
  [90, "90 days"],
  [180, "6 months"],
  [365, "1 year"],
  [0, "All time"]
];

function insightRange() {
  if (!renderInsights.range) renderInsights.range = { days: 30, from: "", to: "" };
  return renderInsights.range;
}

function rangeBounds(range) {
  if (range.from || range.to) {
    return {
      from: range.from ? new Date(range.from + "T00:00:00") : null,
      to: range.to ? new Date(range.to + "T23:59:59") : null
    };
  }
  if (!range.days) return { from: null, to: null };
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (range.days - 1));
  return { from, to: null };
}

function segmentsInRange(range) {
  const { from, to } = rangeBounds(range);
  if (!from && !to) return S.segments;
  return S.segments.filter(s => {
    const d = new Date(s.start);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
}

function rangeLabel(range) {
  if (range.from || range.to) return (range.from || "…") + " → " + (range.to || "…");
  if (!range.days) return "All time";
  return "Last " + range.days + " days";
}

function periodPickerHtml(range) {
  const custom = !!(range.from || range.to);
  const seg = `<div class="seg" id="period-seg" role="group" aria-label="Period">
    ${INSIGHT_PERIODS.map(([days, label]) => `<button type="button" data-days="${days}" class="${!custom && range.days === days ? "on" : ""}" aria-pressed="${!custom && range.days === days}">${label}</button>`).join("")}
    <button type="button" data-custom="1" class="${custom ? "on" : ""}" aria-pressed="${custom}">${icon("calendar", "icon-sm")}Custom</button>
  </div>`;
  if (!renderInsights.customOpen) return seg;
  return seg + `<div class="range-row" id="range-row">
    <input class="input" type="date" id="range-from" value="${esc(range.from)}" aria-label="From date">
    <span class="sub">to</span>
    <input class="input" type="date" id="range-to" value="${esc(range.to)}" aria-label="To date">
    <button class="btn btn-sm" id="range-apply">${icon("check", "icon-sm")}Apply</button>
  </div>`;
}

function renderInsights(view) {
  const range = insightRange();
  const segs = segmentsInRange(range);
  const total = segs.reduce((a, s) => a + s.seconds, 0);

  const cells = [];
  const bucket = {};
  segs.forEach(s => {
    const d = new Date(s.start);
    const key = ((d.getDay() + 6) % 7) + ":" + d.getHours();
    bucket[key] = (bucket[key] || 0) + s.seconds;
  });
  Object.keys(bucket).forEach(k => {
    const parts = k.split(":");
    cells.push({ row: Number(parts[0]), col: Number(parts[1]), seconds: bucket[k] });
  });

  const perGame = {};
  segs.forEach(s => { perGame[s.gameId] = (perGame[s.gameId] || 0) + s.seconds; });
  const ranked = Object.keys(perGame)
    .map(id => ({ id, name: gameName(id), seconds: perGame[id] }))
    .sort((a, b) => b.seconds - a.seconds);
  const shareParts = ranked.slice(0, 4);
  if (ranked.length > 4) {
    const other = ranked.slice(4).reduce((a, p) => a + p.seconds, 0);
    if (other > 0) shareParts.push({ id: "__other", name: "Other", seconds: other });
  }

  const byDay = {};
  segs.forEach(s => { const k = dayKey(s.start); byDay[k] = (byDay[k] || 0) + s.seconds; });
  let bestDay = null;
  Object.keys(byDay).forEach(k => { if (!bestDay || byDay[k] > bestDay.seconds) bestDay = { date: k, seconds: byDay[k] }; });
  const longest = segs.reduce((a, s) => (s.seconds > (a ? a.seconds : 0) ? s : a), null);
  const cal = calendarDays();
  const calTotal = cal.reduce((a, d) => a + d.seconds, 0);
  const lines = insightLines(segs, ranked, total, shareParts);
  const genreTotals = {};
  S.games.forEach(g => {
    const genres = (g.metadata && g.metadata.genres) || [];
    const secs = g.totalSeconds || 0;
    if (!genres.length || !secs) return;
    genres.forEach(name => { genreTotals[name] = (genreTotals[name] || 0) + secs / genres.length; });
  });
  const genreParts = Object.keys(genreTotals)
    .map(name => ({ name, seconds: Math.round(genreTotals[name]) }))
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5);
  const genreTotal = genreParts.reduce((a, p) => a + p.seconds, 0);
  const activeDays = new Set(segs.map(s => dayKey(s.start))).size;
  const avgActive = activeDays ? Math.round(total / activeDays) : 0;
  const monthly = monthlySeries(segs, 12);
  const lastByGame = {};
  segs.forEach(s => {
    const at = new Date(s.start).getTime();
    if (!lastByGame[s.gameId] || at > lastByGame[s.gameId]) lastByGame[s.gameId] = at;
  });
  const recentGames = Object.keys(lastByGame)
    .sort((a, b) => lastByGame[b] - lastByGame[a])
    .slice(0, 6)
    .map(gameById)
    .filter(Boolean);

  view.innerHTML = `
    ${pageHead("insights", "Insights", total > 0 ? fmtDur(total) + " · " + rangeLabel(range) : "No data", periodPickerHtml(range))}
    <div class="panel insight-panel">
      <div class="insight-list">${lines.map(l => `<div class="insight">${icon(l.icon)}<span>${esc(l.text)}</span></div>`).join("")}</div>
    </div>
    ${recentGames.length ? `<div class="panel">
      <div class="panel-head">${panelTitle("library", "Jump back in")}<a class="panel-link" href="#/library">Library${icon("chevronRight", "icon-sm")}</a></div>
      <div class="cover-strip">${recentGames.map(coverCardHtml).join("")}</div>
    </div>` : ""}
    <div class="panel">
      <div class="panel-head">${panelTitle("calendar", "Playtime calendar")}<span class="sub">${fmtDur(calTotal)} in the last year</span></div>
      <div id="insights-calendar"></div>
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("clock", "When you play")}<span class="sub">Hour × weekday</span></div>
      <div id="insights-matrix"></div>
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head">${panelTitle("activity", "Monthly trend")}<span class="sub">Last 12 months</span></div>
        <div id="insights-monthly"></div>
      </div>
      <div class="panel">
        <div class="panel-head">${panelTitle("calendar", "Weekday profile")}</div>
        <div id="insights-weekday"></div>
      </div>
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head">${panelTitle("library", "Game share")}</div>
        <div id="insights-share"></div>
        <div class="row-list" id="insights-share-legend"></div>
      </div>
      <div class="panel">
        <div class="panel-head">${panelTitle("timer", "Session length")}</div>
        <div id="insights-hist"></div>
      </div>
    </div>
    ${genreParts.length ? `<div class="panel">
      <div class="panel-head">${panelTitle("tag", "Genre share")}<span class="sub">By library playtime</span></div>
      <div id="insights-genre"></div>
      <div class="row-list" id="insights-genre-legend"></div>
    </div>` : ""}
    <div class="panel">
      <div class="panel-head">${panelTitle("trophy", "Records")}</div>
      <div class="row-list">
        <div class="row"><span class="row-label">${icon("calendar", "icon-sm")}Best day</span><span class="row-num">${bestDay ? esc(bestDay.date) + " · " + fmtDur(bestDay.seconds) : "—"}</span></div>
        <div class="row"><span class="row-label">${icon("timer", "icon-sm")}Longest session</span><span class="row-num">${longest ? fmtDur(longest.seconds) : "—"}</span></div>
        <div class="row"><span class="row-label">${icon("flame", "icon-sm")}Current streak</span><span class="row-num">${streak()} ${streak() === 1 ? "day" : "days"}</span></div>
        <div class="row"><span class="row-label">${icon("flame", "icon-sm")}Longest streak</span><span class="row-num">${longestStreak()} ${longestStreak() === 1 ? "day" : "days"}</span></div>
        <div class="row"><span class="row-label">${icon("calendar", "icon-sm")}Active days</span><span class="row-num">${activeDays}</span></div>
        <div class="row"><span class="row-label">${icon("activity", "icon-sm")}Avg per active day</span><span class="row-num">${fmtDur(avgActive)}</span></div>
        <div class="row"><span class="row-label">${icon("sessions", "icon-sm")}Sessions in period</span><span class="row-num">${segs.length}</span></div>
      </div>
    </div>`;

  CH.calendar(view.querySelector("#insights-calendar"), cal);
  CH.matrix(view.querySelector("#insights-matrix"), WEEKDAYS, 24, cells);
  CH.line(view.querySelector("#insights-monthly"), monthly);
  CH.bars(view.querySelector("#insights-weekday"), weekdaySeries(segs));
  CH.share(view.querySelector("#insights-share"), shareParts);
  CH.histogram(view.querySelector("#insights-hist"), segs);
  bindShareLegend(view.querySelector("#insights-share-legend"), shareParts, total);
  const genreEl = view.querySelector("#insights-genre");
  if (genreEl) {
    CH.share(genreEl, genreParts);
    bindShareLegend(view.querySelector("#insights-genre-legend"), genreParts, genreTotal);
  }
  const redraw = () => {
    view.classList.remove("view-enter");
    renderInsights(view);
  };
  view.querySelectorAll("#period-seg [data-days]").forEach(b => b.addEventListener("click", () => {
    renderInsights.range = { days: Number(b.dataset.days), from: "", to: "" };
    renderInsights.customOpen = false;
    redraw();
  }));
  const customBtn = view.querySelector("#period-seg [data-custom]");
  if (customBtn) customBtn.addEventListener("click", () => {
    renderInsights.customOpen = !renderInsights.customOpen;
    const r = insightRange();
    if (renderInsights.customOpen && !r.from && !r.to) {
      const to = new Date();
      const from = new Date();
      from.setDate(from.getDate() - 29);
      r.from = localDateKey(from);
      r.to = localDateKey(to);
    }
    redraw();
  });
  const applyBtn = view.querySelector("#range-apply");
  if (applyBtn) applyBtn.addEventListener("click", () => {
    const from = view.querySelector("#range-from").value;
    const to = view.querySelector("#range-to").value;
    renderInsights.range = { days: 0, from, to };
    redraw();
  });
}
