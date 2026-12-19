package metadata

import "testing"

func TestNormalizeReleased(t *testing.T) {
	cases := map[string]string{
		"24 Feb, 2017": "2017-02-24",
		"Feb 24, 2017": "2017-02-24",
		"2017":         "2017",
		"":             "",
		"Coming soon":  "",
	}
	for in, want := range cases {
		if got := normalizeReleased(in); got != want {
			t.Errorf("normalizeReleased(%q) = %q, want %q", in, got, want)
		}
	}
}
