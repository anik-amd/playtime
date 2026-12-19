package store

import (
	"testing"
	"time"
)

func newEventGame(name string, status GameStatus) Event {
	g := Game{
		ID:        "g1",
		Name:      name,
		Status:    status,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
	return Event{Kind: KindGame, Game: &g}
}

func TestStateApplyGameLatestWins(t *testing.T) {
	s := NewState()
	t0 := time.Now()
	t1 := t0.Add(time.Hour)

	gOld := Game{ID: "g1", Name: "Old", Status: StatusPlaying, UpdatedAt: t0}
	gNew := Game{ID: "g1", Name: "New", Status: StatusCompleted, UpdatedAt: t1}

	s.Apply(Event{Kind: KindGame, Game: &gOld})
	if s.IsDeleted("g1") {
		t.Fatal("deleted flag should be false after add")
	}
	g, ok := s.Game("g1")
	if !ok {
		t.Fatal("game missing")
	}
	if g.Name != "Old" {
		t.Fatalf("expected Old, got %s", g.Name)
	}

	s.Apply(Event{Kind: KindGame, Game: &gNew})
	g, ok = s.Game("g1")
	if !ok {
		t.Fatal("game missing after update")
	}
	if g.Name != "New" {
		t.Fatalf("expected New, got %s", g.Name)
	}
	if g.Status != StatusCompleted {
		t.Fatalf("expected completed, got %s", g.Status)
	}
}

func TestStateApplyGameOlderIgnored(t *testing.T) {
	s := NewState()
	t0 := time.Now()
	t1 := t0.Add(time.Hour)

	gNew := Game{ID: "g1", Name: "New", Status: StatusCompleted, UpdatedAt: t1}
	gOld := Game{ID: "g1", Name: "Old", Status: StatusPlaying, UpdatedAt: t0}

	s.Apply(Event{Kind: KindGame, Game: &gNew})
	s.Apply(Event{Kind: KindGame, Game: &gOld})

	g, ok := s.Game("g1")
	if !ok {
		t.Fatal("game missing")
	}
	if g.Name != "New" {
		t.Fatalf("expected New retained, got %s", g.Name)
	}
}

func TestStateApplyDeleteThenResurrect(t *testing.T) {
	s := NewState()
	now := time.Now()
	g := Game{ID: "g1", Name: "X", Status: StatusPlaying, UpdatedAt: now}

	s.Apply(Event{Kind: KindGame, Game: &g})
	if s.IsDeleted("g1") {
		t.Fatal("game should not be deleted")
	}

	s.Apply(Event{Kind: KindGameDelete, GameID: "g1"})
	if !s.IsDeleted("g1") {
		t.Fatal("game should be deleted")
	}
	if _, ok := s.Game("g1"); ok {
		t.Fatal("deleted game should not be returned")
	}

	s.Apply(Event{Kind: KindGame, Game: &g})
	if _, ok := s.Game("g1"); !ok {
		t.Fatal("game should resurrect after delete")
	}
}

func TestStateGamesSorted(t *testing.T) {
	s := NewState()
	now := time.Now()
	names := []string{"Zeta", "Alpha", "Beta"}
	for _, n := range names {
		s.Apply(Event{Kind: KindGame, Game: &Game{ID: n, Name: n, Status: StatusPlaying, UpdatedAt: now}})
	}
	out := s.Games()
	got := []string{out[0].Name, out[1].Name, out[2].Name}
	want := []string{"Alpha", "Beta", "Zeta"}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("expected %v, got %v", want, got)
		}
	}
}

func TestStateJournalsOrdered(t *testing.T) {
	s := NewState()
	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s.Apply(Event{Kind: KindJournal, Journal: &JournalEntry{ID: "j1", GameID: "g1", Title: "Old", DatePlayed: base.AddDate(0, 0, -2), UpdatedAt: now()}})
	s.Apply(Event{Kind: KindJournal, Journal: &JournalEntry{ID: "j2", GameID: "g1", Title: "New", DatePlayed: base, UpdatedAt: now()}})

	out := s.JournalsFor("g1")
	if len(out) != 2 {
		t.Fatalf("expected 2 journals, got %d", len(out))
	}
	if out[0].Title != "New" || out[1].Title != "Old" {
		t.Fatalf("expected newest first, got %s then %s", out[0].Title, out[1].Title)
	}
}

func TestStateSegmentUnion(t *testing.T) {
	s := NewState()
	now := time.Now()
	s1 := Segment{ID: "s1", GameID: "g1", Start: now, End: now.Add(time.Hour), Seconds: 3600, Source: SourceAuto}
	s2 := Segment{ID: "s2", GameID: "g1", Start: now.Add(2 * time.Hour), End: now.Add(3 * time.Hour), Seconds: 3600, Source: SourceManual}

	s.Apply(Event{Kind: KindSegment, Segment: &s1})
	s.Apply(Event{Kind: KindSegment, Segment: &s2})

	out := s.SegmentsFor("g1")
	if len(out) != 2 {
		t.Fatalf("expected 2 segments, got %d", len(out))
	}

	s.Apply(Event{Kind: KindSegmentDelete, SegmentID: "s1"})
	out = s.SegmentsFor("g1")
	if len(out) != 1 || out[0].ID != "s2" {
		t.Fatalf("expected only s2, got %d segments", len(out))
	}
}

func now() time.Time {
	return time.Now()
}
