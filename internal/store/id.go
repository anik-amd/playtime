package store

import (
	"crypto/rand"
	"encoding/hex"
	"time"
)

func NewID() string {
	var b [10]byte
	if _, err := rand.Read(b[:]); err != nil {
		return time.Now().UTC().Format("20060102150405.000000000")
	}
	return hex.EncodeToString(b[:])
}
