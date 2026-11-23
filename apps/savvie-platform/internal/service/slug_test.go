package service

import "testing"

func TestSlugify(t *testing.T) {
	if Slugify("My Cool Site") != "my-cool-site" {
		t.Fatalf("unexpected %q", Slugify("My Cool Site"))
	}
}