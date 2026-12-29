package server

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"playtime/internal/store"
)

var coverExtensions = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
}

const maxCoverBytes = 6 << 20

func (s *Server) handleUploadCover(w http.ResponseWriter, r *http.Request) {
	g, ok := s.opts.Store.Game(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxCoverBytes+(1<<20))
	file, _, err := r.FormFile("cover")
	if err != nil {
		writeError(w, http.StatusBadRequest, "cover image required")
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxCoverBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid cover image")
		return
	}
	if len(data) == 0 || len(data) > maxCoverBytes {
		writeError(w, http.StatusBadRequest, "cover image must be under 6 MB")
		return
	}
	ext, ok := coverExtensions[http.DetectContentType(data)]
	if !ok {
		writeError(w, http.StatusBadRequest, "cover must be a JPG, PNG, or WebP image")
		return
	}
	name, err := writeCoverFile(s.opts.CoversDir, data, ext)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	g.Metadata.CoverFile = name
	if err := s.opts.Store.SaveGame(g); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	saved, _ := s.opts.Store.Game(g.ID)
	writeJSON(w, gameView(saved, s.opts.Store.SegmentsFor(saved.ID)))
}

func (s *Server) handleRemoveCover(w http.ResponseWriter, r *http.Request) {
	g, ok := s.opts.Store.Game(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "game not found")
		return
	}
	g.Metadata.CoverFile = ""
	if err := s.opts.Store.SaveGame(g); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	saved, _ := s.opts.Store.Game(g.ID)
	writeJSON(w, gameView(saved, s.opts.Store.SegmentsFor(saved.ID)))
}

func writeCoverFile(dir string, data []byte, ext string) (string, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	sum := sha1.Sum(data)
	name := "cover-" + hex.EncodeToString(sum[:])[:12] + ext
	if err := os.WriteFile(filepath.Join(dir, name), data, 0o644); err != nil {
		return "", err
	}
	return name, nil
}

func jsonHasField(raw []byte, field string) bool {
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil {
		return false
	}
	_, ok := fields[field]
	return ok
}

func (s *Server) handleSaveGame(w http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	var g store.Game
	if err := json.Unmarshal(raw, &g); err != nil {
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
		if !jsonHasField(raw, "metadata") {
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
