package store

import (
	"sort"
	"time"
)

type State struct {
	games      map[string]Game
	gamesAt    map[string]time.Time
	deleted    map[string]bool
	journals   map[string]JournalEntry
	journalAt  map[string]time.Time
	jDeleted   map[string]bool
	segments   map[string]Segment
	segDeleted map[string]bool
}

func NewState() *State {
	return &State{
		games:      map[string]Game{},
		gamesAt:    map[string]time.Time{},
		deleted:    map[string]bool{},
		journals:   map[string]JournalEntry{},
		journalAt:  map[string]time.Time{},
		jDeleted:   map[string]bool{},
		segments:   map[string]Segment{},
		segDeleted: map[string]bool{},
	}
}

func (s *State) Apply(e Event) {
	switch e.Kind {
	case KindGame:
		if e.Game == nil {
			return
		}
		if prev, ok := s.gamesAt[e.Game.ID]; ok && prev.After(e.Game.UpdatedAt) {
			return
		}
		s.games[e.Game.ID] = *e.Game
		s.gamesAt[e.Game.ID] = e.Game.UpdatedAt
		s.deleted[e.Game.ID] = false
	case KindGameDelete:
		if e.GameID == "" {
			return
		}
		s.deleted[e.GameID] = true
		delete(s.games, e.GameID)
		delete(s.gamesAt, e.GameID)
	case KindJournal:
		if e.Journal == nil {
			return
		}
		if prev, ok := s.journalAt[e.Journal.ID]; ok && prev.After(e.Journal.UpdatedAt) {
			return
		}
		s.journals[e.Journal.ID] = *e.Journal
		s.journalAt[e.Journal.ID] = e.Journal.UpdatedAt
		s.jDeleted[e.Journal.ID] = false
	case KindJournalDelete:
		if e.JournalID == "" {
			return
		}
		s.jDeleted[e.JournalID] = true
		delete(s.journals, e.JournalID)
		delete(s.journalAt, e.JournalID)
	case KindSegment:
		if e.Segment == nil {
			return
		}
		if _, ok := s.segments[e.Segment.ID]; ok {
			return
		}
		s.segments[e.Segment.ID] = *e.Segment
		s.segDeleted[e.Segment.ID] = false
	case KindSegmentDelete:
		if e.SegmentID == "" {
			return
		}
		s.segDeleted[e.SegmentID] = true
		delete(s.segments, e.SegmentID)
	}
}

func (s *State) Games() []Game {
	out := make([]Game, 0, len(s.games))
	for _, g := range s.games {
		out = append(out, g)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Name < out[j].Name
	})
	return out
}

func (s *State) Game(id string) (Game, bool) {
	g, ok := s.games[id]
	return g, ok
}

func (s *State) Journals() []JournalEntry {
	out := make([]JournalEntry, 0, len(s.journals))
	for _, j := range s.journals {
		out = append(out, j)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].DatePlayed.After(out[j].DatePlayed)
	})
	return out
}

func (s *State) JournalsFor(gameID string) []JournalEntry {
	var out []JournalEntry
	for _, j := range s.journals {
		if j.GameID == gameID {
			out = append(out, j)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].DatePlayed.After(out[j].DatePlayed)
	})
	return out
}

func (s *State) Segments() []Segment {
	out := make([]Segment, 0, len(s.segments))
	for _, seg := range s.segments {
		out = append(out, seg)
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Start.Before(out[j].Start)
	})
	return out
}

func (s *State) SegmentsFor(gameID string) []Segment {
	var out []Segment
	for _, seg := range s.segments {
		if seg.GameID == gameID {
			out = append(out, seg)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].Start.Before(out[j].Start)
	})
	return out
}

func (s *State) IsDeleted(id string) bool {
	return s.deleted[id]
}
