package metadata

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func testClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	c := New("cid", "csecret")
	c.tokenURL = srv.URL + "/token"
	c.apiURL = srv.URL + "/games"
	c.imageURL = srv.URL + "/img/"
	return c
}

func TestSearchFetchesTokenAndParsesResults(t *testing.T) {
	var tokenHits, apiHits atomic.Int32
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/token":
			tokenHits.Add(1)
			if r.URL.Query().Get("client_id") != "cid" || r.URL.Query().Get("client_secret") != "csecret" {
				t.Errorf("bad credentials in token request: %s", r.URL.RawQuery)
			}
			if r.URL.Query().Get("grant_type") != "client_credentials" {
				t.Errorf("bad grant type")
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "tok1", "expires_in": 3600})
		case "/games":
			apiHits.Add(1)
			if r.Header.Get("Client-ID") != "cid" || r.Header.Get("Authorization") != "Bearer tok1" {
				t.Errorf("bad api headers: %v", r.Header)
			}
			body := make([]byte, 512)
			n, _ := r.Body.Read(body)
			if !strings.Contains(string(body[:n]), `search "hollow knight"`) {
				t.Errorf("query missing search term: %q", string(body[:n]))
			}
			_, _ = w.Write([]byte(`[
				{"id": 1020, "name": "Hollow Knight", "first_release_date": 1485993600,
				 "genres": [{"name": "Platform"}, {"name": "Adventure"}],
				 "platforms": [{"name": "PC"}],
				 "involved_companies": [
				   {"developer": false, "publisher": true, "company": {"name": "Team Cherry Sales"}},
				   {"developer": true, "publisher": false, "company": {"name": "Team Cherry"}}
				 ],
				 "summary": "A bug adventure.",
				 "cover": {"image_id": "co1abc"}}
			]`))
		default:
			http.NotFound(w, r)
		}
	})

	results, err := c.Search(context.Background(), "hollow knight")
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if len(results) != 1 {
		t.Fatalf("want 1 result, got %d", len(results))
	}
	r := results[0]
	if r.IGDBID != 1020 || r.Name != "Hollow Knight" {
		t.Errorf("bad identity: %+v", r)
	}
	if r.Released != "2017-02-02" {
		t.Errorf("released = %q", r.Released)
	}
	if r.Developer != "Team Cherry" || r.Publisher != "Team Cherry Sales" {
		t.Errorf("companies: dev=%q pub=%q", r.Developer, r.Publisher)
	}
	if len(r.Genres) != 2 || r.Genres[0] != "Adventure" || r.Genres[1] != "Platform" {
		t.Errorf("genres = %v", r.Genres)
	}
	if r.ImageID != "co1abc" {
		t.Errorf("image id = %q", r.ImageID)
	}
	if tokenHits.Load() != 1 || apiHits.Load() != 1 {
		t.Errorf("token hits=%d api hits=%d", tokenHits.Load(), apiHits.Load())
	}
}

func TestSearchCachesTokenAndRefreshesOn401(t *testing.T) {
	var tokenHits, apiHits atomic.Int32
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/token":
			n := tokenHits.Add(1)
			tok := "tok1"
			if n > 1 {
				tok = "tok2"
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"access_token": tok, "expires_in": 3600})
		case "/games":
			apiHits.Add(1)
			if r.Header.Get("Authorization") == "Bearer tok1" && apiHits.Load() >= 3 {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			_, _ = w.Write([]byte(`[]`))
		}
	})

	if _, err := c.Search(context.Background(), "a"); err != nil {
		t.Fatalf("first search: %v", err)
	}
	if _, err := c.Search(context.Background(), "b"); err != nil {
		t.Fatalf("second search: %v", err)
	}
	if tokenHits.Load() != 1 {
		t.Errorf("token should be cached, hits=%d", tokenHits.Load())
	}
	if _, err := c.Search(context.Background(), "c"); err != nil {
		t.Fatalf("third search: %v", err)
	}
	if tokenHits.Load() != 2 || apiHits.Load() != 4 {
		t.Errorf("expected refresh retry: token hits=%d api hits=%d", tokenHits.Load(), apiHits.Load())
	}
}

func TestSearchReportsAPIErrors(t *testing.T) {
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/token" {
			_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "tok", "expires_in": 3600})
			return
		}
		http.Error(w, `{"message":"bad query"}`, http.StatusBadRequest)
	})
	if _, err := c.Search(context.Background(), "x"); err == nil {
		t.Fatal("expected error for 400 response")
	}
}

func TestSearchRejectsEmptyQuery(t *testing.T) {
	c := New("cid", "csecret")
	if _, err := c.Search(context.Background(), "  "); err == nil {
		t.Fatal("expected error for empty query")
	}
}

func TestDownloadCoverWritesFileOnceAndValidatesImageID(t *testing.T) {
	var hits atomic.Int32
	c := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		if r.URL.Path != "/img/co1abc.jpg" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("jpegbytes"))
	})
	dir := t.TempDir()

	name, err := c.DownloadCover(context.Background(), "co1abc", dir)
	if err != nil {
		t.Fatalf("download: %v", err)
	}
	if name != "igdb-co1abc.jpg" {
		t.Errorf("filename = %q", name)
	}
	if _, err := c.DownloadCover(context.Background(), "co1abc", dir); err != nil {
		t.Fatalf("second download: %v", err)
	}
	if hits.Load() != 1 {
		t.Errorf("existing cover should not be fetched again, hits=%d", hits.Load())
	}
	if _, err := c.DownloadCover(context.Background(), "../evil", dir); err == nil {
		t.Error("expected invalid image id error")
	}
	if _, err := c.DownloadCover(context.Background(), "", dir); err == nil {
		t.Error("expected empty image id error")
	}
}
