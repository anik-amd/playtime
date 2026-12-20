function journalPickerRow(g, selected) {
  return `<button type="button" class="picker-row${selected ? " selected" : ""}" role="option" aria-selected="${selected}" data-game-id="${esc(g.id)}">
    ${gameThumb(g.id, "game-thumb-sm")}
    <span class="picker-name">${esc(g.name)}</span>
    ${g.status ? statusTag(g.status) : ""}
    <span class="picker-check">${icon("check", "icon-sm")}</span>
  </button>`;
}

function bindGameCombo(prefix, selection) {
  const el = name => document.getElementById("dlg-" + prefix + "-" + name);
  const trigger = el("trigger");
  const value = el("value");
  const panel = el("panel");
  const filter = el("filter");
  const installed = el("installed");
  const list = el("list");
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
    const combo = el("combo");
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

function entryComboHtml(prefix, lockedGameId) {
  const locked = lockedGameId ? gameById(lockedGameId) : null;
  return `<div class="field">
    <label id="dlg-${prefix}-label">Game</label>
    <div class="combo" id="dlg-${prefix}-combo">
      <button type="button" class="combo-trigger" id="dlg-${prefix}-trigger" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="dlg-${prefix}-label" ${lockedGameId ? "disabled" : ""}>
        <span class="combo-value" id="dlg-${prefix}-value">${locked ? `${gameThumb(locked.id, "game-thumb-sm")}<span class="picker-name">${esc(locked.name)}</span>` : ""}</span>
        ${lockedGameId ? "" : icon("chevronDown", "icon-sm")}
      </button>
      ${lockedGameId ? "" : `<div class="combo-panel" id="dlg-${prefix}-panel" hidden>
        <div class="picker-controls">
          <input class="input" id="dlg-${prefix}-filter" placeholder="Search games…" autocomplete="off">
          <select class="select" id="dlg-${prefix}-installed" aria-label="Install state">
            <option value="all">All</option>
            <option value="installed">Installed</option>
            <option value="not">Not installed</option>
          </select>
        </div>
        <div class="picker-list" id="dlg-${prefix}-list" role="listbox" aria-label="Games"></div>
      </div>`}
    </div>
  </div>`;
}

function openEntryDialog(gameId, edit) {
  const seg = edit && edit.session ? edit.session : null;
  const j = edit && edit.journal ? edit.journal : null;
  const base = seg || j;
  const now = new Date();
  const at = base ? new Date(seg ? seg.start : j.datePlayed) : now;
  const editing = !!(seg || j);
  const selection = { id: gameId || "" };
  const hoursVal = seg ? Math.floor(seg.seconds / 3600) : 0;
  const minsVal = seg ? Math.round((seg.seconds % 3600) / 60) : 0;
  const paired = seg ? pairedJournal(seg) : null;
  const noteVal = j ? j.body || "" : (paired ? paired.body || "" : "");
  openDialog(editing ? "Edit entry" : "New entry", `
    ${entryComboHtml("entry", editing ? gameId : "")}
    <div class="entry-section">
      <div class="entry-section-title">${icon("timer", "icon-sm")}Session</div>
      <div class="grid-2">
        <div class="field"><label>Date</label><input class="input" name="date" type="date" required value="${localDateKey(at)}"></div>
        <div class="field"><label>Start time</label><input class="input" name="time" type="time" value="${at.toTimeString().slice(0, 5)}"></div>
      </div>
      <div class="field">
        <label>Duration</label>
        <div class="duration-row">
          <div class="duration-box"><span class="duration-label">hours</span><input class="input" name="hours" type="number" min="0" max="24" value="${editing ? hoursVal : 1}"></div>
          <div class="duration-box"><span class="duration-label">minutes</span><input class="input" name="minutes" type="number" min="0" max="59" value="${editing ? minsVal : 0}"></div>
        </div>
      </div>
      <div class="field"><label>Source</label><select class="select" name="source">
        <option value="manual" ${seg && seg.source === "manual" ? "selected" : ""}>Manual session</option>
        <option value="backfill" ${seg && seg.source === "backfill" ? "selected" : ""}>Backfill</option>
      </select></div>
    </div>
    <div class="entry-section">
      <div class="entry-section-title">${icon("journal", "icon-sm")}Journal note<span class="entry-hint">Optional</span></div>
      <div class="field"><textarea class="textarea" name="note" rows="5" placeholder="What happened this session?">${esc(noteVal)}</textarea></div>
    </div>
    <div class="dialog-actions">
      ${editing ? `<button type="button" class="btn btn-danger" id="dlg-entry-delete">${icon("trash")}Delete</button>` : ""}
      <button type="button" class="btn btn-ghost" id="dlg-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn">${icon(editing ? "check" : "plus")}Save entry</button>
    </div>`, async fd => {
    const target = selection.id;
    if (!target) throw new Error("Choose a game first");
    const date = String(fd.get("date"));
    const time = String(fd.get("time") || "00:00");
    const start = new Date(date + "T" + time + ":00");
    const seconds = Math.round((Number(fd.get("hours") || 0) * 60 + Number(fd.get("minutes") || 0)) * 60);
    const note = String(fd.get("note") || "").trim();
    const source = String(fd.get("source") || "manual");
    const addSession = () => api("POST", `/api/games/${target}/sessions`, { start: start.toISOString(), seconds, source });
    const addNote = () => api("POST", `/api/games/${target}/journal`, { datePlayed: start.toISOString(), body: note });
    if (seg) {
      if (seconds > 0) await addSession();
      await api("DELETE", "/api/sessions/" + seg.id);
      if (note) {
        if (paired) await api("POST", `/api/games/${target}/journal`, { id: paired.id, datePlayed: start.toISOString(), body: note, createdAt: paired.createdAt });
        else await addNote();
      } else if (paired) {
        await api("DELETE", "/api/journal/" + paired.id);
      }
    } else if (j) {
      await api("POST", `/api/games/${target}/journal`, { id: j.id, datePlayed: start.toISOString(), body: note, createdAt: j.createdAt });
      if (seconds > 0) await addSession();
    } else {
      if (seconds <= 0 && !note) throw new Error("Add a duration or a note");
      if (seconds > 0) await addSession();
      if (note) await addNote();
    }
    await load();
  }, { icon: editing ? "edit" : "plus" });
  const cancel = document.getElementById("dlg-cancel");
  if (cancel) cancel.addEventListener("click", closeDialog);
  const del = document.getElementById("dlg-entry-delete");
  if (del) del.addEventListener("click", () => {
    confirmDialog("Delete entry", "This entry will be removed. This can't be undone.", "Delete", async () => {
      if (seg) {
        await api("DELETE", "/api/sessions/" + seg.id);
        if (paired) await api("DELETE", "/api/journal/" + paired.id);
      } else {
        await api("DELETE", "/api/journal/" + j.id);
      }
      await load();
    }, [fmtDateTime(at), seg ? fmtDur(seg.seconds) : ""].filter(Boolean));
  });
  if (!editing) bindGameCombo("entry", selection);
}
