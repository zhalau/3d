package middleware

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/time/rate"

	"github.com/Amadeus105/barys-arena/pkg/response"
)

const (
	defaultCleanupInterval = time.Minute
	defaultClientTTL       = 3 * time.Minute
)

type clientLimiter struct {
	limiter  *rate.Limiter
	lastSeen atomic.Int64
}

// RateLimiter enforces per-IP token bucket rate limiting and periodically
// removes stale client entries.
type RateLimiter struct {
	rps     rate.Limit
	burst   int
	clients sync.Map
	stopCh  chan struct{}
	once    sync.Once
}

// NewRateLimiter creates a per-IP RateLimiter with the given requests per second
// and burst capacity, starting a background cleanup goroutine.
func NewRateLimiter(rps, burst int) *RateLimiter {
	if rps <= 0 {
		rps = 10
	}
	if burst <= 0 {
		burst = 1
	}

	rl := &RateLimiter{
		rps:    rate.Limit(rps),
		burst:  burst,
		stopCh: make(chan struct{}),
	}

	go rl.cleanupLoop(defaultCleanupInterval, defaultClientTTL)
	return rl
}

// RateLimit returns a chi-compatible per-IP rate limiting middleware.
func RateLimit(rps, burst int) func(http.Handler) http.Handler {
	rl := NewRateLimiter(rps, burst)
	return rl.Middleware
}

// Middleware checks the rate limit for the client's IP address and returns
// HTTP 429 Too Many Requests when exceeded.
func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := extractClientIP(r)
		if !rl.getLimiter(ip).Allow() {
			w.Header().Set("Retry-After", "1")
			response.Error(w, http.StatusTooManyRequests, "rate limit exceeded")
			return
		}

		next.ServeHTTP(w, r)
	})
}

// Stop terminates the background cleanup goroutine.
func (rl *RateLimiter) Stop() {
	rl.once.Do(func() {
		close(rl.stopCh)
	})
}

func (rl *RateLimiter) getLimiter(ip string) *rate.Limiter {
	now := time.Now().UnixNano()
	if val, ok := rl.clients.Load(ip); ok {
		entry := val.(*clientLimiter)
		entry.lastSeen.Store(now)
		return entry.limiter
	}

	entry := &clientLimiter{
		limiter: rate.NewLimiter(rl.rps, rl.burst),
	}
	entry.lastSeen.Store(now)

	actual, _ := rl.clients.LoadOrStore(ip, entry)
	existing := actual.(*clientLimiter)
	existing.lastSeen.Store(now)
	return existing.limiter
}

func (rl *RateLimiter) cleanupLoop(interval, ttl time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			rl.cleanupStale(ttl)
		case <-rl.stopCh:
			return
		}
	}
}

func (rl *RateLimiter) cleanupStale(ttl time.Duration) {
	cutoff := time.Now().Add(-ttl).UnixNano()
	rl.clients.Range(func(key, val any) bool {
		entry := val.(*clientLimiter)
		if entry.lastSeen.Load() < cutoff {
			rl.clients.Delete(key)
		}
		return true
	})
}

func extractClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		first, _, _ := strings.Cut(xff, ",")
		if ip := net.ParseIP(strings.TrimSpace(first)); ip != nil {
			return ip.String()
		}
	}

	if xrip := strings.TrimSpace(r.Header.Get("X-Real-IP")); xrip != "" {
		if ip := net.ParseIP(xrip); ip != nil {
			return ip.String()
		}
	}

	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}
