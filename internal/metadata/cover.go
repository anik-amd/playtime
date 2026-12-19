package metadata

import (
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

func validImageID(id string) bool {
	if id == "" || len(id) > 64 {
		return false
	}
	for _, r := range id {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '_' {
			continue
		}
		return false
	}
	return true
}

func (c *Client) CoverURL(imageID string) string {
	if !validImageID(imageID) {
		return ""
	}
	return c.imageURL + imageID + ".jpg"
}

func (c *Client) DownloadCover(ctx context.Context, imageID, dir string) (string, error) {
	if !validImageID(imageID) {
		return "", errors.New("invalid cover image id")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	name := "igdb-" + strings.ToLower(imageID) + ".jpg"
	target := filepath.Join(dir, name)
	if info, err := os.Stat(target); err == nil && info.Size() > 0 {
		return name, nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.CoverURL(imageID), nil)
	if err != nil {
		return "", err
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", errors.New("cover download failed")
	}
	if ct := resp.Header.Get("Content-Type"); ct != "" && !strings.HasPrefix(ct, "image/") {
		return "", errors.New("cover response is not an image")
	}
	tmp, err := os.CreateTemp(dir, "cover-*.tmp")
	if err != nil {
		return "", err
	}
	tmpName := tmp.Name()
	_, copyErr := io.Copy(tmp, io.LimitReader(resp.Body, 6<<20))
	closeErr := tmp.Close()
	if copyErr != nil || closeErr != nil {
		_ = os.Remove(tmpName)
		if copyErr != nil {
			return "", copyErr
		}
		return "", closeErr
	}
	if err := os.Rename(tmpName, target); err != nil {
		_ = os.Remove(tmpName)
		return "", err
	}
	return name, nil
}
