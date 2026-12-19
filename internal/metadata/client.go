package metadata

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"
)

type Result struct {
	IGDBID    int64    `json:"igdbId"`
	Name      string   `json:"name"`
	Genres    []string `json:"genres,omitempty"`
	Platforms []string `json:"platforms,omitempty"`
	Developer string   `json:"developer,omitempty"`
	Publisher string   `json:"publisher,omitempty"`
	Released  string   `json:"released,omitempty"`
	Summary   string   `json:"summary,omitempty"`
	ImageID   string   `json:"imageId,omitempty"`
}

type Client struct {
	clientID     string
	clientSecret string
	tokenURL     string
	apiURL       string
	imageURL     string
	http         *http.Client

	mu      sync.Mutex
	token   string
	expires time.Time
}

func New(clientID, clientSecret string) *Client {
	return &Client{
		clientID:     clientID,
		clientSecret: clientSecret,
		tokenURL:     "https://id.twitch.tv/oauth2/token",
		apiURL:       "https://api.igdb.com/v4/games",
		imageURL:     "https://images.igdb.com/igdb/image/upload/t_cover_big/",
		http:         &http.Client{Timeout: 15 * time.Second},
	}
}

func (c *Client) Configured() bool {
	return c.clientID != "" && c.clientSecret != ""
}

func (c *Client) Search(ctx context.Context, query string) ([]Result, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, errors.New("search query required")
	}
	if !c.Configured() {
		return nil, errors.New("igdb keys not configured")
	}
	body := fmt.Sprintf(`search %s; fields name,genres.name,platforms.name,first_release_date,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,summary,cover.image_id; limit 8;`, quote(query))
	for attempt := 0; attempt < 2; attempt++ {
		token, err := c.accessToken(ctx, attempt > 0)
		if err != nil {
			return nil, err
		}
		results, status, err := c.doSearch(ctx, token, body)
		if status == http.StatusUnauthorized && attempt == 0 {
			c.invalidate(token)
			continue
		}
		return results, err
	}
	return nil, errors.New("igdb authorization failed")
}

func (c *Client) doSearch(ctx context.Context, token, body string) ([]Result, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.apiURL, strings.NewReader(body))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Client-ID", c.clientID)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Content-Type", "text/plain")
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, resp.StatusCode, fmt.Errorf("igdb search failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(msg)))
	}
	var raw []apiGame
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&raw); err != nil {
		return nil, resp.StatusCode, err
	}
	out := make([]Result, 0, len(raw))
	for _, g := range raw {
		out = append(out, g.result())
	}
	return out, resp.StatusCode, nil
}

type apiGame struct {
	ID                int64   `json:"id"`
	Name              string  `json:"name"`
	FirstReleaseDate  int64   `json:"first_release_date"`
	Summary           string  `json:"summary"`
	Genres            []named `json:"genres"`
	Platforms         []named `json:"platforms"`
	InvolvedCompanies []struct {
		Developer bool  `json:"developer"`
		Publisher bool  `json:"publisher"`
		Company   named `json:"company"`
	} `json:"involved_companies"`
	Cover *struct {
		ImageID string `json:"image_id"`
	} `json:"cover"`
}

type named struct {
	Name string `json:"name"`
}

func (g apiGame) result() Result {
	r := Result{
		IGDBID:    g.ID,
		Name:      g.Name,
		Genres:    names(g.Genres),
		Platforms: names(g.Platforms),
		Summary:   strings.TrimSpace(g.Summary),
	}
	if g.FirstReleaseDate > 0 {
		r.Released = time.Unix(g.FirstReleaseDate, 0).UTC().Format("2006-01-02")
	}
	for _, ic := range g.InvolvedCompanies {
		if ic.Developer && r.Developer == "" {
			r.Developer = ic.Company.Name
		}
		if ic.Publisher && r.Publisher == "" {
			r.Publisher = ic.Company.Name
		}
	}
	if g.Cover != nil {
		r.ImageID = g.Cover.ImageID
	}
	return r
}

func names(in []named) []string {
	if len(in) == 0 {
		return nil
	}
	out := make([]string, 0, len(in))
	for _, n := range in {
		if n.Name != "" {
			out = append(out, n.Name)
		}
	}
	sort.Strings(out)
	return out
}

func quote(s string) string {
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(s) + `"`
}

func (c *Client) accessToken(ctx context.Context, force bool) (string, error) {
	c.mu.Lock()
	if !force && c.token != "" && time.Now().Before(c.expires) {
		tok := c.token
		c.mu.Unlock()
		return tok, nil
	}
	c.mu.Unlock()

	q := url.Values{}
	q.Set("client_id", c.clientID)
	q.Set("client_secret", c.clientSecret)
	q.Set("grant_type", "client_credentials")
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.tokenURL+"?"+q.Encode(), nil)
	if err != nil {
		return "", err
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return "", fmt.Errorf("igdb token failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(msg)))
	}
	var payload struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&payload); err != nil {
		return "", err
	}
	if payload.AccessToken == "" {
		return "", errors.New("igdb token missing from response")
	}
	ttl := time.Duration(payload.ExpiresIn) * time.Second
	if ttl <= 0 {
		ttl = time.Hour
	}
	c.mu.Lock()
	c.token = payload.AccessToken
	c.expires = time.Now().Add(ttl - time.Minute)
	c.mu.Unlock()
	return payload.AccessToken, nil
}

func (c *Client) invalidate(token string) {
	c.mu.Lock()
	if c.token == token {
		c.token = ""
		c.expires = time.Time{}
	}
	c.mu.Unlock()
}
