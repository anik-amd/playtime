const CH = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const HUE = "var(--hue-data)";
  const HEIGHT = 220;
  let tipEl = null;

  function el(tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function fmtHours(sec) {
    if (!sec) return "0m";
    const m = Math.round(sec / 60);
    if (m < 60) return m + "m";
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? h + "h " + r + "m" : h + "h";
  }

  const STEPS = [10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200, 10800, 14400, 21600, 28800, 43200, 57600, 86400, 172800, 259200, 604800, 1209600, 2592000, 7776000, 31536000];

  function niceTop(v, count) {
    if (v <= 0) return count ? 3 : 180;
    const raw = v / 3;
    if (count) {
      if (raw <= 1) return 3;
      const exp = Math.pow(10, Math.floor(Math.log10(raw)));
      const f = raw / exp;
      const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
      return step * 3;
    }
    for (const s of STEPS) {
      if (raw <= s) return s * 3;
    }
    return STEPS[STEPS.length - 1] * 3;
  }

  function tipNode() {
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.className = "chart-tip";
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }

  function showTip(text, x, y) {
    const t = tipNode();
    t.textContent = text;
    t.style.left = (x + 14) + "px";
    t.style.top = (y - 30) + "px";
    t.classList.add("on");
  }

  function hideTip() {
    if (tipEl) tipEl.classList.remove("on");
  }

  function bindTips(container) {
    container.querySelectorAll("[data-tip]").forEach(node => {
      const show = (x, y) => showTip(node.getAttribute("data-tip"), x, y);
      node.addEventListener("mouseenter", e => show(e.clientX, e.clientY));
      node.addEventListener("mousemove", e => show(e.clientX, e.clientY));
      node.addEventListener("mouseleave", hideTip);
      node.addEventListener("focus", () => {
        const r = node.getBoundingClientRect();
        show(r.left + r.width / 2, r.top);
      });
      node.addEventListener("blur", hideTip);
    });
  }

  function empty(container, msg) {
    const d = document.createElement("div");
    d.className = "empty";
    d.innerHTML = icon("sessions") + "<span>" + msg + "</span>";
    container.appendChild(d);
  }

  function rampLevel(sec, max) {
    if (!sec) return 0;
    const r = sec / max;
    return r <= 0.25 ? 1 : r <= 0.5 ? 2 : r <= 0.75 ? 3 : 4;
  }

  function chartWidth(container) {
    return Math.max(240, Math.round(container.clientWidth || 600));
  }

  function mountResponsive(container, draw) {
    draw();
    if (typeof ResizeObserver === "undefined") return;
    let last = container.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!container.isConnected) { ro.disconnect(); return; }
      const w = container.clientWidth;
      if (w > 0 && Math.abs(w - last) > 24) { last = w; draw(); }
    });
    ro.observe(container);
  }

  function gridLines(svg, W, top, fmt, padL, padR, padT, plotH) {
    for (let i = 0; i <= 3; i++) {
      const v = top * (3 - i) / 3;
      const y = padT + plotH * i / 3;
      svg.appendChild(el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: "var(--cds-border-subtle)", "stroke-width": 1 }));
      const t = el("text", { x: padL - 6, y: y + 4, "text-anchor": "end", "font-size": 10, fill: "var(--cds-text-secondary)" });
      t.textContent = fmt(v);
      svg.appendChild(t);
    }
  }

  function drawBars(container, data, opts) {
    container.innerHTML = "";
    const values = data.map(d => d.seconds || 0);
    const maxVal = Math.max.apply(null, values.concat([1]));
    if (!values.some(v => v > 0)) { empty(container, "No sessions yet"); return; }
    const count = opts.mode === "count";
    const fmt = count ? (v => String(Math.round(v))) : fmtHours;
    const W = chartWidth(container), H = HEIGHT, padL = 44, padR = 8, padT = 12, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart" });
    const top = niceTop(maxVal, count);
    gridLines(svg, W, top, fmt, padL, padR, padT, plotH);
    const n = data.length;
    const slot = plotW / n;
    const bw = Math.max(2, Math.min(slot - 2, 24));
    data.forEach((d, i) => {
      const v = d.seconds || 0;
      const h = plotH * (v / top);
      const x = padL + slot * i + (slot - bw) / 2;
      const y = padT + plotH - h;
      const r = Math.min(4, bw / 2);
      if (h > 0) {
        const path = `M${x},${padT + plotH} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + bw - r},${y} Q${x + bw},${y} ${x + bw},${y + r} L${x + bw},${padT + plotH} Z`;
        const tip = (count ? (v + (v === 1 ? " session" : " sessions")) : fmtHours(v)) + " · " + (d.label || d.date);
        const bar = el("path", { d: path, fill: opts.color || HUE, "data-tip": tip, "aria-label": tip, role: "img", tabindex: 0, class: "bar" });
        bar.style.animationDelay = Math.min(i * 14, 220) + "ms";
        svg.appendChild(bar);
      }
    });
    const step = n <= 8 ? 1 : Math.max(1, Math.ceil(n / 6));
    data.forEach((d, i) => {
      if (i % step !== 0 && !(i === n - 1 && (n - 1) % step >= 2)) return;
      const t = el("text", { x: padL + slot * i + slot / 2, y: H - 6, "text-anchor": "middle", "font-size": 10, fill: "var(--cds-text-secondary)" });
      t.textContent = d.label || (d.date || "").slice(5);
      svg.appendChild(t);
    });
    container.appendChild(svg);
    CH.table(container, [opts.labelHeader || "Date", opts.valueLabel || (count ? "Sessions" : "Playtime")], data.map(d => [d.date || d.label || "", fmt(d.seconds || 0)]));
    bindTips(container);
  }

  function bars(container, data, opts) {
    opts = opts || {};
    mountResponsive(container, () => drawBars(container, data, opts));
  }

  function drawLine(container, data, opts) {
    container.innerHTML = "";
    const values = data.map(d => d.seconds || 0);
    if (!values.some(v => v > 0)) { empty(container, "No sessions yet"); return; }
    const W = chartWidth(container), H = HEIGHT, padL = 44, padR = 8, padT = 12, padB = 24;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const top = niceTop(Math.max.apply(null, values), false);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart" });
    gridLines(svg, W, top, fmtHours, padL, padR, padT, plotH);
    const n = data.length;
    const stepX = n > 1 ? plotW / (n - 1) : 0;
    const pts = data.map((d, i) => [padL + stepX * i, padT + plotH - plotH * ((d.seconds || 0) / top)]);
    const path = pts.map((p, i) => (i ? "L" : "M") + p[0] + "," + p[1]).join(" ");
    const areaPath = path + ` L${pts[pts.length - 1][0]},${padT + plotH} L${pts[0][0]},${padT + plotH} Z`;
    svg.appendChild(el("path", { d: areaPath, fill: opts.color || HUE, "fill-opacity": 0.1 }));
    svg.appendChild(el("path", { d: path, fill: "none", stroke: opts.color || HUE, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    svg.appendChild(el("circle", { cx: pts[n - 1][0], cy: pts[n - 1][1], r: 4, fill: opts.color || HUE, stroke: "var(--cds-layer-01)", "stroke-width": 2 }));
    const tickStep = Math.max(1, Math.ceil(n / 6));
    data.forEach((d, i) => {
      if (i % tickStep !== 0 && !(i === n - 1 && (n - 1) % tickStep >= 2)) return;
      const t = el("text", { x: padL + stepX * i, y: H - 6, "text-anchor": "middle", "font-size": 10, fill: "var(--cds-text-secondary)" });
      t.textContent = d.label || (d.date || "").slice(5);
      svg.appendChild(t);
    });
    const cross = el("line", { x1: padL, y1: padT, x2: padL, y2: padT + plotH, stroke: "var(--cds-border-strong)", "stroke-width": 1, opacity: 0, class: "crosshair" });
    const dot = el("circle", { cx: padL, cy: padT, r: 4, fill: opts.color || HUE, stroke: "var(--cds-layer-01)", "stroke-width": 2, opacity: 0, class: "hover-dot" });
    const hit = el("rect", { x: padL, y: padT, width: plotW, height: plotH, fill: "transparent" });
    hit.addEventListener("pointermove", e => {
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * W;
      const idx = Math.max(0, Math.min(n - 1, Math.round((x - padL) / (stepX || 1))));
      const px = padL + stepX * idx;
      cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("opacity", 1);
      dot.setAttribute("cx", px); dot.setAttribute("cy", pts[idx][1]); dot.setAttribute("opacity", 1);
      const d = data[idx];
      showTip(fmtHours(d.seconds || 0) + " · " + (d.label || d.date || ""), e.clientX, e.clientY);
    });
    hit.addEventListener("pointerleave", () => {
      cross.setAttribute("opacity", 0);
      dot.setAttribute("opacity", 0);
      hideTip();
    });
    svg.appendChild(cross);
    svg.appendChild(dot);
    svg.appendChild(hit);
    container.appendChild(svg);
    CH.table(container, [opts.labelHeader || "Date", opts.valueLabel || "Playtime"], data.map(d => [d.date || d.label || "", fmtHours(d.seconds || 0)]));
  }

  function line(container, data, opts) {
    opts = opts || {};
    mountResponsive(container, () => drawLine(container, data, opts));
  }

  return { bars, line, tips: bindTips, fmtHours, rampLevel };
})();
