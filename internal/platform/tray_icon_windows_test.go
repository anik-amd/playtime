//go:build windows

package platform

import "testing"

func TestTrayIconEntry(t *testing.T) {
	raw, ok := icoEntry(trayIconData, 16)
	if !ok || len(raw) == 0 {
		t.Fatal("expected 16px icon entry")
	}
	big, ok := icoEntry(trayIconData, 32)
	if !ok || len(big) == 0 {
		t.Fatal("expected 32px icon entry")
	}
	if _, ok := icoEntry([]byte{1, 2, 3}, 16); ok {
		t.Fatal("expected invalid data to fail")
	}
}

func TestNewTrayIconLoads(t *testing.T) {
	h := newTrayIcon()
	if h == 0 {
		t.Fatal("expected icon handle")
	}
	procDestroyIcon.Call(h)
}
