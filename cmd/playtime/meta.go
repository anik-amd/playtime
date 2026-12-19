package main

import (
	"sync"

	"playtime/internal/metadata"
)

type metadataCache struct {
	mu     sync.Mutex
	key    string
	client *metadata.Client
	create func(string) *metadata.Client
}

func (c *metadataCache) get(key string) *metadata.Client {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.client != nil && c.key == key {
		return c.client
	}
	c.key = key
	c.client = c.create(key)
	return c.client
}
