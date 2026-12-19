package metadata

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestValidCoverURL(t *testing.T) {
	good := []string{
		"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg",
		"https://cdn.thegamesdb.net/images/original/boxart/front/1.jpg",
	}
	bad := []string{
		"",
		"http://shared.akamai.steamstatic.com/x.jpg",
		"https://evil.example.com/x.jpg",
		"https://steamstatic.com.evil.example/x.jpg",
		"https://thegamesdb.net.evil.example/x.jpg",
		"file:///c:/x.jpg",
	}
	for _, raw := range good {
		if !validCoverURL(raw) {
			t.Errorf("expected valid: %s", raw)
		}
	}
	for _, raw := range bad {
		if validCoverURL(raw) {
			t.Errorf("expected invalid: %s", raw)
		}
	}
}

func TestDownloadCoverWritesFileOnce(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path != "/cover.jpg" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("jpegbytes"))
	}))
	t.Cleanup(srv.Close)
	c := New("")
	c.pace = 0
	dir := t.TempDir()
	name, err := c.downloadCover(context.Background(), srv.URL+"/cover.jpg", dir)
	if err != nil {
		t.Fatalf("download: %v", err)
	}
	if !strings.HasPrefix(name, "cover-") || !strings.HasSuffix(name, ".jpg") || len(name) != len("cover-")+12+len(".jpg") {
		t.Fatalf("filename = %q", name)
	}
	if _, err := c.downloadCover(context.Background(), srv.URL+"/cover.jpg", dir); err != nil {
		t.Fatalf("second download: %v", err)
	}
	if hits.Load() != 1 {
		t.Fatalf("existing cover refetched, hits = %d", hits.Load())
	}
}

func TestDownloadCoverRejectsInvalidURLs(t *testing.T) {
	c := New("")
	for _, raw := range []string{"", "http://shared.akamai.steamstatic.com/x.jpg", "https://evil.example/x.jpg"} {
		if _, err := c.DownloadCover(context.Background(), raw, t.TempDir()); err == nil {
			t.Fatalf("expected error for %q", raw)
		}
	}
}

func TestDownloadCoverRejectsNonImage(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write([]byte("<html>"))
	}))
	t.Cleanup(srv.Close)
	c := New("")
	c.pace = 0
	if _, err := c.downloadCover(context.Background(), srv.URL+"/x", t.TempDir()); err == nil {
		t.Fatal("expected non-image error")
	}
}
