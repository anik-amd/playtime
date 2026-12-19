//go:build windows

package platform

import (
	"fmt"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	shell32Proc       = syscall.NewLazyDLL("shell32.dll")
	procShellExecuteW = shell32Proc.NewProc("ShellExecuteW")
)

func shellExecute(verb, target, args, dir string, show int) error {
	var verbPtr, argsPtr, dirPtr *uint16
	var err error
	if verb != "" {
		verbPtr, err = syscall.UTF16PtrFromString(verb)
		if err != nil {
			return err
		}
	}
	targetPtr, err := syscall.UTF16PtrFromString(target)
	if err != nil {
		return err
	}
	if args != "" {
		argsPtr, err = syscall.UTF16PtrFromString(args)
		if err != nil {
			return err
		}
	}
	if dir != "" {
		dirPtr, err = syscall.UTF16PtrFromString(dir)
		if err != nil {
			return err
		}
	}
	r, _, callErr := procShellExecuteW.Call(
		0,
		uintptr(unsafe.Pointer(verbPtr)),
		uintptr(unsafe.Pointer(targetPtr)),
		uintptr(unsafe.Pointer(argsPtr)),
		uintptr(unsafe.Pointer(dirPtr)),
		uintptr(show),
	)
	if r <= 32 {
		return fmt.Errorf("shell execute failed: %v", callErr)
	}
	return nil
}

func Launch(exePath, args string) error {
	return shellExecute("", exePath, args, filepath.Dir(exePath), 1)
}

func OpenURL(url string) error {
	return shellExecute("open", url, "", "", 1)
}
