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

function avatarHtml(name, cls) {
  return `<span class="avatar${cls ? " " + cls : ""}" aria-hidden="true">${esc(gameInitials(name))}</span>`;
}

function coverHtml(g) {
  if (g.metadata && g.metadata.coverFile) return `<img src="/covers/${esc(g.metadata.coverFile)}" alt="">`;
  return esc(gameInitials(g.name));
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
    out += `<button type="button" class="star ${i <= rating ? "on" : ""}" data-star="${i}" aria-label="${i} star${i > 1 ? "s" : ""}">${icon("star")}</button>`;
  }
  return out;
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
