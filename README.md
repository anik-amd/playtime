# playtime

Lightweight game playtime tracker and library for Windows. Tracks what you play and for how long, keeps ratings, statuses, a journal per game, and renders stats in a local dashboard.

## Features

- Foreground session tracking with idle and alt-tab grace rules
- Library tabs for Playing, Played (completed, paused, abandoned), and Wishlist, with ratings, dates, install state, covers, filters, and sort
- Top-bar game search backed by the keyless Steam Store API, with an optional TheGamesDB tier for retro and emulated titles, to preview details or add a game directly as Wishlist, Playing, Completed, Paused, or Abandoned
- Per-game journal rendered from a small built-in markdown dialect
- Now-playing indicator in the dashboard header, Overview, and tray tooltip
- Insights: playtime calendar, hour by weekday matrix, game share, session length, records
- Three themes (System, Light, Dark) cycled from a single sidebar footer button, with a collapsible sidebar
- Event-log storage in `<Documents>\playtime\`, local-only config in `%LOCALAPPDATA%\playtime`
- Metadata and cover art from Steam with no key, plus optional TheGamesDB for games not on Steam

## Install

Download `playtime-windows-amd64.zip` from Releases and run `playtime.exe`. The dashboard opens in your browser and playtime keeps running in the tray; the tray icon opens the dashboard, pauses tracking, or quits.

Or install from PowerShell in a clone of this repository:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

`scripts\install.ps1` downloads the latest release into `%LOCALAPPDATA%\Programs\playtime`, adds a Start Menu shortcut, and launches it. Uninstall with `scripts\uninstall.ps1` (add `-RemoveData` to also delete config and playtime data).

## Build

Requires Go 1.25+. Dashboard assets in `web/build/` are prebuilt and embedded in the binary.

```powershell
go build -ldflags "-H=windowsgui" -o playtime.exe ./cmd/playtime
```

`-H=windowsgui` builds a windowless app, so no terminal opens. The icon resource in `cmd/playtime/rsrc_windows_amd64.syso` sets the exe and shortcut icon; regenerate icons with `node web/scripts/make-icon.js`.

To rebuild the Carbon stylesheet and fonts after editing `web/src/main.scss`, you also need Node:

```powershell
cd web
npm ci --legacy-peer-deps
npm run build
cd ..
go build -ldflags "-H=windowsgui" -o playtime.exe ./cmd/playtime
```

The binary needs nothing else to run. Data lives in `<Documents>\playtime\` (synced by OneDrive if you use it) and `%LOCALAPPDATA%\playtime\config.json`. Pass `-no-open` to skip opening the browser, or `-port 8081` to change the port (the dashboard uses `http://127.0.0.1:8080` by default).

## Add a game

1. Open the dashboard → **Add game**, or press **Ctrl K** / click **Search games** in the top bar.
2. Search for a game, open a result to preview its details, then add it as Wishlist, Playing, Completed, Paused, or Abandoned. The **Wishlist** button on a result adds it directly. Steam covers most modern games; retro and emulated titles appear when a TheGamesDB key is set.
3. For a manual entry, use **Add game**, browse to the game's `.exe` (or leave it empty for manual sessions only), and pick a status, rating, and optional start and end dates.
4. Save. Tracking starts the next time you open it.

## Metadata

Steam metadata and cover art work out of the box with no account or key. For retro, emulated, or delisted games that are not on Steam, add an optional TheGamesDB API key (Settings → Metadata); it is free at thegamesdb.net with a plain email signup, no phone. The key is stored locally in `%LOCALAPPDATA%\playtime\config.json` and never synced. Paste keys only into the app's Settings → Metadata field (or add them to that local config file), never into chat, source files, or commits. The tracker itself makes no network calls; only an explicit metadata search or cover download does. Game data from Steam and TheGamesDB.

## License

MIT
