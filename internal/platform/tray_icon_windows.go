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

func badgeIcon(raw []byte) []byte {
	if len(raw) < 40 {
		return raw
	}
	w := int(int32(binary.LittleEndian.Uint32(raw[4:8])))
	h := int(int32(binary.LittleEndian.Uint32(raw[8:12]))) / 2
	bpp := int(binary.LittleEndian.Uint16(raw[14:16]))
	if w <= 0 || h <= 0 || bpp != 32 || len(raw) < 40+w*h*4 {
		return raw
	}
	out := append([]byte(nil), raw...)
	pix := out[40:]
	dot := w / 4
	if dot < 3 {
		dot = 3
	}
	for y := 0; y < dot; y++ {
		for x := 0; x < dot; x++ {
			i := (y*w + (w - 1 - x)) * 4
			pix[i] = 0x4D
			pix[i+1] = 0xA9
			pix[i+2] = 0xFF
			pix[i+3] = 0xFF
		}
	}
	return out
}

func newTrayIcon(dev bool) uintptr {
	cx, _, _ := procGetSystemMetrics.Call(49)
	size := int(cx)
	if size <= 0 {
		size = 32
	}
	if raw, ok := icoEntry(trayIconData, size); ok {
		if dev {
			raw = badgeIcon(raw)
		}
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
