package server

import (
	"encoding/json"
	"io/fs"
	"net/http"
	"strings"
	"time"

	"playtime/internal/app"
	"playtime/internal/metadata"
	"playtime/internal/store"
)

type NowPlaying struct {
	GameID    string    `json:"gameId"`
	Name      string    `json:"name"`
	StartedAt time.Time `json:"startedAt"`
	Seconds   int       `json:"seconds"`
	Idle      bool      `json:"idle"`
}

type Options struct {
	Store     *store.Store
	Config    func() app.Config
	CoversDir string
	Live      func() *NowPlaying
	Save      func(app.Config) error
	Launch    func(gameID string) error
	PickExe   func() (string, error)
	PickDir   func() (string, error)
	Metadata  func() *metadata.Client
	Autostart func(bool) error
	OpenURL   func(string) error
	Quit      func()
}

type Server struct {
	opts Options
}

func New(opts Options) *Server {
	return &Server{opts: opts}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/state", s.handleState)
	mux.HandleFunc("GET /api/games", s.handleGames)
	mux.HandleFunc("POST /api/games", s.handleSaveGame)
	mux.HandleFunc("GET /api/games/{id}", s.handleGame)
	mux.HandleFunc("DELETE /api/games/{id}", s.handleDeleteGame)
	mux.HandleFunc("POST /api/games/{id}/sessions", s.handleAddSession)
	mux.HandleFunc("POST /api/games/{id}/journal", s.handleSaveJournal)
	mux.HandleFunc("POST /api/games/{id}/refresh", s.handleRefreshMetadata)
	mux.HandleFunc("POST /api/games/{id}/cover", s.handleUploadCover)
	mux.HandleFunc("DELETE /api/games/{id}/cover", s.handleRemoveCover)
	mux.HandleFunc("DELETE /api/journal/{id}", s.handleDeleteJournal)
	mux.HandleFunc("DELETE /api/sessions/{id}", s.handleDeleteSession)
	mux.HandleFunc("POST /api/launch", s.handleLaunch)
	mux.HandleFunc("POST /api/open-url", s.handleOpenURL)
	mux.HandleFunc("GET /api/steam/search", s.handleMetadataSearch)
	mux.HandleFunc("GET /api/steam/detail", s.handleMetadataDetail)
	mux.HandleFunc("POST /api/steam/apply", s.handleMetadataApply)
	mux.HandleFunc("POST /api/steam/add", s.handleMetadataAdd)
	mux.HandleFunc("POST /api/pick-exe", s.handlePickExe)
	mux.HandleFunc("POST /api/pick-folder", s.handlePickFolder)
	mux.HandleFunc("GET /api/export", s.handleExport)
	mux.HandleFunc("POST /api/import", s.handleImport)
	mux.HandleFunc("GET /api/settings", s.handleGetSettings)
	mux.HandleFunc("POST /api/settings", s.handleSaveSettings)
	mux.HandleFunc("POST /api/quit", s.handleQuit)
	mux.HandleFunc("GET /api/image", s.handleImage)

	mux.HandleFunc("/covers/", s.handleCover)

	build, err := fs.Sub(webBuild, "build")
	if err != nil {
		panic(err)
	}
	fileServer := http.FileServer(http.FS(build))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			http.NotFound(w, r)
			return
		}
		if r.URL.Path == "/" || !strings.Contains(r.URL.Path, ".") {
			s.serveIndex(w, r)
			return
		}
		fileServer.ServeHTTP(w, r)
	})

	return withSecurity(mux)
}

func withSecurity(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleState(w http.ResponseWriter, r *http.Request) {
	games := s.opts.Store.Games()
	segs := s.opts.Store.Segments()
	journals := s.opts.Store.Journals()
	now := (*NowPlaying)(nil)
	if s.opts.Live != nil {
		now = s.opts.Live()
	}
	writeJSON(w, map[string]any{
		"games":    gameViews(games, segs),
		"journals": journals,
		"segments": segs,
		"now":      now,
		"settings": publicSettings(s.opts.Config()),
	})
}

func (s *Server) handleQuit(w http.ResponseWriter, r *http.Request) {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		writeError(w, http.StatusUnsupportedMediaType, "json body required")
		return
	}
	if s.opts.Quit != nil {
		go s.opts.Quit()
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
