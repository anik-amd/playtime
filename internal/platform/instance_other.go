//go:build !windows

package platform

func AcquireSingleInstance(name string) (bool, error) {
	return true, nil
}

func ReleaseSingleInstance() {}
