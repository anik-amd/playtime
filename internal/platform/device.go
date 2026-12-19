package platform

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"runtime"
)

func DeviceID() (string, error) {
	hostname, err := os.Hostname()
	if err != nil {
		return "", err
	}
	machineID, err := machineID()
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256([]byte(hostname + "|" + machineID))
	return hex.EncodeToString(sum[:])[:16], nil
}

func machineID() (string, error) {
	if runtime.GOOS == "windows" {
		return machineIDWindows()
	}
	return "", fmt.Errorf("machine id not implemented on %s", runtime.GOOS)
}
