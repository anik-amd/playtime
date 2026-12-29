package tracker

import (
	"regexp"
	"strings"
)

type Rule struct {
	GameID       string
	ExePath      string
	TitlePattern string
	TitleOnly    bool
}

type Matcher struct {
	rules []compiled
}

type compiled struct {
	gameID    string
	exe       string
	title     *regexp.Regexp
	titleOnly bool
}

func NewMatcher(rules []Rule) (*Matcher, error) {
	m := &Matcher{}
	var byTitle []compiled
	var generic []compiled
	for _, r := range rules {
		exe := normalizePath(r.ExePath)
		c := compiled{
			gameID:    r.GameID,
			exe:       exe,
			titleOnly: r.TitleOnly || exe == "",
		}
		if strings.TrimSpace(r.TitlePattern) != "" {
			re, err := regexp.Compile(r.TitlePattern)
			if err != nil {
				continue
			}
			c.title = re
			if c.titleOnly {
				byTitle = append(byTitle, c)
			} else {
				m.rules = append(m.rules, c)
			}
			continue
		}
		if c.exe != "" {
			generic = append(generic, c)
		}
	}
	m.rules = append(m.rules, byTitle...)
	m.rules = append(m.rules, generic...)
	return m, nil
}

func (m *Matcher) Match(exePath, title string) (string, bool) {
	exe := normalizePath(exePath)
	for _, r := range m.rules {
		if !r.titleOnly && r.exe != exe {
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
