package tracker

import "testing"

func TestMatcherDistinguishesEmulatedGamesByTitle(t *testing.T) {
	ppsspp := `C:\Emulators\PPSSPP\PPSSPPWindows64.exe`
	m, err := NewMatcher([]Rule{
		{GameID: "nfs", ExePath: ppsspp, TitlePattern: `(?i)underground rivals`},
		{GameID: "ridge", ExePath: ppsspp, TitlePattern: `(?i)ridge racer`},
		{GameID: "broken", ExePath: ppsspp, TitlePattern: `(`},
	})
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		title string
		want  string
		ok    bool
	}{
		{`PPSSPP - Need for Speed Underground Rivals`, "nfs", true},
		{`PPSSPP - Ridge Racer`, "ridge", true},
		{`PPSSPP - Settings`, "", false},
		{`PPSSPP - Something else`, "", false},
	}
	for _, tc := range cases {
		got, ok := m.Match(ppsspp, tc.title)
		if ok != tc.ok || got != tc.want {
			t.Errorf("%q: got (%q, %v), want (%q, %v)", tc.title, got, ok, tc.want, tc.ok)
		}
	}
}

func TestMatcherPrefersTitleRules(t *testing.T) {
	exe := `C:\Emu\ppsspp.exe`
	m, err := NewMatcher([]Rule{
		{GameID: "generic", ExePath: exe},
		{GameID: "nfs", ExePath: exe, TitlePattern: `(?i)underground`},
	})
	if err != nil {
		t.Fatal(err)
	}
	if id, ok := m.Match(exe, "PPSSPP - Need for Speed Underground"); !ok || id != "nfs" {
		t.Fatalf("specific rule lost: %q %v", id, ok)
	}
	if id, ok := m.Match(exe, "PPSSPP - Settings"); !ok || id != "generic" {
		t.Fatalf("generic fallback failed: %q %v", id, ok)
	}
}

func TestMatcherRequiresSameExe(t *testing.T) {
	m, err := NewMatcher([]Rule{{GameID: "g", ExePath: `C:\Games\a.exe`, TitlePattern: `Hades`}})
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := m.Match(`C:\Games\b.exe`, "Hades"); ok {
		t.Fatal("matched a different exe")
	}
	if id, ok := m.Match(`c:\games\A.EXE`, "Hades II"); !ok || id != "g" {
		t.Fatalf("case-insensitive path match failed: %q %v", id, ok)
	}
}
