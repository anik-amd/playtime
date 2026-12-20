//go:build windows

package platform

import (
	"errors"

	webview2 "github.com/jchv/go-webview2"

	"golang.org/x/sys/windows"
)

type Window struct {
	wv webview2.WebView
}

func NewWindow(title, url, dataPath string, debug bool) (*Window, error) {
	wv := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     debug,
		AutoFocus: true,
		DataPath:  dataPath,
		WindowOptions: webview2.WindowOptions{
			Title:  title,
			Width:  1200,
			Height: 800,
			IconId: 1,
			Center: true,
		},
	})
	if wv == nil {
		return nil, errors.New("webview2 runtime unavailable")
	}
	wv.Navigate(url)
	return &Window{wv: wv}, nil
}

func (w *Window) Run() {
	w.wv.Run()
}

func (w *Window) Close() {
	w.wv.Terminate()
}

func (w *Window) Destroy() {
	w.wv.Destroy()
}

func (w *Window) Navigate(url string) {
	w.wv.Navigate(url)
}

func (w *Window) Show() {
	w.wv.Dispatch(func() {
		hwnd := windows.Handle(uintptr(w.wv.Window()))
		procShowWindow.Call(uintptr(hwnd), swShow)
		procSetForegroundWindow.Call(uintptr(hwnd))
	})
}
