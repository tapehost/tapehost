package publish

import (
	"strings"
	"testing"
)

func TestParseEthAddress(t *testing.T) {
	addr := "0xe8BD343CbF75420b443A8620D8020B263E4798E5"
	got, err := parseEthAddress("Warning: experimental\n" + addr)
	if err != nil || !strings.EqualFold(got, addr) {
		t.Fatalf("parseEthAddress warning prefix: got %q err %v", got, err)
	}
}

func TestParseCastBool(t *testing.T) {
	tests := []struct {
		in   string
		want bool
		ok   bool
	}{
		{"true", true, true},
		{"false", false, true},
		{"Warning: deprecated\nfalse", false, true},
		{"Warning: deprecated\ntrue", true, true},
		{"0x0000000000000000000000000000000000000000000000000000000000000000", false, true},
		{"0x0000000000000000000000000000000000000000000000000000000000000001", true, true},
		{"", false, false},
	}
	for _, tc := range tests {
		got, err := parseCastBool(tc.in)
		if tc.ok && err != nil {
			t.Fatalf("parseCastBool(%q): %v", tc.in, err)
		}
		if !tc.ok && err == nil {
			t.Fatalf("parseCastBool(%q): expected error", tc.in)
		}
		if tc.ok && got != tc.want {
			t.Fatalf("parseCastBool(%q) = %v want %v", tc.in, got, tc.want)
		}
	}
}