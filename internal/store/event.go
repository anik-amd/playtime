package store

import (
	"encoding/json"
	"time"
)

type EventKind string

const (
	KindGame          EventKind = "game"
	KindGameDelete    EventKind = "gameDelete"
	KindJournal       EventKind = "journal"
	KindJournalDelete EventKind = "journalDelete"
	KindSegment       EventKind = "segment"
	KindSegmentDelete EventKind = "segmentDelete"
)

type Event struct {
	Kind      EventKind     `json:"kind"`
	At        time.Time     `json:"at"`
	DeviceID  string        `json:"deviceId"`
	Game      *Game         `json:"game,omitempty"`
	GameID    string        `json:"gameId,omitempty"`
	Journal   *JournalEntry `json:"journal,omitempty"`
	JournalID string        `json:"journalId,omitempty"`
	Segment   *Segment      `json:"segment,omitempty"`
	SegmentID string        `json:"segmentId,omitempty"`
}

func (e Event) Encode() ([]byte, error) {
	return json.Marshal(e)
}

func DecodeEvent(line []byte) (Event, error) {
	var e Event
	err := json.Unmarshal(line, &e)
	return e, err
}
