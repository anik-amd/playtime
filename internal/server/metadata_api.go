package server

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"playtime/internal/metadata"
	"playtime/internal/store"
)

func (s *Server) metadataClient() *metadata.Client {
	if s.opts.Metadata == nil {
		return nil
	}
	return s.opts.Metadata()
}

func mergeMetadata(base, detail metadata.Result) metadata.Result {
	if detail.Source == "" {
		return base
	}
	base.Source = detail.Source
	base.SourceID = detail.SourceID
	if detail.Name != "" {
		base.Name = detail.Name
	}
	if detail.Description != "" {
		base.Description = detail.Description
	}
	if len(detail.Genres) > 0 {
		base.Genres = detail.Genres
	}
	if len(detail.Platforms) > 0 {
		base.Platforms = detail.Platforms
	}
	if detail.Developer != "" {
		base.Developer = detail.Developer
	}
	if detail.Publisher != "" {
		base.Publisher = detail.Publisher
	}
	if detail.Released != "" {
		base.Released = detail.Released
	}
	if detail.CoverURL != "" {
		base.CoverURL = detail.CoverURL
	}
	return base
}

func (s *Server) resolveMetadata(ctx context.Context, res metadata.Result) (metadata.Result, error) {
	res.Name = strings.TrimSpace(res.Name)
	if (res.Source != metadata.SourceSteam && res.Source != metadata.SourceTGDB) || res.SourceID <= 0 {
		return metadata.Result{}, errors.New("invalid metadata result")
	}
	if client := s.metadataClient(); client != nil {
		if detail, err := client.Detail(ctx, res.Source, res.SourceID); err == nil {
			res = mergeMetadata(res, detail)
		}
	}
	if res.Name == "" {
		return metadata.Result{}, errors.New("invalid metadata result")
	}
	return res, nil
}

func (s *Server) handleMetadataSearch(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		writeError(w, http.StatusBadRequest, "query required")
		return
	}
	results := []metadata.Result{}
	if client := s.metadataClient(); client != nil {
		found, err := client.Search(r.Context(), query)
		if err != nil {
			writeError(w, http.StatusBadGateway, err.Error())
			return
		}
		results = found
	}
	writeJSON(w, map[string]any{"results": results})
}

func (s *Server) handleMetadataDetail(w http.ResponseWriter, r *http.Request) {
	source := strings.TrimSpace(r.URL.Query().Get("source"))
	id, err := strconv.ParseInt(r.URL.Query().Get("id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid id")
		return
	}
	client := s.metadataClient()
	if client == nil {
		writeError(w, http.StatusNotImplemented, "metadata not available")
		return
	}
	res, err := client.Detail(r.Context(), source, id)
	if err != nil {
		writeError(w, http.StatusBadGateway, err.Error())
		return
	}
	writeJSON(w, res)
}

func (s *Server) handleMetadataApply(w http.ResponseWriter, r *http.Request) {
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
	res, err := s.resolveMetadata(r.Context(), body.Result)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	coverFile, coverErr := s.downloadCover(r.Context(), res.CoverURL)
	g.Metadata = metadataFromResult(res, coverFile)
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
