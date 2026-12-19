(() => {
  const HUE = "var(--hue-data)";

  function seriesColor(i) {
    return i < 4 ? "var(--ramp-" + (4 - i) + ")" : "var(--cds-border-strong)";
  }

  function share(container, parts, opts) {
    opts = opts || {};
    container.innerHTML = "";
    const total = parts.reduce((a, p) => a + p.seconds, 0);
    if (!total) {
      const d = document.createElement("div");
      d.className = "empty";
      d.innerHTML = icon("sessions") + "<span>No sessions yet</span>";
      container.appendChild(d);
      return;
    }
    const bar = document.createElement("div");
    bar.className = "share-bar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", opts.label || "Game share");
    parts.forEach((p, i) => {
      const pct = Math.round(p.seconds / total * 100);
      const tip = CH.fmtHours(p.seconds) + " · " + p.name + " · " + pct + "%";
      const seg = document.createElement("div");
      seg.className = "share-seg";
      seg.style.flexGrow = String(p.seconds);
      seg.style.background = seriesColor(i);
      seg.style.animationDelay = Math.min(i * 50, 200) + "ms";
      seg.setAttribute("data-tip", tip);
      seg.setAttribute("aria-label", tip);
      seg.setAttribute("role", "img");
      seg.setAttribute("tabindex", "0");
      bar.appendChild(seg);
    });
    container.appendChild(bar);
    CH.table(container, ["Game", "Playtime", "Share"], parts.map(p => [p.name, CH.fmtHours(p.seconds), Math.round(p.seconds / total * 100) + "%"]));
    CH.tips(container);
  }

  function histogram(container, sessions, opts) {
    opts = opts || {};
    container.innerHTML = "";
    const bins = [0, 15, 30, 60, 120, 240, 480, 1e9];
    const labels = ["<15m", "15-30m", "30-60m", "1-2h", "2-4h", "4-8h", "8h+"];
    const counts = new Array(labels.length).fill(0);
    sessions.forEach(s => {
      const m = s.seconds / 60;
      for (let i = 0; i < labels.length; i++) {
        if (m >= bins[i] && m < bins[i + 1]) { counts[i]++; break; }
      }
    });
    CH.bars(container, labels.map((l, i) => ({ label: l, seconds: counts[i] })), { mode: "count", labelHeader: "Session length", valueLabel: "Sessions" });
  }

  function matrix(container, rows, cols, cells, opts) {
    opts = opts || {};
    container.innerHTML = "";
    const max = Math.max.apply(null, cells.map(c => c.seconds).concat([1]));
    const byKey = {};
    cells.forEach(c => { byKey[c.row + ":" + c.col] = c.seconds; });
    const wrap = document.createElement("div");
    wrap.className = "matrix";
    const corner = document.createElement("div");
    wrap.appendChild(corner);
    for (let c = 0; c < cols; c++) {
      const lab = document.createElement("div");
      lab.className = "matrix-label";
      lab.style.justifyContent = "center";
      lab.textContent = c % 3 === 0 ? c : "";
      wrap.appendChild(lab);
    }
    rows.forEach((rname, r) => {
      const lab = document.createElement("div");
      lab.className = "matrix-label";
      lab.textContent = rname;
      wrap.appendChild(lab);
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement("div");
        cell.className = "matrix-cell";
        const sec = byKey[r + ":" + c] || 0;
        if (sec > 0) {
          cell.classList.add("lv" + CH.rampLevel(sec, max));
          const tip = CH.fmtHours(sec) + " · " + rname + " " + String(c).padStart(2, "0") + ":00";
          cell.setAttribute("data-tip", tip);
          cell.setAttribute("aria-label", tip);
          cell.setAttribute("role", "img");
          cell.setAttribute("tabindex", "0");
        }
        wrap.appendChild(cell);
      }
    });
    container.appendChild(wrap);
    const legend = document.createElement("div");
    legend.className = "cal-legend matrix-legend";
    legend.innerHTML = `<span class="sub">Less</span>` + [0, 1, 2, 3, 4].map(l => `<i class="cal-cell lv${l}"></i>`).join("") + `<span class="sub">More</span>`;
    container.appendChild(legend);
    const tableRows = [];
    rows.forEach((rname, r) => {
      for (let c = 0; c < cols; c++) {
        tableRows.push([rname, String(c).padStart(2, "0") + ":00", CH.fmtHours(byKey[r + ":" + c] || 0)]);
      }
    });
    CH.table(container, ["Day", "Hour", "Playtime"], tableRows);
    CH.tips(container);
  }

  CH.share = share;
  CH.histogram = histogram;
  CH.matrix = matrix;
  CH.seriesColor = seriesColor;
  CH.hue = HUE;
})();
