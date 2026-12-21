//go:build !windows

package platform

import "errors"

type Window struct{}

func NewWindow(title, url, dataPath string, debug bool) (*Window, error) {
	return nil, errors.New("window not supported on this platform")
}

func (w *Window) SetBehavior(closeToTray, minimizeToTray, darkTheme func() bool) {}

func (w *Window) Run() {}

func (w *Window) Close() {}

func (w *Window) Destroy() {}

func (w *Window) Navigate(url string) {}

func (w *Window) Show() {}

func (w *Window) Hide() {}

func (w *Window) Toggle() {}

func FocusWindow(title string) bool {
	return false
}
