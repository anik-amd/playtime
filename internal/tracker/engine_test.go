package tracker

import (
	"testing"
	"time"
)

func mustMatcher(t *testing.T, rules []Rule) *Matcher {
	t.Helper()
	m, err := NewMatcher(rules)
	if err != nil {
		t.Fatal(err)
	}
	return m
}

func TestMatcherExeAndTitle(t *testing.T) {
	m := mustMatcher(t, []Rule{
		{GameID: "p3p", ExePath: `C:\Games\PPSSPP\PPSSPPWindows64.exe`, TitlePattern: `^Persona 3`},
		{GameID: "hades", ExePath: `C:\Games\Hades\Hades.exe`},
	})

	if id, ok := m.Match(`C:\Games\PPSSPP\PPSSPPWindows64.exe`, "Persona 3 Portable"); !ok || id != "p3p" {
		t.Fatalf("expected p3p, got %q ok=%v", id, ok)
	}
	if _, ok := m.Match(`C:\Games\PPSSPP\PPSSPPWindows64.exe`, "God of War"); ok {
		t.Fatal("title pattern should reject")
	}
	if id, ok := m.Match(`c:\games\hades\hades.exe`, "Hades"); !ok || id != "hades" {
		t.Fatalf("case-insensitive exe failed: %q %v", id, ok)
	}
}

func TestEngineSingleSession(t *testing.T) {
	m := mustMatcher(t, []Rule{{GameID: "g1", ExePath: `C:\g.exe`}})
	e := NewEngine(Config{Grace: 60 * time.Second}, m)
	base := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)

	e.Tick(Input{At: base, ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(30 * time.Second), ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(90 * time.Second), ExePath: `C:\g.exe`})

	cur, ok := e.Current()
	if !ok {
		t.Fatal("expected active session")
	}
	if cur.Seconds != 90 {
		t.Fatalf("expected 90s, got %d", cur.Seconds)
	}

	closed := e.ForceClose(base.Add(90 * time.Second))
	if closed == nil || closed.Seconds != 90 {
		t.Fatalf("expected 90s closed, got %+v", closed)
	}
}

func TestEngineGraceKeepsSession(t *testing.T) {
	m := mustMatcher(t, []Rule{{GameID: "g1", ExePath: `C:\g.exe`}})
	e := NewEngine(Config{Grace: 60 * time.Second}, m)
	base := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)

	e.Tick(Input{At: base, ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(30 * time.Second), ExePath: `C:\other.exe`})
	if _, ok := e.Current(); !ok {
		t.Fatal("grace should keep session open")
	}
	e.Tick(Input{At: base.Add(45 * time.Second), ExePath: `C:\g.exe`})
	cur, _ := e.Current()
	if cur.Seconds != 45 {
		t.Fatalf("expected 45s counted (gap excluded), got %d", cur.Seconds)
	}
}

func TestEngineGraceExpires(t *testing.T) {
	m := mustMatcher(t, []Rule{{GameID: "g1", ExePath: `C:\g.exe`}})
	e := NewEngine(Config{Grace: 60 * time.Second}, m)
	base := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)

	e.Tick(Input{At: base, ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(30 * time.Second), ExePath: `C:\g.exe`})
	closed := e.Tick(Input{At: base.Add(120 * time.Second), ExePath: `C:\other.exe`})
	if closed == nil {
		t.Fatal("expected session closed after grace")
	}
	if closed.Seconds != 30 {
		t.Fatalf("expected 30s, got %d", closed.Seconds)
	}
	if _, ok := e.Current(); ok {
		t.Fatal("session should be closed")
	}
}

func TestEngineIdlePauses(t *testing.T) {
	m := mustMatcher(t, []Rule{{GameID: "g1", ExePath: `C:\g.exe`}})
	e := NewEngine(Config{Grace: 60 * time.Second}, m)
	base := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)

	e.Tick(Input{At: base, ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(30 * time.Second), ExePath: `C:\g.exe`})
	e.Tick(Input{At: base.Add(200 * time.Second), ExePath: `C:\g.exe`, Idle: true})
	cur, _ := e.Current()
	if cur.Seconds != 30 {
		t.Fatalf("idle time should not count, expected 30s, got %d", cur.Seconds)
	}
	e.Tick(Input{At: base.Add(230 * time.Second), ExePath: `C:\g.exe`})
	cur, _ = e.Current()
	if cur.Seconds != 60 {
		t.Fatalf("expected 60s after resume, got %d", cur.Seconds)
	}
}

func TestEngineSwitchGame(t *testing.T) {
	m := mustMatcher(t, []Rule{
		{GameID: "g1", ExePath: `C:\a.exe`},
		{GameID: "g2", ExePath: `C:\b.exe`},
	})
	e := NewEngine(Config{Grace: 60 * time.Second}, m)
	base := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)

	e.Tick(Input{At: base, ExePath: `C:\a.exe`})
	e.Tick(Input{At: base.Add(60 * time.Second), ExePath: `C:\a.exe`})
	closed := e.Tick(Input{At: base.Add(60 * time.Second), ExePath: `C:\b.exe`})
	if closed == nil || closed.GameID != "g1" || closed.Seconds != 60 {
		t.Fatalf("expected g1 60s closed, got %+v", closed)
	}
	cur, ok := e.Current()
	if !ok || cur.GameID != "g2" {
		t.Fatalf("expected g2 active, got %+v", cur)
	}
}
