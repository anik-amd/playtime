//go:build windows

package platform

import (
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	procCreatePopupMenu     = user32.NewProc("CreatePopupMenu")
	procAppendMenuW         = user32.NewProc("AppendMenuW")
	procTrackPopupMenu      = user32.NewProc("TrackPopupMenu")
	procDestroyMenu         = user32.NewProc("DestroyMenu")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procSetForegroundWindow = user32.NewProc("SetForegroundWindow")
)

func copyUTF16(dst []uint16, s string) {
	enc := utf16.Encode([]rune(s))
	if len(enc) > len(dst)-1 {
		enc = enc[:len(dst)-1]
	}
	for i := range dst {
		dst[i] = 0
	}
	copy(dst, enc)
}

func (t *Tray) showMenu(hwnd uintptr) {
	menu, _, _ := procCreatePopupMenu.Call()
	if menu == 0 {
		return
	}
	defer procDestroyMenu.Call(menu)
	openLabel, _ := windows.UTF16PtrFromString("Open dashboard")
	pauseLabel := "Pause tracking"
	if t.pausedFn != nil && t.pausedFn() {
		pauseLabel = "Resume tracking"
	}
	pausePtr, _ := windows.UTF16PtrFromString(pauseLabel)
	quitLabel, _ := windows.UTF16PtrFromString("Quit playtime")
	procAppendMenuW.Call(menu, 0, menuOpen, uintptr(unsafe.Pointer(openLabel)))
	procAppendMenuW.Call(menu, 0, menuPause, uintptr(unsafe.Pointer(pausePtr)))
	procAppendMenuW.Call(menu, 0, menuQuit, uintptr(unsafe.Pointer(quitLabel)))
	var pt point
	procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	procSetForegroundWindow.Call(hwnd)
	cmd, _, _ := procTrackPopupMenu.Call(menu, tpmReturnCmd|tpmNoNotify|tpmRightButton, uintptr(pt.X), uintptr(pt.Y), 0, hwnd, 0)
	procPostMessageW.Call(hwnd, 0, 0, 0)
	switch cmd {
	case menuOpen:
		go t.onOpen()
	case menuPause:
		go t.onTogglePause()
	case menuQuit:
		go t.onQuit()
	}
}
