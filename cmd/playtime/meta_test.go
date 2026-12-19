package main

import (
	"testing"

	"playtime/internal/metadata"
)

func TestMetadataCacheReusesClientUntilKeyChanges(t *testing.T) {
	created := 0
	cache := &metadataCache{create: func(key string) *metadata.Client {
		created++
		return metadata.New(key)
	}}
	first := cache.get("")
	if again := cache.get(""); again != first || created != 1 {
		t.Fatalf("expected reuse, created = %d", created)
	}
	withKey := cache.get("abc")
	if withKey == first || created != 2 {
		t.Fatalf("expected new client on key change, created = %d", created)
	}
	if again := cache.get("abc"); again != withKey || created != 2 {
		t.Fatalf("expected reuse for same key, created = %d", created)
	}
	cache.get("")
	if created != 3 {
		t.Fatalf("expected new client after clearing key, created = %d", created)
	}
}
