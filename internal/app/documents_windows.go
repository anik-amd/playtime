//go:build windows

package app

import (
	"syscall"
	"unsafe"
)

type knownFolderID struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

var folderIDDocuments = knownFolderID{
	Data1: 0xFDD39AD0,
	Data2: 0x238F,
	Data3: 0x46AF,
	Data4: [8]byte{0xAD, 0xB4, 0x6C, 0x85, 0x48, 0x03, 0x69, 0xC7},
}

var (
	shell32              = syscall.NewLazyDLL("shell32.dll")
	procSHGetKnownFolder = shell32.NewProc("SHGetKnownFolderPath")
	ole32                = syscall.NewLazyDLL("ole32.dll")
	procCoTaskMemFree    = ole32.NewProc("CoTaskMemFree")
)

func documentsDir() (string, error) {
	var path *uint16
	r, _, _ := procSHGetKnownFolder.Call(
		uintptr(unsafe.Pointer(&folderIDDocuments)),
		0,
		0,
		uintptr(unsafe.Pointer(&path)),
	)
	if r != 0 {
		return "", syscall.Errno(r)
	}
	defer procCoTaskMemFree.Call(uintptr(unsafe.Pointer(path)))
	return syscall.UTF16ToString((*[32768]uint16)(unsafe.Pointer(path))[:]), nil
}
