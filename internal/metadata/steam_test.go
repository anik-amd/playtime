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

func TestSteamDescription(t *testing.T) {
	short := steamAppData{ShortDescription: "  A bug adventure.  ", DetailedDescription: "<p>Long</p>"}
	if got := steamDescription(short); got != "A bug adventure." {
		t.Errorf("short = %q", got)
	}
	fallback := steamAppData{DetailedDescription: "<h2>Header</h2><p>Hello &amp; welcome to <b>Hollow Knight</b>.</p>"}
	if got := steamDescription(fallback); got != "Header Hello & welcome to Hollow Knight." {
		t.Errorf("fallback = %q", got)
	}
	if got := steamDescription(steamAppData{}); got != "" {
		t.Errorf("empty = %q", got)
	}
}

func TestTruncateText(t *testing.T) {
	if got := truncateText("short", 10); got != "short" {
		t.Errorf("short = %q", got)
	}
	if got := truncateText("one two three four", 9); got != "one two…" {
		t.Errorf("cut = %q", got)
	}
}
