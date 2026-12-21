//go:build windows

package platform

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	menuBg            = 0x001C1C1C
	menuHoverBg       = 0x00343434
	menuTextColor     = 0x00F4F4F4
	menuIconColor     = 0x00A8A8A8
	menuSeparatorLine = 0x00383838
	menuDangerColor   = 0x005454FA
	menuAccentColor   = 0x004DA9FF
	dtVCenter         = 0x0004
	dtSingleLine      = 0x0020
	dtNoPrefix        = 0x0800
	bkTransparent     = 1
	stockNullPen      = 8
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
	procDeleteObject       = gdi32.NewProc("DeleteObject")
	procRoundRect          = gdi32.NewProc("RoundRect")
	procGetStockObject     = gdi32.NewProc("GetStockObject")
	procFillRect           = user32.NewProc("FillRect")
	procBeginPaint         = user32.NewProc("BeginPaint")
	procEndPaint           = user32.NewProc("EndPaint")
	procGetClientRect      = user32.NewProc("GetClientRect")
	procSetCursor          = user32.NewProc("SetCursor")
	procDrawTextW          = user32.NewProc("DrawTextW")
	menuFont               uintptr
	menuIconFont           uintptr
)

func makeFont(height int32, face string) uintptr {
	facePtr, _ := windows.UTF16PtrFromString(face)
	f, _, _ := procCreateFontW.Call(
		uintptr(height),
		0, 0, 0,
		400,
		0, 0, 0,
		1,
		0, 0,
		5,
		0,
		uintptr(unsafe.Pointer(facePtr)),
	)
	return f
}

func menuFontHandle() uintptr {
	if menuFont == 0 {
		menuFont = makeFont(scale(-13), "Segoe UI")
	}
	return menuFont
}

func menuIconFontHandle() uintptr {
	if menuIconFont == 0 {
		menuIconFont = makeFont(scale(-14), "Segoe MDL2 Assets")
	}
	return menuIconFont
}

func fillRectColor(hdc uintptr, rc rect, color uint32) {
	brush, _, _ := procCreateSolidBrush.Call(uintptr(color))
	procFillRect.Call(hdc, uintptr(unsafe.Pointer(&rc)), brush)
	procDeleteObject.Call(brush)
}

func drawText(hdc uintptr, text string, rc rect, color uint32) {
	procSetTextColor.Call(hdc, uintptr(color))
	ptr, _ := windows.UTF16PtrFromString(text)
	procDrawTextW.Call(hdc, uintptr(unsafe.Pointer(ptr)), ^uintptr(0), uintptr(unsafe.Pointer(&rc)), dtVCenter|dtSingleLine|dtNoPrefix)
}

func drawMenuRow(hdc uintptr, rc rect, it menuItem, selected bool) {
	if selected {
		pen, _, _ := procGetStockObject.Call(stockNullPen)
		brush, _, _ := procCreateSolidBrush.Call(menuHoverBg)
		oldPen, _, _ := procSelectObject.Call(hdc, pen)
		oldBrush, _, _ := procSelectObject.Call(hdc, brush)
		procRoundRect.Call(hdc, uintptr(rc.Left), uintptr(rc.Top+scale(1)), uintptr(rc.Right), uintptr(rc.Bottom-scale(1)), uintptr(scale(6)), uintptr(scale(6)))
		procSelectObject.Call(hdc, oldPen)
		procSelectObject.Call(hdc, oldBrush)
		procDeleteObject.Call(brush)
	}
	procSetBkMode.Call(hdc, bkTransparent)
	textColor := uint32(menuTextColor)
	iconColor := uint32(menuIconColor)
	if selected {
		iconColor = menuAccentColor
		if it.action == menuQuit {
			textColor = menuDangerColor
			iconColor = menuDangerColor
		}
	}
	if font := menuIconFontHandle(); font != 0 {
		procSelectObject.Call(hdc, font)
	}
	drawText(hdc, it.glyph, rect{rc.Left + scale(12), rc.Top, rc.Left + scale(32), rc.Bottom}, iconColor)
	if font := menuFontHandle(); font != 0 {
		procSelectObject.Call(hdc, font)
	}
	drawText(hdc, it.label, rect{rc.Left + scale(34), rc.Top, rc.Right - scale(10), rc.Bottom}, textColor)
}

func drawMenu(hwnd uintptr) {
	var ps paintStruct
	hdc, _, _ := procBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
	if hdc == 0 {
		return
	}
	var rc rect
	procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&rc)))
	fillRectColor(hdc, rc, menuBg)
	pos := menuPad
	for i, it := range menu.items {
		if it.separator {
			fillRectColor(hdc, rect{menuPad + scale(12), pos + scale(3), rc.Right - menuPad - scale(12), pos + scale(4)}, menuSeparatorLine)
			pos += menuSeparator
			continue
		}
		drawMenuRow(hdc, rect{menuPad, pos, rc.Right - menuPad, pos + menuItemHeight}, it, i == menu.hover)
		pos += menuItemHeight
	}
	procEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
}

func menuSize() (int32, int32) {
	h := menuPad * 2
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
	pos := menuPad
	for i, it := range menu.items {
		h := menuItemHeight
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
