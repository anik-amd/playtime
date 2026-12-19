//go:build !windows

package platform

func SystemUsesDarkTheme() bool {
	return false
}
