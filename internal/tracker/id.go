package tracker

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"time"
)

func newID(gameID string, at time.Time) string {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("%s-%d", gameID, at.UnixNano())
	}
	return fmt.Sprintf("%s-%d-%s", gameID, at.UnixNano(), hex.EncodeToString(b[:]))
}
