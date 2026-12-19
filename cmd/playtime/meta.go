package main

import (
	"crypto/sha1"
	"encoding/hex"
	"path/filepath"
	"strings"
	"sync"

	"playtime/internal/metadata"
)

func instanceLockName(root string) string {
	sum := sha1.Sum([]byte(strings.ToLower(filepath.Clean(root))))
	return `Local\playtime-` + hex.EncodeToString(sum[:])[:12]
}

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
