(() => {
  function table(container, cols, rows) {
    const details = document.createElement("details");
    details.className = "chart-data";
    const summary = document.createElement("summary");
    summary.textContent = "Table";
    details.appendChild(summary);
    const wrap = document.createElement("div");
    wrap.className = "chart-table-wrap";
    const t = document.createElement("table");
    t.className = "chart-table";
    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    cols.forEach(c => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = c;
      htr.appendChild(th);
    });
    thead.appendChild(htr);
    t.appendChild(thead);
    const tbody = document.createElement("tbody");
    rows.forEach(r => {
      const tr = document.createElement("tr");
      r.forEach(v => {
        const td = document.createElement("td");
        td.textContent = String(v);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    t.appendChild(tbody);
    wrap.appendChild(t);
    details.appendChild(wrap);
    container.appendChild(details);
    return details;
  }

  CH.table = table;
})();
