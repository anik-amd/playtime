package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"playtime/internal/app"
	"playtime/internal/store"
)

type testEnv struct {
	t     *testing.T
	h     http.Handler
	st    *store.Store
	cfg   app.Config
	saves int
	auto  []bool
	quit  chan struct{}
}

func newEnv(t *testing.T) *testEnv {
	t.Helper()
	st, err := store.Open(t.TempDir(), "dev-test")
	if err != nil {
		t.Fatal(err)
	}
	env := &testEnv{t: t, st: st, cfg: app.DefaultConfig(), quit: make(chan struct{}, 1)}
	env.h = New(Options{
		Store:     st,
		Config:    func() app.Config { return env.cfg },
		CoversDir: t.TempDir(),
		Save: func(c app.Config) error {
			env.cfg = c
			env.saves++
			return nil
		},
		Autostart: func(on bool) error {
			env.auto = append(env.auto, on)
			return nil
		},
		PickExe: func() (string, error) { return `C:\Games\Test\test.exe`, nil },
		Quit:    func() { env.quit <- struct{}{} },
	}).Handler()
	return env
}

func (e *testEnv) do(method, path string, body any) *httptest.ResponseRecorder {
	e.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			e.t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	return rec
}

func (e *testEnv) decode(rec *httptest.ResponseRecorder, v any) {
	e.t.Helper()
	if rec.Code != http.StatusOK {
		e.t.Fatalf("status %d: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), v); err != nil {
		e.t.Fatal(err)
	}
}

func TestGameSessionJournalFlow(t *testing.T) {
	env := newEnv(t)
	rec := env.do("POST", "/api/games", map[string]any{"name": "  "})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("blank name status = %d", rec.Code)
	}
	var created GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Hades", "installed": true, "rating": 4}), &created)
	if created.ID == "" || created.Name != "Hades" || !created.Installed || created.Rating != 4 {
		t.Fatalf("created = %+v", created)
	}
	start := time.Date(2026, 12, 1, 18, 0, 0, 0, time.UTC)
	var seg store.Segment
	env.decode(env.do("POST", "/api/games/"+created.ID+"/sessions", map[string]any{"start": start, "seconds": 600}), &seg)
	if seg.Seconds != 600 || seg.Source != store.SourceManual || !seg.End.Equal(start.Add(10*time.Minute)) {
		t.Fatalf("seg = %+v", seg)
	}
	env.decode(env.do("POST", "/api/games/"+created.ID+"/sessions", map[string]any{"start": start, "seconds": 300, "source": "backfill"}), &seg)
	var entry store.JournalEntry
	env.decode(env.do("POST", "/api/games/"+created.ID+"/journal", map[string]any{"title": "Run 1", "body": "Won"}), &entry)
	if entry.ID == "" || entry.GameID != created.ID || entry.Title != "Run 1" {
		t.Fatalf("entry = %+v", entry)
	}
	var detail struct {
		Game     GameView             `json:"game"`
		Segments []store.Segment      `json:"segments"`
		Journals []store.JournalEntry `json:"journals"`
	}
	env.decode(env.do("GET", "/api/games/"+created.ID, nil), &detail)
	if detail.Game.TotalSeconds != 900 || detail.Game.SessionCount != 2 || len(detail.Journals) != 1 {
		t.Fatalf("detail = %+v", detail)
	}
	var state struct {
		Games    []GameView     `json:"games"`
		Settings map[string]any `json:"settings"`
	}
	env.decode(env.do("GET", "/api/state", nil), &state)
	if len(state.Games) != 1 || state.Games[0].TotalSeconds != 900 || state.Settings["theme"] != "system" {
		t.Fatalf("state = %+v", state)
	}
	env.decode(env.do("DELETE", "/api/sessions/"+detail.Segments[0].ID, nil), &map[string]bool{})
	env.decode(env.do("DELETE", "/api/journal/"+entry.ID, nil), &map[string]bool{})
	if len(env.st.SegmentsFor(created.ID)) != 1 || len(env.st.JournalsFor(created.ID)) != 0 {
		t.Fatal("delete did not apply")
	}
	env.decode(env.do("DELETE", "/api/games/"+created.ID, nil), &map[string]bool{})
	if rec := env.do("GET", "/api/games/"+created.ID, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("deleted game status = %d", rec.Code)
	}
}

func TestSettingsThemeAndAutostart(t *testing.T) {
	env := newEnv(t)
	if !strings.Contains(env.do("GET", "/", nil).Body.String(), "<html>") {
		t.Fatal("index missing plain html tag")
	}
	var settings map[string]any
	env.decode(env.do("POST", "/api/settings", map[string]any{"theme": "dark"}), &settings)
	if settings["theme"] != "dark" || settings["port"].(float64) != 8080 || env.saves != 1 || len(env.auto) != 0 {
		t.Fatalf("settings = %v saves = %d auto = %v", settings, env.saves, env.auto)
	}
	if !strings.Contains(env.do("GET", "/", nil).Body.String(), `data-theme="dark"`) {
		t.Fatal("dark theme not injected")
	}
	env.decode(env.do("POST", "/api/settings", map[string]any{"theme": "light", "tgdbApiKey": "tgdbkey", "autostart": true}), &settings)
	if settings["theme"] != "light" || settings["tgdbConfigured"] != true || len(env.auto) != 1 || !env.auto[0] {
		t.Fatalf("settings = %v auto = %v", settings, env.auto)
	}
	env.decode(env.do("POST", "/api/settings", map[string]any{"theme": "system", "autostart": true}), &settings)
	if settings["tgdbConfigured"] != true || settings["autostart"] != true || len(env.auto) != 1 {
		t.Fatalf("settings fallback = %v auto = %v", settings, env.auto)
	}
	if strings.Contains(env.do("GET", "/", nil).Body.String(), "data-theme") {
		t.Fatal("system theme should not set data-theme")
	}
	var pub map[string]any
	env.decode(env.do("GET", "/api/settings", nil), &pub)
	if _, leaked := pub["tgdbApiKey"]; leaked || strings.Contains(env.do("GET", "/api/settings", nil).Body.String(), "tgdbkey") {
		t.Fatal("secret leaked through settings endpoint")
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

func TestExportImportRoundTrip(t *testing.T) {
	src := newEnv(t)
	var game GameView
	src.decode(src.do("POST", "/api/games", map[string]any{"name": "Celeste", "installed": true}), &game)
	src.decode(src.do("POST", "/api/games/"+game.ID+"/sessions", map[string]any{"start": time.Now().UTC(), "seconds": 1200}), &store.Segment{})
	src.decode(src.do("POST", "/api/games/"+game.ID+"/journal", map[string]any{"title": "Summit", "body": "Done"}), &store.JournalEntry{})
	exp := src.do("GET", "/api/export", nil)
	if exp.Code != http.StatusOK || !strings.Contains(exp.Header().Get("Content-Disposition"), "playtime-export-") {
		t.Fatalf("export status = %d headers = %v", exp.Code, exp.Header())
	}
	dst := newEnv(t)
	rec := dst.do("POST", "/api/import", json.RawMessage(bytes.TrimSpace(exp.Body.Bytes())))
	var counts map[string]int
	dst.decode(rec, &counts)
	if counts["games"] != 1 || counts["segments"] != 1 || counts["journals"] != 1 {
		t.Fatalf("counts = %v", counts)
	}
	dst.decode(dst.do("POST", "/api/import", json.RawMessage(bytes.TrimSpace(exp.Body.Bytes()))), &counts)
	if counts["games"] != 0 || counts["segments"] != 0 || counts["journals"] != 0 {
		t.Fatalf("second import counts = %v", counts)
	}
	if rec := dst.do("POST", "/api/import", map[string]any{"games": "bad"}); rec.Code != http.StatusBadRequest {
		t.Fatalf("bad import status = %d", rec.Code)
	}
}
