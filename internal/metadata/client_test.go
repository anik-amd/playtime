package metadata

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func testClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	c := New("tgdb-test-key")
	c.steamSearchURL = srv.URL + "/storesearch"
	c.steamDetailURL = srv.URL + "/appdetails"
	c.tgdbURL = srv.URL + "/tgdb"
	c.pace = 0
	c.retryDelay = time.Millisecond
	return c
}

func TestSteamSearchParsesResultsAndFiltersNonApps(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/storesearch" {
			http.NotFound(w, r)
			return
		}
		if r.URL.Query().Get("term") != "hades" || r.URL.Query().Get("cc") != "us" || r.URL.Query().Get("l") != "english" {
			t.Errorf("bad query: %s", r.URL.RawQuery)
		}
		_, _ = w.Write([]byte(`{"items": [
			{"type": "app", "name": "  Hades  ", "id": 1145360, "platforms": {"windows": true}},
			{"type": "bundle", "name": "Hades Bundle", "id": 900},
			{"type": "app", "name": "", "id": 901},
			{"type": "app", "name": "Hades II", "id": 1145350, "platforms": {"windows": true, "mac": true}}
		]}`))
	})
	results, err := c.Search(context.Background(), "hades")
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if len(results) != 2 {
		t.Fatalf("results = %d", len(results))
	}
	first := results[0]
	if first.Source != SourceSteam || first.SourceID != 1145360 || first.Name != "Hades" {
		t.Fatalf("first = %+v", first)
	}
	if len(first.Platforms) != 1 || first.Platforms[0] != "Windows" {
		t.Fatalf("platforms = %v", first.Platforms)
	}
	if !strings.HasSuffix(first.CoverURL, "/1145360/library_600x900.jpg") {
		t.Fatalf("cover = %q", first.CoverURL)
	}
}

func TestSteamDetailParsesFields(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/appdetails" || r.URL.Query().Get("appids") != "367520" {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write([]byte(`{"367520": {"success": true, "data": {
			"name": "Hollow Knight", "short_description": "A bug adventure.",
			"developers": ["Team Cherry"], "publishers": ["Team Cherry Sales"],
			"platforms": {"windows": true, "mac": true, "linux": false},
			"genres": [{"id": "25", "description": "Adventure"}, {"id": "1", "description": "Action"}],
			"release_date": {"coming_soon": false, "date": "24 Feb, 2017"}
		}}}`))
	})
	res, err := c.Detail(context.Background(), SourceSteam, 367520)
	if err != nil {
		t.Fatalf("detail: %v", err)
	}
	if res.Source != SourceSteam || res.SourceID != 367520 {
		t.Fatalf("identity = %+v", res)
	}
	if res.Name != "Hollow Knight" || res.Description != "A bug adventure." {
		t.Fatalf("text = %+v", res)
	}
	if res.Developer != "Team Cherry" || res.Publisher != "Team Cherry Sales" {
		t.Fatalf("companies = %+v", res)
	}
	if len(res.Genres) != 2 || res.Genres[0] != "Action" || res.Genres[1] != "Adventure" {
		t.Fatalf("genres = %v", res.Genres)
	}
	if len(res.Platforms) != 2 || res.Platforms[0] != "Windows" || res.Platforms[1] != "macOS" {
		t.Fatalf("platforms = %v", res.Platforms)
	}
	if res.Released != "2017-02-24" {
		t.Fatalf("released = %q", res.Released)
	}
	if !strings.HasSuffix(res.CoverURL, "/367520/library_600x900.jpg") {
		t.Fatalf("cover = %q", res.CoverURL)
	}
}

func TestSteamDetailRejectsBadPayloads(t *testing.T) {
	responses := map[string]string{
		"/app-empty":  `{"1": {"success": true, "data": []}}`,
		"/app-failed": `{"1": {"success": false}}`,
		"/app-miss":   `{}`,
	}
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		body, ok := responses[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write([]byte(body))
	})
	base := strings.TrimSuffix(c.steamSearchURL, "/storesearch")
	for path := range responses {
		c.steamDetailURL = base + path
		if _, err := c.Detail(context.Background(), SourceSteam, 1); err == nil {
			t.Fatalf("%s: expected error", path)
		}
	}
}

func TestDetailRejectsUnknownSource(t *testing.T) {
	c := New("")
	if _, err := c.Detail(context.Background(), "igdb", 1); err == nil {
		t.Fatal("expected unknown source error")
	}
	if _, err := c.Detail(context.Background(), SourceSteam, 0); err == nil {
		t.Fatal("expected invalid id error")
	}
}

func TestSearchRetriesAfter429(t *testing.T) {
	var hits atomic.Int32
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if hits.Add(1) == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		_, _ = w.Write([]byte(`{"items": []}`))
	})
	c.tgdbKey = ""
	if _, err := c.Search(context.Background(), "x"); err != nil {
		t.Fatalf("search: %v", err)
	}
	if hits.Load() != 2 {
		t.Fatalf("hits = %d", hits.Load())
	}
}

func TestSearchRejectsEmptyQuery(t *testing.T) {
	c := New("")
	if _, err := c.Search(context.Background(), "  "); err == nil {
		t.Fatal("expected error for empty query")
	}
}
