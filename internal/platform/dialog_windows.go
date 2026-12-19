//go:build windows

package platform

import (
	"errors"
	"fmt"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	comdlg32                 = windows.NewLazySystemDLL("comdlg32.dll")
	ole32                    = windows.NewLazySystemDLL("ole32.dll")
	procGetOpenFileNameW     = comdlg32.NewProc("GetOpenFileNameW")
	procCommDlgExtendedError = comdlg32.NewProc("CommDlgExtendedError")
	procSHBrowseForFolder    = shell32.NewProc("SHBrowseForFolderW")
	procSHGetPathFromIDList  = shell32.NewProc("SHGetPathFromIDListW")
	procCoTaskMemFree        = ole32.NewProc("CoTaskMemFree")
	procCoInitializeEx       = ole32.NewProc("CoInitializeEx")
	procCoUninitialize       = ole32.NewProc("CoUninitialize")
)

const (
	ofnNoChangeDir      = 0x00000008
	ofnPathMustExist    = 0x00000800
	ofnFileMustExist    = 0x00001000
	bifReturnOnlyFSDirs = 0x0001
	bifEditBox          = 0x0010
	bifNewDialogStyle   = 0x0040
	coinitApartment     = 0x2
)

type openFileNameW struct {
	StructSize    uint32
	HwndOwner     uintptr
	Instance      uintptr
	Filter        *uint16
	CustomFilter  *uint16
	MaxCustFilter uint32
	FilterIndex   uint32
	File          *uint16
	MaxFile       uint32
	FileTitle     *uint16
	MaxFileTitle  uint32
	InitialDir    *uint16
	Title         *uint16
	Flags         uint32
	FileOffset    uint16
	FileExtension uint16
	DefExt        *uint16
	CustData      uintptr
	FnHook        uintptr
	TemplateName  *uint16
	PvReserved    unsafe.Pointer
	DwReserved    uint32
	FlagsEx       uint32
}

type browseInfoW struct {
	Owner        uintptr
	Root         *uint16
	DisplayName  *uint16
	Title        *uint16
	Flags        uint32
	CallbackFunc uintptr
	LParam       uintptr
	Image        int32
}

func ownerWindow() uintptr {
	hwnd, _, _ := procGetForegroundWindow.Call()
	return hwnd
}

func utf16Filter(parts ...string) []uint16 {
	var out []uint16
	for _, p := range parts {
		u, err := windows.UTF16FromString(p)
		if err != nil {
			continue
		}
		out = append(out, u...)
	}
	return append(out, 0)
}

func withCOM(fn func() (string, error)) (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	hr, _, _ := procCoInitializeEx.Call(0, coinitApartment)
	if hr == 0 || hr == 1 {
		defer procCoUninitialize.Call()
	}
	return fn()
}

func PickExecutable(title string) (string, error) {
	filter := utf16Filter("Programs (*.exe)", "*.exe", "All files (*.*)", "*.*")
	titlePtr, err := windows.UTF16PtrFromString(title)
	if err != nil {
		return "", err
	}
	buf := make([]uint16, 32768)
	ofn := openFileNameW{
		StructSize:  uint32(unsafe.Sizeof(openFileNameW{})),
		HwndOwner:   ownerWindow(),
		Filter:      &filter[0],
		FilterIndex: 1,
		File:        &buf[0],
		MaxFile:     uint32(len(buf)),
		Title:       titlePtr,
		Flags:       ofnFileMustExist | ofnPathMustExist | ofnNoChangeDir,
	}
	r, _, _ := procGetOpenFileNameW.Call(uintptr(unsafe.Pointer(&ofn)))
	if r == 0 {
		code, _, _ := procCommDlgExtendedError.Call()
		return "", fmt.Errorf("file dialog failed (code %d)", code)
	}
	return windows.UTF16ToString(buf), nil
}

func PickFolder(title string) (string, error) {
	return withCOM(func() (string, error) {
		titlePtr, err := windows.UTF16PtrFromString(title)
		if err != nil {
			return "", err
		}
		bi := browseInfoW{
			Owner: ownerWindow(),
			Title: titlePtr,
			Flags: bifReturnOnlyFSDirs | bifEditBox | bifNewDialogStyle,
		}
		pidl, _, _ := procSHBrowseForFolder.Call(uintptr(unsafe.Pointer(&bi)))
		if pidl == 0 {
			return "", errors.New("folder selection cancelled")
		}
		defer procCoTaskMemFree.Call(pidl)
		buf := make([]uint16, windows.MAX_PATH)
		r, _, _ := procSHGetPathFromIDList.Call(pidl, uintptr(unsafe.Pointer(&buf[0])))
		if r == 0 {
			return "", errors.New("could not read folder path")
		}
		return windows.UTF16ToString(buf), nil
	})
}
