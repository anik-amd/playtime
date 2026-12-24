# DEVELOPMENT.md

Architecture, phases, and progress for `playtime`.

## Architecture

One Go binary runs the tracker, an HTTP dashboard on `127.0.0.1`, and a Win32 tray icon. The tracker polls the foreground window every 2–5 s, matches exe path + window title against games you added, and counts only while foreground (pause after 3 min idle, 60 s alt-tab grace).

Platform-dependent code lives behind interfaces in `internal/platform`: foreground/idle detection, tray, autostart, file dialog, ShellExecute. Windows implementations exist now; Linux implementations can be added later without touching shared code.

Events are appended to `events\<deviceId>\<YYYY-MM-DD>.jsonl` under the OneDrive-synced Documents folder. Startup replays the log into memory — no database, no index. Local settings live in `%LOCALAPPDATA%\playtime\config.json` and are never synced.

## Phases

| # | Phase | Done means |
|---|---|---|
| 1 | Foundation — repo, AGENTS.md, DEVELOPMENT.md, README.md, Go module, CI, icon | `go test ./...` and CI green |
| 2 | Event log + sync root — device ids, event kinds, merge, materialization, per-device settings | tests cover merge rules and idempotent replay |
| 3 | Library model — game CRUD, status/rating/dates/installed, rules, metadata refs | CRUD tests pass |
| 4 | Session engine — state machine, grace/idle, title+exe matching, auto-status | tracker tests pass against fakes |
| 5 | Windows integration — foreground/idle, tray, autostart, single instance, file dialog, ShellExecute, now-playing | exe runs, tray shows today's time |
| 6 | API + flows - add/edit game, filters, journal CRUD, manual sessions/backfills, export/import, Steam metadata | API endpoints tested, dashboard serves pages |
| 7 | Dashboard shell — Carbon build, three themes, nav, Overview, Library, Settings | lint clean at 1440/768/390 |
| 8 | Game detail — stats charts, sessions, journal, rating/status editors | charts draw from real data |
| 9 | Insights + advanced filters — heatmap, hour×weekday matrix, share bar, histogram, insight lines | insight lines generated from numbers only |
| 10 | Global journal view + markdown rendering | hand-written parser renders dialect |
| 11 | Motion + polish — chart draw-in, view transitions, reduced-motion fallbacks | no motion under reduced-motion |
| 12 | Ship — installer scripts, README, release workflow, accessibility audit, final CI pass | zip artifact on GitHub Release |

## Progress

- [x] Phase 1: Foundation
- [x] Phase 2: Event log + sync root
- [x] Phase 3: Library model
- [x] Phase 4: Session engine
- [x] Phase 5: Windows integration
- [x] Phase 6: API + flows
- [x] Phase 7: Dashboard shell
- [x] Phase 8: Game detail
- [x] Phase 9: Insights + advanced filters
- [x] Phase 10: Global journal view
- [x] Phase 11: Motion + polish
- [x] Phase 12: Ship

## Workflow

- Iterate on `dev` against the isolated dev instance (`dist\playtime-dev.exe -data %TEMP%\opencode\pt-demo -config %TEMP%\opencode\pt-dev-config.json -port 8098 -no-open`). Never use production data or config for development.
- After each change: build `dist\playtime-dev.exe`, commit and push to `dev`, deploy it to `%LOCALAPPDATA%\Programs\playtime\playtime.exe`, gracefully quit and restart the installed app, and confirm `http://127.0.0.1:8099/api/state` responds. The dev build shows the `dev` tag in the sidebar and a badge on the tray icon.
- Tag user-visible commits with a `Changelog: <user-facing line>` trailer (one plain-language sentence; no internal file or implementation jargon). Internal commits such as docs, tests, refactors, and CI omit the trailer.
- When releasing: bump `app.Version`, add the `CHANGELOG.md` section from `git log v<last>..dev` trailers (reviewing commits without trailers), merge `dev` into `master`, tag `v<version>`, push the tag, and redeploy production from `gh release download <tag> -p playtime-windows-amd64.zip` — never from `dist\playtime-dev.exe`.

## Decisions

- SQLite dropped — startup replays the JSONL event log into memory.
- Auto-discovery dropped - games are added manually via file picker + Steam search.
- Statuses: `playing` (auto on first session, only if status empty) / `completed` / `abandoned` / `paused` / `wishlist`. Library tabs group Playing (`playing` or empty), Played (`completed` / `paused` / `abandoned`), and Wishlist (`wishlist`).
- Rating: whole stars 1-5, or none.
- Journal: title + body + date played, markdown dialect, hand-written parser.
- Themes: `System` / `Light` (Carbon `g10`) / `Dark` (`g100`), one cycling icon button in the sidebar footer (System → Light → Dark); sidebar collapse state is local-only (`localStorage`).
- Top-bar search queries the Steam Store API by default and TheGamesDB too when a key is saved; it opens a detail preview, and `POST /api/steam/add` creates a library game from a search result with a chosen status and downloads its cover when available.
- Metadata sources: keyless Steam Store API for modern games, optional free TheGamesDB key for retro and emulated titles. No IGDB.
- Charts use the measured container width for their viewBox so labels stay proportional.
- One data hue (Carbon cyan `#33b1ff`) on data marks only.
- TheGamesDB key: local-only, optional, CI secret scan enforces.
- Quit from the tray or the footer power button flushes the in-progress session, closes the tray, stops the HTTP server, and exits.
- Linux: supported later via platform interfaces; not built now.
- Work happens on the `dev` branch against a separate dev data folder and port (8098); releases are batched and cut from `master` with a version tag, never per change.
- Window matching stores a case-insensitive escaped regex: the UI takes plain text by default and exposes raw regex behind an advanced toggle.
