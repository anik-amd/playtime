package app

import (
	"os"
	"path/filepath"
)

const Name = "playtime"

const Version = "0.3.1"

var Channel = "dev"

func LocalDir() (string, error) {
	if base := os.Getenv("LOCALAPPDATA"); base != "" {
		return filepath.Join(base, Name), nil
	}
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, Name), nil
}

func LocalConfigPath() (string, error) {
	dir, err := LocalDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "config.json"), nil
}
