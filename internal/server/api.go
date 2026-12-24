package server

import (
	"encoding/json"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"playtime/internal/store"
)

func (s *Server) handleGames(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, gameViews(s.opts.Store.Games(), s.opts.Store.Segments()))
}

func (s *Server) handleGame(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	g, ok := s.opts.Store.Game(id)
	if !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	writeJSON(w, map[string]any{
		"game":     gameView(g, s.opts.Store.SegmentsFor(id)),
		"segments": s.opts.Store.SegmentsFor(id),
		"journals": s.opts.Store.JournalsFor(id),
	})
}

func (s *Server) handleSaveGame(w http.ResponseWriter, r *http.Request) {
	var g store.Game
	if err := json.NewDecoder(r.Body).Decode(&g); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if strings.TrimSpace(g.Name) == "" {
		writeError(w, http.StatusBadRequest, "name required")
		return
	}
	if g.ID == "" {
		g.ID = store.NewID()
		g.CreatedAt = time.Now().UTC()
	} else if existing, ok := s.opts.Store.Game(g.ID); ok {
		if g.CreatedAt.IsZero() {
			g.CreatedAt = existing.CreatedAt
		}
		if g.Metadata.SourceID == 0 && g.Metadata.CoverFile == "" {
			g.Metadata = existing.Metadata
		}
		if g.Status == "" {
			g.Status = existing.Status
		}
	}
	if err := s.opts.Store.SaveGame(g); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	saved, _ := s.opts.Store.Game(g.ID)
	writeJSON(w, gameView(saved, s.opts.Store.SegmentsFor(saved.ID)))
}

func (s *Server) handleDeleteGame(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	for _, seg := range s.opts.Store.SegmentsFor(id) {
		if err := s.opts.Store.DeleteSegment(seg.ID); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	for _, j := range s.opts.Store.JournalsFor(id) {
		if err := s.opts.Store.DeleteJournal(j.ID); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	if err := s.opts.Store.DeleteGame(id); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) handleAddSession(w http.ResponseWriter, r *http.Request) {
	gameID := r.PathValue("id")
	if _, ok := s.opts.Store.Game(gameID); !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	var body struct {
		Start   time.Time           `json:"start"`
		Seconds int                 `json:"seconds"`
		Source  store.SegmentSource `json:"source"`
		Note    string              `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if body.Seconds <= 0 {
		writeError(w, http.StatusBadRequest, "seconds must be positive")
		return
	}
	if body.Source == "" {
		body.Source = store.SourceManual
	}
	if body.Start.IsZero() {
		body.Start = time.Now().UTC()
	}
	seg := store.Segment{
		ID:      store.NewID(),
		GameID:  gameID,
		Start:   body.Start,
		End:     body.Start.Add(time.Duration(body.Seconds) * time.Second),
		Seconds: body.Seconds,
		Source:  body.Source,
		Note:    body.Note,
	}
	if err := s.opts.Store.AddSegment(seg); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, seg)
}

func (s *Server) handleSaveJournal(w http.ResponseWriter, r *http.Request) {
	gameID := r.PathValue("id")
	if _, ok := s.opts.Store.Game(gameID); !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	var j store.JournalEntry
	if err := json.NewDecoder(r.Body).Decode(&j); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	j.GameID = gameID
	if j.ID == "" {
		j.ID = store.NewID()
		j.CreatedAt = time.Now().UTC()
	}
	if j.DatePlayed.IsZero() {
		j.DatePlayed = time.Now().UTC()
	}
	if err := s.opts.Store.SaveJournal(j); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, j)
}

func (s *Server) handleDeleteJournal(w http.ResponseWriter, r *http.Request) {
	if err := s.opts.Store.DeleteJournal(r.PathValue("id")); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) handleDeleteSession(w http.ResponseWriter, r *http.Request) {
	if err := s.opts.Store.DeleteSegment(r.PathValue("id")); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) handleLaunch(w http.ResponseWriter, r *http.Request) {
	var body struct {
		GameID string `json:"gameId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if s.opts.Launch == nil {
		writeError(w, http.StatusNotImplemented, "launch not available")
		return
	}
	if err := s.opts.Launch(body.GameID); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) handleOpenURL(w http.ResponseWriter, r *http.Request) {
	var body struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	u, err := url.Parse(body.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		writeError(w, http.StatusBadRequest, "only http and https links are allowed")
		return
	}
	if s.opts.OpenURL == nil {
		writeError(w, http.StatusNotImplemented, "open url not available")
		return
	}
	if err := s.opts.OpenURL(u.String()); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func (s *Server) handleCover(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(r.URL.Path)
	if name == "." || name == "" || strings.ContainsAny(name, `/\`) {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, filepath.Join(s.opts.CoversDir, name))
}
