//go:build windows

package platform

import (
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	procCreateMutexW   = kernel32.NewProc("CreateMutexW")
	instanceHandle     uintptr
	errorAlreadyExists = syscall.Errno(183)
)

func AcquireSingleInstance(name string) (bool, error) {
	namePtr, err := windows.UTF16PtrFromString(name)
	if err != nil {
		return false, err
	}
	handle, _, callErr := procCreateMutexW.Call(0, 0, uintptr(unsafe.Pointer(namePtr)))
	if handle == 0 {
		return false, callErr
	}
	if errno, ok := callErr.(syscall.Errno); ok && errno == errorAlreadyExists {
		return false, nil
	}
	instanceHandle = handle
	return true, nil
}

func ReleaseSingleInstance() {
	if instanceHandle != 0 {
		windows.CloseHandle(windows.Handle(instanceHandle))
		instanceHandle = 0
	}
}
