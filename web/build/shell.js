const THEME_CYCLE = ["system", "light", "dark"];
const THEME_ICON = { system: "monitor", light: "sun", dark: "moon" };
const THEME_LABEL = { system: "System", light: "Light", dark: "Dark" };

function applyTheme(theme) {
  const html = document.documentElement;
  if (theme === "light" || theme === "dark") html.setAttribute("data-theme", theme);
  else html.removeAttribute("data-theme");
}

function applyAccent(accent) {
  const html = document.documentElement;
  if (accent) html.setAttribute("data-accent", accent);
  else html.removeAttribute("data-accent");
}

function withViewTransition(update) {
  if (document.startViewTransition) document.startViewTransition(update);
  else update();
}

function syncThemeButton(theme) {
  const btn = document.getElementById("theme-cycle");
  if (!btn) return;
  const active = THEME_LABEL[theme] ? theme : "system";
  btn.innerHTML = icon(THEME_ICON[active]);
  btn.title = "Theme: " + THEME_LABEL[active];
  btn.setAttribute("aria-label", "Theme: " + THEME_LABEL[active] + ". Activate to change.");
  btn.dataset.theme = active;
}

function readCollapsed() {
  try { return localStorage.getItem("pt-sidebar") === "collapsed"; } catch { return false; }
}

function saveCollapsed(collapsed) {
  try { localStorage.setItem("pt-sidebar", collapsed ? "collapsed" : "expanded"); } catch {}
}

function setSidebarCollapsed(collapsed) {
  const shell = document.querySelector(".shell");
  const btn = document.getElementById("collapse-btn");
  if (!shell || !btn) return;
  shell.classList.toggle("collapsed", collapsed);
  btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
  btn.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
  btn.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
}

function setMenuOpen(open) {
  const shell = document.querySelector(".shell");
  const btn = document.getElementById("menu-toggle");
  if (!shell) return;
  shell.classList.toggle("menu-open", open);
  if (btn) {
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
}

function initMenu() {
  const btn = document.getElementById("menu-toggle");
  const backdrop = document.getElementById("menu-backdrop");
  if (btn) btn.addEventListener("click", () => setMenuOpen(!document.querySelector(".shell").classList.contains("menu-open")));
  if (backdrop) backdrop.addEventListener("click", () => setMenuOpen(false));
  document.querySelectorAll(".sidebar a").forEach(a => a.addEventListener("click", () => setMenuOpen(false)));
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMenuOpen(false); });
  window.addEventListener("hashchange", () => setMenuOpen(false));
}

function readSideWidth() {
  try {
    const v = Number(localStorage.getItem("pt-side-width"));
    return v >= 180 && v <= 380 ? v : 236;
  } catch { return 236; }
}

function saveSideWidth(w) {
  try { localStorage.setItem("pt-side-width", String(w)); } catch {}
}

function setSideWidth(w) {
  const shell = document.querySelector(".shell");
  if (shell) shell.style.setProperty("--side-width", w + "px");
}

function initResizer() {
  const handle = document.getElementById("sidebar-resizer");
  const shell = document.querySelector(".shell");
  if (!handle || !shell) return;
  setSideWidth(readSideWidth());
  let startX = 0, startW = 0;
  const onMove = e => {
    const w = Math.max(180, Math.min(380, startW + e.clientX - startX));
    shell.style.setProperty("--side-width", w + "px");
  };
  const onUp = () => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onUp);
    document.body.classList.remove("resizing");
    const w = parseInt(shell.style.getPropertyValue("--side-width"), 10);
    if (w) saveSideWidth(w);
  };
  handle.addEventListener("pointerdown", e => {
    if (shell.classList.contains("collapsed")) return;
    e.preventDefault();
    startX = e.clientX;
    startW = document.getElementById("sidebar").getBoundingClientRect().width;
    document.body.classList.add("resizing");
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  });
  handle.addEventListener("dblclick", () => {
    setSideWidth(236);
    saveSideWidth(236);
  });
}

function syncPauseButton(paused) {
  const btn = document.getElementById("track-pause");
  if (!btn) return;
  btn.innerHTML = icon(paused ? "play" : "pause");
  btn.title = paused ? "Resume tracking" : "Pause tracking";
  btn.setAttribute("aria-label", btn.title);
  btn.setAttribute("aria-pressed", paused ? "true" : "false");
  btn.classList.toggle("paused", !!paused);
}

function initShell() {
  setSidebarCollapsed(readCollapsed());
  initMenu();
  initResizer();
  const btn = document.getElementById("collapse-btn");
  if (btn) btn.addEventListener("click", () => {
    const collapsed = !document.querySelector(".shell").classList.contains("collapsed");
    setSidebarCollapsed(collapsed);
    saveCollapsed(collapsed);
  });
  const themeBtn = document.getElementById("theme-cycle");
  if (themeBtn) themeBtn.addEventListener("click", async () => {
    const current = THEME_LABEL[S.settings.theme] ? S.settings.theme : "system";
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length];
    try {
      const saved = await api("POST", "/api/settings", { ...S.settings, theme: next });
      S.settings = saved;
      withViewTransition(() => applyTheme(saved.theme));
      syncThemeButton(saved.theme);
    } catch (err) { alert(err.message); }
  });
  syncThemeButton(S.settings.theme);
  const pauseBtn = document.getElementById("track-pause");
  if (pauseBtn) pauseBtn.addEventListener("click", async () => {
    try {
      const saved = await api("POST", "/api/settings", { ...S.settings, paused: !S.settings.paused });
      S.settings = saved;
      syncPauseButton(saved.paused);
      renderNow();
    } catch (err) { alert(err.message); }
  });
  syncPauseButton(S.settings.paused);
  const openExt = el => {
    api("POST", "/api/open-url", { url: el.dataset.ext }).catch(err => alert(err.message));
  };
  document.addEventListener("click", e => {
    const el = e.target && e.target.closest("[data-ext]");
    if (el) { e.preventDefault(); openExt(el); }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target && e.target.closest("[data-ext]");
    if (el) { e.preventDefault(); openExt(el); }
  });
}
