package metadata

import (
	"context"
	"errors"
	"net/url"
	"strconv"
	"strings"
)

type tgdbPayload struct {
	Code int `json:"code"`
	Data struct {
		Count int `json:"count"`
		Games []struct {
			ID          int64  `json:"id"`
			Title       string `json:"game_title"`
			ReleaseDate string `json:"release_date"`
			Platform    int64  `json:"platform"`
			Overview    string `json:"overview"`
		} `json:"games"`
	} `json:"data"`
	Include struct {
		Boxart struct {
			BaseURL struct {
				Original string `json:"original"`
			} `json:"base_url"`
			Data map[string][]struct {
				Type     string `json:"type"`
				Side     string `json:"side"`
				Filename string `json:"filename"`
			} `json:"data"`
		} `json:"boxart"`
		Platform struct {
			Data map[string]struct {
				Name string `json:"name"`
			} `json:"data"`
		} `json:"platform"`
	} `json:"include"`
}

func (c *Client) tgdbSearch(ctx context.Context, query string) ([]Result, error) {
	if !c.RetroEnabled() {
		return nil, errors.New("thegamesdb key not configured")
	}
	q := url.Values{}
	q.Set("apikey", c.tgdbKey)
	q.Set("name", query)
	q.Set("include", "boxart,platform")
	q.Set("fields", "overview")
	var payload tgdbPayload
	if err := c.getJSON(ctx, c.tgdbURL+"/v1/Games/ByGameName?"+q.Encode(), &payload); err != nil {
		return nil, err
	}
	return payload.results(), nil
}

func (c *Client) tgdbDetail(ctx context.Context, id int64) (Result, error) {
	if !c.RetroEnabled() {
		return Result{}, errors.New("thegamesdb key not configured")
	}
	q := url.Values{}
	q.Set("apikey", c.tgdbKey)
	q.Set("id", strconv.FormatInt(id, 10))
	q.Set("include", "boxart,platform")
	var payload tgdbPayload
	if err := c.getJSON(ctx, c.tgdbURL+"/v1/Games/ByGameID?"+q.Encode(), &payload); err != nil {
		return Result{}, err
	}
	results := payload.results()
	if len(results) == 0 {
		return Result{}, errors.New("thegamesdb game not found")
	}
	return results[0], nil
}

func (p tgdbPayload) results() []Result {
	out := make([]Result, 0, len(p.Data.Games))
	for _, g := range p.Data.Games {
		title := strings.TrimSpace(g.Title)
		if g.ID <= 0 || title == "" {
			continue
		}
		res := Result{
			Source:      SourceTGDB,
			SourceID:    g.ID,
			Name:        title,
			Description: strings.TrimSpace(g.Overview),
			Released:    strings.TrimSpace(g.ReleaseDate),
			CoverURL:    p.coverURL(g.ID),
		}
		if name := p.platformName(g.Platform); name != "" {
			res.Platforms = []string{name}
		}
		out = append(out, res)
	}
	return out
}

func (p tgdbPayload) coverURL(id int64) string {
	base := strings.TrimRight(p.Include.Boxart.BaseURL.Original, "/")
	if base == "" {
		return ""
	}
	for _, img := range p.Include.Boxart.Data[strconv.FormatInt(id, 10)] {
		if img.Type == "boxart" && img.Side == "front" && img.Filename != "" {
			return base + "/" + strings.TrimLeft(img.Filename, "/")
		}
	}
	return ""
}

func (p tgdbPayload) platformName(id int64) string {
	if id <= 0 {
		return ""
	}
	return p.Include.Platform.Data[strconv.FormatInt(id, 10)].Name
}
