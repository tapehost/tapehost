package publish

import "testing"

func TestMIMEType(t *testing.T) {
	tests := []struct {
		path string
		want string
	}{
		{"index.html", "text/html; charset=utf-8"},
		{"assets/app.mjs", "text/javascript; charset=utf-8"},
		{"style.css", "text/css; charset=utf-8"},
		{"data.json", "application/json"},
		{"pic.png", "image/png"},
		{"unknown.bin", "application/octet-stream"},
	}
	for _, tc := range tests {
		if got := MIMEType(tc.path); got != tc.want {
			t.Errorf("MIMEType(%q) = %q, want %q", tc.path, got, tc.want)
		}
	}
}