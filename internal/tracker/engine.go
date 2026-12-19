package tracker

import (
	"time"

	"playtime/internal/store"
)

type Input struct {
	At      time.Time
	ExePath string
	Title   string
	Idle    bool
}

type Config struct {
	Grace time.Duration
}

type Session struct {
	GameID  string
	Start   time.Time
	End     time.Time
	Seconds int
}

type Engine struct {
	cfg     Config
	matcher *Matcher
	active  *Session
	lastOn  time.Time
}

func NewEngine(cfg Config, matcher *Matcher) *Engine {
	return &Engine{cfg: cfg, matcher: matcher}
}

func (e *Engine) Tick(in Input) (closed *Session) {
	gameID, ok := e.matcher.Match(in.ExePath, in.Title)

	if e.active != nil && ok && gameID == e.active.GameID {
		if in.Idle {
			e.lastOn = in.At
			return nil
		}
		e.active.Seconds += int(in.At.Sub(e.lastOn).Seconds())
		e.lastOn = in.At
		return nil
	}

	if e.active != nil {
		if ok && gameID != e.active.GameID {
			closed = e.finish(in.At)
			if !in.Idle {
				e.begin(gameID, in.At)
			}
			return closed
		}
		if !ok {
			if in.At.Sub(e.lastOn) > e.cfg.Grace {
				closed = e.finish(e.lastOn)
			}
			return closed
		}
	}

	if ok && !in.Idle {
		e.begin(gameID, in.At)
	}
	return nil
}

func (e *Engine) begin(gameID string, at time.Time) {
	e.active = &Session{GameID: gameID, Start: at}
	e.lastOn = at
}

func (e *Engine) finish(at time.Time) *Session {
	s := e.active
	if s == nil {
		return nil
	}
	s.End = at
	e.active = nil
	if s.Seconds <= 0 {
		return nil
	}
	return s
}

func (e *Engine) Current() (Session, bool) {
	if e.active == nil {
		return Session{}, false
	}
	return *e.active, true
}

func (e *Engine) ForceClose(at time.Time) *Session {
	return e.finish(at)
}

func (s *Session) Segment() store.Segment {
	return store.Segment{
		ID:      newID(s.GameID, s.Start),
		GameID:  s.GameID,
		Start:   s.Start,
		End:     s.End,
		Seconds: s.Seconds,
		Source:  store.SourceAuto,
	}
}
