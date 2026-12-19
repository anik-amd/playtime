package stats

import (
	"testing"
	"time"

	"playtime/internal/store"
)

func seg(gameID string, start time.Time, seconds int) store.Segment {
	return store.Segment{
		ID:      gameID + start.Format("150405"),
		GameID:  gameID,
		Start:   start,
		End:     start.Add(time.Duration(seconds) * time.Second),
		Seconds: seconds,
		Source:  store.SourceAuto,
	}
}

func TestComputeTotals(t *testing.T) {
	loc := time.UTC
	now := time.Date(2026, 3, 18, 15, 0, 0, 0, loc)
	segs := []store.Segment{
		seg("g1", now.Add(-2*time.Hour), 3600),
		seg("g2", now.AddDate(0, 0, -2), 1800),
		seg("g3", now.AddDate(0, -1, 0), 7200),
	}
	tot := ComputeTotals(segs, now)
	if tot.Today != 3600 {
		t.Fatalf("today expected 3600, got %d", tot.Today)
	}
	if tot.Week < 3600+1800 {
		t.Fatalf("week expected >= 5400, got %d", tot.Week)
	}
	if tot.Month < 3600+1800 {
		t.Fatalf("month expected >= 5400, got %d", tot.Month)
	}
	if tot.AllTime != 3600+1800+7200 {
		t.Fatalf("allTime expected 12600, got %d", tot.AllTime)
	}
}

func TestBackfillExcludedFromAllTime(t *testing.T) {
	now := time.Now()
	bf := store.Segment{ID: "b1", GameID: "g1", Seconds: 5000, Source: store.SourceBackfill, Start: now}
	tot := ComputeTotals([]store.Segment{bf}, now)
	if tot.AllTime != 0 {
		t.Fatalf("backfill should be separate, got allTime %d", tot.AllTime)
	}
	if tot.Backfill != 5000 {
		t.Fatalf("expected backfill 5000, got %d", tot.Backfill)
	}
}

func TestCurrentStreak(t *testing.T) {
	now := time.Date(2026, 3, 18, 12, 0, 0, 0, time.UTC)
	segs := []store.Segment{
		seg("g1", now, 600),
		seg("g1", now.AddDate(0, 0, -1), 600),
		seg("g1", now.AddDate(0, 0, -2), 600),
	}
	if got := CurrentStreak(segs, now); got != 3 {
		t.Fatalf("expected 3, got %d", got)
	}
}

func TestDailyTotals(t *testing.T) {
	from := time.Date(2026, 3, 16, 0, 0, 0, 0, time.UTC)
	segs := []store.Segment{
		seg("g1", from.Add(10*time.Hour), 1200),
		seg("g1", from.AddDate(0, 0, 2).Add(5*time.Hour), 600),
	}
	days := DailyTotals(segs, from, 4)
	if len(days) != 4 {
		t.Fatalf("expected 4 days, got %d", len(days))
	}
	if days[0].Seconds != 1200 || days[2].Seconds != 600 || days[1].Seconds != 0 {
		t.Fatalf("unexpected daily totals: %+v", days)
	}
}

func TestPerGameAndLastPlayed(t *testing.T) {
	now := time.Date(2026, 3, 18, 12, 0, 0, 0, time.UTC)
	segs := []store.Segment{
		seg("a", now.Add(-3*time.Hour), 1000),
		seg("a", now.Add(-1*time.Hour), 500),
		seg("b", now.Add(-2*time.Hour), 200),
	}
	per := PerGame(segs)
	if per["a"] != 1500 || per["b"] != 200 {
		t.Fatalf("unexpected per game: %+v", per)
	}
	last := LastPlayed(segs)
	if !last["a"].Equal(now.Add(-1*time.Hour + 500*time.Second)) {
		t.Fatalf("unexpected last played for a: %v", last["a"])
	}
}
