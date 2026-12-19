package metadata

import (
	"context"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
)

func TestSearchIncludesRetroResultsWhenKeyConfigured(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/storesearch":
			_, _ = w.Write([]byte(`{"items": []}`))
		case "/tgdb/v1/Games/ByGameName":
			if r.URL.Query().Get("apikey") != "tgdb-test-key" || r.URL.Query().Get("name") != "sonic" {
				t.Errorf("bad tgdb query: %s", r.URL.RawQuery)
			}
			_, _ = w.Write([]byte(`{"code": 200, "data": {"count": 2, "games": [
				{"id": 53, "game_title": "Sonic the Hedgehog", "release_date": "1991-06-23", "platform": 18},
				{"id": 0, "game_title": "Broken"}
			]}, "include": {
				"boxart": {"base_url": {"original": "https://cdn.thegamesdb.net/images/original/"}, "data": {"53": [
					{"id": 1, "type": "fanart", "side": "front", "filename": "fanart/front/53.jpg"},
					{"id": 2, "type": "boxart", "side": "back", "filename": "boxart/back/53.jpg"},
					{"id": 3, "type": "boxart", "side": "front", "filename": "boxart/front/53-1.jpg"}
				]}},
				"platform": {"data": {"18": {"id": 18, "name": "Sega Genesis"}}}
			}}`))
		default:
			http.NotFound(w, r)
		}
	})
	results, err := c.Search(context.Background(), "sonic")
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if len(results) != 1 {
		t.Fatalf("results = %d", len(results))
	}
	r := results[0]
	if r.Source != SourceTGDB || r.SourceID != 53 || r.Name != "Sonic the Hedgehog" || r.Released != "1991-06-23" {
		t.Fatalf("result = %+v", r)
	}
	if len(r.Platforms) != 1 || r.Platforms[0] != "Sega Genesis" {
		t.Fatalf("platforms = %v", r.Platforms)
	}
	if r.CoverURL != "https://cdn.thegamesdb.net/images/original/boxart/front/53-1.jpg" {
		t.Fatalf("cover = %q", r.CoverURL)
	}
}

func TestSearchSkipsRetroWithoutKey(t *testing.T) {
	var tgdbHits atomic.Int32
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/tgdb/") {
			tgdbHits.Add(1)
		}
		_, _ = w.Write([]byte(`{"items": []}`))
	})
	c.tgdbKey = ""
	if _, err := c.Search(context.Background(), "mario"); err != nil {
		t.Fatalf("search: %v", err)
	}
	if tgdbHits.Load() != 0 {
		t.Fatalf("tgdb hits = %d", tgdbHits.Load())
	}
	if c.RetroEnabled() {
		t.Fatal("retro should be disabled without a key")
	}
}

func TestSearchHidesRetroErrors(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/storesearch" {
			_, _ = w.Write([]byte(`{"items": [{"type": "app", "name": "Celeste", "id": 504230, "platforms": {"windows": true}}]}`))
			return
		}
		http.Error(w, "forbidden", http.StatusForbidden)
	})
	results, err := c.Search(context.Background(), "celeste")
	if err != nil {
		t.Fatalf("search should not fail: %v", err)
	}
	if len(results) != 1 || results[0].Source != SourceSteam {
		t.Fatalf("results = %+v", results)
	}
}

func TestTGDBDetailByID(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/tgdb/v1/Games/ByGameID" || r.URL.Query().Get("id") != "53" {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write([]byte(`{"code": 200, "data": {"count": 1, "games": [
			{"id": 53, "game_title": "Sonic the Hedgehog", "release_date": "1991-06-23", "platform": 18}
		]}, "include": {"platform": {"data": {"18": {"id": 18, "name": "Sega Genesis"}}}}}`))
	})
	res, err := c.Detail(context.Background(), SourceTGDB, 53)
	if err != nil {
		t.Fatalf("detail: %v", err)
	}
	if res.Source != SourceTGDB || res.SourceID != 53 || res.Name != "Sonic the Hedgehog" || res.Released != "1991-06-23" {
		t.Fatalf("result = %+v", res)
	}
	if len(res.Platforms) != 1 || res.Platforms[0] != "Sega Genesis" {
		t.Fatalf("platforms = %v", res.Platforms)
	}
}

func TestTGDBDetailRequiresKey(t *testing.T) {
	c := New("")
	if _, err := c.Detail(context.Background(), SourceTGDB, 53); err == nil {
		t.Fatal("expected key error")
	}
}
