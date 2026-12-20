# AGENTS.md

Binding instructions for coding agents working in `C:\Users\anika\dev\playtime`.

## Product

A lightweight Windows playtime tracker and game library: foreground-window session tracking, ratings, statuses, per-game journal, now-playing indicator, filters, and SVG charts — all local, all offline.

## Stack (pinned)

| Piece | Choice | Version |
|---|---|---|
| Language | Go | 1.25+ |
| Build | standard `go build` / `go test` | — |
| UI | HTML + CSS + vanilla JS | — |
| Design system | IBM Carbon Design System v11 | — |
| Typography | IBM Plex Sans | — |
| Charts | custom SVG, hand-written | — |
| Markdown (journal) | hand-written parser, no library | — |
| Win32 APIs | `golang.org/x/sys/windows` | — |
| CI | GitHub Actions (Ubuntu runners, cross-compile to Windows) | — |

**Dependency rule:** no new dependencies without editing `AGENTS.md`. Pure stdlib preferred. The only external Go packages allowed are `golang.org/x/sys/windows` and `github.com/jchv/go-webview2` (with its `go-winloader` transitive dependency) for the desktop window. No SQLite, no ORM, no web framework, no chart library, no image library.

## Module layout (dependency direction is one-way)

```
cmd/playtime/          main: tracker + server + tray + flags
internal/app/          app name, paths, settings, sync root resolution
internal/platform/     platform abstractions + Win32 implementation
internal/tracker/      session state machine, grace/idle rules, matching
internal/store/        event log, catalog, materialization, sync merge
internal/stats/        aggregation, streaks, heatmap, insights (pure)
internal/metadata/     metadata client (Steam Store API + optional TheGamesDB), cover cache
internal/server/       JSON API + embedded assets
web/                   dashboard source + embed.FS wrapper
web/build/             compiled carbon.css + fonts + hand-written JS/CSS/HTML (embedded)
scripts/               install.ps1, uninstall.ps1
```

`internal/store` never imports `internal/platform`. `internal/stats` is pure: rows in, aggregates out. Everything with a rule in it is unit-testable without Windows.

## Coding rules

- **No comments in code.** Go, JS, CSS, HTML — none. Names carry the meaning.
- Exported identifiers get no doc comments. `gofmt`/`go vet` only.
- Test-first: write the failing test for anything with a rule, then make it pass.
- File size: keep under 250 lines. Split before abstracting.
- One function, one job.
- UI holds no business logic. Rules live in `store`, `stats`, or `tracker`; composables render state and raise events.
- Do not rename or reshape existing data unless the change is the task.
- Obvious beats clever. Stability beats speed.

## Data layer (verified facts)

- Sync root: `<Documents>\playtime\` via `SHGetKnownFolderPath(FOLDERID_Documents)` — follows OneDrive redirect automatically.
- Event log: `events\<deviceId>\<YYYY-MM-DD>.jsonl`. Device id = hash(hostname + MachineGuid). A device only ever writes files named with its own id → no shared file, no OneDrive conflict.
- Local config: `%LOCALAPPDATA%\playtime\config.json` (theme, TheGamesDB key, tracking intervals — never synced).
- Startup replays the log into memory and serves from there. No database, no index, no rebuild step.
- Event kinds: `game`, `gameDelete`, `journal`, `journalDelete`, `segment`, `segmentDelete`, `settings`.

## Metadata sources

The Steam Store API is the default metadata source and needs no key. TheGamesDB is an optional second tier for retro and emulated games: its key lives in Settings → Metadata, stored locally only. **No built-in key, no demo key, no shared key.** CI runs `.github/scripts/secret-scan.sh` and fails the build if API key material appears anywhere in the source tree.

## Git

- Never commit signing material, build output, or `.taste-skill/` scratch.
- One feature per commit.
- **Never commit or push unless the user explicitly asks.** If work is done and no commit was requested, stop and report.

## Run locally

```powershell
go run ./cmd/playtime
# open http://localhost:8080
```
