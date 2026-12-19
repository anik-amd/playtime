const ICONS = {
  overview: '<rect x="3" y="3" width="6" height="6" rx="1.6"/><rect x="11" y="3" width="6" height="6" rx="1.6"/><rect x="3" y="11" width="6" height="6" rx="1.6"/><rect x="11" y="11" width="6" height="6" rx="1.6"/>',
  library: '<path d="M6.4 7.4h7.2a3.2 3.2 0 0 1 3.1 4l-.9 4a2.3 2.3 0 0 1-4.2.8l-1-1.4H9.4l-1 1.4a2.3 2.3 0 0 1-4.2-.8l-.9-4a3.2 3.2 0 0 1 3.1-4Z"/><path d="M6.9 9.8v2.6M5.6 11.1h2.6"/><circle cx="13.2" cy="10.4" r=".7" fill="currentColor" stroke="none"/><circle cx="14.6" cy="11.8" r=".7" fill="currentColor" stroke="none"/>',
  journal: '<path d="M5 3.5h8.6a1.9 1.9 0 0 1 1.9 1.9V17H7a2 2 0 0 1-2-2V3.5Z"/><path d="M5 15a2 2 0 0 1 2-2h8.5"/><path d="M8.4 7.2h4.2M8.4 10.2h2.8"/>',
  sessions: '<circle cx="10" cy="10.4" r="6.4"/><path d="M10 6.6v3.8l2.6 1.5M8 2.4h4"/>',
  insights: '<path d="M3.5 16.5h13"/><path d="M6.3 16.5v-4.6M10 16.5V6.8M13.7 16.5v-6.6"/>',
  settings: '<path d="M4 6h3.4M11.4 6H16M4 10h6.4M14.4 10H16M4 14h1.4M9.4 14H16"/><circle cx="9.4" cy="6" r="1.9"/><circle cx="12.4" cy="10" r="1.9"/><circle cx="7.4" cy="14" r="1.9"/>',
  plus: '<path d="M10 4.4v11.2M4.4 10h11.2"/>',
  play: '<path d="M6.6 4.5v11l9.2-5.5-9.2-5.5Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 4.5v11M13 4.5v11" stroke-width="2.4"/>',
  edit: '<path d="M12.6 4.3l3.1 3.1L7 16.1H3.9v-3.1l8.7-8.7Z"/><path d="M11 5.9l3.1 3.1"/>',
  trash: '<path d="M4.5 5.9h11M8 5.9V4.1h4v1.8M6 5.9l.7 10.1h6.6L14 5.9"/><path d="M8.5 9v4.4M11.5 9v4.4"/>',
  calendar: '<rect x="3.4" y="4.4" width="13.2" height="12.2" rx="2"/><path d="M3.4 8.2h13.2M7 2.9v2.8M13 2.9v2.8"/>',
  timer: '<circle cx="10" cy="11" r="6"/><path d="M10 11V7.8M8 2.6h4M10 2.6V5"/>',
  clock: '<circle cx="10" cy="10" r="6.6"/><path d="M10 6.3V10l2.5 1.5"/>',
  stack: '<path d="M10 3.2 3.6 6.5 10 9.8l6.4-3.3L10 3.2Z"/><path d="M3.6 10.2 10 13.5l6.4-3.3M3.6 13.6 10 16.9l6.4-3.3"/>',
  trophy: '<path d="M6.4 3.9h7.2v4.3a3.6 3.6 0 0 1-7.2 0V3.9Z"/><path d="M6.4 5.2H3.9v1.4a2.2 2.2 0 0 0 2.5 2.2M13.6 5.2h2.5v1.4a2.2 2.2 0 0 1-2.5 2.2M10 11.8v3M7 16.6h6"/>',
  flame: '<path d="M10 2.7c.4 2.5-2.6 3.8-2.6 6.9a2.6 2.6 0 0 0 5.2 0c0-1.2-.5-2.2-1.1-3 2 .8 3.2 2.6 3.2 4.8A4.7 4.7 0 0 1 5.3 11.4c0-2.8 2.7-4.4 4.7-8.7Z"/>',
  monitor: '<rect x="2.8" y="3.8" width="14.4" height="9.8" rx="1.8"/><path d="M7 16.4h6M10 13.6v2.8"/>',
  search: '<circle cx="9" cy="9" r="5.2"/><path d="M13 13l3.4 3.4"/>',
  sun: '<circle cx="10" cy="10" r="3.4"/><path d="M10 2.4v1.8M10 15.8v1.8M2.4 10h1.8M15.8 10h1.8M4.6 4.6l1.3 1.3M14.1 14.1l1.3 1.3M15.4 4.6l-1.3 1.3M5.9 14.1l-1.3 1.3"/>',
  moon: '<path d="M15.7 12.2A6.3 6.3 0 0 1 7.8 4.3a6.3 6.3 0 1 0 7.9 7.9Z"/>',
  key: '<circle cx="7" cy="12.6" r="3.1"/><path d="M9.2 10.4 16.2 3.4M13.2 6.4l2.1 2.1M11.2 8.4l1.7 1.7"/>',
  folder: '<path d="M2.8 6.2a1.6 1.6 0 0 1 1.6-1.6h3.4l1.8 2h6a1.6 1.6 0 0 1 1.6 1.6v6.6a1.6 1.6 0 0 1-1.6 1.6H4.4a1.6 1.6 0 0 1-1.6-1.6V6.2Z"/>',
  building: '<path d="M4.2 17V4.2a.8.8 0 0 1 .8-.8h6a.8.8 0 0 1 .8.8V17M11.8 8.4h3.2a.8.8 0 0 1 .8.8V17M2.8 17h14.4"/><path d="M6.8 7h2.4M6.8 10h2.4M6.8 13h2.4"/>',
  download: '<path d="M10 3.4v9M6.6 9.1l3.4 3.4 3.4-3.4M4 16.3h12"/>',
  upload: '<path d="M10 12.8V3.8M6.6 7.2 10 3.8l3.4 3.4M4 16.3h12"/>',
  arrowLeft: '<path d="M11.8 4.4 6.2 10l5.6 5.6"/>',
  external: '<path d="M11 4h5v5M16 4l-7 7M14 11.4v3.3a1.3 1.3 0 0 1-1.3 1.3H5.3A1.3 1.3 0 0 1 4 14.7V7.3A1.3 1.3 0 0 1 5.3 6h3.3"/>',
  close: '<path d="M5.2 5.2l9.6 9.6M14.8 5.2l-9.6 9.6"/>',
  chevronRight: '<path d="M7.6 4.8 12.8 10l-5.2 5.2"/>',
  star: '<path d="m10 2.8 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8l5-.7L10 2.8Z" fill="currentColor" stroke="none"/>',
  activity: '<path d="M2.8 10.6h3.3l1.9-5.2 3.4 9.3 1.8-4.1h4"/>',
  shield: '<path d="M10 2.6 4.2 5v4.4c0 3.5 2.5 6.3 5.8 7.9 3.3-1.6 5.8-4.4 5.8-7.9V5L10 2.6Z"/><path d="m7.4 9.9 1.8 1.8 3.3-3.4"/>',
  info: '<circle cx="10" cy="10" r="6.8"/><path d="M10 9v4.4M10 6.3v.2"/>',
  tag: '<path d="M3.6 9.2V4.2a.7.7 0 0 1 .7-.7h5l7.4 7.4a1 1 0 0 1 0 1.4l-4.6 4.6a1 1 0 0 1-1.4 0L3.6 9.2Z"/><circle cx="7.1" cy="7.1" r="1"/>',
  check: '<path d="M4.4 10.4 8.2 14l7.4-8"/>',
  database: '<ellipse cx="10" cy="5" rx="5.8" ry="2.3"/><path d="M4.2 5v5c0 1.3 2.6 2.3 5.8 2.3s5.8-1 5.8-2.3V5M4.2 10v5c0 1.3 2.6 2.3 5.8 2.3s5.8-1 5.8-2.3v-5"/>'
};

function icon(name, cls) {
  const body = ICONS[name] || "";
  return `<svg class="icon${cls ? " " + cls : ""}" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
