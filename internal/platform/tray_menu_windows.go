//go:build windows

package platform

import (
	"syscall"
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
	procGetProcAddress      = kernel32.NewProc("GetProcAddress")
	uxtheme                 = windows.NewLazySystemDLL("uxtheme.dll")
	procSetWindowTheme      = uxtheme.NewProc("SetWindowTheme")
)

const (
	mfSeparator = 0x00000800
	menuRestart = 4
)

func uxthemeOrdinal(ordinal uintptr) uintptr {
	if err := uxtheme.Load(); err != nil {
		return 0
	}
	addr, _, _ := procGetProcAddress.Call(uxtheme.Handle(), ordinal)
	return addr
}

func enableDarkMenu(hwnd uintptr) {
	if addr := uxthemeOrdinal(135); addr != 0 {
		syscall.Syscall(addr, 1, 2, 0, 0)
	}
	if addr := uxthemeOrdinal(136); addr != 0 {
		syscall.Syscall(addr, 2, hwnd, 1, 0)
	}
	theme, err := windows.UTF16PtrFromString("DarkMode_Explorer")
	if err != nil {
		return
	}
	procSetWindowTheme.Call(hwnd, uintptr(unsafe.Pointer(theme)), 0)
}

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
	if t.darkFn != nil && t.darkFn() {
		enableDarkMenu(hwnd)
	}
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
	restartLabel, _ := windows.UTF16PtrFromString("Restart playtime")
	quitLabel, _ := windows.UTF16PtrFromString("Quit playtime")
	procAppendMenuW.Call(menu, 0, menuOpen, uintptr(unsafe.Pointer(openLabel)))
	procAppendMenuW.Call(menu, 0, menuPause, uintptr(unsafe.Pointer(pausePtr)))
	procAppendMenuW.Call(menu, mfSeparator, 0, 0)
	procAppendMenuW.Call(menu, 0, menuRestart, uintptr(unsafe.Pointer(restartLabel)))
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
	case menuRestart:
		go t.onRestart()
	case menuQuit:
		go t.onQuit()
	}
}
