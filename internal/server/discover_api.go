package server

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"playtime/internal/metadata"
	"playtime/internal/store"
)

func metadataFromResult(res metadata.Result, coverFile string) store.Metadata {
	return store.Metadata{
		Source:      res.Source,
		SourceID:    res.SourceID,
		Description: res.Description,
		Genres:      res.Genres,
		Platforms:   res.Platforms,
		Developer:   res.Developer,
		Publisher:   res.Publisher,
		Released:    res.Released,
		CoverFile:   coverFile,
	}
}

func (s *Server) resolveCover(ctx context.Context, res metadata.Result) (string, string) {
	client := s.metadataClient()
	if client == nil {
		return "", ""
	}
	lastErr := ""
	if res.CoverURL != "" {
		name, err := client.DownloadCover(ctx, res.CoverURL, s.opts.CoversDir)
		if err == nil {
			return name, ""
		}
		lastErr = err.Error()
	}
	other := metadata.SourceTGDB
	if res.Source == metadata.SourceTGDB {
		other = metadata.SourceSteam
	}
	results, err := client.Search(ctx, res.Name)
	if err != nil {
		return "", lastErr
	}
	for _, candidate := range results {
		if candidate.Source != other {
			continue
		}
		if detail, err := client.Detail(ctx, candidate.Source, candidate.SourceID); err == nil {
			candidate = mergeMetadata(candidate, detail)
		}
		if candidate.CoverURL == "" {
			continue
		}
		name, err := client.DownloadCover(ctx, candidate.CoverURL, s.opts.CoversDir)
		if err == nil {
			return name, ""
		}
		lastErr = err.Error()
	}
	return "", lastErr
}

func validAddStatus(status store.GameStatus) bool {
	switch status {
	case store.StatusWishlist, store.StatusPlaying, store.StatusCompleted, store.StatusPaused, store.StatusAbandoned:
		return true
	}
	return false
}

func (s *Server) handleMetadataAdd(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Result       metadata.Result  `json:"result"`
		Status       store.GameStatus `json:"status"`
		ExePath      string           `json:"exePath"`
		TitlePattern string           `json:"titlePattern"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	res, err := s.resolveMetadata(r.Context(), body.Result)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if body.Status == "" {
		body.Status = store.StatusWishlist
	}
	if !validAddStatus(body.Status) {
		writeError(w, http.StatusBadRequest, "invalid status")
		return
	}
	for _, g := range s.opts.Store.Games() {
		if g.Metadata.Source == res.Source && g.Metadata.SourceID == res.SourceID {
			writeJSON(w, map[string]any{
				"game":     gameView(g, s.opts.Store.SegmentsFor(g.ID)),
				"already":  true,
				"coverErr": "",
			})
			return
		}
	}
	coverFile, coverErr := s.resolveCover(r.Context(), res)
	exePath := strings.TrimSpace(body.ExePath)
	g := store.Game{
		ID:           store.NewID(),
		Name:         res.Name,
		Status:       body.Status,
		CreatedAt:    time.Now().UTC(),
		ExePath:      exePath,
		TitlePattern: strings.TrimSpace(body.TitlePattern),
		Installed:    exePath != "",
		Metadata:     metadataFromResult(res, coverFile),
	}
	if err := s.opts.Store.SaveGame(g); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	saved, _ := s.opts.Store.Game(g.ID)
	writeJSON(w, map[string]any{
		"game":     gameView(saved, s.opts.Store.SegmentsFor(saved.ID)),
		"already":  false,
		"coverErr": coverErr,
	})
}
