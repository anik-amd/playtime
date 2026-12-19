# playtime

Lightweight game playtime tracker and library for Windows. Tracks what you play and for how long, keeps ratings, statuses, a journal per game, and renders stats in a local dashboard.

## Features

- Foreground session tracking with idle and alt-tab grace rules
- Library with ratings, statuses, start/end dates, install state, covers, and filters
- Per-game journal rendered from a small built-in markdown dialect
- Now-playing indicator in the dashboard header, Overview, and tray tooltip
- Insights: playtime calendar, hour by weekday matrix, game share, session length, records
- Three themes: System, Light, Dark
- Event-log storage in `<Documents>\playtime\`, local-only config in `%LOCALAPPDATA%\playtime`
- Optional metadata and cover art from IGDB using your own API keys

## Install

Download `playtime-windows-amd64.zip` from Releases, extract it, run `playtime.exe`, and open `http://localhost:8080`. The tray icon opens the dashboard or quits.

Or install from PowerShell in a clone of this repository:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

`scripts\install.ps1` downloads the latest release into `%LOCALAPPDATA%\Programs\playtime`, adds a Start Menu shortcut, and launches it. Uninstall with `scripts\uninstall.ps1` (add `-RemoveData` to also delete config and playtime data).

## Build

Requires Go 1.25+. Dashboard assets in `web/build/` are prebuilt and embedded in the binary.

```powershell
go build -o playtime.exe ./cmd/playtime
```

To rebuild the Carbon stylesheet and fonts after editing `web/src/main.scss`, you also need Node:

```powershell
cd web
npm ci --legacy-peer-deps
npm run build
cd ..
go build -o playtime.exe ./cmd/playtime
```

The binary needs nothing else to run. Data lives in `<Documents>\playtime\` (synced by OneDrive if you use it) and `%LOCALAPPDATA%\playtime\config.json`.

## Add a game

1. Open the dashboard → **Add game**.
2. Browse to the game's `.exe` (or leave it empty to track manual sessions only).
3. Name it, pick a status and rating, and optionally set start and end dates.
4. To pull details, add your own IGDB Client ID and Secret in **Settings** first, then use **Search** in the Metadata section of the dialog, choose a result, and save.
5. Save. Tracking starts the next time you open it.

## Metadata

IGDB covers and metadata are optional. You must bring your own IGDB API keys (Settings → Metadata); there is no built-in key, and keys are stored locally and never synced. The tracker itself makes no network calls; only an explicit metadata search or cover download does. Game data from IGDB.com.

## License

MIT
