package store

import (
	"sync"
	"time"
)

type Store struct {
	mu    sync.RWMutex
	log   Log
	state *State
}

func Open(root, deviceID string) (*Store, error) {
	log := NewLog(root, deviceID)
	state, _, err := Replay(log)
	if err != nil {
		return nil, err
	}
	return &Store{log: log, state: state}, nil
}

func (s *Store) Games() []Game {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.Games()
}

func (s *Store) Game(id string) (Game, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.Game(id)
}

func (s *Store) Journals() []JournalEntry {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.Journals()
}

func (s *Store) JournalsFor(gameID string) []JournalEntry {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.JournalsFor(gameID)
}

func (s *Store) Segments() []Segment {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.Segments()
}

func (s *Store) SegmentsFor(gameID string) []Segment {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.state.SegmentsFor(gameID)
}

func (s *Store) Apply(events ...Event) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.log.Append(events...); err != nil {
		return err
	}
	for _, e := range events {
		s.state.Apply(e)
	}
	return nil
}

func (s *Store) SaveGame(g Game) error {
	g.UpdatedAt = time.Now().UTC()
	return s.Apply(Event{Kind: KindGame, Game: &g})
}

func (s *Store) DeleteGame(id string) error {
	return s.Apply(Event{Kind: KindGameDelete, GameID: id})
}

func (s *Store) SaveJournal(j JournalEntry) error {
	j.UpdatedAt = time.Now().UTC()
	return s.Apply(Event{Kind: KindJournal, Journal: &j})
}

func (s *Store) DeleteJournal(id string) error {
	return s.Apply(Event{Kind: KindJournalDelete, JournalID: id})
}

func (s *Store) AddSegment(seg Segment) error {
	if g, ok := s.Game(seg.GameID); ok && g.StartedAt == nil {
		start := seg.Start
		for _, existing := range s.SegmentsFor(seg.GameID) {
			if existing.Start.Before(start) {
				start = existing.Start
			}
		}
		g.StartedAt = &start
		if err := s.SaveGame(g); err != nil {
			return err
		}
	}
	return s.Apply(Event{Kind: KindSegment, Segment: &seg})
}

func (s *Store) DeleteSegment(id string) error {
	return s.Apply(Event{Kind: KindSegmentDelete, SegmentID: id})
}

func (s *Store) Reload() error {
	state, _, err := Replay(s.log)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.state = state
	return nil
}
