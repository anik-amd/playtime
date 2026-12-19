//go:build windows

package platform

import "testing"

func TestUTF16Filter(t *testing.T) {
	got := utf16Filter("A", "*.a")
	want := []uint16{'A', 0, '*', '.', 'a', 0, 0}
	if len(got) != len(want) {
		t.Fatalf("len = %d, want %d", len(got), len(want))
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("at %d: %v, want %v", i, got, want)
		}
	}
}
