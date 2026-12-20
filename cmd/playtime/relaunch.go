package main

import (
	"os"
	"os/exec"

	"playtime/internal/platform"
)

func relaunchIfRequested(requested <-chan struct{}) {
	select {
	case <-requested:
		platform.ReleaseSingleInstance()
		exe, err := os.Executable()
		if err != nil {
			return
		}
		cmd := exec.Command(exe, os.Args[1:]...)
		if wd, err := os.Getwd(); err == nil {
			cmd.Dir = wd
		}
		_ = cmd.Start()
	default:
	}
}
