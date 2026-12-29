package main

import (
	"strings"
	"testing"
	"time"

	"playtime/internal/server"
	"playtime/internal/store"
	"playtime/internal/tracker"
)

func TestInstanceLockNameIsPerDataRoot(t *testing.T) {
	a := instanceLockName(`C:\Users\anika\Documents\playtime`)
	b := instanceLockName(`c:\users\anika\documents\playtime\`)
	if a != b {
		t.Fatalf("same root should give same lock: %q vs %q", a, b)
	}
	if a == instanceLockName(`C:\Users\anika\AppData\Local\Temp\pt-dev`) {
		t.Fatal("different roots should not share a lock")
	}
	if !strings.HasPrefix(a, `Local\playtime-`) || len(a) != len(`Local\playtime-`)+12 {
		t.Fatalf("unexpected lock name %q", a)
	}
}

func TestFlushSessionWritesSegmentAndStatus(t *testing.T) {
	st, err := store.Open(t.TempDir(), "dev-test")
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SaveGame(store.Game{ID: "g1", Name: "Hades", ExePath: `C:\Games\hades.exe`}); err != nil {
		t.Fatal(err)
	}
	m, err := tracker.NewMatcher([]tracker.Rule{{GameID: "g1", ExePath: `C:\Games\hades.exe`}})
	if err != nil {
		t.Fatal(err)
	}
	engine := tracker.NewEngine(tracker.Config{Grace: time.Minute}, m)
	start := time.Date(2026, 12, 19, 20, 0, 0, 0, time.Local)
	engine.Tick(tracker.Input{At: start, ExePath: `C:\Games\hades.exe`})
	engine.Tick(tracker.Input{At: start.Add(90 * time.Second), ExePath: `C:\Games\hades.exe`})
	cleared := false
	flushSession(engine, st, func(n *server.NowPlaying) { cleared = n == nil })
	if !cleared {
		t.Fatal("now-playing not cleared")
	}
	segs := st.Segments()
	if len(segs) != 1 || segs[0].Seconds != 90 || segs[0].GameID != "g1" {
		t.Fatalf("segments = %+v", segs)
	}
	g, _ := st.Game("g1")
	if g.Status != store.StatusPlaying || g.StartedAt == nil {
		t.Fatalf("game = %+v", g)
	}
	if cur, ok := engine.Current(); ok {
		t.Fatalf("session still open: %+v", cur)
	}
}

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

func TestGameSignatureIncludesTitleMatchMode(t *testing.T) {
	g := store.Game{ID: "g1", Name: "Dawn", ExePath: `C:\Games\stub.exe`, TitlePattern: `(?i)dawn`}
	a := gameSignature([]store.Game{g}, 60)
	g.MatchByTitle = true
	b := gameSignature([]store.Game{g}, 60)
	if a == b {
		t.Fatal("signature did not change with matchByTitle")
	}
}
