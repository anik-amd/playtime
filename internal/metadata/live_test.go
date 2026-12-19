package metadata

import (
	"context"
	"os"
	"testing"

	"playtime/internal/app"
)

func liveClient(t *testing.T) *Client {
	t.Helper()
	if os.Getenv("PLAYTIME_LIVE_STEAM") == "" && os.Getenv("PLAYTIME_LIVE_TGDB") == "" {
		t.Skip("set PLAYTIME_LIVE_STEAM=1 or PLAYTIME_LIVE_TGDB=1 to run live metadata tests")
	}
	key := ""
	if path, err := app.LocalConfigPath(); err == nil {
		if cfg, err := app.LoadConfig(path); err == nil {
			key = cfg.TGDBApiKey
		}
	}
	return New(key)
}

func TestLiveSteamSearchAndDetail(t *testing.T) {
	if os.Getenv("PLAYTIME_LIVE_STEAM") == "" {
		t.Skip("set PLAYTIME_LIVE_STEAM=1 to run")
	}
	c := liveClient(t)
	results, err := c.Search(context.Background(), "hollow knight")
	if err != nil {
		t.Fatalf("live search: %v", err)
	}
	if len(results) == 0 {
		t.Fatal("no steam results")
	}
	first := results[0]
	if first.Source != SourceSteam || first.SourceID <= 0 || first.Name == "" {
		t.Fatalf("result = %+v", first)
	}
	detail, err := c.Detail(context.Background(), SourceSteam, first.SourceID)
	if err != nil {
		t.Fatalf("live detail: %v", err)
	}
	if detail.SourceID != first.SourceID || detail.CoverURL == "" {
		t.Fatalf("detail = %+v", detail)
	}
}

func TestLiveTGDBRetroSearch(t *testing.T) {
	if os.Getenv("PLAYTIME_LIVE_TGDB") == "" {
		t.Skip("set PLAYTIME_LIVE_TGDB=1 to run")
	}
	c := liveClient(t)
	if !c.RetroEnabled() {
		t.Skip("no TheGamesDB key saved in local settings")
	}
	results, err := c.tgdbSearch(context.Background(), "sonic")
	if err != nil {
		t.Fatalf("live tgdb search: %v", err)
	}
	if len(results) == 0 {
		t.Fatal("no tgdb results")
	}
}
