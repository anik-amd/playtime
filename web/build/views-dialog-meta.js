function coverFrameHtml(name, file) {
  if (file) return `<img src="/covers/${esc(file)}" alt="" id="cover-img">`;
  return `<span id="cover-initials">${esc(gameInitials(name || ""))}</span>`;
}

function setCoverFrame(frame, name, file) {
  if (!frame) return;
  frame.innerHTML = coverFrameHtml(name, file);
  frame.classList.remove("cover-broken");
}

function wireCoverControls(form, g, meta, hooks) {
  const pick = form.querySelector("#cover-pick");
  const remove = form.querySelector("#cover-remove");
  const input = form.querySelector("#cover-input");
  const frame = form.querySelector("#cover-frame");
  const status = form.querySelector("#cover-status");
  if (!pick || !input || !frame) return;
  const name = form.querySelector("input[name=name]");
  pick.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      if (status) status.textContent = "Image must be under 6 MB.";
      input.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    frame.innerHTML = `<img src="${url}" alt="" id="cover-img">`;
    if (status) status.textContent = "New cover will be saved.";
    hooks.preview(file);
  });
  remove.addEventListener("click", () => {
    input.value = "";
    hooks.remove();
    setCoverFrame(frame, name ? name.value : g.name, "");
    if (status) status.textContent = "Cover will be removed. Pick an image to replace it.";
  });
  if (name) name.addEventListener("input", () => {
    if (frame.querySelector("#cover-img")) return;
    const span = frame.querySelector("#cover-initials");
    if (span) span.textContent = gameInitials(name.value);
  });
}

function metadataPayload(fd, meta) {
  const list = key => String(fd.get(key) || "").split(",").map(s => s.trim()).filter(Boolean);
  return {
    source: meta.source || "",
    sourceId: Number(meta.sourceId || 0),
    description: String(fd.get("description") || "").trim(),
    developer: String(fd.get("developer") || "").trim(),
    publisher: String(fd.get("publisher") || "").trim(),
    released: String(fd.get("released") || "").trim(),
    genres: list("genres"),
    platforms: list("platforms"),
    coverFile: meta.coverFile || ""
  };
}

async function uploadCover(id, file) {
  const body = new FormData();
  body.append("cover", file);
  const res = await fetch("/api/games/" + encodeURIComponent(id) + "/cover", { method: "POST", body });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
  return data;
}

function fillMetadataFields(form, r) {
  const put = (sel, value) => { const el = form.querySelector(sel); if (el) el.value = value; };
  put("#dlg-description", r.description || "");
  put("#dlg-developer", r.developer || "");
  put("#dlg-publisher", r.publisher || "");
  put("#dlg-released", r.released || "");
  put("#dlg-genres", (r.genres || []).join(", "));
  put("#dlg-platforms", (r.platforms || []).join(", "));
}
