//go:build windows

package platform

import (
	_ "embed"
	"encoding/binary"
	"unsafe"
)

//go:embed icon.ico
var trayIconData []byte

var (
	procCreateIconFromResourceEx = user32.NewProc("CreateIconFromResourceEx")
	procGetSystemMetrics         = user32.NewProc("GetSystemMetrics")
	procDestroyIcon              = user32.NewProc("DestroyIcon")
)

func icoEntry(data []byte, want int) ([]byte, bool) {
	if len(data) < 6 || binary.LittleEndian.Uint16(data[0:2]) != 0 || binary.LittleEndian.Uint16(data[2:4]) != 1 {
		return nil, false
	}
	n := int(binary.LittleEndian.Uint16(data[4:6]))
	if n == 0 || len(data) < 6+n*16 {
		return nil, false
	}
	best := -1
	bestDiff := 1 << 30
	for i := 0; i < n; i++ {
		off := 6 + i*16
		w := int(data[off])
		if w == 0 {
			w = 256
		}
		diff := w - want
		if diff < 0 {
			diff = -diff
		}
		if diff < bestDiff {
			bestDiff = diff
			best = i
		}
	}
	off := 6 + best*16
	size := int(binary.LittleEndian.Uint32(data[off+8:]))
	imgOff := int(binary.LittleEndian.Uint32(data[off+12:]))
	if size <= 0 || imgOff < 0 || imgOff+size > len(data) {
		return nil, false
	}
	return data[imgOff : imgOff+size], true
}

func newTrayIcon() uintptr {
	cx, _, _ := procGetSystemMetrics.Call(49)
	size := int(cx)
	if size <= 0 {
		size = 32
	}
	if raw, ok := icoEntry(trayIconData, size); ok {
		h, _, _ := procCreateIconFromResourceEx.Call(
			uintptr(unsafe.Pointer(&raw[0])),
			uintptr(len(raw)),
			1,
			0x00030000,
			uintptr(size),
			uintptr(size),
			0,
		)
		if h != 0 {
			return h
		}
	}
	icon, _, _ := procLoadIconW.Call(0, idiApplication)
	return icon
}
