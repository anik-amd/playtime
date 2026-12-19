//go:build !windows

package platform

import "errors"

type Tray struct{}

func NewTray(tooltip string, pausedFn func() bool, onOpen, onTogglePause, onRestart, onQuit func(), darkFn func() bool) (*Tray, error) {
	return nil, errors.New("tray not supported on this platform")
}

func (t *Tray) SetTooltip(text string) {}

func (t *Tray) Close() {}
