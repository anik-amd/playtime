package server

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"playtime/internal/metadata"
	"playtime/internal/store"
)

func (s *Server) handleIGDBSearch(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		writeError(w, http.StatusBadRequest, "query required")
		return
	}
	var client *metadata.Client
	if s.opts.Metadata != nil {
		client = s.opts.Metadata()
	}
	if client == nil || !client.Configured() {
		writeJSON(w, map[string]any{"configured": false, "results": []metadata.Result{}})
		return
	}
	results, err := client.Search(r.Context(), query)
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, map[string]any{"configured": true, "results": results})
}

func (s *Server) handleIGDBApply(w http.ResponseWriter, r *http.Request) {
	var body struct {
		GameID string          `json:"gameId"`
		Result metadata.Result `json:"result"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	g, ok := s.opts.Store.Game(body.GameID)
	if !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	res := body.Result
	if res.IGDBID == 0 || strings.TrimSpace(res.Name) == "" {
		writeError(w, http.StatusBadRequest, "invalid metadata result")
		return
	}
	coverFile := ""
	coverErr := ""
	if res.ImageID != "" {
		var client *metadata.Client
		if s.opts.Metadata != nil {
			client = s.opts.Metadata()
		}
		if client != nil {
			name, err := client.DownloadCover(r.Context(), res.ImageID, s.opts.CoversDir)
			if err != nil {
				coverErr = err.Error()
			} else {
				coverFile = name
			}
		}
	}
	g.Metadata = store.Metadata{
		IGDBID:    res.IGDBID,
		Genres:    res.Genres,
		Platforms: res.Platforms,
		Developer: res.Developer,
		Publisher: res.Publisher,
		Released:  res.Released,
		Summary:   res.Summary,
		CoverFile: coverFile,
		CoverHash: res.ImageID,
	}
	if strings.TrimSpace(g.Name) == "" {
		g.Name = res.Name
	}
	if err := s.opts.Store.SaveGame(g); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	saved, _ := s.opts.Store.Game(g.ID)
	writeJSON(w, map[string]any{
		"game":     gameView(saved, s.opts.Store.SegmentsFor(saved.ID)),
		"coverErr": coverErr,
	})
}

func (s *Server) handlePickExe(w http.ResponseWriter, r *http.Request) {
	if s.opts.PickExe == nil {
		writeError(w, http.StatusNotImplemented, "file picker not available")
		return
	}
	path, err := s.opts.PickExe()
	if err != nil {
		writeJSON(w, map[string]any{"path": "", "cancelled": true})
		return
	}
	writeJSON(w, map[string]any{"path": path, "cancelled": false})
}

type exportPayload struct {
	Version    int                  `json:"version"`
	ExportedAt time.Time            `json:"exportedAt"`
	Games      []store.Game         `json:"games"`
	Journals   []store.JournalEntry `json:"journals"`
	Segments   []store.Segment      `json:"segments"`
}

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	payload := exportPayload{
		Version:    1,
		ExportedAt: time.Now().UTC(),
		Games:      s.opts.Store.Games(),
		Journals:   s.opts.Store.Journals(),
		Segments:   s.opts.Store.Segments(),
	}
	if payload.Games == nil {
		payload.Games = []store.Game{}
	}
	if payload.Journals == nil {
		payload.Journals = []store.JournalEntry{}
	}
	if payload.Segments == nil {
		payload.Segments = []store.Segment{}
	}
	name := "playtime-export-" + time.Now().Format("2006-01-02") + ".json"
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	writeJSON(w, payload)
}

func (s *Server) handleImport(w http.ResponseWriter, r *http.Request) {
	var payload exportPayload
	if err := json.NewDecoder(io.LimitReader(r.Body, 32<<20)).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "invalid export file")
		return
	}
	existingGames := map[string]store.Game{}
	for _, g := range s.opts.Store.Games() {
		existingGames[g.ID] = g
	}
	segIDs := map[string]bool{}
	for _, seg := range s.opts.Store.Segments() {
		segIDs[seg.ID] = true
	}
	journals := map[string]store.JournalEntry{}
	for _, j := range s.opts.Store.Journals() {
		journals[j.ID] = j
	}
	counts := map[string]int{"games": 0, "segments": 0, "journals": 0}
	for _, g := range payload.Games {
		if g.ID == "" || strings.TrimSpace(g.Name) == "" {
			continue
		}
		if cur, ok := existingGames[g.ID]; ok && !g.UpdatedAt.After(cur.UpdatedAt) {
			continue
		}
		if err := s.opts.Store.SaveGame(g); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		counts["games"]++
	}
	for _, seg := range payload.Segments {
		if seg.ID == "" || seg.GameID == "" || seg.Seconds <= 0 || segIDs[seg.ID] {
			continue
		}
		segIDs[seg.ID] = true
		if err := s.opts.Store.AddSegment(seg); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		counts["segments"]++
	}
	for _, j := range payload.Journals {
		if j.ID == "" || j.GameID == "" {
			continue
		}
		if cur, ok := journals[j.ID]; ok && !j.UpdatedAt.After(cur.UpdatedAt) {
			continue
		}
		if err := s.opts.Store.SaveJournal(j); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		counts["journals"]++
	}
	writeJSON(w, counts)
}
