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
	t      *testing.T
	h      http.Handler
	st     *store.Store
	cfg    app.Config
	saves  int
	auto   []bool
	opened []string
	covers string
	quit   chan struct{}
}

func newEnv(t *testing.T) *testEnv {
	t.Helper()
	st, err := store.Open(t.TempDir(), "dev-test")
	if err != nil {
		t.Fatal(err)
	}
	env := &testEnv{t: t, st: st, cfg: app.DefaultConfig(), covers: t.TempDir(), quit: make(chan struct{}, 1)}
	env.h = New(Options{
		Store:     st,
		Config:    func() app.Config { return env.cfg },
		CoversDir: env.covers,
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
		PickDir: func() (string, error) { return `C:\Games`, nil },
		OpenURL: func(u string) error { env.opened = append(env.opened, u); return nil },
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

func TestOpenURLOnlyAllowsHTTP(t *testing.T) {
	env := newEnv(t)
	env.decode(env.do("POST", "/api/open-url", map[string]any{"url": "https://github.com/anik-amd/playtime"}), &map[string]bool{})
	if len(env.opened) != 1 || env.opened[0] != "https://github.com/anik-amd/playtime" {
		t.Fatalf("opened = %v", env.opened)
	}
	for _, raw := range []string{"", "file:///C:/Windows/System32/cmd.exe", "javascript:alert(1)", "mailto:a@b.c", "not a url"} {
		if rec := env.do("POST", "/api/open-url", map[string]any{"url": raw}); rec.Code != http.StatusBadRequest {
			t.Fatalf("url %q status = %d, want 400", raw, rec.Code)
		}
	}
	if len(env.opened) != 1 {
		t.Fatalf("invalid urls were opened: %v", env.opened)
	}
}

func TestFirstSessionSetsGameStartedAt(t *testing.T) {
	env := newEnv(t)
	var created GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Milki Delivery"}), &created)
	if created.StartedAt != nil {
		t.Fatalf("new game startedAt = %v", created.StartedAt)
	}
	start := time.Date(2026, 12, 14, 18, 30, 0, 0, time.UTC)
	env.decode(env.do("POST", "/api/games/"+created.ID+"/sessions", map[string]any{"start": start, "seconds": 2700, "source": "backfill"}), &store.Segment{})
	g, _ := env.st.Game(created.ID)
	if g.StartedAt == nil || !g.StartedAt.Equal(start) {
		t.Fatalf("startedAt = %v, want %v", g.StartedAt, start)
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
	if len(env.st.SegmentsFor(created.ID)) != 0 || len(env.st.JournalsFor(created.ID)) != 0 {
		t.Fatal("game children were not deleted")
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
