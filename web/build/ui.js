function pageHead(iconName, title, subHtml, actionsHtml) {
  return `<div class="title-row">
    <div class="page-heading">
      <span class="page-icon">${icon(iconName)}</span>
      <div><h1>${esc(title)}</h1>${subHtml ? `<div class="sub">${subHtml}</div>` : ""}</div>
    </div>
    ${actionsHtml ? `<div class="title-actions">${actionsHtml}</div>` : ""}
  </div>`;
}

function panelTitle(iconName, text) {
  return `<span class="panel-title">${icon(iconName)}<span>${esc(text)}</span></span>`;
}

function emptyHtml(iconName, text) {
  return `<div class="empty">${icon(iconName)}<span>${esc(text)}</span></div>`;
}

function coverHtml(g) {
  if (g.metadata && g.metadata.coverFile) return `<img src="/covers/${esc(g.metadata.coverFile)}" alt="">`;
  return esc(gameInitials(g.name));
}

function gameThumb(gameId, cls) {
  const g = gameById(gameId);
  const name = g ? g.name : "Unknown";
  const file = g && g.metadata && g.metadata.coverFile;
  const inner = file
    ? `<img src="/covers/${esc(file)}" alt="" loading="lazy">`
    : esc(gameInitials(name));
  return `<span class="game-thumb${cls ? " " + cls : ""}" aria-hidden="true">${inner}</span>`;
}

function statusLabel(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function statusTag(s) {
  if (!s) return "";
  return `<span class="tag st-${esc(s)}"><span class="tag-dot"></span>${esc(statusLabel(s))}</span>`;
}

function kpi(label, value, unit, iconName) {
  return `<div class="kpi">
    <span class="kpi-icon">${icon(iconName || "activity")}</span>
    <div class="kpi-body">
      <div class="kpi-label">${esc(label)}</div>
      <div class="kpi-value">${esc(value)}${unit ? `<span class="unit">${esc(unit)}</span>` : ""}</div>
    </div>
  </div>`;
}

function starHtml(rating) {
  let out = "";
  for (let i = 1; i <= 5; i++) {
    out += `<button type="button" class="star ${i <= rating ? "on" : ""} ${i === rating ? "peak" : ""}" style="--i:${i}" data-star="${i}" aria-label="${i} star${i > 1 ? "s" : ""}">${icon("star")}</button>`;
  }
  return out;
}

function applyStars(row, rating) {
  if (!row) return;
  row.querySelectorAll(".star").forEach(x => {
    const i = Number(x.dataset.star);
    x.classList.toggle("on", i <= rating);
    x.classList.toggle("peak", i === rating);
  });
}

function pairedJournal(seg) {
  if (!seg) return null;
  const at = new Date(seg.start).getTime();
  return S.journals.find(j => j.gameId === seg.gameId && Math.abs(new Date(j.datePlayed).getTime() - at) <= 60000) || null;
}

function bindActivate(root, selector, handler) {
  root.querySelectorAll(selector).forEach(node => {
    node.addEventListener("click", () => handler(node));
    node.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler(node);
      }
    });
  });
}

function isEmulatorPath(p) {
  const base = String(p || "").split(/[\\/]/).pop();
  return /(ppsspp|retroarch|dolphin|pcsx2|duckstation|rpcs3|cemu|yuzu|ryujinx|melonds|mgba|snes9x|desmume|citra|vita3k|xemu|xenia|project64|epsxe|nestopia)/i.test(base);
}

function escapeRegex(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function confirmDialog(title, message, confirmLabel, onConfirm, facts) {
  openDialog(title, `
    <p class="dialog-text">${esc(message)}</p>
    ${facts && facts.length ? `<div class="dialog-facts">${facts.map(f => `<span class="dialog-fact">${esc(f)}</span>`).join("")}</div>` : ""}
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" id="confirm-cancel">${icon("close")}Cancel</button>
      <button type="submit" class="btn btn-danger-solid" id="confirm-ok">${icon("trash")}${esc(confirmLabel)}</button>
    </div>`, async () => { await onConfirm(); }, { icon: "trash", tone: "danger" });
  const cancel = document.getElementById("confirm-cancel");
  if (cancel) {
    cancel.addEventListener("click", closeDialog);
    cancel.focus();
  }
}
