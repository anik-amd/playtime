function dayHeading(key) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const long = new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  if (key === localDateKey(today)) return "Today · " + long;
  if (key === localDateKey(yesterday)) return "Yesterday · " + long;
  return long;
}

function openSessionDialog(gameId) {
  openDialog("Add session", `
    <div class="field"><label>Date</label><input class="input" name="date" type="date" required value="${localDateKey(new Date())}"></div>
    <div class="field"><label>Start time</label><input class="input" name="time" type="time" value="20:00"></div>
    <div class="field">
      <label>Duration</label>
      <div class="duration-row">
        <div class="duration-box"><span class="duration-label">hours</span><input class="input" name="hours" type="number" min="0" max="24" value="1"></div>
        <div class="duration-box"><span class="duration-label">minutes</span><input class="input" name="minutes" type="number" min="0" max="59" value="0"></div>
      </div>
    </div>
    <div class="field"><label>Source</label><select class="select" name="source">
      <option value="manual">Manual session</option>
      <option value="backfill">Backfill</option>
    </select></div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="dlg-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn">${icon("plus")}Add session</button>
    </div>`, async fd => {
    const date = String(fd.get("date"));
    const time = String(fd.get("time") || "00:00");
    const start = new Date(date + "T" + time + ":00");
    const minutes = Number(fd.get("hours") || 0) * 60 + Number(fd.get("minutes") || 0);
    if (minutes <= 0) throw new Error("Duration must be at least 1 minute");
    await api("POST", `/api/games/${gameId}/sessions`, {
      start: start.toISOString(),
      seconds: Math.round(minutes * 60),
      source: String(fd.get("source") || "manual"),
    });
    await load();
  }, { icon: "timer" });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
}

function journalPickerRow(g, selected) {
  return `<button type="button" class="picker-row${selected ? " selected" : ""}" role="option" aria-selected="${selected}" data-game-id="${esc(g.id)}">
    ${gameThumb(g.id, "game-thumb-sm")}
    <span class="picker-name">${esc(g.name)}</span>
    ${g.status ? statusTag(g.status) : ""}
    <span class="picker-check">${icon("check", "icon-sm")}</span>
  </button>`;
}

function bindJournalCombo(selection) {
  const trigger = document.getElementById("dlg-journal-trigger");
  const value = document.getElementById("dlg-journal-value");
  const panel = document.getElementById("dlg-journal-panel");
  const filter = document.getElementById("dlg-journal-filter");
  const installed = document.getElementById("dlg-journal-installed");
  const list = document.getElementById("dlg-journal-list");
  if (!trigger || !value || !panel || !filter || !installed || !list) return;

  const renderValue = () => {
    const g = gameById(selection.id);
    value.innerHTML = g
      ? `${gameThumb(g.id, "game-thumb-sm")}<span class="picker-name">${esc(g.name)}</span>`
      : `<span class="picker-name combo-empty">Choose a game</span>`;
  };

  const setOpen = open => {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      draw();
      filter.focus();
    }
  };

  const draw = () => {
    const q = filter.value.trim().toLowerCase();
    const state = installed.value;
    const games = S.games
      .filter(g => !q || g.name.toLowerCase().includes(q))
      .filter(g => state === "all" || (state === "installed" ? g.installed : !g.installed))
      .sort((a, b) => a.name.localeCompare(b.name));
    list.innerHTML = games.length
      ? games.map(g => journalPickerRow(g, g.id === selection.id)).join("")
      : `<div class="picker-empty">No games match</div>`;
    list.querySelectorAll("[data-game-id]").forEach(row => row.addEventListener("click", () => {
      selection.id = row.dataset.gameId;
      renderValue();
      setOpen(false);
      trigger.focus();
    }));
  };

  const onDown = e => {
    if (!document.body.contains(panel)) {
      document.removeEventListener("mousedown", onDown);
      return;
    }
    const combo = document.getElementById("dlg-journal-combo");
    if (combo && !combo.contains(e.target)) setOpen(false);
  };

  trigger.addEventListener("click", () => setOpen(panel.hidden));
  filter.addEventListener("input", draw);
  installed.addEventListener("change", draw);
  filter.addEventListener("keydown", e => {
    if (e.key === "Escape" && !panel.hidden) {
      e.stopPropagation();
      setOpen(false);
      trigger.focus();
    }
  });
  document.addEventListener("mousedown", onDown);
  renderValue();
}

function openJournalDialog(gameId, existing) {
  const j = existing || {};
  const dateVal = j.datePlayed ? new Date(j.datePlayed).toISOString().slice(0, 10) : localDateKey(new Date());
  const timeVal = j.datePlayed ? new Date(j.datePlayed).toTimeString().slice(0, 5) : new Date().toTimeString().slice(0, 5);
  const pickGame = !existing;
  const selection = { id: gameId || "" };
  openDialog(existing ? "Edit journal" : "Add journal", `
    ${pickGame ? `<div class="field">
      <label id="dlg-journal-label">Game</label>
      <div class="combo" id="dlg-journal-combo">
        <button type="button" class="combo-trigger" id="dlg-journal-trigger" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="dlg-journal-label">
          <span class="combo-value" id="dlg-journal-value"></span>
          ${icon("chevronDown", "icon-sm")}
        </button>
        <div class="combo-panel" id="dlg-journal-panel" hidden>
          <div class="picker-controls">
            <input class="input" id="dlg-journal-filter" placeholder="Search games…" autocomplete="off">
            <select class="select" id="dlg-journal-installed" aria-label="Install state">
              <option value="all">All</option>
              <option value="installed">Installed</option>
              <option value="not">Not installed</option>
            </select>
          </div>
          <div class="picker-list" id="dlg-journal-list" role="listbox" aria-label="Games"></div>
        </div>
      </div>
    </div>` : ""}
    <div class="grid-2">
      <div class="field"><label>Date played</label><input class="input" name="datePlayed" type="date" required value="${dateVal}"></div>
      <div class="field"><label>Time</label><input class="input" name="time" type="time" value="${timeVal}"></div>
    </div>
    <div class="field"><label>Body</label><textarea class="textarea" name="body" rows="8">${esc(j.body || "")}</textarea></div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="dlg-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn">${icon(existing ? "check" : "plus")}${existing ? "Save" : "Add entry"}</button>
    </div>`, async fd => {
    const target = selection.id;
    if (!target) throw new Error("Choose a game first");
    const date = String(fd.get("datePlayed"));
    const time = String(fd.get("time") || "00:00");
    const body = {
      id: j.id || "",
      datePlayed: new Date(date + "T" + time + ":00").toISOString(),
      body: String(fd.get("body") || ""),
      createdAt: j.createdAt,
    };
    await api("POST", `/api/games/${target}/journal`, body);
    await load();
  }, { icon: existing ? "edit" : "journal" });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
  if (pickGame) bindJournalCombo(selection);
}

function renderJournal(view) {
  const entries = [...S.journals].sort((a, b) => new Date(b.datePlayed) - new Date(a.datePlayed));
  const addBtn = `<button class="btn" id="add-journal-btn" ${S.games.length ? "" : "disabled"}>${icon("plus")}Add journal</button>`;
  view.innerHTML = `
    ${pageHead("journal", "Journal", `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`, addBtn)}
    <div id="journal-list"></div>`;
  const add = view.querySelector("#add-journal-btn");
  if (add) add.addEventListener("click", () => openJournalDialog());
  const el = view.querySelector("#journal-list");
  if (!entries.length) { el.innerHTML = `<div class="panel">${emptyHtml("journal", "No journal entries")}</div>`; return; }
  el.innerHTML = entries.map(j => {
    const name = gameName(j.gameId);
    return `
    <article class="panel journal-card" data-goto="${esc(j.gameId)}" tabindex="0" role="link">
      <div class="journal-meta">
        <span class="journal-game">${gameThumb(j.gameId, "game-thumb-sm")}${esc(name)}</span>
        <span class="journal-date">${icon("calendar", "icon-sm")}${esc(fmtDate(j.datePlayed))} · ${esc(fmtTime(j.datePlayed))}</span>
      </div>
      <div class="md-body">${MD.render(j.body || "")}</div>
    </article>`;
  }).join("");
  bindActivate(el, "[data-goto]", n => navTo("#/game/" + n.dataset.goto));
}

function renderSessions(view) {
  const segs = [...S.segments].sort((a, b) => new Date(b.start) - new Date(a.start));
  const groups = {};
  segs.forEach(s => { const k = dayKey(s.start); (groups[k] = groups[k] || []).push(s); });
  const keys = Object.keys(groups).sort().reverse();
  const totalSecs = segs.reduce((a, s) => a + s.seconds, 0);
  const sub = `${segs.length} ${segs.length === 1 ? "session" : "sessions"} · ${fmtDur(totalSecs)} total`;
  view.innerHTML = `${pageHead("sessions", "Sessions", sub)}<div id="sessions-groups"></div>`;
  const root = view.querySelector("#sessions-groups");
  if (!keys.length) { root.innerHTML = `<div class="panel">${emptyHtml("sessions", "No sessions yet")}</div>`; return; }
  root.innerHTML = keys.map(k => {
    const dayTotal = groups[k].reduce((a, s) => a + s.seconds, 0);
    const count = `${groups[k].length} ${groups[k].length === 1 ? "session" : "sessions"}`;
    return `<div class="panel">
      <div class="panel-head">${panelTitle("calendar", dayHeading(k))}<span class="sub">${count} · ${fmtDur(dayTotal)}</span></div>
      <div class="row-list">${groups[k].map(s => {
        const name = gameName(s.gameId);
        return `
        <div class="row">
          <div class="row-lead">
            ${gameThumb(s.gameId, "game-thumb-sm")}
            <div class="row-main">
              <span class="row-name row-link" data-goto="${esc(s.gameId)}" tabindex="0" role="link">${esc(name)}</span>
              <span class="row-sub">${icon("clock", "icon-sm")}${esc(fmtDateTime(s.start))}<span class="sep">·</span>${sourceLabel(s.source)}</span>
            </div>
          </div>
          <div class="row-end">
            <span class="row-num">${fmtDur(s.seconds)}</span>
            <button class="btn btn-ghost btn-icon btn-sm" data-del="${esc(s.id)}" aria-label="Delete session" title="Delete session">${icon("trash", "icon-sm")}</button>
          </div>
        </div>`;
      }).join("")}</div>
    </div>`;
  }).join("");
  bindActivate(root, "[data-goto]", r => navTo("#/game/" + r.dataset.goto));
  root.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
    const seg = segs.find(x => x.id === b.dataset.del);
    confirmDialog("Delete session", "This session will be removed from your playtime totals.", "Delete", async () => {
      await api("DELETE", "/api/sessions/" + b.dataset.del);
      await load();
    }, seg ? [fmtDateTime(seg.start), fmtDur(seg.seconds)] : []);
  }));
}
