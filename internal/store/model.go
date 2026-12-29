package store

import (
	"time"
)

type SegmentSource string

const (
	SourceAuto     SegmentSource = "auto"
	SourceManual   SegmentSource = "manual"
	SourceBackfill SegmentSource = "backfill"
)

type GameStatus string

const (
	StatusPlaying   GameStatus = "playing"
	StatusCompleted GameStatus = "completed"
	StatusAbandoned GameStatus = "abandoned"
	StatusPaused    GameStatus = "paused"
	StatusWishlist  GameStatus = "wishlist"
)

type Metadata struct {
	Source      string   `json:"source,omitempty"`
	SourceID    int64    `json:"sourceId,omitempty"`
	Description string   `json:"description,omitempty"`
	Genres      []string `json:"genres,omitempty"`
	Platforms   []string `json:"platforms,omitempty"`
	Developer   string   `json:"developer,omitempty"`
	Publisher   string   `json:"publisher,omitempty"`
	Released    string   `json:"released,omitempty"`
	CoverFile   string   `json:"coverFile,omitempty"`
}

type Game struct {
	ID           string     `json:"id"`
	Name         string     `json:"name"`
	Status       GameStatus `json:"status"`
	Rating       int        `json:"rating"`
	StartedAt    *time.Time `json:"startedAt,omitempty"`
	EndedAt      *time.Time `json:"endedAt,omitempty"`
	Installed    bool       `json:"installed"`
	ExePath      string     `json:"exePath,omitempty"`
	ExeArgs      string     `json:"exeArgs,omitempty"`
	TitlePattern string     `json:"titlePattern,omitempty"`
	MatchByTitle bool       `json:"matchByTitle,omitempty"`
	InstallPath  string     `json:"installPath,omitempty"`
	Notes        string     `json:"notes,omitempty"`
	Metadata     Metadata   `json:"metadata"`
	CreatedAt    time.Time  `json:"createdAt"`
	UpdatedAt    time.Time  `json:"updatedAt"`
}

type JournalEntry struct {
	ID         string    `json:"id"`
	GameID     string    `json:"gameId"`
	Title      string    `json:"title"`
	Body       string    `json:"body"`
	DatePlayed time.Time `json:"datePlayed"`
	CreatedAt  time.Time `json:"createdAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
}

type Segment struct {
	ID      string        `json:"id"`
	GameID  string        `json:"gameId"`
	Start   time.Time     `json:"start"`
	End     time.Time     `json:"end"`
	Seconds int           `json:"seconds"`
	Source  SegmentSource `json:"source"`
	Note    string        `json:"note,omitempty"`
}
