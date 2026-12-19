package server

import (
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"playtime/internal/metadata"
)

func (s *Server) handleImage(w http.ResponseWriter, r *http.Request) {
	raw := r.URL.Query().Get("url")
	if !metadata.ValidCoverURL(raw) {
		writeError(w, http.StatusBadRequest, "invalid image url")
		return
	}
	client := &http.Client{
		Timeout: 15 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if !metadata.ValidCoverURL(req.URL.String()) {
				return errors.New("redirect blocked")
			}
			return nil
		},
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, raw, nil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid image url")
		return
	}
	req.Header.Set("User-Agent", "playtime")
	resp, err := client.Do(req)
	if err != nil {
		writeError(w, http.StatusBadGateway, "image fetch failed")
		return
	}
	defer resp.Body.Close()
	ct := resp.Header.Get("Content-Type")
	if resp.StatusCode != http.StatusOK || !strings.HasPrefix(ct, "image/") {
		writeError(w, http.StatusBadGateway, "image unavailable")
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "private, max-age=86400")
	_, _ = io.Copy(w, io.LimitReader(resp.Body, 6<<20))
}
