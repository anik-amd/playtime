//go:build windows

package platform

import "unicode/utf16"

func copyUTF16(dst []uint16, s string) {
	enc := utf16.Encode([]rune(s))
	if len(enc) > len(dst)-1 {
		enc = enc[:len(dst)-1]
	}
	for i := range dst {
		dst[i] = 0
	}
	copy(dst, enc)
}
