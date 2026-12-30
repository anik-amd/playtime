# Changelog

## 0.3.3 - 2026-12-30

### Added

- Edit game now lets you choose or remove a cover image and edit the game's description, developer, publisher, release date, genres, and platforms.
- Games added before installation and games whose launcher spawns a different executable can now be tracked by window title.

### Fixed

- Games without a cover from their chosen metadata source no longer get unrelated artwork from another provider.

## 0.3.2 - 2026-12-28

### Added

- Overview's "Playing" shelf replaces "Jump back in": all playing games in a 150px horizontal, scrollable row with a hover launch button for games with an executable and a live cue for the active game.
- Game names in the timeline link to their game page.

### Changed

- The sidebar now-playing card shows the game's cover art in a larger, higher-contrast icon; the duplicate now-playing card on Overview was removed.
- The launch button's hover effect is more prominent, and the shelf's scrollbar is hidden while scrolling stays available.
- External links show a pointer cursor on hover instead of a text cursor.

### Fixed

- External links no longer show a URL preview bubble on hover.

## 0.3.1 - 2026-12-24

### Added

- A Code link to the GitHub repository under the version in the sidebar.

### Changed

- "Jump back in" on Overview now shows only games with Playing status.

### Fixed

- Manual and backfilled sessions can now be longer than 24 hours.
- Adding the first session to a game sets the game's start date to that session.
- Search detail cover art fits its placeholder with no gap at the top.
- The Timeline tab badge counts a session and its paired note as one entry, matching the list.

## 0.3.0 - 2026-12-21

### Added

- Pause control in the sidebar, with a paused card in place of now playing.
- Per-monitor DPI awareness so the window and tray stay crisp on scaled displays.
- Dev markers: a DEV tag beside the version and a badge on the tray icon.

### Changed

- Window matching takes plain text by default, with raw regex behind an advanced toggle.
- A session and its journal note show as a single timeline entry.
- Slim themed scrollbars without arrows, and a dark inactive title bar.

### Fixed

- Editing or deleting a paired session note no longer duplicates or orphans it.
## 0.2.3 - 2026-12-20

### Added

- Refresh button on a game to refetch its metadata and cover art.

### Fixed

- Covers fall back to the other metadata provider when the primary source has no portrait art.

## 0.2.2 - 2026-12-20

### Changed

- Now playing uses a gamepad mark with a blinking live dot instead of a music-style equalizer.

### Fixed

- The now playing card keeps its label, game name, and time on one line at any sidebar width.
## 0.2.1 - 2026-12-20

### Changed

- Now playing lives in a sidebar card with a live equalizer and elapsed time, shown only while a game is tracked.
- The top bar is now a centered search field.

### Fixed

- Stray tab-row scrollbar and a broken sidebar CSS block.
## 0.2.0 - 2026-12-20

### Added

- Desktop window built on WebView2, with a tray toggle, restart, and close/minimize behavior settings.
- Timeline page unifying sessions and journal notes, plus a per-game timeline tab.
- One entry dialog for logging a session with an optional journal note, with in-place editing and delete.
- Steam Store metadata search with no key, and an optional TheGamesDB tier for retro and emulated games.
- Executable and window-title picking when adding a game, with emulator autofill.
- Library list view, journal search, insight date ranges, and extra insight charts.
- Pastel accent palette, light sidebar in light mode, resizable sidebar, and dialog animations.
- Image proxy so metadata covers always load, and cover aspect preserved on detail pages.

### Changed

- Settings rebuilt as compact rows, with the metadata key as the only credential.
- App mark is an orange space invader that follows the accent color.
- Sessions and journals now live under History and are edited from one popup.
- Search and library filters are responsive, and filters collapse behind a button.

### Fixed

- Tray menu no longer crashes or swallows the chosen action, and its cursor is the arrow.
- Native file and folder pickers open in front.
- Single-instance locking is per data folder, so dev and production run side by side.
- Timeline rail is continuous and its dots sit on the line.
- View transitions no longer replay when switching tabs or filters.

## 0.1.0

- Initial playtime tracker: foreground session tracking, library, ratings, statuses, journal, insights, tray icon, and event-log storage.
