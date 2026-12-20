package server

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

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
	coverFile, coverErr := s.resolveCover(r.Context(), res)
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

func resultFromGame(g store.Game) metadata.Result {
	return metadata.Result{
		Source:      g.Metadata.Source,
		SourceID:    g.Metadata.SourceID,
		Name:        g.Name,
		Description: g.Metadata.Description,
		Genres:      g.Metadata.Genres,
		Platforms:   g.Metadata.Platforms,
		Developer:   g.Metadata.Developer,
		Publisher:   g.Metadata.Publisher,
		Released:    g.Metadata.Released,
	}
}

func (s *Server) handleRefreshMetadata(w http.ResponseWriter, r *http.Request) {
	g, ok := s.opts.Store.Game(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	client := s.metadataClient()
	if client == nil {
		writeError(w, http.StatusNotImplemented, "metadata not available")
		return
	}
	res := resultFromGame(g)
	if res.Source == "" || res.SourceID == 0 {
		results, err := client.Search(r.Context(), g.Name)
		if err != nil {
			writeError(w, http.StatusBadGateway, err.Error())
			return
		}
		if len(results) == 0 {
			writeError(w, http.StatusNotFound, "no metadata found")
			return
		}
		res = mergeMetadata(res, results[0])
	}
	if detail, err := client.Detail(r.Context(), res.Source, res.SourceID); err == nil {
		res = mergeMetadata(res, detail)
	} else if results, err := client.Search(r.Context(), res.Name); err == nil && len(results) > 0 {
		res = mergeMetadata(res, results[0])
		if detail, err := client.Detail(r.Context(), res.Source, res.SourceID); err == nil {
			res = mergeMetadata(res, detail)
		}
	}
	coverFile, coverErr := s.resolveCover(r.Context(), res)
	g.Metadata = metadataFromResult(res, coverFile)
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
		writeJSON(w, map[string]any{"path": "", "cancelled": true, "error": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"path": path, "cancelled": false})
}

func (s *Server) handlePickFolder(w http.ResponseWriter, r *http.Request) {
	if s.opts.PickDir == nil {
		writeError(w, http.StatusNotImplemented, "folder picker not available")
		return
	}
	path, err := s.opts.PickDir()
	if err != nil {
		writeJSON(w, map[string]any{"path": "", "cancelled": true, "error": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"path": path, "cancelled": false})
}
