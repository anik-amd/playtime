package main

import (
	"fmt"
	"strings"
	"time"

	"playtime/internal/app"
	"playtime/internal/platform"
	"playtime/internal/server"
	"playtime/internal/store"
	"playtime/internal/tracker"
)

func trackLoop(st *store.Store, getCfg func() app.Config, setNow func(*server.NowPlaying)) {
	var engine *tracker.Engine
	var sig string
	for {
		cfg := getCfg()
		games := st.Games()
		newSig := gameSignature(games, cfg.GraceSeconds)
		if engine == nil || newSig != sig {
			rules := make([]tracker.Rule, 0, len(games))
			for _, g := range games {
				if g.ExePath != "" {
					rules = append(rules, tracker.Rule{GameID: g.ID, ExePath: g.ExePath, TitlePattern: g.TitlePattern})
				}
			}
			m, _ := tracker.NewMatcher(rules)
			grace := time.Duration(cfg.GraceSeconds) * time.Second
			engine = tracker.NewEngine(tracker.Config{Grace: grace}, m)
			sig = newSig
		}

		in := tracker.Input{At: time.Now()}
		if !cfg.Paused {
			exe, title, err := platform.Foreground()
			if err == nil {
				in.ExePath = exe
				in.Title = title
			}
			in.Idle = platform.IdleSince() >= time.Duration(cfg.IdleSeconds)*time.Second
		}

		if closed := engine.Tick(in); closed != nil {
			seg := closed.Segment()
			if seg.Seconds > 0 {
				if err := st.AddSegment(seg); err == nil {
					autoStatus(st, closed.GameID, closed.Start)
				}
			}
		}
		if cur, ok := engine.Current(); ok {
			g, _ := st.Game(cur.GameID)
			setNow(&server.NowPlaying{
				GameID:    cur.GameID,
				Name:      g.Name,
				StartedAt: cur.Start,
				Seconds:   cur.Seconds,
				Idle:      in.Idle,
			})
		} else {
			setNow(nil)
		}

		time.Sleep(time.Duration(cfg.PollMilliseconds) * time.Millisecond)
	}
}

func gameSignature(games []store.Game, graceSeconds int) string {
	var b strings.Builder
	fmt.Fprintf(&b, "grace:%d\n", graceSeconds)
	for _, g := range games {
		b.WriteString(g.ID)
		b.WriteByte('|')
		b.WriteString(g.ExePath)
		b.WriteByte('|')
		b.WriteString(g.TitlePattern)
		b.WriteByte('|')
		b.WriteString(g.UpdatedAt.String())
		b.WriteByte('\n')
	}
	return b.String()
}

func autoStatus(st *store.Store, gameID string, start time.Time) {
	g, ok := st.Game(gameID)
	if !ok {
		return
	}
	changed := false
	if g.Status == "" {
		g.Status = store.StatusPlaying
		changed = true
	}
	if g.StartedAt == nil {
		t := start
		g.StartedAt = &t
		changed = true
	}
	if changed {
		_ = st.SaveGame(g)
	}
}

func tooltipLoop(tray *platform.Tray, st *store.Store, getNow func() *server.NowPlaying, getCfg func() app.Config, interval time.Duration) {
	last := ""
	for {
		at := time.Now()
		text := tooltipText(getNow(), getCfg().Paused, todaySeconds(st, at), at)
		if text != last {
			tray.SetTooltip(text)
			last = text
		}
		time.Sleep(interval)
	}
}

func todaySeconds(st *store.Store, at time.Time) int {
	dayStart := time.Date(at.Year(), at.Month(), at.Day(), 0, 0, 0, 0, at.Location())
	total := 0
	for _, seg := range st.Segments() {
		if !seg.Start.Before(dayStart) && !seg.Start.After(at) {
			total += seg.Seconds
		}
	}
	return total
}

func tooltipText(now *server.NowPlaying, paused bool, today int, at time.Time) string {
	suffix := " · Today " + formatSpan(today)
	if paused {
		return "playtime — Tracking paused" + suffix
	}
	if now == nil {
		return "playtime — Not playing" + suffix
	}
	elapsed := int(at.Sub(now.StartedAt).Seconds())
	if elapsed < 0 {
		elapsed = 0
	}
	return fmt.Sprintf("playtime — Now playing: %s (%s)%s", now.Name, formatClock(elapsed), suffix)
}

func formatSpan(seconds int) string {
	if seconds < 0 {
		seconds = 0
	}
	h := seconds / 3600
	m := (seconds % 3600) / 60
	if h > 0 {
		if m == 0 {
			return fmt.Sprintf("%dh", h)
		}
		return fmt.Sprintf("%dh %dm", h, m)
	}
	return fmt.Sprintf("%dm", m)
}

func formatClock(seconds int) string {
	h := seconds / 3600
	m := (seconds % 3600) / 60
	s := seconds % 60
	if h > 0 {
		return fmt.Sprintf("%d:%02d:%02d", h, m, s)
	}
	return fmt.Sprintf("%d:%02d", m, s)
}
