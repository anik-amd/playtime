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
- **Commit and push each completed change to `dev`** so it is saved and the dev build can be handed over for review. Never commit or push to `master`, and never tag a release, without an explicit request.

## Branches and releases

- Do feature work on the `dev` branch; `master` is the stable line. CI runs on `master` pushes and pull requests to it, not on every `dev` push.
- After each change: build `dist\playtime-dev.exe`, commit and push to `dev`, deploy that dev build to the installed exe, and restart it for the user to check (the app then shows the last released version with the `dev` tag).
- Add a `Changelog: <user-facing line>` trailer to each user-visible commit on `dev`; skip internal commits (docs, tests, refactors, CI). At release, collect the trailers since the last tag with `git log v<last>..dev` into `CHANGELOG.md` under Added/Changed/Fixed, and review commits without trailers so nothing is missed.
- **Never release per change.** Batch work on `dev`; bump `app.Version`, add the `CHANGELOG.md` section, merge into `master`, and tag `v<version>` only when the user asks for a release or a significant batch is finished. Until then `app.Version` stays at the last released version.
- Release: merge `dev` into `master`, tag `v<version>`, push the tag. The release workflow builds the Windows zip and publishes a GitHub release from the matching changelog section.

## Run locally

Development runs on its own data, config, and port, so it never touches real saves:

```powershell
go build -ldflags "-H=windowsgui" -o dist\playtime-dev.exe ./cmd/playtime
dist\playtime-dev.exe -data %TEMP%\opencode\pt-demo -config %TEMP%\opencode\pt-dev-config.json -port 8098 -no-open
```

- **Never use the production data folder or config for development or testing.** All checks run against the dev instance above on the `dev` branch. Production data (see below) changes only on an explicit request, after a graceful quit.

## Deploy on this machine

The user runs the installed app, not the repo build:

- Installed exe: `%LOCALAPPDATA%\Programs\playtime\playtime.exe`
- Start Menu shortcut: `playtime`
- Production port: `8099`, real data in `<Documents>\playtime`
- **After every update, hand over the latest binary**: deploy it to the installed exe and restart the running instance so the Start Menu shortcut opens it. Use the dev build (`dist\playtime-dev.exe`) unless the latest build is a production release, in which case deploy the release build.
- Local builds are channel `dev` by default (`app.Channel`), shown as a `dev` tag next to the version and as a small badge on the tray icon. The release workflow sets `-X playtime/internal/app.Channel=release`.
- Right after tagging a release, redeploy production from the release artifact (`gh release download <tag> -p playtime-windows-amd64.zip`), never from the local dev build.

After every build that should reach the user, deploy it in this order:

1. Quit gracefully: `Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8099/api/quit -ContentType application/json -Body "{}"`.
2. Wait, then stop any lingering `playtime` process and confirm no process holds the exe.
3. Copy `dist\playtime-dev.exe` over the installed exe.
4. Start the installed exe again and check `http://127.0.0.1:8099/api/state` responds.

Never modify or delete production data without asking. Keep this section accurate if paths or ports change.
