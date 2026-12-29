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

func TestMatcherTitleOnlyMatchesChildProcess(t *testing.T) {
	stub := `C:\Games\20 Minutes Till Dawn\20 Minutes Till Dawn.exe`
	child := `C:\Games\20 Minutes Till Dawn\20MinuteTillDawn\MinutesTillDawn.exe`
	m, err := NewMatcher([]Rule{
		{GameID: "dawn", ExePath: stub, TitlePattern: `(?i)20 minutes till dawn`, TitleOnly: true},
		{GameID: "noexe", TitlePattern: `(?i)before install`},
		{GameID: "empty"},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, exe := range []string{stub, child, `C:\Other\anything.exe`} {
		if id, ok := m.Match(exe, "20 Minutes Till Dawn"); !ok || id != "dawn" {
			t.Errorf("%s: got (%q, %v), want dawn", exe, id, ok)
		}
	}
	if id, ok := m.Match(child, "Before Install"); !ok || id != "noexe" {
		t.Fatalf("empty exe title rule: got (%q, %v)", id, ok)
	}
	if _, ok := m.Match(child, "Settings"); ok {
		t.Fatal("matched wrong title")
	}
}

func TestMatcherRuleTiers(t *testing.T) {
	emu := `C:\Emu\ppsspp.exe`
	other := `C:\Games\other.exe`
	m, err := NewMatcher([]Rule{
		{GameID: "generic", ExePath: emu},
		{GameID: "title", TitlePattern: `(?i)ridge racer`, TitleOnly: true},
		{GameID: "specific", ExePath: emu, TitlePattern: `(?i)underground`},
	})
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		exe, title, want string
	}{
		{emu, "PPSSPP - Need for Speed Underground", "specific"},
		{other, "Ridge Racer", "title"},
		{emu, "Ridge Racer", "title"},
		{emu, "PPSSPP - Settings", "generic"},
	}
	for _, tc := range cases {
		if id, ok := m.Match(tc.exe, tc.title); !ok || id != tc.want {
			t.Errorf("%s / %q: got (%q, %v), want %s", tc.exe, tc.title, id, ok, tc.want)
		}
	}
}
