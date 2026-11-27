package api

import (
	"net/http"
	"sync"
	"time"
)

type ipBucket struct {
	mu       sync.Mutex
	tokens   int
	lastFill time.Time
}

// AuthRateLimiter limits auth endpoints per client IP.
type AuthRateLimiter struct {
	perMin int
	ips    sync.Map
}

func NewAuthRateLimiter(perMin int) *AuthRateLimiter {
	return &AuthRateLimiter{perMin: perMin}
}

func (l *AuthRateLimiter) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := r.RemoteAddr
		if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
			ip = fwd
		}
		if !l.allow(ip) {
			writeError(w, r, http.StatusTooManyRequests, "rate_limited", "too many requests")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (l *AuthRateLimiter) allow(ip string) bool {
	now := time.Now()
	v, _ := l.ips.LoadOrStore(ip, &ipBucket{tokens: l.perMin, lastFill: now})
	b := v.(*ipBucket)
	b.mu.Lock()
	defer b.mu.Unlock()
	if now.Sub(b.lastFill) >= time.Minute {
		b.tokens = l.perMin
		b.lastFill = now
	}
	if b.tokens <= 0 {
		return false
	}
	b.tokens--
	return true
}