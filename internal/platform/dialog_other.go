//go:build !windows

package platform

import "errors"

func PickExecutable(title string) (string, error) {
	return "", errors.New("file dialog not supported on this platform")
}

func PickFolder(title string) (string, error) {
	return "", errors.New("folder dialog not supported on this platform")
}
