const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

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

function monthlySeries(segs, months) {
  const now = new Date();
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), label: d.toLocaleDateString(undefined, { month: "short" }), seconds: 0 });
  }
  const map = {};
  out.forEach(m => map[m.key] = m);
  segs.forEach(s => {
    const d = new Date(s.start);
    const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    if (map[k]) map[k].seconds += s.seconds;
  });
  return out;
}

function weekdaySeries(segs) {
  const totals = new Array(7).fill(0);
  segs.forEach(s => { totals[(new Date(s.start).getDay() + 6) % 7] += s.seconds; });
  return WEEKDAYS.map((label, i) => ({ label, seconds: totals[i] }));
}

function bindShareLegend(container, parts, total) {
  if (!parts.length) { container.innerHTML = emptyHtml("library", "No sessions in period"); return; }
  container.innerHTML = parts.map((p, i) => `
    <div class="row">
      <span class="row-label"><span class="swatch" style="background:${CH.seriesColor(i)}"></span>${esc(p.name)}</span>
      <span class="row-num">${fmtDur(p.seconds)} · ${total ? Math.round(p.seconds / total * 100) : 0}%</span>
    </div>`).join("");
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

function bucketKey(d, mode) {
  if (mode === "month") return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  if (mode === "week") {
    const monday = new Date(d);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return localDateKey(monday);
  }
  return localDateKey(d);
}

function rangeSeries(segs, range) {
  const bounds = rangeBounds(range);
  const end = bounds.to ? new Date(bounds.to) : new Date();
  end.setHours(0, 0, 0, 0);
  let start = bounds.from ? new Date(bounds.from) : null;
  if (!start) {
    const first = segs.reduce((a, s) => (!a || new Date(s.start) < new Date(a) ? s.start : a), null);
    start = first ? new Date(first) : new Date(end);
  }
  start.setHours(0, 0, 0, 0);
  if (start > end) start = new Date(end);
  const endExclusive = new Date(end);
  endExclusive.setDate(endExclusive.getDate() + 1);
  const days = Math.round((end - start) / 86400000) + 1;
  const mode = days <= 31 ? "day" : days <= 180 ? "week" : "month";
  const cursor = new Date(start);
  if (mode === "month") cursor.setDate(1);
  else if (mode === "week") cursor.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7));
  const buckets = [];
  const map = {};
  while (cursor <= end) {
    const key = bucketKey(cursor, mode);
    if (!map[key]) {
      map[key] = { date: key, label: mode === "month" ? cursor.toLocaleDateString(undefined, { month: "short" }) : localDateKey(cursor).slice(5), seconds: 0 };
      buckets.push(map[key]);
    }
    if (mode === "month") {
      cursor.setDate(1);
      cursor.setMonth(cursor.getMonth() + 1);
    } else {
      cursor.setDate(cursor.getDate() + (mode === "week" ? 7 : 1));
    }
  }
  segs.forEach(s => {
    const d = new Date(s.start);
    if (d < start || d >= endExclusive) return;
    const b = map[bucketKey(d, mode)];
    if (b) b.seconds += s.seconds;
  });
  return buckets;
}

