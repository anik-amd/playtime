package metadata

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	SourceSteam = "steam"
	SourceTGDB  = "tgdb"
)

type Result struct {
	Source      string   `json:"source"`
	SourceID    int64    `json:"sourceId"`
	Name        string   `json:"name"`
	Description string   `json:"description,omitempty"`
	Genres      []string `json:"genres,omitempty"`
	Platforms   []string `json:"platforms,omitempty"`
	Developer   string   `json:"developer,omitempty"`
	Publisher   string   `json:"publisher,omitempty"`
	Released    string   `json:"released,omitempty"`
	CoverURL    string   `json:"coverUrl,omitempty"`
}

type Client struct {
	steamSearchURL string
	steamDetailURL string
	tgdbURL        string
	tgdbKey        string
	http           *http.Client
	pace           time.Duration
	retryDelay     time.Duration
	mu             sync.Mutex
	last           time.Time
}

func New(tgdbKey string) *Client {
	return &Client{
		steamSearchURL: "https://store.steampowered.com/api/storesearch",
		steamDetailURL: "https://store.steampowered.com/api/appdetails",
		tgdbURL:        "https://api.thegamesdb.net",
		tgdbKey:        strings.TrimSpace(tgdbKey),
		http:           &http.Client{Timeout: 15 * time.Second},
		pace:           300 * time.Millisecond,
		retryDelay:     2 * time.Second,
	}
}

func (c *Client) RetroEnabled() bool {
	return c.tgdbKey != ""
}

func (c *Client) Search(ctx context.Context, query string) ([]Result, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, errors.New("search query required")
	}
	results, err := c.steamSearch(ctx, query)
	if err != nil {
		return nil, err
	}
	if c.RetroEnabled() {
		if retro, err := c.tgdbSearch(ctx, query); err == nil {
			if len(retro) > steamResultLimit {
				retro = retro[:steamResultLimit]
			}
			results = append(results, retro...)
		}
	}
	return results, nil
}

func (c *Client) Detail(ctx context.Context, source string, id int64) (Result, error) {
	if id <= 0 {
		return Result{}, errors.New("invalid metadata id")
	}
	switch source {
	case SourceSteam:
		return c.steamDetail(ctx, id)
	case SourceTGDB:
		return c.tgdbDetail(ctx, id)
	}
	return Result{}, errors.New("unknown metadata source")
}

func (c *Client) get(ctx context.Context, raw string) (*http.Response, error) {
	for attempt := 0; ; attempt++ {
		if err := c.wait(ctx); err != nil {
			return nil, err
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, raw, nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("User-Agent", "playtime")
		resp, err := c.http.Do(req)
		if err != nil {
			return nil, err
		}
		if resp.StatusCode == http.StatusTooManyRequests && attempt == 0 {
			_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1<<10))
			resp.Body.Close()
			if err := sleep(ctx, c.retryDelay); err != nil {
				return nil, err
			}
			continue
		}
		return resp, nil
	}
}

func (c *Client) getJSON(ctx context.Context, raw string, v any) error {
	resp, err := c.get(ctx, raw)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 256))
		return fmt.Errorf("metadata request failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(msg)))
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(v)
}

func (c *Client) wait(ctx context.Context) error {
	if c.pace <= 0 {
		return nil
	}
	c.mu.Lock()
	now := time.Now()
	next := now
	if !c.last.IsZero() {
		next = c.last.Add(c.pace)
	}
	if next.Before(now) {
		next = now
	}
	c.last = next
	c.mu.Unlock()
	return sleep(ctx, next.Sub(now))
}

func sleep(ctx context.Context, d time.Duration) error {
	if d <= 0 {
		return nil
	}
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}
