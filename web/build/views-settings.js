function renderSettings(view) {
  const s = S.settings || {};
  const accents = [["orange", "Orange"], ["blue", "Blue"], ["mint", "Mint"], ["lavender", "Lavender"], ["peach", "Peach"], ["rose", "Rose"], ["sand", "Sand"], ["sage", "Sage"]];
  const activeAccent = s.accent || "orange";
  view.innerHTML = `
    ${pageHead("settings", "Settings", "Local configuration")}
    <div class="settings-page">
      <div class="panel settings-panel">
        <div class="panel-head">${panelTitle("sun", "Appearance")}</div>
        <div class="setting-row">
          <span class="setting-label">Accent color<span>Used across the dashboard and charts</span></span>
          <div class="accent-row" id="accent-row">
            ${accents.map(([value, label]) => `<button type="button" class="accent-swatch ${activeAccent === value ? "on" : ""}" data-accent="${value}" style="--swatch: var(--accent-${value})" aria-label="${label}" title="${label}" aria-pressed="${activeAccent === value}"></button>`).join("")}
          </div>
        </div>
      </div>
      <div class="panel settings-panel">
        <div class="panel-head">${panelTitle("activity", "Tracking")}</div>
        <div class="setting-row">
          <label class="setting-label" for="s-grace">Alt-tab grace<span>Seconds a game can lose focus before the session ends</span></label>
          <div class="setting-control"><input class="input" id="s-grace" type="number" min="0" value="${s.graceSeconds || 60}"><span class="setting-unit">sec</span></div>
        </div>
        <div class="setting-row">
          <label class="setting-label" for="s-idle">Idle threshold<span>Stop counting after this long without input</span></label>
          <div class="setting-control"><input class="input" id="s-idle" type="number" min="10" value="${s.idleSeconds || 180}"><span class="setting-unit">sec</span></div>
        </div>
        <div class="setting-row">
          <label class="setting-label" for="s-poll">Poll interval<span>How often the foreground window is checked</span></label>
          <div class="setting-control"><input class="input" id="s-poll" type="number" min="500" value="${s.pollMilliseconds || 3000}"><span class="setting-unit">ms</span></div>
        </div>
        <div class="setting-row">
          <label class="setting-label" for="s-autostart">Start with Windows</label>
          <div class="setting-control"><select class="select" id="s-autostart">
            <option value="true" ${s.autostart ? "selected" : ""}>On</option>
            <option value="false" ${s.autostart ? "" : "selected"}>Off</option>
          </select></div>
        </div>
        <div class="setting-row">
          <label class="setting-label" for="s-data">Data folder<span>Where the event log and covers live</span></label>
          <div class="setting-control">
            <input class="input input-text" id="s-data" autocomplete="off" value="${esc(s.dataDir || "")}" placeholder="Documents\\playtime">
            <button type="button" class="btn btn-ghost" id="s-data-browse">${icon("folder")}Browse</button>
          </div>
        </div>
        <div class="settings-actions"><button class="btn" id="s-save-tracking">${icon("check")}Save</button></div>
      </div>
      <div class="panel settings-panel">
        <div class="panel-head">${panelTitle("monitor", "Window")}</div>
        <div class="setting-row">
          <label class="setting-label" for="s-close">On close<span>What the window's X button does</span></label>
          <div class="setting-control"><select class="select" id="s-close">
            <option value="quit" ${s.closeAction === "tray" ? "" : "selected"}>Quit playtime</option>
            <option value="tray" ${s.closeAction === "tray" ? "selected" : ""}>Minimize to tray</option>
          </select></div>
        </div>
        <div class="setting-row">
          <label class="setting-label" for="s-minimize">On minimize<span>Hide to the tray instead of the taskbar</span></label>
          <div class="setting-control"><select class="select" id="s-minimize">
            <option value="false" ${s.minimizeToTray ? "" : "selected"}>Keep in taskbar</option>
            <option value="true" ${s.minimizeToTray ? "selected" : ""}>Minimize to tray</option>
          </select></div>
        </div>
        <div class="settings-actions"><button class="btn" id="s-save-window">${icon("check")}Save</button></div>
      </div>
      <div class="panel settings-panel" id="settings-metadata">
        <div class="panel-head">${panelTitle("key", "Metadata")}<span class="tag ${s.tgdbConfigured ? "st-completed" : ""}">${icon(s.tgdbConfigured ? "check" : "info", "icon-sm")}${s.tgdbConfigured ? "TheGamesDB connected" : "Steam only"}</span></div>
        <div class="setting-row">
          <label class="setting-label" for="s-tgdb-key">TheGamesDB API key<span>Optional, for retro and emulated games</span></label>
          <div class="setting-control">
            <input class="input input-text" id="s-tgdb-key" type="password" autocomplete="new-password" placeholder="${s.tgdbConfigured ? "Configured" : ""}">
            <button class="btn btn-ghost" id="s-save-meta">${icon("check")}Save</button>
          </div>
        </div>
      </div>
      <div class="panel settings-panel">
        <div class="panel-head">${panelTitle("database", "Data")}</div>
        <div class="setting-row">
          <span class="setting-label">Backup<span>Games, sessions, and journal entries in one JSON file</span></span>
          <div class="setting-control">
            <button class="btn btn-ghost" id="s-export">${icon("download")}Export</button>
            <button class="btn btn-ghost" id="s-import-btn">${icon("upload")}Import</button>
            <input type="file" id="s-import-file" accept="application/json,.json" hidden>
          </div>
        </div>
      </div>
    </div>`;

  view.querySelectorAll(".accent-swatch").forEach(btn => btn.addEventListener("click", async () => {
    try {
      const saved = await api("POST", "/api/settings", { ...S.settings, accent: btn.dataset.accent });
      S.settings = saved;
      withViewTransition(() => applyAccent(saved.accent));
      view.querySelectorAll(".accent-swatch").forEach(x => {
        const on = x.dataset.accent === (saved.accent || "orange");
        x.classList.toggle("on", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
    } catch (err) { alert(err.message); }
  }));

  const dataBrowse = view.querySelector("#s-data-browse");
  if (dataBrowse) dataBrowse.addEventListener("click", async () => {
    try {
      const picked = await api("POST", "/api/pick-folder", {});
      if (picked && picked.path) view.querySelector("#s-data").value = picked.path;
    } catch (err) { alert(err.message); }
  });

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

  view.querySelector("#s-save-window").addEventListener("click", async () => {
    try {
      await api("POST", "/api/settings", {
        ...S.settings,
        closeAction: view.querySelector("#s-close").value,
        minimizeToTray: view.querySelector("#s-minimize").value === "true",
      });
      await load();
    } catch (err) { alert(err.message); }
  });

  view.querySelector("#s-save-meta").addEventListener("click", async () => {
    try {
      const next = {
        ...S.settings,
        tgdbApiKey: view.querySelector("#s-tgdb-key").value.trim(),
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
