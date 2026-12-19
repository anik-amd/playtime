package tracker

import (
	"regexp"
	"strings"
)

type Rule struct {
	GameID       string
	ExePath      string
	TitlePattern string
}

type Matcher struct {
	rules []compiled
}

type compiled struct {
	gameID string
	exe    string
	title  *regexp.Regexp
}

func NewMatcher(rules []Rule) (*Matcher, error) {
	m := &Matcher{}
	var generic []compiled
	for _, r := range rules {
		c := compiled{
			gameID: r.GameID,
			exe:    normalizePath(r.ExePath),
		}
		if strings.TrimSpace(r.TitlePattern) != "" {
			re, err := regexp.Compile(r.TitlePattern)
			if err != nil {
				continue
			}
			c.title = re
			m.rules = append(m.rules, c)
			continue
		}
		generic = append(generic, c)
	}
	m.rules = append(m.rules, generic...)
	return m, nil
}

func (m *Matcher) Match(exePath, title string) (string, bool) {
	exe := normalizePath(exePath)
	for _, r := range m.rules {
		if r.exe != exe {
			continue
		}
		if r.title != nil && !r.title.MatchString(title) {
			continue
		}
		return r.gameID, true
	}
	return "", false
}

func normalizePath(p string) string {
	return strings.ToLower(strings.TrimSpace(p))
}
