//go:build windows

package platform

import (
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	user32                   = windows.NewLazySystemDLL("user32.dll")
	kernel32                 = windows.NewLazySystemDLL("kernel32.dll")
	procGetForegroundWindow  = user32.NewProc("GetForegroundWindow")
	procGetWindowTextW       = user32.NewProc("GetWindowTextW")
	procGetWindowThreadPID   = user32.NewProc("GetWindowThreadProcessId")
	procGetLastInputInfo     = user32.NewProc("GetLastInputInfo")
	procQueryFullProcessName = kernel32.NewProc("QueryFullProcessImageNameW")
	procGetTickCount         = kernel32.NewProc("GetTickCount")
)

type lastInputInfo struct {
	CbSize uint32
	DwTime uint32
}

func Foreground() (exePath, title string, err error) {
	hwnd, _, _ := procGetForegroundWindow.Call()
	if hwnd == 0 {
		return "", "", nil
	}

	buf := make([]uint16, 1024)
	procGetWindowTextW.Call(hwnd, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)))
	title = windows.UTF16ToString(buf)

	var pid uint32
	procGetWindowThreadPID.Call(hwnd, uintptr(unsafe.Pointer(&pid)))
	if pid == 0 {
		return "", title, nil
	}

	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
	if err != nil {
		return "", title, nil
	}
	defer windows.CloseHandle(h)

	pathBuf := make([]uint16, windows.MAX_PATH)
	size := uint32(len(pathBuf))
	r, _, _ := procQueryFullProcessName.Call(
		uintptr(h),
		0,
		uintptr(unsafe.Pointer(&pathBuf[0])),
		uintptr(unsafe.Pointer(&size)),
	)
	if r == 0 {
		return "", title, nil
	}
	exePath = windows.UTF16ToString(pathBuf[:size])
	return exePath, title, nil
}

func IdleSince() time.Duration {
	var info lastInputInfo
	info.CbSize = uint32(unsafe.Sizeof(info))
	r, _, _ := procGetLastInputInfo.Call(uintptr(unsafe.Pointer(&info)))
	if r == 0 {
		return 0
	}
	now, _, _ := procGetTickCount.Call()
	return time.Duration(uint32(now)-info.DwTime) * time.Millisecond
}
