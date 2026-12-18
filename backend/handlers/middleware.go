package handlers

import (
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"voting-rights.eci.gov.in/services"
)

// LoggingMiddleware logs all requests with method, path, status, and latency
// NEVER logs request/response body (privacy-preserving)
func LoggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		// Wrap response writer to capture status code
		wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

		// Call next handler
		next.ServeHTTP(wrapped, r)

		// Log request
		duration := time.Since(start)
		log.Printf(
			"%s | %s %s | %d %s | %v",
			start.Format("2006-01-02 15:04:05"),
			r.Method,
			r.URL.Path,
			wrapped.statusCode,
			http.StatusText(wrapped.statusCode),
			duration,
		)
	})
}

// responseWriter wraps http.ResponseWriter to capture status code
type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// TLSEnforceMiddleware requires HTTPS (rejects HTTP)
func TLSEnforceMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Check if request is HTTPS
		if r.TLS == nil {
			sendError(w, http.StatusForbidden, "TLS required - HTTPS only")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ContextInjectionMiddleware injects services into request context
func ContextInjectionMiddleware(
	authSvc *services.AuthService,
	voteSvc *services.VoteService,
	nullSvc *services.NullificationService,
) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			// Create new context with services
			ctx := withServices(r.Context(), authSvc, voteSvc, nullSvc)

			// Call next handler with new context
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// SecurityHeadersMiddleware sets production HTTP security headers on every response.
func SecurityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		// Prevent embedding in iframes (clickjacking)
		w.Header().Set("X-Frame-Options", "DENY")
		// Enforce MIME type sniffing protection
		w.Header().Set("X-Content-Type-Options", "nosniff")
		// Referrer policy — no referrer for privacy
		w.Header().Set("Referrer-Policy", "no-referrer")
		// Permissions policy — restrict sensitive browser APIs
		w.Header().Set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
		// HSTS — 1 year, include subdomains
		w.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		// Content-Security-Policy — tight whitelist
		w.Header().Set("Content-Security-Policy",
			"default-src 'none'; "+
				"script-src 'none'; "+
				"style-src 'none'; "+
				"img-src 'none'; "+
				"connect-src 'self'; "+
				"frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	})
}

// ── Rate Limiter ─────────────────────────────────────────────────────────────

type ipBucket struct {
	count  int
	window time.Time
}

var (
	rateMu      sync.Mutex
	rateBuckets = make(map[string]*ipBucket)
)

const (
	rateLimit  = 100             // max requests per window
	rateWindow = 1 * time.Minute // window size
)

// RateLimitMiddleware applies per-IP rate limiting.
// Sensitive write endpoints should have a much lower limit in production.
func RateLimitMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := realIP(r)

		rateMu.Lock()
		bucket, ok := rateBuckets[ip]
		if !ok || time.Since(bucket.window) > rateWindow {
			rateBuckets[ip] = &ipBucket{count: 1, window: time.Now()}
			rateMu.Unlock()
		} else {
			bucket.count++
			count := bucket.count
			rateMu.Unlock()
			if count > rateLimit {
				w.Header().Set("Retry-After", "60")
				sendError(w, http.StatusTooManyRequests, "rate limit exceeded — please wait 60 seconds")
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func realIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// CORSMiddleware handles CORS — in production, restricts to allowed origins.
func CORSMiddleware(next http.Handler) http.Handler {
	// Read allowed origins from env; deny cross-origin requests by default
	allowedOriginsEnv := os.Getenv("ALLOWED_ORIGINS")
	allowedOrigins := map[string]bool{}
	if allowedOriginsEnv != "" {
		for _, o := range strings.Split(allowedOriginsEnv, ",") {
			o = strings.TrimSpace(o)
			if o != "" {
				allowedOrigins[o] = true
			}
		}
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")

		var allowOrigin string
		if origin != "" && !allowedOrigins[origin] {
			sendError(w, 403, "origin denied")
			return
		}
		if allowedOrigins[origin] {
			allowOrigin = origin
		}

		if allowOrigin != "" {
			w.Header().Set("Access-Control-Allow-Origin", allowOrigin)
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-API-Key, X-Request-ID, X-CSRF-Token")
		w.Header().Set("Access-Control-Max-Age", "86400")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

// RecoveryMiddleware recovers from panics and returns 500
func RecoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				log.Print("request panic")
				sendError(w, http.StatusInternalServerError, "internal server error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// ChainMiddleware chains multiple middleware together
func ChainMiddleware(handler http.Handler, middleware ...func(http.Handler) http.Handler) http.Handler {
	for i := len(middleware) - 1; i >= 0; i-- {
		handler = middleware[i](handler)
	}
	return handler
}
