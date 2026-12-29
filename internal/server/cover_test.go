package server

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func uploadCover(t *testing.T, env *testEnv, path, name string, data []byte, v any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, err := mw.CreateFormFile("cover", name)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fw.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := mw.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", path, &buf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rec := httptest.NewRecorder()
	env.h.ServeHTTP(rec, req)
	if rec.Code == http.StatusOK && v != nil {
		if err := json.Unmarshal(rec.Body.Bytes(), v); err != nil {
			t.Fatal(err)
		}
	}
	return rec
}

func TestGameCoverUploadReplaceAndRemove(t *testing.T) {
	env := newEnv(t)
	var created GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Rock Bottom", "metadata": map[string]any{"description": "Mine"}}), &created)

	png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 64)...)
	var uploaded GameView
	if rec := uploadCover(t, env, "/api/games/"+created.ID+"/cover", "cover.png", png, &uploaded); rec.Code != http.StatusOK {
		t.Fatalf("upload status %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.HasPrefix(uploaded.Metadata.CoverFile, "cover-") || !strings.HasSuffix(uploaded.Metadata.CoverFile, ".png") {
		t.Fatalf("coverFile = %q", uploaded.Metadata.CoverFile)
	}
	if uploaded.Metadata.Description != "Mine" {
		t.Fatalf("metadata clobbered: %+v", uploaded.Metadata)
	}
	if _, err := os.Stat(filepath.Join(env.covers, uploaded.Metadata.CoverFile)); err != nil {
		t.Fatalf("cover file: %v", err)
	}
	if rec := env.do("GET", "/covers/"+uploaded.Metadata.CoverFile, nil); rec.Code != http.StatusOK || rec.Body.Len() != len(png) {
		t.Fatalf("cover serve = %d", rec.Code)
	}
	if rec := uploadCover(t, env, "/api/games/"+created.ID+"/cover", "cover.txt", []byte("<html>nope</html>"), nil); rec.Code != http.StatusBadRequest {
		t.Fatalf("text upload status = %d", rec.Code)
	}
	var replaced GameView
	if rec := uploadCover(t, env, "/api/games/"+created.ID+"/cover", "cover.jpg", []byte("\xff\xd8\xff\xe0jpeg"), &replaced); rec.Code != http.StatusOK {
		t.Fatalf("jpeg upload status %d", rec.Code)
	}
	if replaced.Metadata.CoverFile == uploaded.Metadata.CoverFile || !strings.HasSuffix(replaced.Metadata.CoverFile, ".jpg") {
		t.Fatalf("replaced coverFile = %q", replaced.Metadata.CoverFile)
	}
	var removed GameView
	env.decode(env.do("DELETE", "/api/games/"+created.ID+"/cover", nil), &removed)
	if removed.Metadata.CoverFile != "" || removed.Metadata.Description != "Mine" {
		t.Fatalf("removed metadata = %+v", removed.Metadata)
	}
	if rec := uploadCover(t, env, "/api/games/nope/cover", "cover.png", png, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("missing game status = %d", rec.Code)
	}
}

func TestSaveGameKeepsOrClearsMetadataByPresence(t *testing.T) {
	env := newEnv(t)
	var created GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Hades", "metadata": map[string]any{
		"source": "steam", "sourceId": 1145360, "developer": "Supergiant", "coverFile": "cover-abc.jpg",
	}}), &created)
	var edited GameView
	env.decode(env.do("POST", "/api/games", map[string]any{
		"id": created.ID, "name": "Hades", "metadata": map[string]any{"source": "steam", "sourceId": 1145360, "description": "Manual notes"},
	}), &edited)
	if edited.Metadata.Description != "Manual notes" || edited.Metadata.CoverFile != "" || edited.Metadata.Developer != "" {
		t.Fatalf("edited metadata = %+v", edited.Metadata)
	}
	var omitted GameView
	var second GameView
	env.decode(env.do("POST", "/api/games", map[string]any{"name": "Celeste", "metadata": map[string]any{
		"source": "steam", "sourceId": 504230, "coverFile": "cover-def.jpg",
	}}), &second)
	env.decode(env.do("POST", "/api/games", map[string]any{"id": second.ID, "name": "Celeste Classic"}), &omitted)
	if omitted.Metadata.Source != "steam" || omitted.Metadata.CoverFile != "cover-def.jpg" {
		t.Fatalf("omitted metadata = %+v", omitted.Metadata)
	}
}
