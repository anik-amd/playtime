package metadata

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

var coverHosts = []string{"steamstatic.com", "thegamesdb.net"}

func ValidCoverURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	for _, allowed := range coverHosts {
		if host == allowed || strings.HasSuffix(host, "."+allowed) {
			return true
		}
	}
	return false
}

func coverFileName(coverURL string) string {
	sum := sha1.Sum([]byte(coverURL))
	return "cover-" + hex.EncodeToString(sum[:])[:12] + ".jpg"
}

func (c *Client) DownloadCover(ctx context.Context, coverURL, dir string) (string, error) {
	if !ValidCoverURL(coverURL) {
		return "", errors.New("invalid cover url")
	}
	return c.downloadCover(ctx, coverURL, dir)
}

func (c *Client) DownloadResultCover(ctx context.Context, res Result, dir string) (string, error) {
	if strings.TrimSpace(res.CoverURL) == "" {
		return "", nil
	}
	return c.DownloadCover(ctx, res.CoverURL, dir)
}

func (c *Client) downloadCover(ctx context.Context, coverURL, dir string) (string, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	name := coverFileName(coverURL)
	target := filepath.Join(dir, name)
	if info, err := os.Stat(target); err == nil && info.Size() > 0 {
		return name, nil
	}
	resp, err := c.get(ctx, coverURL)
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
