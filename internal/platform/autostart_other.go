//go:build !windows

package platform

func SetAutostart(enabled bool, exePath string) error {
	return nil
}

func AutostartCommand() string {
	return ""
}
