function openGameDialog(existing) {
  const g = existing || {};
  const statuses = ["", "playing", "completed", "paused", "abandoned", "wishlist"];
  const dateVal = iso => iso ? new Date(iso).toISOString().slice(0, 10) : "";
  const installed = existing ? !!g.installed : true;
  const currentStatus = existing ? (g.status || "") : "playing";
  const storedPattern = g.titlePattern || "";
  const generatedPattern = storedPattern.startsWith("(?i)");
  const patternText = generatedPattern ? storedPattern.slice(4) : storedPattern;
  const patternRegex = storedPattern !== "" && !generatedPattern;
  const matchByTitle = !!g.matchByTitle || (!(g.exePath || "").trim() && !!storedPattern);
  const meta = g.metadata || {};
  let pendingResult = null;
  let pendingCover = null;
  let removeCover = false;

  openDialog(existing ? "Edit game" : "Add game", `
    <div class="field"><label for="dlg-name">Name</label><input class="input" name="name" id="dlg-name" required value="${esc(g.name || "")}"></div>
    <div class="field"><label for="dlg-exe">Executable</label>
      <div class="input-row">
        <input class="input" name="exePath" id="dlg-exe" placeholder="C:\\Games\\Game\\game.exe" value="${esc(g.exePath || "")}">
        <button type="button" class="btn btn-ghost" id="dlg-browse">${icon("folder")}Browse</button>
      </div>
    </div>
    <div class="field"><label for="dlg-pattern">Window title contains</label>
      <input class="input" name="titlePattern" id="dlg-pattern" value="${esc(patternText)}">
      <label class="check-row"><input type="checkbox" id="dlg-pattern-regex" ${patternRegex ? "checked" : ""}>Advanced: treat as regex</label>
      <label class="check-row"><input type="checkbox" id="dlg-match-title" ${matchByTitle ? "checked" : ""}>Match by window title (ignore executable) — for launcher games</label>
    </div>
    <div class="field"><label for="dlg-args">Launch arguments (optional)</label><input class="input" name="exeArgs" id="dlg-args" value="${esc(g.exeArgs || "")}"></div>
    <div class="grid-2">
      <div class="field"><label for="dlg-status">Status</label><select class="select" name="status" id="dlg-status">
        ${statuses.map(s => `<option value="${s}" ${currentStatus === s ? "selected" : ""}>${s ? statusLabel(s) : "None"}</option>`).join("")}
      </select></div>
      <div class="field"><label for="dlg-rating">Rating</label><select class="select" name="rating" id="dlg-rating">
        ${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}" ${(g.rating || 0) === n ? "selected" : ""}>${n === 0 ? "Unrated" : n + " star" + (n > 1 ? "s" : "")}</option>`).join("")}
      </select></div>
      <div class="field"><label for="dlg-started">Started</label><input class="input" type="date" name="startedAt" id="dlg-started" value="${dateVal(g.startedAt)}"></div>
      <div class="field"><label for="dlg-ended">Ended</label><input class="input" type="date" name="endedAt" id="dlg-ended" value="${dateVal(g.endedAt)}"></div>
    </div>
    <div class="field"><label for="dlg-installed">Installed</label><select class="select" name="installed" id="dlg-installed">
      <option value="true" ${installed ? "selected" : ""}>Yes</option>
      <option value="false" ${installed ? "" : "selected"}>No</option>
    </select></div>
    ${existing ? `
    <div class="field"><label>Cover</label>
      <div class="cover-edit">
        <div class="cover-edit-frame" id="cover-frame">
          ${meta.coverFile ? `<img src="/covers/${esc(meta.coverFile)}" alt="" id="cover-img">` : `<span id="cover-initials">${esc(gameInitials(g.name || ""))}</span>`}
        </div>
        <div class="cover-edit-actions">
          <input type="file" id="cover-input" accept="image/jpeg,image/png,image/webp" hidden>
          <button type="button" class="btn btn-ghost" id="cover-pick">${icon("upload")}Choose image…</button>
          <button type="button" class="btn btn-ghost" id="cover-remove">${icon("trash")}Remove cover</button>
          <div class="sub" id="cover-status"></div>
        </div>
      </div>
    </div>
    <div class="field"><label for="dlg-description">Description</label>
      <textarea class="textarea" name="description" id="dlg-description" rows="4" placeholder="What is this game about?">${esc(meta.description || "")}</textarea>
    </div>
    <div class="grid-2">
      <div class="field"><label for="dlg-developer">Developer</label><input class="input" name="developer" id="dlg-developer" value="${esc(meta.developer || "")}"></div>
      <div class="field"><label for="dlg-publisher">Publisher</label><input class="input" name="publisher" id="dlg-publisher" value="${esc(meta.publisher || "")}"></div>
      <div class="field"><label for="dlg-released">Released</label><input class="input" name="released" id="dlg-released" placeholder="YYYY-MM-DD" value="${esc(meta.released || "")}"></div>
      <div class="field"><label for="dlg-genres">Genres</label><input class="input" name="genres" id="dlg-genres" placeholder="Action, RPG" value="${esc((meta.genres || []).join(", "))}"></div>
      <div class="field field-wide"><label for="dlg-platforms">Platforms</label><input class="input" name="platforms" id="dlg-platforms" placeholder="PC, Switch" value="${esc((meta.platforms || []).join(", "))}"></div>
    </div>` : ""}
    <div class="field"><label for="meta-q">Metadata</label>
      <div class="input-row">
        <input class="input" id="meta-q" placeholder="Search Steam" value="${esc(g.name || "")}">
        <button type="button" class="btn btn-ghost" id="meta-search-btn">${icon("search")}Search</button>
      </div>
      <div id="meta-results"></div>
      <div class="sub" id="meta-selected"></div>
      <div class="sub" style="margin-top:6px">Game data from <a data-ext="https://store.steampowered.com" role="link" tabindex="0">Steam</a> and <a data-ext="https://thegamesdb.net" role="link" tabindex="0">TheGamesDB</a></div>
    </div>
    <div class="dialog-actions">
      ${existing ? `<button type="button" class="btn btn-danger" id="dlg-delete">${icon("trash")}Delete game</button>` : ""}
      <button type="button" class="btn btn-ghost" id="dlg-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn">${icon(existing ? "check" : "plus")}${existing ? "Save" : "Add game"}</button>
    </div>`, async fd => {
    const startedRaw = String(fd.get("startedAt") || "");
    const endedRaw = String(fd.get("endedAt") || "");
    const fields = {
      name: String(fd.get("name") || "").trim(),
      exePath: String(fd.get("exePath") || "").trim(),
      exeArgs: String(fd.get("exeArgs") || "").trim(),
      status: String(fd.get("status") || ""),
      rating: Number(fd.get("rating") || 0),
      installed: String(fd.get("installed")) === "true",
      startedAt: startedRaw ? new Date(startedRaw + "T12:00:00").toISOString() : null,
      endedAt: endedRaw ? new Date(endedRaw + "T12:00:00").toISOString() : null,
    };
    const rawPattern = String(fd.get("titlePattern") || "").trim();
    const advancedPattern = document.getElementById("dlg-pattern-regex").checked;
    const titleOnly = document.getElementById("dlg-match-title").checked;
    if (titleOnly && !rawPattern) throw new Error("Enter a window title to match by title.");
    fields.titlePattern = rawPattern ? (advancedPattern ? rawPattern : "(?i)" + escapeRegex(rawPattern)) : "";
    fields.matchByTitle = titleOnly;
    if (existing) fields.metadata = metadataPayload(fd, meta);
    let saved;
    if (existing) {
      saved = await api("POST", "/api/games", { ...g, ...fields });
      if (removeCover && meta.coverFile) {
        saved = await api("DELETE", "/api/games/" + saved.id + "/cover");
      } else if (pendingCover) {
        saved = await uploadCover(saved.id, pendingCover);
      }
    } else {
      saved = await api("POST", "/api/games", fields);
    }
    if (pendingResult && saved) {
      await api("POST", "/api/steam/apply", { gameId: saved.id, result: pendingResult });
    }
    await load();
  }, { icon: existing ? "edit" : "plus" });

  const form = document.querySelector("#dlg-form");
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
  const del = form.querySelector("#dlg-delete");
  if (del) del.addEventListener("click", () => {
    const name = g.name || "this game";
    confirmDialog("Delete game", `Remove "${name}" from your library? Its sessions and journal entries are deleted too.`, "Delete", async () => {
      await api("DELETE", "/api/games/" + g.id);
      await load();
      navTo("#/library");
    }, [name, fmtDur(g.totalSeconds || 0)]);
  });

  wireCoverControls(form, g, meta, {
    preview: pending => { pendingCover = pending; removeCover = false; },
    remove: () => { pendingCover = null; removeCover = true; }
  });

  const exeInput = form.querySelector("#dlg-exe");
  const installedSelect = form.querySelector("#dlg-installed");
  const syncInstalled = () => {
    if (installedSelect && exeInput && exeInput.value.trim()) installedSelect.value = "true";
  };
  if (exeInput) exeInput.addEventListener("input", syncInstalled);

  const browse = form.querySelector("#dlg-browse");
  if (browse) browse.addEventListener("click", async () => {
    try {
      const picked = await api("POST", "/api/pick-exe", {});
      if (picked && picked.path) {
        exeInput.value = picked.path;
        syncInstalled();
        const nameInput = form.querySelector("input[name=name]");
        if (isEmulatorPath(picked.path)) {
          const patternInput = form.querySelector("#dlg-pattern");
          const regexBox = form.querySelector("#dlg-pattern-regex");
          const gameName = (g.name || (pendingResult && pendingResult.name) || nameInput.value || "").trim();
          if (patternInput && !patternInput.value.trim() && gameName) patternInput.value = gameName;
          if (regexBox) regexBox.checked = false;
        } else if (!nameInput.value.trim()) {
          const base = picked.path.split(/[\\/]/).pop().replace(/\.exe$/i, "");
          nameInput.value = base;
        }
      }
    } catch (e) { alert(e.message); }
  });

  const searchBtn = form.querySelector("#meta-search-btn");
  const qInput = form.querySelector("#meta-q");
  const resultBox = form.querySelector("#meta-results");
  const selectedBox = form.querySelector("#meta-selected");

  async function runSearch() {
    const q = qInput.value.trim();
    if (!q) return;
    resultBox.innerHTML = emptyHtml("search", "Searching…");
    try {
      const res = await api("GET", "/api/steam/search?q=" + encodeURIComponent(q));
      const list = res.results || [];
      if (!list.length) { resultBox.innerHTML = emptyHtml("search", "No results"); return; }
      resultBox.innerHTML = list.map((r, i) => `
        <div class="row meta-row" data-meta="${i}" tabindex="0" role="button">
          <div class="row-main">
            <span class="row-name">${esc(r.name)}</span>
            <span class="row-sub">${esc([r.released ? r.released.slice(0, 4) : "", r.developer || "", (r.platforms || []).slice(0, 2).join(", "), r.source === "tgdb" ? "TheGamesDB" : "Steam"].filter(Boolean).join(" · "))}</span>
          </div>
          <span class="btn btn-ghost btn-sm">${icon("check", "icon-sm")}Use</span>
        </div>`).join("");
      resultBox.querySelectorAll("[data-meta]").forEach(row => row.addEventListener("click", () => {
        pendingResult = list[Number(row.dataset.meta)];
        const nameInput = form.querySelector("input[name=name]");
        if (nameInput && !nameInput.value.trim()) nameInput.value = pendingResult.name;
        selectedBox.textContent = "Selected: " + pendingResult.name + (pendingResult.released ? " (" + pendingResult.released.slice(0, 4) + ")" : "");
        fillMetadataFields(form, pendingResult);
        if (pendingResult.coverUrl && form.querySelector("#cover-frame")) {
          const frame = form.querySelector("#cover-frame");
          frame.innerHTML = `<img src="${esc("/api/image?url=" + encodeURIComponent(pendingResult.coverUrl))}" alt="" id="cover-img">`;
          const img = frame.querySelector("#cover-img");
          if (img) img.addEventListener("error", () => setCoverFrame(frame, pendingResult.name, ""));
        }
        resultBox.querySelectorAll("[data-meta]").forEach(x => x.classList.remove("selected"));
        row.classList.add("selected");
      }));
    } catch (err) {
      resultBox.innerHTML = `<div class="sub">${esc(err.message)}</div>`;
    }
  }

  searchBtn.addEventListener("click", runSearch);
  qInput.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); runSearch(); }
  });
}
