//go:build windows

package platform

import (
	"errors"
	"sync/atomic"
	"syscall"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"

	"golang.org/x/sys/windows"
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
	procFindWindowW      = user32.NewProc("FindWindowW")
	procDwmSetAttribute  = windows.NewLazySystemDLL("dwmapi.dll").NewProc("DwmSetWindowAttribute")
	windowProcCallback   = syscall.NewCallback(windowProc)
	activeWindow         *Window
)

const dwmwaImmersiveDarkMode = 20

type Window struct {
	wv             webview2.WebView
	oldProc        uintptr
	closeToTray    func() bool
	minimizeToTray func() bool
	darkTheme      func() bool
	forceClose     atomic.Bool
}

func NewWindow(title, url, dataPath string, debug bool) (*Window, error) {
	wv := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     debug,
		AutoFocus: true,
		DataPath:  dataPath,
		WindowOptions: webview2.WindowOptions{
			Title:  title,
			Width:  uint(scale(1200)),
			Height: uint(scale(800)),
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
		if !w.forceClose.Load() && w.closeToTray != nil && w.closeToTray() {
			procShowWindow.Call(hwnd, swHide)
			return 0
		}
	case wmActivate:
		setTitleBarDark(hwnd, uint32(wparam)&0xFFFF == waInactive || (w.darkTheme != nil && w.darkTheme()))
	case wmSize:
		if wparam == sizeMinimized && w.minimizeToTray != nil && w.minimizeToTray() {
			procShowWindow.Call(hwnd, swHide)
		}
	}
	r, _, _ := procCallWindowProc.Call(w.oldProc, hwnd, msg, wparam, lparam)
	return r
}

func setTitleBarDark(hwnd uintptr, dark bool) {
	v := uint32(0)
	if dark {
		v = 1
	}
	procDwmSetAttribute.Call(hwnd, dwmwaImmersiveDarkMode, uintptr(unsafe.Pointer(&v)), unsafe.Sizeof(v))
}

func (w *Window) SetBehavior(closeToTray, minimizeToTray, darkTheme func() bool) {
	w.closeToTray = closeToTray
	w.minimizeToTray = minimizeToTray
	w.darkTheme = darkTheme
}

func (w *Window) Run() {
	w.wv.Run()
}

func (w *Window) Close() {
	w.forceClose.Store(true)
	w.wv.Dispatch(func() {
		procPostMessageW.Call(uintptr(w.wv.Window()), wmClose, 0, 0)
	})
}

func FocusWindow(title string) bool {
	titlePtr, err := windows.UTF16PtrFromString(title)
	if err != nil {
		return false
	}
	hwnd, _, _ := procFindWindowW.Call(0, uintptr(unsafe.Pointer(titlePtr)))
	if hwnd == 0 {
		return false
	}
	procShowWindow.Call(hwnd, swRestore)
	procSetForegroundWindow.Call(hwnd)
	return true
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
