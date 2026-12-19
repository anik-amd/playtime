//go:build !windows

package platform

import (
	"fmt"
	"time"
)

func Foreground() (string, string, error) {
	return "", "", fmt.Errorf("foreground detection not implemented on this platform")
}

func IdleSince() time.Duration {
	return 0
}
