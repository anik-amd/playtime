var appStopped = false;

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

function showStopped() {
  appStopped = true;
  const view = document.getElementById("view");
  if (view) view.innerHTML = `<div class="panel"><div class="empty">${icon("power")}<span>playtime stopped. You can close this tab.</span></div></div>`;
  const pill = document.getElementById("now-pill");
  if (pill) pill.innerHTML = `<span class="dot"></span><span>Not running</span>`;
}

function openQuitDialog() {
  if (appStopped) return;
  openDialog("Quit playtime", `
    <p class="dialog-text">Tracking stops and the tray icon closes. Your current session is saved.</p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="quit-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn btn-danger-solid" id="quit-confirm">${icon("power")}Quit</button>
    </div>`, async () => {
    await api("POST", "/api/quit", {});
    showStopped();
  }, { icon: "power", tone: "danger" });
  const cancel = document.getElementById("quit-cancel");
  if (cancel) {
    cancel.addEventListener("click", closeDialog);
    cancel.focus();
  }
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

function initShell() {
  setSidebarCollapsed(readCollapsed());
  initMenu();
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
  const quitBtn = document.getElementById("foot-quit");
  if (quitBtn) quitBtn.addEventListener("click", openQuitDialog);
}
