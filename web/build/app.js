let S = { games: [], segments: [], journals: [], now: null, settings: {} };
let ROUTE = { name: "overview", id: null };
let clock = null;
let dialogKey = null;

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return sec + "s";
  const m = Math.floor(sec / 60);
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? h + "h " + r + "m" : h + "h";
}

function fmtHours(sec) {
  if (!sec) return "0";
  const h = sec / 3600;
  return h >= 10 ? Math.round(h) + "" : h.toFixed(1);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function dayKey(iso) {
  const d = new Date(iso);
  return localDateKey(d);
}

function localDateKey(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function gameById(id) { return S.games.find(g => g.id === id); }

function gameName(id) { const g = gameById(id); return g ? g.name : "Unknown"; }

function gameInitials(name) {
  return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
}

async function api(method, path, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
  return data;
}

async function load() {
  S = await api("GET", "/api/state");
  applyTheme(S.settings.theme);
  applyAccent(S.settings.accent);
  syncThemeButton(S.settings.theme);
  render();
}

function parseRoute() {
  const raw = (location.hash || "#/overview").replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean);
  if (parts[0] === "game" && parts[1]) return { name: "game", id: parts[1] };
  if (["timeline", "history", "sessions", "journal"].includes(parts[0])) return { name: "timeline", id: null };
  const known = ["overview", "library", "insights", "settings"];
  if (known.includes(parts[0])) return { name: parts[0], id: null };
  return { name: "overview", id: null };
}

function navTo(hash) { location.hash = hash; }

function setActiveNav(name) {
  document.querySelectorAll(".nav a").forEach(a => {
    const target = a.getAttribute("href").replace("#/", "");
    a.classList.toggle("active", target === name || (name === "game" && target === "library"));
    if (target === name || (name === "game" && target === "library")) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const foot = document.getElementById("foot-settings");
  if (foot) {
    foot.classList.toggle("active", name === "settings");
    if (name === "settings") foot.setAttribute("aria-current", "page");
    else foot.removeAttribute("aria-current");
  }
}

function closeDialog() {
  const bd = document.querySelector(".dialog-backdrop");
  if (bd) bd.remove();
  if (dialogKey) {
    document.removeEventListener("keydown", dialogKey);
    dialogKey = null;
  }
}

function openDialog(title, bodyHtml, onSubmit, opts) {
  closeDialog();
  const o = opts || {};
  const bd = document.createElement("div");
  bd.className = "dialog-backdrop";
  bd.innerHTML = `<div class="dialog${o.tone === "danger" ? " dialog-danger" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="dialog-head">
      <span class="dialog-icon" aria-hidden="true">${icon(o.icon || "info")}</span>
      <h2>${esc(title)}</h2>
      <button type="button" class="btn btn-ghost btn-icon" id="dlg-x" aria-label="Close">${icon("close")}</button>
    </div>
    <form id="dlg-form"><div class="dialog-body">${bodyHtml}</div></form>
  </div>`;
  document.body.appendChild(bd);
  bd.addEventListener("mousedown", e => { if (e.target === bd) closeDialog(); });
  bd.querySelector("#dlg-x").addEventListener("click", closeDialog);
  dialogKey = e => { if (e.key === "Escape") closeDialog(); };
  document.addEventListener("keydown", dialogKey);
  const form = bd.querySelector("#dlg-form");
  const errorBox = document.createElement("div");
  errorBox.className = "dialog-error";
  errorBox.setAttribute("role", "alert");
  errorBox.hidden = true;
  const actions = form.querySelector(".dialog-actions");
  if (actions) actions.before(errorBox);
  else form.querySelector(".dialog-body").appendChild(errorBox);
  form.addEventListener("submit", async e => {
    e.preventDefault();
    errorBox.hidden = true;
    try {
      await onSubmit(new FormData(form));
      closeDialog();
    } catch (err) {
      errorBox.innerHTML = `${icon("info", "icon-sm")}<span>${esc(err.message || "Something went wrong")}</span>`;
      errorBox.hidden = false;
      errorBox.scrollIntoView({ block: "nearest" });
    }
  });
  const fields = [...form.querySelectorAll("input,textarea,select")];
  const first = fields.find(el => el.offsetParent !== null);
  if (first) first.focus();
}

function renderNowPill() {
  const box = document.getElementById("now-pill");
  box.classList.toggle("live", !!S.now);
  if (!S.now) {
    box.innerHTML = `<span class="dot"></span><span>Not playing</span>`;
  } else {
    box.innerHTML = `<span class="dot live"></span>
      <span class="now-tag">Now playing</span>
      <span class="name">${esc(S.now.name)}</span>
      <span id="now-elapsed" class="num"></span>`;
    updateLiveClock();
  }
}


function updateLiveClock() {
  if (!S.now) return;
  const el = document.getElementById("now-elapsed");
  if (!el) return;
  const elapsed = Math.floor((Date.now() - new Date(S.now.startedAt).getTime()) / 1000);
  el.textContent = fmtDur(elapsed);
}

function renderSideToday() {
  const box = document.getElementById("side-today");
  if (!box) return;
  const series = daySeries(7);
  const today = series[series.length - 1].seconds;
  const max = Math.max.apply(null, series.map(d => d.seconds).concat([1]));
  const st = streak();
  box.innerHTML = `
    <div class="side-today-head"><span class="side-today-label">Today</span><span class="side-today-value">${fmtDur(today)}</span></div>
    <div class="side-today-bars" aria-hidden="true">${series.map(d => `<span class="side-today-bar" style="height:${Math.max(8, Math.round(d.seconds / max * 100))}%" title="${esc(d.date)} · ${esc(fmtDur(d.seconds))}"></span>`).join("")}</div>
    <div class="side-today-foot">${st > 0 ? `<span class="side-today-streak">${icon("flame", "icon-sm")}${st}-day streak</span>` : `<span>No streak</span>`}</div>`;
}

function render() {
  ROUTE = parseRoute();
  setActiveNav(ROUTE.name);
  renderNowPill();
  renderSideToday();
  const view = document.getElementById("view");
  view.classList.remove("view-enter");
  void view.offsetWidth;
  view.classList.add("view-enter");
  clearTimeout(render.enterTimer);
  render.enterTimer = setTimeout(() => view.classList.remove("view-enter"), 400);
  if (ROUTE.name === "overview") renderOverview(view);
  else if (ROUTE.name === "library") renderLibrary(view);
  else if (ROUTE.name === "game") renderDetail(view, ROUTE.id);
  else if (ROUTE.name === "timeline") renderTimeline(view);
  else if (ROUTE.name === "insights") renderInsights(view);
  else if (ROUTE.name === "settings") renderSettings(view);
}

window.addEventListener("hashchange", render);
window.addEventListener("DOMContentLoaded", async () => {
  initShell();
  initSearch();
  await load();
  clock = setInterval(async () => {
    updateLiveClock();
    try {
      const prev = S.now ? S.now.gameId + "|" + S.now.startedAt : "";
      const next = await api("GET", "/api/state");
      const nextKey = next.now ? next.now.gameId + "|" + next.now.startedAt : "";
      if (nextKey !== prev) { S = next; render(); }
    } catch {}
  }, 5000);
  setInterval(updateLiveClock, 1000);
});
