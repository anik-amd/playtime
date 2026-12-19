const MD = (() => {
  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function inline(s) {
    let out = esc(s);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    out = out.replace(/_([^_]+)_/g, "<em>$1</em>");
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return out;
  }

  function render(src) {
    if (!src) return "";
    const lines = src.replace(/\r\n/g, "\n").split("\n");
    let html = "";
    let inCode = false;
    let listType = null;
    let para = [];

    function flushPara() {
      if (para.length) {
        html += "<p>" + para.map(inline).join("<br>") + "</p>";
        para = [];
      }
    }
    function closeList() {
      if (listType) {
        html += "</" + listType + ">";
        listType = null;
      }
    }

    for (const raw of lines) {
      const line = raw;
      if (line.trim().startsWith("```")) {
        flushPara();
        closeList();
        if (inCode) { html += "</code></pre>"; inCode = false; }
        else { html += "<pre><code>"; inCode = true; }
        continue;
      }
      if (inCode) { html += esc(line) + "\n"; continue; }

      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      if (heading) {
        flushPara(); closeList();
        const level = heading[1].length;
        html += `<h${level}>${inline(heading[2])}</h${level}>`;
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        flushPara();
        if (listType !== "ul") { closeList(); html += "<ul>"; listType = "ul"; }
        html += "<li>" + inline(line.replace(/^\s*[-*]\s+/, "")) + "</li>";
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        flushPara();
        if (listType !== "ol") { closeList(); html += "<ol>"; listType = "ol"; }
        html += "<li>" + inline(line.replace(/^\s*\d+\.\s+/, "")) + "</li>";
        continue;
      }
      if (/^>\s?/.test(line)) {
        flushPara(); closeList();
        html += "<blockquote>" + inline(line.replace(/^>\s?/, "")) + "</blockquote>";
        continue;
      }
      if (line.trim() === "") {
        flushPara(); closeList();
        continue;
      }
      para.push(line);
    }
    flushPara();
    closeList();
    if (inCode) html += "</code></pre>";
    return html;
  }

  return { render };
})();
