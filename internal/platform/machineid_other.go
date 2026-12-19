//go:build !windows

package platform

import "fmt"

func machineIDWindows() (string, error) {
	return "", fmt.Errorf("machine id not implemented on this platform")
}
