//go:build windows

package platform

import "golang.org/x/sys/windows"

var (
	procSetProcessDpiAwarenessContext = user32.NewProc("SetProcessDpiAwarenessContext")
	procGetDpiForSystem               = user32.NewProc("GetDpiForSystem")
	systemDPI                         = 96
)

const dpiAwarenessPerMonitorV2 = ^uintptr(3)

func EnableDPIAwareness() {
	if r, _, _ := procSetProcessDpiAwarenessContext.Call(dpiAwarenessPerMonitorV2); r == 0 {
		shcore := windows.NewLazySystemDLL("shcore.dll")
		shcore.NewProc("SetProcessDpiAwareness").Call(2)
	}
	systemDPI = readSystemDPI()
}

func readSystemDPI() int {
	d, _, _ := procGetDpiForSystem.Call()
	if d == 0 {
		return 96
	}
	return int(d)
}

func scale(v int32) int32 {
	return v * int32(systemDPI) / 96
}
