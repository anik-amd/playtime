package store

import (
	"bufio"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

type Log struct {
	root     string
	deviceID string
}

func NewLog(root, deviceID string) Log {
	return Log{root: root, deviceID: deviceID}
}

func (l Log) path(day string) string {
	return filepath.Join(l.root, "events", l.deviceID, day+".jsonl")
}

func (l Log) days() []string {
	dir := filepath.Join(l.root, "events", l.deviceID)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var days []string
	for _, e := range entries {
		name := e.Name()
		if strings.HasSuffix(name, ".jsonl") {
			days = append(days, strings.TrimSuffix(name, ".jsonl"))
		}
	}
	sort.Strings(days)
	return days
}

func (l Log) Append(events ...Event) error {
	if err := os.MkdirAll(filepath.Join(l.root, "events", l.deviceID), 0o755); err != nil {
		return err
	}
	now := time.Now()
	for i := range events {
		events[i].At = now
		events[i].DeviceID = l.deviceID
	}
	day := now.Format("2006-01-02")
	p := l.path(day)
	f, err := os.OpenFile(p, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	defer w.Flush()
	for i := range events {
		line, err := events[i].Encode()
		if err != nil {
			return err
		}
		if _, err := w.Write(line); err != nil {
			return err
		}
		if err := w.WriteByte('\n'); err != nil {
			return err
		}
	}
	return nil
}

func (l Log) ReadAll() ([]Event, error) {
	var out []Event
	for _, day := range l.days() {
		f, err := os.Open(l.path(day))
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				continue
			}
			return nil, err
		}
		scanner := bufio.NewScanner(f)
		scanner.Buffer(make([]byte, 1024*1024), 8*1024*1024)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" {
				continue
			}
			e, err := DecodeEvent([]byte(line))
			if err != nil {
				return nil, err
			}
			out = append(out, e)
		}
		if err := scanner.Err(); err != nil {
			return nil, err
		}
		f.Close()
	}
	return out, nil
}

type ReplayResult struct {
	Games      int
	Journals   int
	Segments   int
	EventsRead int
}

func Replay(log Log) (*State, ReplayResult, error) {
	events, err := log.ReadAll()
	if err != nil {
		return nil, ReplayResult{}, err
	}
	state := NewState()
	result := ReplayResult{EventsRead: len(events)}
	for _, e := range events {
		state.Apply(e)
		switch e.Kind {
		case KindGame:
			result.Games++
		case KindJournal:
			result.Journals++
		case KindSegment:
			result.Segments++
		}
	}
	return state, result, nil
}
