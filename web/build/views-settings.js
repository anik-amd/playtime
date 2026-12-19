function renderSettings(view) {
  const s = S.settings || {};
  const theme = s.theme || "system";
  view.innerHTML = `
    <div class="title-row"><div><h1>Settings</h1></div></div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Appearance</span></div>
      <div class="seg" id="theme-seg">
        ${["system", "light", "dark"].map(t => `<button data-theme="${t}" class="${theme === t ? "on" : ""}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Tracking</span></div>
      <div class="grid-2">
        <div class="field"><label>Alt-tab grace (seconds)</label><input class="input" id="s-grace" type="number" min="0" value="${s.graceSeconds || 60}"></div>
        <div class="field"><label>Idle threshold (seconds)</label><input class="input" id="s-idle" type="number" min="10" value="${s.idleSeconds || 180}"></div>
        <div class="field"><label>Poll interval (ms)</label><input class="input" id="s-poll" type="number" min="500" value="${s.pollMilliseconds || 3000}"></div>
        <div class="field"><label>Start with Windows</label><select class="select" id="s-autostart">
          <option value="true" ${s.autostart ? "selected" : ""}>On</option>
          <option value="false" ${s.autostart ? "" : "selected"}>Off</option>
        </select></div>
        <div class="field"><label>Data folder</label><input class="input" id="s-data" value="${esc(s.dataDir || "")}" placeholder="Documents\\playtime"></div>
      </div>
      <button class="btn" id="s-save-tracking">Save</button>
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Metadata (IGDB)</span><span class="tag">${s.igdbConfigured ? "Configured" : "Not connected"}</span></div>
      <div class="grid-2">
        <div class="field"><label>Client ID</label><input class="input" id="s-igdb-id" name="igdb-client-id" autocomplete="off" placeholder="${s.igdbConfigured ? "Configured" : ""}"></div>
        <div class="field"><label>Client Secret</label><input class="input" id="s-igdb-secret" name="igdb-client-secret" type="password" autocomplete="new-password" placeholder="${s.igdbConfigured ? "Configured" : ""}"></div>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <button class="btn" id="s-save-meta">Save keys</button>
        <span class="sub">Stored locally, never synced.</span>
        <span class="sub" style="margin-left:auto">Game data from <a href="https://www.igdb.com" target="_blank" rel="noopener noreferrer">IGDB.com</a></span>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head"><span class="panel-title">Data</span></div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn btn-ghost" id="s-export">Export JSON</button>
        <button class="btn btn-ghost" id="s-import-btn">Import JSON</button>
        <input type="file" id="s-import-file" accept="application/json,.json" hidden>
      </div>
    </div>`;

  view.querySelectorAll("#theme-seg button").forEach(b => b.addEventListener("click", async () => {
    try {
      const next = { ...S.settings, theme: b.dataset.theme };
      await api("POST", "/api/settings", next);
      applyTheme(b.dataset.theme);
      await load();
    } catch (err) { alert(err.message); }
  }));

  view.querySelector("#s-save-tracking").addEventListener("click", async () => {
    try {
      const next = {
        ...S.settings,
        graceSeconds: Number(view.querySelector("#s-grace").value || 60),
        idleSeconds: Number(view.querySelector("#s-idle").value || 180),
        pollMilliseconds: Number(view.querySelector("#s-poll").value || 3000),
        autostart: view.querySelector("#s-autostart").value === "true",
        dataDir: view.querySelector("#s-data").value.trim(),
      };
      await api("POST", "/api/settings", next);
      await load();
    } catch (err) { alert(err.message); }
  });

  view.querySelector("#s-save-meta").addEventListener("click", async () => {
    try {
      const next = {
        ...S.settings,
        igdbClientId: view.querySelector("#s-igdb-id").value.trim(),
        igdbClientSecret: view.querySelector("#s-igdb-secret").value.trim(),
      };
      await api("POST", "/api/settings", next);
      await load();
    } catch (err) { alert(err.message); }
  });

  view.querySelector("#s-export").addEventListener("click", () => {
    window.location.href = "/api/export";
  });

  const fileInput = view.querySelector("#s-import-file");
  view.querySelector("#s-import-btn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await api("POST", "/api/import", JSON.parse(text));
      alert(`Imported: ${res.games} games, ${res.segments} sessions, ${res.journals} journal entries.`);
      await load();
    } catch (err) {
      alert(err.message || "Import failed");
    }
  });
}

function applyTheme(theme) {
  const html = document.documentElement;
  if (theme === "light" || theme === "dark") html.setAttribute("data-theme", theme);
  else html.removeAttribute("data-theme");
}
