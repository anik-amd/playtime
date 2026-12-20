package server

import (
	"encoding/json"
	"net/http"

	"playtime/internal/app"
)

func (s *Server) handleGetSettings(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, publicSettings(s.opts.Config()))
}

func (s *Server) handleSaveSettings(w http.ResponseWriter, r *http.Request) {
	var incoming app.Config
	if err := json.NewDecoder(r.Body).Decode(&incoming); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	current := s.opts.Config()
	if incoming.TGDBApiKey == "" {
		incoming.TGDBApiKey = current.TGDBApiKey
	}
	if incoming.Port == 0 {
		incoming.Port = current.Port
	}
	if incoming.IdleSeconds <= 0 {
		incoming.IdleSeconds = current.IdleSeconds
	}
	if incoming.GraceSeconds < 0 {
		incoming.GraceSeconds = current.GraceSeconds
	}
	if incoming.PollMilliseconds <= 0 {
		incoming.PollMilliseconds = current.PollMilliseconds
	}
	if incoming.Ignore == nil {
		incoming.Ignore = current.Ignore
	}
	if incoming.Theme == "" {
		incoming.Theme = current.Theme
	}
	if incoming.CloseAction != "tray" && incoming.CloseAction != "quit" {
		incoming.CloseAction = current.CloseAction
	}
	if s.opts.Save != nil {
		if err := s.opts.Save(incoming); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	if incoming.Autostart != current.Autostart && s.opts.Autostart != nil {
		if err := s.opts.Autostart(incoming.Autostart); err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
	}
	writeJSON(w, publicSettings(incoming))
}

func publicSettings(c app.Config) map[string]any {
	return map[string]any{
		"theme":            c.Theme,
		"port":             c.Port,
		"idleSeconds":      c.IdleSeconds,
		"graceSeconds":     c.GraceSeconds,
		"pollMilliseconds": c.PollMilliseconds,
		"autostart":        c.Autostart,
		"paused":           c.Paused,
		"dataDir":          c.DataDir,
		"tgdbConfigured":   c.TGDBApiKey != "",
		"accent":           c.Accent,
		"closeAction":      c.CloseAction,
		"minimizeToTray":   c.MinimizeToTray,
		"version":          app.Version,
		"channel":          app.Channel,
	}
}
