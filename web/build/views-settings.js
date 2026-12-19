function renderSettings(view) {
  const s = S.settings || {};
  const accents = [["orange", "Orange"], ["blue", "Blue"], ["mint", "Mint"], ["lavender", "Lavender"], ["peach", "Peach"], ["rose", "Rose"], ["sand", "Sand"], ["sage", "Sage"]];
  const activeAccent = s.accent || "orange";
  view.innerHTML = `
    ${pageHead("settings", "Settings", "Local configuration")}
    <div class="panel">
      <div class="panel-head">${panelTitle("sun", "Appearance")}<span class="sub">Accent color</span></div>
      <div class="accent-row" id="accent-row">
        ${accents.map(([value, label]) => `<button type="button" class="accent-swatch ${activeAccent === value ? "on" : ""}" data-accent="${value}" style="--swatch: var(--accent-${value})" aria-label="${label}" title="${label}" aria-pressed="${activeAccent === value}"></button>`).join("")}
      </div>
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("activity", "Tracking")}</div>
      <div class="grid-2">
        <div class="field"><label for="s-grace">Alt-tab grace (seconds)</label><input class="input" id="s-grace" type="number" min="0" value="${s.graceSeconds || 60}"></div>
        <div class="field"><label for="s-idle">Idle threshold (seconds)</label><input class="input" id="s-idle" type="number" min="10" value="${s.idleSeconds || 180}"></div>
        <div class="field"><label for="s-poll">Poll interval (ms)</label><input class="input" id="s-poll" type="number" min="500" value="${s.pollMilliseconds || 3000}"></div>
        <div class="field"><label for="s-autostart">Start with Windows</label><select class="select" id="s-autostart">
          <option value="true" ${s.autostart ? "selected" : ""}>On</option>
          <option value="false" ${s.autostart ? "" : "selected"}>Off</option>
        </select></div>
        <div class="field field-wide"><label for="s-data">Data folder</label><input class="input" id="s-data" value="${esc(s.dataDir || "")}" placeholder="Documents\\playtime"></div>
      </div>
      <div class="panel-actions">
        <button class="btn" id="s-save-tracking">${icon("check")}Save</button>
      </div>
    </div>
    <div class="panel" id="settings-metadata">
      <div class="panel-head">${panelTitle("key", "Metadata")}<span class="tag ${s.tgdbConfigured ? "st-completed" : ""}">${icon(s.tgdbConfigured ? "check" : "info", "icon-sm")}${s.tgdbConfigured ? "TheGamesDB connected" : "Steam only"}</span></div>
      <div class="grid-2">
        <div class="field field-wide"><label for="s-tgdb-key">TheGamesDB API key (optional)</label><input class="input" id="s-tgdb-key" name="tgdb-api-key" type="password" autocomplete="new-password" placeholder="${s.tgdbConfigured ? "Configured" : ""}"></div>
      </div>
      <div class="panel-actions">
        <button class="btn" id="s-save-meta">${icon("check")}Save key</button>
        <span class="sub">${icon("shield", "icon-sm")}Stored locally, never synced.</span>
      </div>
    </div>
    <div class="panel">
      <div class="panel-head">${panelTitle("database", "Data")}</div>
      <div class="panel-actions">
        <button class="btn btn-ghost" id="s-export">${icon("download")}Export JSON</button>
        <button class="btn btn-ghost" id="s-import-btn">${icon("upload")}Import JSON</button>
        <input type="file" id="s-import-file" accept="application/json,.json" hidden>
      </div>
      <div class="sub" style="margin-top:10px">Games, sessions, and journal entries in one JSON file.</div>
    </div>`;

  view.querySelectorAll(".accent-swatch").forEach(btn => btn.addEventListener("click", async () => {
    try {
      const saved = await api("POST", "/api/settings", { ...S.settings, accent: btn.dataset.accent });
      S.settings = saved;
      withViewTransition(() => applyAccent(saved.accent));
      view.querySelectorAll(".accent-swatch").forEach(x => {
        const on = x.dataset.accent === (saved.accent || "blue");
        x.classList.toggle("on", on);
        x.setAttribute("aria-pressed", on ? "true" : "false");
      });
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
