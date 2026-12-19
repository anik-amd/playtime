(() => {
  const empty = (c, m) => {
    const d = document.createElement("div");
    d.className = "empty";
    d.innerHTML = icon("sessions") + "<span>" + m + "</span>";
    c.appendChild(d);
  };

  function legend() {
    const el = document.createElement("div");
    el.className = "cal-legend";
    el.innerHTML = `<span class="sub">Less</span>` + [0, 1, 2, 3, 4].map(l => `<i class="cal-cell lv${l}"></i>`).join("") + `<span class="sub">More</span>`;
    return el;
  }

  function calendar(container, days) {
    container.innerHTML = "";
    if (!days.length) { empty(container, "No sessions yet"); return; }
    const max = Math.max.apply(null, days.map(d => d.seconds).concat([1]));
    const weeks = Math.ceil(days.length / 7);
    const scroll = document.createElement("div");
    scroll.className = "cal-scroll";
    const cal = document.createElement("div");
    cal.className = "cal";
    const months = document.createElement("div");
    months.className = "cal-months";
    months.style.gridTemplateColumns = `repeat(${weeks}, 12px)`;
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const cell = document.createElement("span");
      const first = days[w * 7];
      const m = first ? new Date(first.date + "T00:00:00").getMonth() : -1;
      if (m !== -1 && m !== lastMonth) {
        cell.textContent = names[m];
        lastMonth = m;
      }
      months.appendChild(cell);
    }
    const body = document.createElement("div");
    body.className = "cal-body";
    const dayLabels = document.createElement("div");
    dayLabels.className = "cal-days";
    ["Mon", "", "Wed", "", "Fri", "", "Sun"].forEach(t => {
      const s = document.createElement("span");
      s.textContent = t;
      dayLabels.appendChild(s);
    });
    const grid = document.createElement("div");
    grid.className = "cal-grid";
    grid.style.gridTemplateColumns = `repeat(${weeks}, 12px)`;
    days.forEach(d => {
      const c = document.createElement("div");
      c.className = "cal-cell lv" + CH.rampLevel(d.seconds, max);
      c.setAttribute("data-tip", CH.fmtHours(d.seconds) + " · " + d.date);
      grid.appendChild(c);
    });
    for (let i = days.length; i < weeks * 7; i++) {
      const c = document.createElement("div");
      c.className = "cal-cell";
      c.style.visibility = "hidden";
      grid.appendChild(c);
    }
    body.appendChild(dayLabels);
    body.appendChild(grid);
    cal.appendChild(months);
    cal.appendChild(body);
    scroll.appendChild(cal);
    container.appendChild(scroll);
    container.appendChild(legend());
    CH.table(container, ["Date", "Playtime"], days.map(d => [d.date, CH.fmtHours(d.seconds)]));
    CH.tips(container);
  }

  function heatmap(container, days, opts) {
    opts = opts || {};
    container.innerHTML = "";
    if (!days.some(d => d.seconds > 0)) { empty(container, "No sessions yet"); return; }
    const max = Math.max.apply(null, days.map(d => d.seconds).concat([1]));
    const wrap = document.createElement("div");
    wrap.className = "heatmap";
    const first = new Date(days[0].date + "T00:00:00");
    const offset = (first.getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) {
      const c = document.createElement("div");
      c.className = "hm-cell";
      c.style.background = "transparent";
      wrap.appendChild(c);
    }
    days.forEach(d => {
      const c = document.createElement("div");
      c.className = "hm-cell lv" + CH.rampLevel(d.seconds, max);
      c.setAttribute("data-tip", CH.fmtHours(d.seconds) + " · " + d.date);
      wrap.appendChild(c);
    });
    container.appendChild(wrap);
    CH.table(container, ["Date", "Playtime"], days.map(d => [d.date, CH.fmtHours(d.seconds)]));
    CH.tips(container);
  }

  CH.heatmap = heatmap;
  CH.calendar = calendar;
})();
