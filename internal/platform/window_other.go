//go:build !windows

package platform

import "errors"

type Window struct{}

func NewWindow(title, url, dataPath string, debug bool) (*Window, error) {
	return nil, errors.New("window not supported on this platform")
}

func (w *Window) Run() {}

func (w *Window) Close() {}

func (w *Window) Destroy() {}

func (w *Window) Navigate(url string) {}

func (w *Window) Show() {}
