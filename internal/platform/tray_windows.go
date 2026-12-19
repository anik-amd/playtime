//go:build windows

package platform

import (
	"errors"
	"runtime"
	"sync"
	"syscall"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	shell32              = windows.NewLazySystemDLL("shell32.dll")
	procShellNotifyIconW = shell32.NewProc("Shell_NotifyIconW")
	procRegisterClassExW = user32.NewProc("RegisterClassExW")
	procCreateWindowExW  = user32.NewProc("CreateWindowExW")
	procDefWindowProcW   = user32.NewProc("DefWindowProcW")
	procGetMessageW      = user32.NewProc("GetMessageW")
	procTranslateMessage = user32.NewProc("TranslateMessage")
	procDispatchMessageW = user32.NewProc("DispatchMessageW")
	procPostQuitMessage  = user32.NewProc("PostQuitMessage")
	procPostMessageW     = user32.NewProc("PostMessageW")
	procDestroyWindow    = user32.NewProc("DestroyWindow")
	procLoadIconW        = user32.NewProc("LoadIconW")
	procGetModuleHandleW = kernel32.NewProc("GetModuleHandleW")
)

const (
	wmDestroy      = 0x0002
	wmClose        = 0x0010
	wmApp          = 0x8000
	wmLButtonUp    = 0x0202
	wmRButtonUp    = 0x0205
	wmContextMenu  = 0x007B
	nimAdd         = 0x00000000
	nimModify      = 0x00000001
	nimDelete      = 0x00000002
	nifMessage     = 0x00000001
	nifIcon        = 0x00000002
	nifTip         = 0x00000004
	menuOpen       = 1
	menuPause      = 2
	menuQuit       = 3
	menuRestart    = 4
	idiApplication = 32512
	hwndMessage    = ^uintptr(2)
	trayClassName  = "PlaytimeTrayWindow"
)

type wndClassExW struct {
	CbSize     uint32
	Style      uint32
	WndProc    uintptr
	ClsExtra   int32
	WndExtra   int32
	Instance   uintptr
	Icon       uintptr
	Cursor     uintptr
	Background uintptr
	MenuName   *uint16
	ClassName  *uint16
	IconSm     uintptr
}

type winMsg struct {
	Hwnd    uintptr
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      point
	Private uint32
}

type point struct {
	X int32
	Y int32
}

type notifyIconData struct {
	CbSize          uint32
	HWnd            uintptr
	ID              uint32
	Flags           uint32
	CallbackMessage uint32
	HIcon           uintptr
	Tip             [128]uint16
	State           uint32
	StateMask       uint32
	Info            [256]uint16
	Version         uint32
	InfoTitle       [64]uint16
	InfoFlags       uint32
	GUID            [16]byte
	BalloonIcon     uintptr
}

type Tray struct {
	mu            sync.Mutex
	hwnd          uintptr
	icon          uintptr
	nid           notifyIconData
	closed        bool
	pausedFn      func() bool
	onOpen        func()
	onTogglePause func()
	onRestart     func()
	onQuit        func()
}

var (
	trayMu        sync.Mutex
	trayActive    *Tray
	trayClassOnce sync.Once
	trayCallback  = syscall.NewCallback(trayWindowProc)
)

func NewTray(tooltip string, pausedFn func() bool, onOpen, onTogglePause, onRestart, onQuit func()) (*Tray, error) {
	t := &Tray{pausedFn: pausedFn, onOpen: onOpen, onTogglePause: onTogglePause, onRestart: onRestart, onQuit: onQuit}
	trayMu.Lock()
	trayActive = t
	trayMu.Unlock()
	ready := make(chan error, 1)
	go t.run(tooltip, ready)
	if err := <-ready; err != nil {
		return nil, err
	}
	return t, nil
}

func (t *Tray) run(tooltip string, ready chan<- error) {
	runtime.LockOSThread()
	hInstance, _, _ := procGetModuleHandleW.Call(0)
	className, err := windows.UTF16PtrFromString(trayClassName)
	if err != nil {
		ready <- err
		return
	}
	icon := newTrayIcon()
	trayClassOnce.Do(func() {
		wc := wndClassExW{
			CbSize:    uint32(unsafe.Sizeof(wndClassExW{})),
			WndProc:   trayCallback,
			Instance:  hInstance,
			Icon:      icon,
			ClassName: className,
			IconSm:    icon,
		}
		procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
	})
	hwnd, _, _ := procCreateWindowExW.Call(0, uintptr(unsafe.Pointer(className)), 0, 0, 0, 0, 0, 0, hwndMessage, 0, hInstance, 0)
	if hwnd == 0 {
		ready <- errors.New("tray window creation failed")
		return
	}
	nid := notifyIconData{
		CbSize:          uint32(unsafe.Sizeof(notifyIconData{})),
		HWnd:            hwnd,
		ID:              1,
		Flags:           nifMessage | nifIcon | nifTip,
		CallbackMessage: wmApp + 1,
		HIcon:           icon,
	}
	copyUTF16(nid.Tip[:], tooltip)
	t.mu.Lock()
	t.hwnd = hwnd
	t.icon = icon
	t.nid = nid
	t.mu.Unlock()
	r, _, _ := procShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&t.nid)))
	if r == 0 {
		ready <- errors.New("tray icon registration failed")
		return
	}
	ready <- nil
	var m winMsg
	for {
		ok, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(ok) <= 0 {
			return
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func (t *Tray) SetTooltip(text string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.closed || t.hwnd == 0 {
		return
	}
	copyUTF16(t.nid.Tip[:], text)
	t.nid.Flags = nifTip
	procShellNotifyIconW.Call(nimModify, uintptr(unsafe.Pointer(&t.nid)))
}

func (t *Tray) Close() {
	t.mu.Lock()
	if t.closed {
		t.mu.Unlock()
		return
	}
	t.closed = true
	hwnd := t.hwnd
	icon := t.icon
	procShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&t.nid)))
	t.mu.Unlock()
	if icon != 0 {
		procDestroyIcon.Call(icon)
	}
	if hwnd != 0 {
		procPostMessageW.Call(hwnd, wmClose, 0, 0)
	}
}

func trayWindowProc(hwnd, msg, wparam, lparam uintptr) uintptr {
	trayMu.Lock()
	t := trayActive
	trayMu.Unlock()
	if t == nil {
		r, _, _ := procDefWindowProcW.Call(hwnd, msg, wparam, lparam)
		return r
	}
	switch msg {
	case wmApp + 1:
		switch uint32(lparam) & 0xFFFF {
		case wmLButtonUp:
			go t.onOpen()
		case wmRButtonUp, wmContextMenu:
			t.showMenu(hwnd)
		}
		return 0
	case wmClose:
		procDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		procPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := procDefWindowProcW.Call(hwnd, msg, wparam, lparam)
	return r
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
