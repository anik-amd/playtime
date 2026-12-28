# playtime

Lightweight game tracker and library for Windows.

[![CI](https://github.com/anik-amd/playtime/actions/workflows/ci.yml/badge.svg)](https://github.com/anik-amd/playtime/actions/workflows/ci.yml) [![Latest release](https://img.shields.io/github/v/release/anik-amd/playtime)](https://github.com/anik-amd/playtime/releases/latest) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Track the games you're obsessed with and how long you've wasted your life on them. See insights into your gaming habits, browse a clean, minimal library, and launch games with a single click.

## Features

- Gaming session tracking with idle and alt-tab grace rules
- Library tabs for Playing, Played (completed, paused, abandoned), and Wishlist, with ratings, dates, install state, covers, filters, and sort
- Game search backed by the keyless Steam Store API, with an optional TheGamesDB tier for retro and emulated titles, to preview details or add a game directly to the library
- Per-game journal rendered from a small built-in markdown dialect
- View insights with a playtime calendar, hour-by-weekday matrix, game share, session length, and records
- Dark theme for late-night sessions

## Install

Download `playtime-windows-amd64.zip` from Releases and run `playtime.exe`. The dashboard opens in a desktop window (WebView2) and playtime keeps running in the tray; the tray icon opens the dashboard, pauses tracking, restarts, or quits. Pass `-browser` to use your browser instead.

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

The binary needs nothing else to run. Data lives in `<Documents>\playtime\` (synced by OneDrive if you use it) and `%LOCALAPPDATA%\playtime\config.json`. Pass `-browser` to open the dashboard in your browser, `-no-open` to skip opening it, or `-port 8081` to change the port (the dashboard uses `http://127.0.0.1:8080` by default).

## Add a game

1. Press **Ctrl K** or click **Search games** in the top bar.
2. Search for a game, open a result to preview its details, then add it as Wishlist, Playing, Completed, Paused, or Abandoned. The **Wishlist** button on a result adds it directly.
3. Pick the game's `.exe` (and, for emulators, the window title to match) in the add panel so playtime is tracked automatically, or leave it empty for manual sessions only.
4. Open the game later to edit dates, rating, status, or launch options.

## Metadata

Steam metadata and cover art work out of the box with no account or key. For retro, emulated, or delisted games that are not on Steam, add an optional TheGamesDB API key (Settings → Metadata); keys are free at thegamesdb.net. The key is stored locally in `%LOCALAPPDATA%\playtime\config.json` and never synced. Paste keys only into the app's Settings → Metadata field (or add them to that local config file), never into chat, source files, or commits. The tracker itself makes no network calls; only an explicit metadata search or cover download does. Game data from Steam and TheGamesDB.
