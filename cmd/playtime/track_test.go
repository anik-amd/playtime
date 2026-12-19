package main

import (
	"testing"
	"time"

	"playtime/internal/server"
	"playtime/internal/store"
)

func TestTooltipText(t *testing.T) {
	at := time.Date(2026, 12, 19, 20, 0, 0, 0, time.Local)
	cases := []struct {
		name   string
		now    *server.NowPlaying
		paused bool
		today  int
		want   string
	}{
		{"not playing", nil, false, 0, "playtime — Not playing · Today 0m"},
		{"not playing hours", nil, false, 5400, "playtime — Not playing · Today 1h 30m"},
		{"paused", &server.NowPlaying{Name: "Hades"}, true, 3660, "playtime — Tracking paused · Today 1h 1m"},
		{"playing", &server.NowPlaying{Name: "Hades", StartedAt: at.Add(-75 * time.Second)}, false, 900, "playtime — Now playing: Hades (1:15) · Today 15m"},
		{"playing long", &server.NowPlaying{Name: "Hades", StartedAt: at.Add(-3725 * time.Second)}, false, 7200, "playtime — Now playing: Hades (1:02:05) · Today 2h"},
		{"future start", &server.NowPlaying{Name: "Hades", StartedAt: at.Add(time.Minute)}, false, 60, "playtime — Now playing: Hades (0:00) · Today 1m"},
	}
	for _, tc := range cases {
		got := tooltipText(tc.now, tc.paused, tc.today, at)
		if got != tc.want {
			t.Errorf("%s: got %q want %q", tc.name, got, tc.want)
		}
	}
}

func TestTodaySecondsCountsOnlyToday(t *testing.T) {
	st, err := store.Open(t.TempDir(), "dev-test")
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2026, 12, 19, 20, 0, 0, 0, time.Local)
	segs := []store.Segment{
		{ID: "a", GameID: "g", Start: at.Add(-2 * time.Hour), End: at.Add(-2 * time.Hour), Seconds: 1200, Source: store.SourceAuto},
		{ID: "b", GameID: "g", Start: at.Add(-26 * time.Hour), End: at.Add(-26 * time.Hour), Seconds: 3600, Source: store.SourceManual},
		{ID: "c", GameID: "g", Start: at.Add(2 * time.Hour), End: at.Add(2 * time.Hour), Seconds: 500, Source: store.SourceManual},
	}
	for _, seg := range segs {
		if err := st.AddSegment(seg); err != nil {
			t.Fatal(err)
		}
	}
	if got := todaySeconds(st, at); got != 1200 {
		t.Fatalf("todaySeconds = %d, want 1200", got)
	}
}
