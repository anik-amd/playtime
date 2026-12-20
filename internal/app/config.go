package app

import (
	"encoding/json"
	"os"
	"path/filepath"
)

type Theme string

const (
	ThemeSystem Theme = "system"
	ThemeLight  Theme = "light"
	ThemeDark   Theme = "dark"
)

type Config struct {
	Theme            Theme    `json:"theme"`
	Port             int      `json:"port"`
	IdleSeconds      int      `json:"idleSeconds"`
	GraceSeconds     int      `json:"graceSeconds"`
	PollMilliseconds int      `json:"pollMilliseconds"`
	Autostart        bool     `json:"autostart"`
	Paused           bool     `json:"paused"`
	Ignore           []string `json:"ignore"`
	TGDBApiKey       string   `json:"tgdbApiKey"`
	Accent           string   `json:"accent"`
	CloseAction      string   `json:"closeAction"`
	MinimizeToTray   bool     `json:"minimizeToTray"`
	DataDir          string   `json:"dataDir"`
}

func DefaultConfig() Config {
	return Config{
		Theme:            ThemeSystem,
		Port:             8080,
		IdleSeconds:      180,
		GraceSeconds:     60,
		PollMilliseconds: 3000,
		Ignore:           []string{},
		CloseAction:      "quit",
	}
}

func LoadConfig(path string) (Config, error) {
	cfg := DefaultConfig()
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return cfg, nil
		}
		return cfg, err
	}
	if err := json.Unmarshal(data, &cfg); err != nil {
		return DefaultConfig(), err
	}
	if cfg.Port == 0 {
		cfg.Port = 8080
	}
	if cfg.IdleSeconds <= 0 {
		cfg.IdleSeconds = 180
	}
	if cfg.GraceSeconds < 0 {
		cfg.GraceSeconds = 60
	}
	if cfg.PollMilliseconds <= 0 {
		cfg.PollMilliseconds = 3000
	}
	if cfg.Theme == "" {
		cfg.Theme = ThemeSystem
	}
	if cfg.CloseAction != "tray" && cfg.CloseAction != "quit" {
		cfg.CloseAction = "quit"
	}
	return cfg, nil
}

func SaveConfig(path string, cfg Config) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}
