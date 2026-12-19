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

function insightLines(segs, ranked, total, donutParts) {
  const lines = [];
  if (donutParts.length && total > 0) {
    const share = Math.round(donutParts[0].seconds / total * 100);
    lines.push({ icon: "trophy", text: `${donutParts[0].name} leads with ${fmtDur(donutParts[0].seconds)} (${share}% of playtime).` });
  }
  const hourTotals = new Array(24).fill(0);
  segs.forEach(s => { hourTotals[new Date(s.start).getHours()] += s.seconds; });
  let peakHour = null, peakHourSecs = 0;
  hourTotals.forEach((v, h) => { if (v > peakHourSecs) { peakHourSecs = v; peakHour = h; } });
  if (peakHour !== null && peakHourSecs > 0) lines.push({ icon: "clock", text: `Most playtime starts around ${String(peakHour).padStart(2, "0")}:00.` });
  const longest = segs.reduce((a, s) => (s.seconds > (a ? a.seconds : 0) ? s : a), null);
  if (longest) lines.push({ icon: "timer", text: `Longest session: ${fmtDur(longest.seconds)} on ${fmtDate(longest.start)}.` });
  const avg = segs.length ? Math.round(total / segs.length) : 0;
  lines.push({ icon: "activity", text: `Average session length: ${fmtDur(avg)}.` });
  return lines;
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
  const periodSeg = `<div class="seg" id="period-seg" role="group" aria-label="Period">
    ${periods.map(p => `<button type="button" data-days="${p}" class="${p === days ? "on" : ""}" aria-pressed="${p === days}">${p ? p + " days" : "All time"}</button>`).join("")}
  </div>`;

  view.innerHTML = `
    ${pageHead("insights", "Insights", total > 0 ? fmtDur(total) + " in period" : "No data", periodSeg)}
    <div class="panel insight-panel">
      <div class="insight-list">${lines.map(l => `<div class="insight">${icon(l.icon)}<span>${esc(l.text)}</span></div>`).join("")}</div>
    </div>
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
        <div class="panel-head">${panelTitle("library", "Game share")}</div>
        <div id="insights-share"></div>
        <div class="row-list" id="insights-share-legend"></div>
      </div>
      <div class="panel">
        <div class="panel-head">${panelTitle("timer", "Session length")}</div>
        <div id="insights-hist"></div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("trophy", "Records")}</div>
      <div class="row-list">
        <div class="row"><span class="row-label">${icon("calendar", "icon-sm")}Best day</span><span class="row-num">${bestDay ? esc(bestDay.date) + " · " + fmtDur(bestDay.seconds) : "—"}</span></div>
        <div class="row"><span class="row-label">${icon("timer", "icon-sm")}Longest session</span><span class="row-num">${longest ? fmtDur(longest.seconds) : "—"}</span></div>
        <div class="row"><span class="row-label">${icon("flame", "icon-sm")}Current streak</span><span class="row-num">${streak()} ${streak() === 1 ? "day" : "days"}</span></div>
        <div class="row"><span class="row-label">${icon("sessions", "icon-sm")}Sessions in period</span><span class="row-num">${segs.length}</span></div>
      </div>
    </div>`;

  CH.calendar(view.querySelector("#insights-calendar"), cal);
  CH.matrix(view.querySelector("#insights-matrix"), WEEKDAYS, 24, cells);
  CH.share(view.querySelector("#insights-share"), shareParts);
  CH.histogram(view.querySelector("#insights-hist"), segs);
  const legend = view.querySelector("#insights-share-legend");
  if (!shareParts.length) legend.innerHTML = emptyHtml("library", "No sessions in period");
  else legend.innerHTML = shareParts.map((p, i) => `
    <div class="row">
      <span class="row-label"><span class="swatch" style="background:${CH.seriesColor(i)}"></span>${esc(p.name)}</span>
      <span class="row-num">${fmtDur(p.seconds)} · ${total ? Math.round(p.seconds / total * 100) : 0}%</span>
    </div>`).join("");
  view.querySelectorAll("#period-seg button").forEach(b => b.addEventListener("click", () => {
    renderInsights.period = Number(b.dataset.days);
    render();
  }));
}
