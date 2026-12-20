//go:build windows

package platform

import (
	"errors"
	"syscall"

	webview2 "github.com/jchv/go-webview2"
)

const (
	gwlpWndProc   = ^uintptr(3)
	wmSize        = 0x0005
	sizeMinimized = 1
	swRestore     = 9
)

var (
	procSetWindowLongPtr = user32.NewProc("SetWindowLongPtrW")
	procCallWindowProc   = user32.NewProc("CallWindowProcW")
	procIsIconic         = user32.NewProc("IsIconic")
	procIsWindowVisible  = user32.NewProc("IsWindowVisible")
	windowProcCallback   = syscall.NewCallback(windowProc)
	activeWindow         *Window
)

type Window struct {
	wv             webview2.WebView
	oldProc        uintptr
	closeToTray    func() bool
	minimizeToTray func() bool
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
	w := &Window{wv: wv}
	activeWindow = w
	wv.Dispatch(func() {
		hwnd := uintptr(wv.Window())
		old, _, _ := procSetWindowLongPtr.Call(hwnd, gwlpWndProc, windowProcCallback)
		w.oldProc = old
	})
	return w, nil
}

func windowProc(hwnd, msg, wparam, lparam uintptr) uintptr {
	w := activeWindow
	if w == nil || w.oldProc == 0 {
		r, _, _ := procDefWindowProcW.Call(hwnd, msg, wparam, lparam)
		return r
	}
	switch msg {
	case wmClose:
		if w.closeToTray != nil && w.closeToTray() {
			procShowWindow.Call(hwnd, swHide)
			return 0
		}
	case wmSize:
		if wparam == sizeMinimized && w.minimizeToTray != nil && w.minimizeToTray() {
			procShowWindow.Call(hwnd, swHide)
		}
	}
	r, _, _ := procCallWindowProc.Call(w.oldProc, hwnd, msg, wparam, lparam)
	return r
}

func (w *Window) SetBehavior(closeToTray, minimizeToTray func() bool) {
	w.closeToTray = closeToTray
	w.minimizeToTray = minimizeToTray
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
		hwnd := uintptr(w.wv.Window())
		iconic, _, _ := procIsIconic.Call(hwnd)
		if iconic != 0 {
			procShowWindow.Call(hwnd, swRestore)
		}
		procShowWindow.Call(hwnd, swShow)
		procSetForegroundWindow.Call(hwnd)
	})
}

func (w *Window) Hide() {
	w.wv.Dispatch(func() {
		procShowWindow.Call(uintptr(w.wv.Window()), swHide)
	})
}

func (w *Window) Toggle() {
	w.wv.Dispatch(func() {
		hwnd := uintptr(w.wv.Window())
		visible, _, _ := procIsWindowVisible.Call(hwnd)
		iconic, _, _ := procIsIconic.Call(hwnd)
		if visible != 0 && iconic == 0 {
			procShowWindow.Call(hwnd, swHide)
			return
		}
		if iconic != 0 {
			procShowWindow.Call(hwnd, swRestore)
		}
		procShowWindow.Call(hwnd, swShow)
		procSetForegroundWindow.Call(hwnd)
	})
}
