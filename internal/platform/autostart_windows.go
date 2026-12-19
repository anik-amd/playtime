//go:build windows

package platform

import (
	"errors"

	"golang.org/x/sys/windows/registry"
)

const (
	autostartKey   = `Software\Microsoft\Windows\CurrentVersion\Run`
	autostartValue = "playtime"
)

func SetAutostart(enabled bool, exePath string) error {
	key, _, err := registry.CreateKey(registry.CURRENT_USER, autostartKey, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer key.Close()
	if !enabled {
		if err := key.DeleteValue(autostartValue); err != nil && !errors.Is(err, registry.ErrNotExist) {
			return err
		}
		return nil
	}
	return key.SetStringValue(autostartValue, `"`+exePath+`" -autostart`)
}

func AutostartCommand() string {
	key, err := registry.OpenKey(registry.CURRENT_USER, autostartKey, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer key.Close()
	value, _, err := key.GetStringValue(autostartValue)
	if err != nil {
		return ""
	}
	return value
}
