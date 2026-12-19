//go:build windows

package platform

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	menuBg            = 0x001F1F1F
	menuHoverBg       = 0x00333333
	menuTextColor     = 0x00F4F4F4
	menuSeparatorLine = 0x00393939
	menuDangerColor   = 0x005656FA
	dtVCenter         = 0x0004
	dtSingleLine      = 0x0020
	dtNoPrefix        = 0x0800
	bkTransparent     = 1
)

type rect struct {
	Left, Top, Right, Bottom int32
}

type paintStruct struct {
	Hdc       uintptr
	Erase     int32
	Paint     rect
	Restore   int32
	IncUpdate int32
	Reserved  [32]byte
}

var (
	gdi32                  = windows.NewLazySystemDLL("gdi32.dll")
	procCreateSolidBrush   = gdi32.NewProc("CreateSolidBrush")
	procCreateRoundRectRgn = gdi32.NewProc("CreateRoundRectRgn")
	procCreateFontW        = gdi32.NewProc("CreateFontW")
	procSelectObject       = gdi32.NewProc("SelectObject")
	procSetBkMode          = gdi32.NewProc("SetBkMode")
	procSetTextColor       = gdi32.NewProc("SetTextColor")
	procDrawTextW          = user32.NewProc("DrawTextW")
	procDeleteObject       = gdi32.NewProc("DeleteObject")
	procFillRect           = user32.NewProc("FillRect")
	procBeginPaint         = user32.NewProc("BeginPaint")
	procEndPaint           = user32.NewProc("EndPaint")
	procGetClientRect      = user32.NewProc("GetClientRect")
	menuFont               uintptr
)

func menuFontHandle() uintptr {
	if menuFont != 0 {
		return menuFont
	}
	face, _ := windows.UTF16PtrFromString("Segoe UI")
	f, _, _ := procCreateFontW.Call(
		uintptr(0xFFFFFFF2),
		0, 0, 0,
		400,
		0, 0, 0,
		1,
		0, 0,
		5,
		0,
		uintptr(unsafe.Pointer(face)),
	)
	menuFont = f
	return f
}

func drawMenu(hwnd uintptr) {
	var ps paintStruct
	hdc, _, _ := procBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
	if hdc == 0 {
		return
	}
	var rc rect
	procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
	bg, _, _ := procCreateSolidBrush.Call(menuBg)
	procFillRect.Call(hdc, uintptr(unsafe.Pointer(&rc)), bg)
	procDeleteObject.Call(bg)
	if font := menuFontHandle(); font != 0 {
		procSelectObject.Call(hdc, font)
	}
	procSetBkMode.Call(hdc, bkTransparent)
	pos := int32(menuPad)
	for i, it := range menu.items {
		if it.separator {
			line := rect{menuPad + 12, pos + 4, rc.Right - menuPad - 12, pos + 5}
			sep, _, _ := procCreateSolidBrush.Call(menuSeparatorLine)
			procFillRect.Call(hdc, uintptr(unsafe.Pointer(&line)), sep)
			procDeleteObject.Call(sep)
			pos += menuSeparator
			continue
		}
		if i == menu.hover {
			hb, _, _ := procCreateSolidBrush.Call(menuHoverBg)
			hr := rect{menuPad, pos + 1, rc.Right - menuPad, pos + menuItemHeight - 1}
			procFillRect.Call(hdc, uintptr(unsafe.Pointer(&hr)), hb)
			procDeleteObject.Call(hb)
		}
		color := uintptr(menuTextColor)
		if i == menu.hover && it.action == menuQuit {
			color = menuDangerColor
		}
		procSetTextColor.Call(hdc, color)
		tr := rect{menuPad + menuTextPad, pos, rc.Right - menuPad, pos + menuItemHeight}
		text, _ := windows.UTF16PtrFromString(it.label)
		procDrawTextW.Call(hdc, uintptr(unsafe.Pointer(text)), ^uintptr(0), uintptr(unsafe.Pointer(&tr)), dtVCenter|dtSingleLine|dtNoPrefix)
		pos += menuItemHeight
	}
	procEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
}
