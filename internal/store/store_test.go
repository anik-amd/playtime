package store

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestLogAppendAndReplay(t *testing.T) {
	dir := t.TempDir()
	log := NewLog(dir, "dev1")

	now := time.Now().UTC()
	g := Game{ID: "g1", Name: "Hades", Status: StatusPlaying, UpdatedAt: now}
	j := JournalEntry{ID: "j1", GameID: "g1", Title: "First run", DatePlayed: now, UpdatedAt: now}
	seg := Segment{ID: "s1", GameID: "g1", Start: now, End: now.Add(time.Hour), Seconds: 3600, Source: SourceAuto}

	if err := log.Append(
		Event{Kind: KindGame, Game: &g},
		Event{Kind: KindJournal, Journal: &j},
		Event{Kind: KindSegment, Segment: &seg},
	); err != nil {
		t.Fatal(err)
	}

	state, res, err := Replay(log)
	if err != nil {
		t.Fatal(err)
	}
	if res.EventsRead != 3 {
		t.Fatalf("expected 3 events, got %d", res.EventsRead)
	}
	if len(state.Games()) != 1 || len(state.Journals()) != 1 || len(state.Segments()) != 1 {
		t.Fatalf("expected 1 game/journal/segment, got %d/%d/%d",
			len(state.Games()), len(state.Journals()), len(state.Segments()))
	}
}

func TestMatchByTitleSurvivesReplay(t *testing.T) {
	dir := t.TempDir()
	st, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}
	g := Game{ID: "g1", Name: "Dawn", ExePath: `C:\Games\stub.exe`, TitlePattern: `(?i)dawn`, MatchByTitle: true}
	if err := st.SaveGame(g); err != nil {
		t.Fatal(err)
	}
	reopened, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}
	got, ok := reopened.Game("g1")
	if !ok || !got.MatchByTitle || got.TitlePattern != `(?i)dawn` {
		t.Fatalf("replayed = %+v, ok = %t", got, ok)
	}
}

func TestReplayIdempotent(t *testing.T) {
	dir := t.TempDir()
	log := NewLog(dir, "dev1")
	now := time.Now().UTC()
	g := Game{ID: "g1", Name: "Celeste", Status: StatusPlaying, UpdatedAt: now}
	if err := log.Append(Event{Kind: KindGame, Game: &g}); err != nil {
		t.Fatal(err)
	}

	s1, _, err := Replay(log)
	if err != nil {
		t.Fatal(err)
	}
	s2, _, err := Replay(log)
	if err != nil {
		t.Fatal(err)
	}
	if len(s1.Games()) != len(s2.Games()) {
		t.Fatal("replay not idempotent")
	}
}

func TestLogFilesScopedByDevice(t *testing.T) {
	dir := t.TempDir()
	a := NewLog(dir, "devA")
	b := NewLog(dir, "devB")
	now := time.Now().UTC()

	ga := Game{ID: "ga", Name: "A", Status: StatusPlaying, UpdatedAt: now}
	gb := Game{ID: "gb", Name: "B", Status: StatusPlaying, UpdatedAt: now}
	if err := a.Append(Event{Kind: KindGame, Game: &ga}); err != nil {
		t.Fatal(err)
	}
	if err := b.Append(Event{Kind: KindGame, Game: &gb}); err != nil {
		t.Fatal(err)
	}

	entries, err := os.ReadDir(filepath.Join(dir, "events"))
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 2 {
		t.Fatalf("expected 2 device dirs, got %d", len(entries))
	}
}

func TestStoreRoundTrip(t *testing.T) {
	dir := t.TempDir()
	st, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}

	g := Game{ID: "g1", Name: "Hollow Knight", Status: StatusPlaying}
	if err := st.SaveGame(g); err != nil {
		t.Fatal(err)
	}
	got, ok := st.Game("g1")
	if !ok || got.Name != "Hollow Knight" {
		t.Fatalf("expected Hollow Knight, got %+v", got)
	}

	st2, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}
	got2, ok := st2.Game("g1")
	if !ok || got2.Name != "Hollow Knight" {
		t.Fatal("reopen lost game")
	}
}

func TestFirstSegmentSetsStartedAt(t *testing.T) {
	dir := t.TempDir()
	st, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SaveGame(Game{ID: "g1", Name: "Milki Delivery"}); err != nil {
		t.Fatal(err)
	}
	first := time.Date(2026, 12, 14, 18, 30, 0, 0, time.UTC)
	if err := st.AddSegment(Segment{ID: "s1", GameID: "g1", Start: first, Seconds: 2700, Source: SourceBackfill}); err != nil {
		t.Fatal(err)
	}
	g, _ := st.Game("g1")
	if g.StartedAt == nil || !g.StartedAt.Equal(first) {
		t.Fatalf("startedAt = %v, want %v", g.StartedAt, first)
	}
	second := first.Add(48 * time.Hour)
	if err := st.AddSegment(Segment{ID: "s2", GameID: "g1", Start: second, Seconds: 900, Source: SourceManual}); err != nil {
		t.Fatal(err)
	}
	g, _ = st.Game("g1")
	if !g.StartedAt.Equal(first) {
		t.Fatalf("startedAt changed to %v", g.StartedAt)
	}
	st2, err := Open(dir, "dev1")
	if err != nil {
		t.Fatal(err)
	}
	g2, _ := st2.Game("g1")
	if g2.StartedAt == nil || !g2.StartedAt.Equal(first) {
		t.Fatalf("replay startedAt = %v, want %v", g2.StartedAt, first)
	}
}
