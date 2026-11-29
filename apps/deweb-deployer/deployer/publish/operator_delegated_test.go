package publish

import (
	"reflect"
	"testing"
)

func TestParseCastStringArray(t *testing.T) {
	if got := parseCastStringArray("[]"); len(got) != 0 {
		t.Fatalf("expected empty slice, got %v", got)
	}
	got := parseCastStringArray(`["index.html", "assets/index-abc.js"]`)
	want := []string{"index.html", "assets/index-abc.js"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	got2 := parseCastStringArray(`[index.html, assets/app.js]`)
	want2 := []string{"index.html", "assets/app.js"}
	if !reflect.DeepEqual(got2, want2) {
		t.Fatalf("got %v, want %v", got2, want2)
	}
}

func TestFindStalePaths(t *testing.T) {
	existing := []string{"index.html", "assets/old-123.js", "deleted.css", "assets/old-123.js"}
	arts := []Artifact{
		{RelPath: "index.html"},
		{RelPath: "assets/new-456.js"},
	}
	got := findStalePaths(existing, arts)
	want := []string{"assets/old-123.js", "deleted.css"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}
