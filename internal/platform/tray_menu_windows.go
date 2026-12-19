//go:build windows

package platform

import (
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	menuClassName  = "PlaytimeMenuWindow"
	menuWidth      = 232
	menuItemHeight = 38
	menuPad        = 6
	menuSeparator  = 9
	menuTextPad    = 16

	wmActivate      = 0x0006
	wmPaint         = 0x000F
	wmKeyDown       = 0x0100
	wmMouseMove     = 0x0200
	wmMouseActivate = 0x0021
	wmMenuDone      = wmApp + 2

	waInactive  = 0
	maActivate  = 1
	swShow      = 5
	swHide      = 0
	wsPopup     = 0x80000000
	wsExTopmost = 0x00000008
	wsExTool    = 0x00000080
	vkEscape    = 0x1B
	smCXScreen  = 0
	smCYScreen  = 1
)

type menuItem struct {
	label     string
	action    int
	separator bool
}

type menuState struct {
	hwnd    uintptr
	items   []menuItem
	hover   int
	tray    *Tray
	closing bool
}

var (
	menu                    menuState
	menuClassOnce           sync.Once
	menuCallback            = syscall.NewCallback(menuWindowProc)
	procShowWindow          = user32.NewProc("ShowWindow")
	procInvalidateRect      = user32.NewProc("InvalidateRect")
	procSetWindowRgn        = user32.NewProc("SetWindowRgn")
	procSetForegroundWindow = user32.NewProc("SetForegroundWindow")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procSetCapture          = user32.NewProc("SetCapture")
	procReleaseCapture      = user32.NewProc("ReleaseCapture")
	procLoadCursorW         = user32.NewProc("LoadCursorW")
)

func arrowCursor() uintptr {
	c, _, _ := procLoadCursorW.Call(0, 32512)
	return c
}

func ensureMenuClass() {
	menuClassOnce.Do(func() {
		hInstance, _, _ := procGetModuleHandleW.Call(0)
		className, _ := windows.UTF16PtrFromString(menuClassName)
		wc := wndClassExW{
			CbSize:    uint32(unsafe.Sizeof(wndClassExW{})),
			Style:     0x00020000,
			WndProc:   menuCallback,
			Instance:  hInstance,
			Cursor:    arrowCursor(),
			ClassName: className,
		}
		procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
	})
}

func menuSize() (int32, int32) {
	h := int32(menuPad * 2)
	for _, it := range menu.items {
		if it.separator {
			h += menuSeparator
		} else {
			h += menuItemHeight
		}
	}
	return menuWidth, h
}

func menuItemAt(y int32) int {
	pos := int32(menuPad)
	for i, it := range menu.items {
		h := int32(menuItemHeight)
		if it.separator {
			h = menuSeparator
		}
		if y >= pos && y < pos+h {
			if it.separator {
				return -1
			}
			return i
		}
		pos += h
	}
	return -1
}

func hideMenu() {
	if menu.hwnd != 0 {
		hwnd := menu.hwnd
		menu.hwnd = 0
		procReleaseCapture.Call()
		procDestroyWindow.Call(hwnd)
	}
}

func closeMenu(hwnd uintptr, action int) {
	if menu.closing {
		return
	}
	menu.closing = true
	procShowWindow.Call(hwnd, swHide)
	procPostMessageW.Call(hwnd, wmMenuDone, uintptr(action), 0)
}

func runMenuAction(action int) {
	t := menu.tray
	if t == nil {
		return
	}
	switch action {
	case menuOpen:
		if t.onOpen != nil {
			go t.onOpen()
		}
	case menuPause:
		if t.onTogglePause != nil {
			go t.onTogglePause()
		}
	case menuRestart:
		if t.onRestart != nil {
			go t.onRestart()
		}
	case menuQuit:
		if t.onQuit != nil {
			go t.onQuit()
		}
	}
}

func (t *Tray) showMenu(owner uintptr) {
	ensureMenuClass()
	if menu.hwnd != 0 {
		hideMenu()
		return
	}
	pauseLabel := "Pause tracking"
	if t.pausedFn != nil && t.pausedFn() {
		pauseLabel = "Resume tracking"
	}
	menu.items = []menuItem{
		{label: "Open dashboard", action: menuOpen},
		{label: pauseLabel, action: menuPause},
		{separator: true},
		{label: "Restart playtime", action: menuRestart},
		{label: "Quit playtime", action: menuQuit},
	}
	menu.tray = t
	menu.hover = -1
	menu.closing = false
	w, h := menuSize()
	var pt point
	procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	x, y := int32(pt.X), int32(pt.Y)
	sw, _, _ := procGetSystemMetrics.Call(smCXScreen)
	sh, _, _ := procGetSystemMetrics.Call(smCYScreen)
	if x+int32(w) > int32(sw) {
		x = int32(sw) - int32(w)
	}
	if y+int32(h) > int32(sh) {
		y = int32(sh) - int32(h)
	}
	hInstance, _, _ := procGetModuleHandleW.Call(0)
	className, _ := windows.UTF16PtrFromString(menuClassName)
	hwnd, _, _ := procCreateWindowExW.Call(wsExTopmost|wsExTool, uintptr(unsafe.Pointer(className)), 0, wsPopup, uintptr(x), uintptr(y), uintptr(w), uintptr(h), owner, 0, hInstance, 0)
	if hwnd == 0 {
		return
	}
	menu.hwnd = hwnd
	rgn, _, _ := procCreateRoundRectRgn.Call(0, 0, uintptr(w+1), uintptr(h+1), 12, 12)
	procSetWindowRgn.Call(hwnd, rgn, 1)
	procShowWindow.Call(hwnd, swShow)
	procSetForegroundWindow.Call(hwnd)
	procSetCapture.Call(hwnd)
	procInvalidateRect.Call(hwnd, 0, 0)
}

func menuWindowProc(hwnd, msg, wparam, lparam uintptr) uintptr {
	switch msg {
	case wmMouseActivate:
		return maActivate
	case wmActivate:
		if uint32(wparam)&0xFFFF == waInactive {
			closeMenu(hwnd, 0)
		}
		return 0
	case wmMenuDone:
		hideMenu()
		runMenuAction(int(wparam))
		return 0
	case wmMouseMove:
		y := int32(int16(uint16(lparam >> 16)))
		if i := menuItemAt(y); i != menu.hover {
			menu.hover = i
			procInvalidateRect.Call(hwnd, 0, 0)
		}
		return 0
	case wmLButtonUp:
		x := int32(int16(uint16(lparam)))
		y := int32(int16(uint16(lparam >> 16)))
		var rc rect
		procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
		action := 0
		if x >= 0 && y >= 0 && x < rc.Right && y < rc.Bottom {
			if i := menuItemAt(y); i >= 0 {
				action = menu.items[i].action
			}
		}
		closeMenu(hwnd, action)
		return 0
	case wmKeyDown:
		if wparam == vkEscape {
			closeMenu(hwnd, 0)
		}
		return 0
	case wmPaint:
		drawMenu(hwnd)
		return 0
	}
	r, _, _ := procDefWindowProcW.Call(hwnd, msg, wparam, lparam)
	return r
}
