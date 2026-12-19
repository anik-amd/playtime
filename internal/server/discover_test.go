package server

import (
	"net/http"
	"testing"

	"playtime/internal/store"
)

type addResponse struct {
	Game     GameView `json:"game"`
	Already  bool     `json:"already"`
	CoverErr string   `json:"coverErr"`
}

func TestMetadataAddCreatesGameWithChosenStatus(t *testing.T) {
	env := newEnv(t)
	var added addResponse
	env.decode(env.do("POST", "/api/steam/add", map[string]any{
		"status": "wishlist",
		"result": map[string]any{
			"source": "steam", "sourceId": 1020, "name": "  Hollow Knight  ", "genres": []string{"Adventure"},
			"platforms": []string{"Windows"}, "developer": "Team Cherry", "publisher": "Team Cherry",
			"released": "2017-02-02",
		},
	}), &added)
	g := added.Game
	if g.ID == "" || g.Name != "Hollow Knight" || g.Status != store.StatusWishlist || g.Installed {
		t.Fatalf("added = %+v", g)
	}
	if g.Metadata.Source != "steam" || g.Metadata.SourceID != 1020 || g.Metadata.Developer != "Team Cherry" || g.Metadata.Released != "2017-02-02" {
		t.Fatalf("metadata = %+v", g.Metadata)
	}
	if added.Already || added.CoverErr != "" || g.CreatedAt.IsZero() {
		t.Fatalf("response = %+v", added)
	}

	var dup addResponse
	env.decode(env.do("POST", "/api/steam/add", map[string]any{
		"status": "playing",
		"result": map[string]any{"source": "steam", "sourceId": 1020, "name": "Hollow Knight"},
	}), &dup)
	if !dup.Already || dup.Game.ID != g.ID || dup.Game.Status != store.StatusWishlist {
		t.Fatalf("duplicate = %+v", dup)
	}
	if len(env.st.Games()) != 1 {
		t.Fatalf("games = %d", len(env.st.Games()))
	}

	var otherSource addResponse
	env.decode(env.do("POST", "/api/steam/add", map[string]any{
		"result": map[string]any{"source": "tgdb", "sourceId": 1020, "name": "Hollow Knight"},
	}), &otherSource)
	if otherSource.Already || otherSource.Game.ID == g.ID {
		t.Fatalf("same id from another source should be new: %+v", otherSource)
	}

	var withExe addResponse
	env.decode(env.do("POST", "/api/steam/add", map[string]any{
		"exePath":      `C:\Games\Celeste\Celeste.exe`,
		"titlePattern": `(?i)celeste`,
		"result":       map[string]any{"source": "steam", "sourceId": 504230, "name": "Celeste"},
	}), &withExe)
	if withExe.Game.ExePath != `C:\Games\Celeste\Celeste.exe` || withExe.Game.TitlePattern != `(?i)celeste` || !withExe.Game.Installed {
		t.Fatalf("exe add = %+v", withExe.Game)
	}
}

func TestMetadataAddDefaultsStatusAndValidates(t *testing.T) {
	env := newEnv(t)
	var added addResponse
	env.decode(env.do("POST", "/api/steam/add", map[string]any{
		"result": map[string]any{"source": "steam", "sourceId": 42, "name": "Celeste"},
	}), &added)
	if added.Game.Status != store.StatusWishlist {
		t.Fatalf("default status = %q", added.Game.Status)
	}
	for _, status := range []string{"playing", "completed", "paused", "abandoned"} {
		var res addResponse
		env.decode(env.do("POST", "/api/steam/add", map[string]any{
			"status": status,
			"result": map[string]any{"source": "steam", "sourceId": map[string]int64{"playing": 1, "completed": 2, "paused": 3, "abandoned": 4}[status], "name": "Game " + status},
		}), &res)
		if string(res.Game.Status) != status {
			t.Fatalf("status = %q, want %q", res.Game.Status, status)
		}
	}
	if rec := env.do("POST", "/api/steam/add", map[string]any{"status": "bogus", "result": map[string]any{"source": "steam", "sourceId": 9, "name": "X"}}); rec.Code != http.StatusBadRequest {
		t.Fatalf("bogus status code = %d", rec.Code)
	}
	if rec := env.do("POST", "/api/steam/add", map[string]any{"status": "playing", "result": map[string]any{"source": "steam", "sourceId": 0, "name": ""}}); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid result code = %d", rec.Code)
	}
	if rec := env.do("POST", "/api/steam/add", map[string]any{"status": "playing"}); rec.Code != http.StatusBadRequest {
		t.Fatalf("empty body code = %d", rec.Code)
	}
}
