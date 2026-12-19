const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function periodStart(days) {
  if (!days) return null;
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (days - 1)); return d;
}

function segmentsSince(days) {
  const from = periodStart(days);
  if (!from) return S.segments;
  return S.segments.filter(s => new Date(s.start) >= from);
}

function calendarDays() {
  const byDay = {};
  S.segments.forEach(s => { const k = dayKey(s.start); byDay[k] = (byDay[k] || 0) + s.seconds; });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(today.getDate() - 364);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const out = [];
  const cur = new Date(start);
  while (cur <= today) {
    const k = localDateKey(cur);
    out.push({ date: k, seconds: byDay[k] || 0 });
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function renderInsights(view) {
  const periods = [30, 90, 0];
  if (!renderInsights.period) renderInsights.period = 30;
  const days = renderInsights.period;
  const segs = segmentsSince(days);
  const total = segs.reduce((a, s) => a + s.seconds, 0);

  const cells = [];
  const bucket = {};
  segs.forEach(s => {
    const d = new Date(s.start);
    const row = (d.getDay() + 6) % 7;
    const col = d.getHours();
    const key = row + ":" + col;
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
  const donutParts = ranked.slice(0, 4);
  if (ranked.length > 4) {
    const other = ranked.slice(4).reduce((a, p) => a + p.seconds, 0);
    if (other > 0) donutParts.push({ id: "__other", name: "Other", seconds: other });
  }

  const byDay = {};
  segs.forEach(s => { const k = dayKey(s.start); byDay[k] = (byDay[k] || 0) + s.seconds; });
  let bestDay = null;
  Object.keys(byDay).forEach(k => { if (!bestDay || byDay[k] > bestDay.seconds) bestDay = { date: k, seconds: byDay[k] }; });
  const longest = segs.reduce((a, s) => (s.seconds > (a ? a.seconds : 0) ? s : a), null);
  const avg = segs.length ? Math.round(total / segs.length) : 0;
  const cal = calendarDays();
  const calTotal = cal.reduce((a, d) => a + d.seconds, 0);

  const lines = [];
  if (donutParts.length && total > 0) {
    lines.push(`${donutParts[0].name} leads with ${fmtDur(donutParts[0].seconds)} (${Math.round(donutParts[0].seconds / total * 100)}% of playtime).`);
  }
  let peakHour = null, peakHourSecs = 0;
  const hourTotals = new Array(24).fill(0);
  segs.forEach(s => { hourTotals[new Date(s.start).getHours()] += s.seconds; });
  hourTotals.forEach((v, h) => { if (v > peakHourSecs) { peakHourSecs = v; peakHour = h; } });
  if (peakHour !== null && peakHourSecs > 0) lines.push(`Most playtime starts around ${String(peakHour).padStart(2, "0")}:00.`);
  if (longest) lines.push(`Longest session: ${fmtDur(longest.seconds)} on ${fmtDate(longest.start)}.`);
  lines.push(`Average session length: ${fmtDur(avg)}.`);

  view.innerHTML = `
    <div class="title-row">
      <div><h1>Insights</h1><div class="sub">${total > 0 ? fmtDur(total) + " in period" : "No data"}</div></div>
      <div class="seg" id="period-seg">
        ${periods.map(p => `<button data-days="${p}" class="${p === days ? "on" : ""}">${p ? p + " days" : "All time"}</button>`).join("")}
      </div>
    </div>
    ${lines.length ? `<div class="panel"><div class="row-list">${lines.map(l => `<div class="row"><span>${esc(l)}</span></div>`).join("")}</div></div>` : ""}
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Playtime calendar</span><span class="sub">${fmtDur(calTotal)} in the last year</span></div>
      <div id="insights-calendar"></div>
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">When you play</span><span class="sub">hour × weekday</span></div>
      <div id="insights-matrix"></div>
    </div>
    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Game share</span></div>
        <div id="insights-share"></div>
        <div class="row-list" id="insights-share-legend"></div>
      </div>
      <div class="panel">
        <div class="panel-head"><span class="panel-title">Session length</span></div>
        <div id="insights-hist"></div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Records</span></div>
      <div class="row-list">
        <div class="row"><span class="row-sub">Best day</span><span class="row-num">${bestDay ? esc(bestDay.date) + " · " + fmtDur(bestDay.seconds) : "—"}</span></div>
        <div class="row"><span class="row-sub">Longest session</span><span class="row-num">${longest ? fmtDur(longest.seconds) : "—"}</span></div>
        <div class="row"><span class="row-sub">Current streak</span><span class="row-num">${streak()} ${streak() === 1 ? "day" : "days"}</span></div>
        <div class="row"><span class="row-sub">Sessions in period</span><span class="row-num">${segs.length}</span></div>
      </div>
    </div>`;

  CH.calendar(view.querySelector("#insights-calendar"), cal);
  CH.matrix(view.querySelector("#insights-matrix"), WEEKDAYS, 24, cells);
  CH.share(view.querySelector("#insights-share"), donutParts);
  CH.histogram(view.querySelector("#insights-hist"), segs);
  const legend = view.querySelector("#insights-share-legend");
  legend.innerHTML = donutParts.map((p, i) => `
    <div class="row">
      <span class="row-name" style="display:flex;align-items:center;gap:8px"><span style="width:8px;height:8px;border-radius:2px;flex-shrink:0;background:${CH.seriesColor(i)}"></span>${esc(p.name)}</span>
      <span class="row-num">${fmtDur(p.seconds)} · ${total ? Math.round(p.seconds / total * 100) : 0}%</span>
    </div>`).join("");
  view.querySelectorAll("#period-seg button").forEach(b => b.addEventListener("click", () => {
    renderInsights.period = Number(b.dataset.days);
    render();
  }));
}
