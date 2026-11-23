package publish

import (
	"path/filepath"
	"strings"
)

// MIMEType returns the content type for a site path (POSIX-style relative path).
func MIMEType(relPath string) string {
	ext := strings.ToLower(filepath.Ext(relPath))
	if len(ext) > 0 {
		ext = ext[1:]
	}
	switch ext {
	case "html", "htm":
		return "text/html; charset=utf-8"
	case "css":
		return "text/css; charset=utf-8"
	case "js", "mjs":
		return "text/javascript; charset=utf-8"
	case "json":
		return "application/json"
	case "svg":
		return "image/svg+xml"
	case "png":
		return "image/png"
	case "webp":
		return "image/webp"
	case "woff2":
		return "font/woff2"
	default:
		if strings.HasSuffix(strings.ToLower(relPath), ".html") {
			return "text/html; charset=utf-8"
		}
		if strings.HasSuffix(strings.ToLower(relPath), ".css") {
			return "text/css; charset=utf-8"
		}
		if strings.HasSuffix(strings.ToLower(relPath), ".js") || strings.HasSuffix(strings.ToLower(relPath), ".mjs") {
			return "text/javascript; charset=utf-8"
		}
		return "application/octet-stream"
	}
}