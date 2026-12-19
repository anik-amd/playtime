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
	html := injectTheme(string(raw), s.opts.Config())
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(html))
}

func injectTheme(html string, cfg app.Config) string {
	attr := ""
	switch cfg.Theme {
	case app.ThemeDark:
		attr = ` data-theme="dark"`
	case app.ThemeLight:
		attr = ` data-theme="light"`
	}
	return strings.Replace(html, "<html>", "<html"+attr+">", 1)
}
