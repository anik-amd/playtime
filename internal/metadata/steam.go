package metadata

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"
)

const steamResultLimit = 12

type steamPlatforms struct {
	Windows bool `json:"windows"`
	Mac     bool `json:"mac"`
	Linux   bool `json:"linux"`
}

func (p steamPlatforms) names() []string {
	out := []string{}
	if p.Windows {
		out = append(out, "Windows")
	}
	if p.Mac {
		out = append(out, "macOS")
	}
	if p.Linux {
		out = append(out, "Linux")
	}
	return out
}

type steamSearchPayload struct {
	Items []struct {
		Type      string         `json:"type"`
		Name      string         `json:"name"`
		ID        int64          `json:"id"`
		Platforms steamPlatforms `json:"platforms"`
	} `json:"items"`
}

type steamAppData struct {
	Developers []string       `json:"developers"`
	Publishers []string       `json:"publishers"`
	Platforms  steamPlatforms `json:"platforms"`
	Genres     []struct {
		Description string `json:"description"`
	} `json:"genres"`
	ReleaseDate struct {
		ComingSoon bool   `json:"coming_soon"`
		Date       string `json:"date"`
	} `json:"release_date"`
}

func steamCoverURL(appID int64) string {
	return "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/" + strconv.FormatInt(appID, 10) + "/library_600x900.jpg"
}

func (c *Client) steamSearch(ctx context.Context, query string) ([]Result, error) {
	q := url.Values{}
	q.Set("term", query)
	q.Set("cc", "us")
	q.Set("l", "english")
	var payload steamSearchPayload
	if err := c.getJSON(ctx, c.steamSearchURL+"?"+q.Encode(), &payload); err != nil {
		return nil, err
	}
	out := make([]Result, 0, steamResultLimit)
	for _, item := range payload.Items {
		name := strings.TrimSpace(item.Name)
		if item.Type != "app" || item.ID <= 0 || name == "" {
			continue
		}
		out = append(out, Result{
			Source:    SourceSteam,
			SourceID:  item.ID,
			Name:      name,
			Platforms: item.Platforms.names(),
			CoverURL:  steamCoverURL(item.ID),
		})
		if len(out) == steamResultLimit {
			break
		}
	}
	return out, nil
}

func (c *Client) steamDetail(ctx context.Context, id int64) (Result, error) {
	key := strconv.FormatInt(id, 10)
	q := url.Values{}
	q.Set("appids", key)
	q.Set("filters", "genres,release_date,developers,publishers,platforms")
	var payload map[string]struct {
		Success bool            `json:"success"`
		Data    json.RawMessage `json:"data"`
	}
	if err := c.getJSON(ctx, c.steamDetailURL+"?"+q.Encode(), &payload); err != nil {
		return Result{}, err
	}
	entry, ok := payload[key]
	if !ok || !entry.Success || len(entry.Data) == 0 || entry.Data[0] != '{' {
		return Result{}, errors.New("steam app not found")
	}
	var data steamAppData
	if err := json.Unmarshal(entry.Data, &data); err != nil {
		return Result{}, err
	}
	res := Result{
		Source:    SourceSteam,
		SourceID:  id,
		Platforms: data.Platforms.names(),
		CoverURL:  steamCoverURL(id),
	}
	if len(data.Developers) > 0 {
		res.Developer = data.Developers[0]
	}
	if len(data.Publishers) > 0 {
		res.Publisher = data.Publishers[0]
	}
	genres := make([]string, 0, len(data.Genres))
	for _, g := range data.Genres {
		if g.Description != "" {
			genres = append(genres, g.Description)
		}
	}
	sort.Strings(genres)
	res.Genres = genres
	if !data.ReleaseDate.ComingSoon {
		res.Released = normalizeReleased(data.ReleaseDate.Date)
	}
	return res, nil
}

func normalizeReleased(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	for _, layout := range []string{"2 Jan, 2006", "Jan 2, 2006", "2 January, 2006", "January 2, 2006"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.Format("2006-01-02")
		}
	}
	if len(s) == 4 {
		if _, err := strconv.Atoi(s); err == nil {
			return s
		}
	}
	return ""
}
