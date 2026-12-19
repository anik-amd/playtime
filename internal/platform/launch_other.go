//go:build !windows

package platform

import (
	"fmt"
	"runtime"
)

func Launch(exePath, args string) error {
	return fmt.Errorf("launch not implemented on %s", runtime.GOOS)
}

func OpenURL(url string) error {
	return fmt.Errorf("open url not implemented on %s", runtime.GOOS)
}
