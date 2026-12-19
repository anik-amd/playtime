package server

import (
	"io/fs"
	"net/http"
	"strings"
	"time"

	"playtime/internal/app"
	"playtime/internal/store"
)

type GameView struct {
	store.Game
	TotalSeconds int        `json:"totalSeconds"`
	SessionCount int        `json:"sessionCount"`
	LastPlayed   *time.Time `json:"lastPlayed,omitempty"`
}

func gameView(g store.Game, segs []store.Segment) GameView {
	v := GameView{Game: g}
	for _, s := range segs {
		v.TotalSeconds += s.Seconds
		v.SessionCount++
		if s.End.After(time.Time{}) {
			end := s.End
			if v.LastPlayed == nil || end.After(*v.LastPlayed) {
				v.LastPlayed = &end
			}
		}
	}
	return v
}

func gameViews(games []store.Game, segs []store.Segment) []GameView {
	byGame := map[string][]store.Segment{}
	for _, s := range segs {
		byGame[s.GameID] = append(byGame[s.GameID], s)
	}
	out := make([]GameView, len(games))
	for i, g := range games {
		out[i] = gameView(g, byGame[g.ID])
	}
	return out
}

func (s *Server) serveIndex(w http.ResponseWriter, r *http.Request) {
	raw, err := fs.ReadFile(webBuild, "build/index.html")
	if err != nil {
		http.Error(w, "missing index", http.StatusInternalServerError)
		return
	}
	page := injectTheme(string(raw), s.opts.Config())
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(page))
}

func injectTheme(page string, cfg app.Config) string {
	attrs := ""
	switch cfg.Theme {
	case app.ThemeDark:
		attrs += ` data-theme="dark"`
	case app.ThemeLight:
		attrs += ` data-theme="light"`
	}
	if validAccent(cfg.Accent) {
		attrs += ` data-accent="` + cfg.Accent + `"`
	}
	return strings.Replace(page, "<html>", "<html"+attrs+">", 1)
}

func validAccent(s string) bool {
	if s == "" || len(s) > 24 {
		return false
	}
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			continue
		}
		return false
	}
	return true
}
