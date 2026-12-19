package stats

import (
	"playtime/internal/store"
	"time"
)

type Totals struct {
	Today    int `json:"today"`
	Week     int `json:"week"`
	Month    int `json:"month"`
	AllTime  int `json:"allTime"`
	Backfill int `json:"backfill"`
}

func sumSeconds(segs []store.Segment) int {
	total := 0
	for _, s := range segs {
		total += s.Seconds
	}
	return total
}

func dayRange(t time.Time) (time.Time, time.Time) {
	y, m, d := t.Date()
	start := time.Date(y, m, d, 0, 0, 0, 0, t.Location())
	return start, start.AddDate(0, 0, 1)
}

func weekRange(t time.Time) (time.Time, time.Time) {
	start, _ := dayRange(t)
	offset := (int(start.Weekday()) + 6) % 7
	start = start.AddDate(0, 0, -offset)
	return start, start.AddDate(0, 0, 7)
}

func monthRange(t time.Time) (time.Time, time.Time) {
	y, m, _ := t.Date()
	start := time.Date(y, m, 1, 0, 0, 0, 0, t.Location())
	return start, start.AddDate(0, 1, 0)
}

func inRange(s store.Segment, from, to time.Time) bool {
	return !s.Start.Before(from) && s.Start.Before(to)
}

func ComputeTotals(segs []store.Segment, now time.Time) Totals {
	var t Totals
	ts, te := dayRange(now)
	ws, we := weekRange(now)
	ms, me := monthRange(now)
	for _, s := range segs {
		if s.Source == store.SourceBackfill {
			t.Backfill += s.Seconds
			continue
		}
		t.AllTime += s.Seconds
		if inRange(s, ts, te) {
			t.Today += s.Seconds
		}
		if inRange(s, ws, we) {
			t.Week += s.Seconds
		}
		if inRange(s, ms, me) {
			t.Month += s.Seconds
		}
	}
	return t
}

type DayTotal struct {
	Date    string `json:"date"`
	Seconds int    `json:"seconds"`
}

func DailyTotals(segs []store.Segment, from time.Time, days int) []DayTotal {
	out := make([]DayTotal, days)
	for i := 0; i < days; i++ {
		d := from.AddDate(0, 0, i)
		out[i].Date = d.Format("2006-01-02")
	}
	for _, s := range segs {
		if s.Source == store.SourceBackfill {
			continue
		}
		day := s.Start.In(from.Location()).Format("2006-01-02")
		for i := range out {
			if out[i].Date == day {
				out[i].Seconds += s.Seconds
				break
			}
		}
	}
	return out
}

func PerGame(segs []store.Segment) map[string]int {
	out := map[string]int{}
	for _, s := range segs {
		out[s.GameID] += s.Seconds
	}
	return out
}

func LastPlayed(segs []store.Segment) map[string]time.Time {
	out := map[string]time.Time{}
	for _, s := range segs {
		if s.End.After(out[s.GameID]) {
			out[s.GameID] = s.End
		}
	}
	return out
}

func CurrentStreak(segs []store.Segment, now time.Time) int {
	days := map[string]bool{}
	for _, s := range segs {
		if s.Source == store.SourceBackfill {
			continue
		}
		days[s.Start.Format("2006-01-02")] = true
	}
	streak := 0
	d := now
	for {
		key := d.Format("2006-01-02")
		if !days[key] {
			if streak == 0 && key == now.Format("2006-01-02") {
				d = d.AddDate(0, 0, -1)
				continue
			}
			break
		}
		streak++
		d = d.AddDate(0, 0, -1)
	}
	return streak
}
