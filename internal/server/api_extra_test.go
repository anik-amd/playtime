package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"playtime/internal/metadata"
)

func TestAccentInjectedAndExposed(t *testing.T) {
	env := newEnv(t)
	var settings map[string]any
	env.decode(env.do("POST", "/api/settings", map[string]any{"accent": "mint"}), &settings)
	if settings["accent"] != "mint" {
		t.Fatalf("accent = %v", settings["accent"])
	}
	if !strings.Contains(env.do("GET", "/", nil).Body.String(), `data-accent="mint"`) {
		t.Fatal("accent not injected")
	}
	env.cfg.Accent = `mint" onmouseover="x`
	if strings.Contains(env.do("GET", "/", nil).Body.String(), "onmouseover") {
		t.Fatal("invalid accent injected")
	}
}

func TestQuitEndpoint(t *testing.T) {
	env := newEnv(t)
	env.decode(env.do("POST", "/api/quit", map[string]any{}), &map[string]bool{})
	select {
	case <-env.quit:
	case <-time.After(time.Second):
		t.Fatal("quit callback not invoked")
	}
	req := httptest.NewRequest("POST", "/api/quit", strings.NewReader("{}"))
	req.Header.Set("Content-Type", "text/plain")
	rec := httptest.NewRecorder()
	env.h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("non-json quit status = %d", rec.Code)
	}
}

func TestMetadataSearchPickAndApply(t *testing.T) {
	env := newEnv(t)
	if rec := env.do("GET", "/api/steam/search", nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("missing query status = %d", rec.Code)
	}
	var search struct {
		Results []json.RawMessage `json:"results"`
	}
	env.decode(env.do("GET", "/api/steam/search?q=hollow", nil), &search)
	if len(search.Results) != 0 {
		t.Fatalf("search = %+v", search)
	}
	if rec := env.do("GET", "/api/steam/detail?source=steam&id=abc", nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad detail id status = %d", rec.Code)
	}
	if rec := env.do("GET", "/api/steam/detail?source=steam&id=367520", nil); rec.Code != http.StatusNotImplemented {
		t.Fatalf("detail without client status = %d", rec.Code)
	}
	var picked map[string]any
	env.decode(env.do("POST", "/api/pick-exe", nil), &picked)
	if picked["path"] != `C:\Games\Test\test.exe` || picked["cancelled"] != false {
		t.Fatalf("picked = %v", picked)
	}
	var pickedDir map[string]any
	env.decode(env.do("POST", "/api/pick-folder", nil), &pickedDir)
	if pickedDir["path"] != `C:\Games` || pickedDir["cancelled"] != false {
		t.Fatalf("picked dir = %v", pickedDir)
	}
	var game GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Hollow Knight"}), &game)
	var applied struct {
		Game     GameView `json:"game"`
		CoverErr string   `json:"coverErr"`
	}
	env.decode(env.do("POST", "/api/steam/apply", map[string]any{
		"gameId": game.ID,
		"result": map[string]any{"source": "steam", "sourceId": 367520, "name": "Hollow Knight", "genres": []string{"Adventure"}, "developer": "Team Cherry", "released": "2017-02-24"},
	}), &applied)
	if applied.Game.Metadata.Source != "steam" || applied.Game.Metadata.SourceID != 367520 || applied.Game.Metadata.Developer != "Team Cherry" || applied.CoverErr != "" {
		t.Fatalf("applied = %+v", applied)
	}
	if rec := env.do("POST", "/api/steam/apply", map[string]any{"gameId": "missing", "result": map[string]any{"source": "steam", "sourceId": 1, "name": "X"}}); rec.Code != http.StatusNotFound {
		t.Fatalf("missing game status = %d", rec.Code)
	}
	if rec := env.do("POST", "/api/steam/apply", map[string]any{"gameId": game.ID, "result": map[string]any{}}); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid result status = %d", rec.Code)
	}
	if rec := env.do("POST", "/api/steam/apply", map[string]any{"gameId": game.ID, "result": map[string]any{"source": "igdb", "sourceId": 4, "name": "X"}}); rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown source status = %d", rec.Code)
	}
}

func TestMergeMetadataKeepsCover(t *testing.T) {
	base := metadata.Result{Source: "steam", SourceID: 1, Name: "A"}
	detail := metadata.Result{Source: "steam", SourceID: 1, CoverURL: "https://example.test/y.jpg"}
	got := mergeMetadata(base, detail)
	if got.CoverURL != detail.CoverURL || got.Name != "A" {
		t.Fatalf("merged = %+v", got)
	}
}

func TestRefreshMetadataValidation(t *testing.T) {
	env := newEnv(t)
	if rec := env.do("POST", "/api/games/missing/refresh", map[string]any{}); rec.Code != http.StatusNotFound {
		t.Fatalf("missing game status = %d", rec.Code)
	}
	var game GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Celeste"}), &game)
	if rec := env.do("POST", "/api/games/"+game.ID+"/refresh", map[string]any{}); rec.Code != http.StatusNotImplemented {
		t.Fatalf("refresh without client status = %d", rec.Code)
	}
}

func TestImageProxyRejectsInvalidURL(t *testing.T) {
	env := newEnv(t)
	for _, raw := range []string{"", "http://shared.akamai.steamstatic.com/x.jpg", "https://evil.example/x.jpg"} {
		rec := env.do("GET", "/api/image?url="+raw, nil)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("%q: status = %d", raw, rec.Code)
		}
	}
}
