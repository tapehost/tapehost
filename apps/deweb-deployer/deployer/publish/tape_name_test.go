package publish

import "testing"

func TestFormatCanonicalTapeNameXLayer(t *testing.T) {
	got := FormatCanonicalTapeName(42, 0, xlayerTestnetTapeArea)
	want := "42.2.0.tape"
	if got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}