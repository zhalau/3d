package middleware

import (
	"log/slog"
	"net/http"
	"runtime/debug"

	"github.com/Amadeus105/barys-arena/pkg/response"
)

// Recovery catches panics in downstream handlers, logs the stack trace using
// slog.Default(), and responds with a 500 JSON error.
func Recovery(next http.Handler) http.Handler {
	return RecoveryWith(slog.Default())(next)
}

// RecoveryWith returns a panic recovery middleware using the provided slog.Logger.
// If logger is nil, slog.Default() is used.
func RecoveryWith(logger *slog.Logger) func(http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					// Preserve net/http's intentional connection abort sentinel.
					if rec == http.ErrAbortHandler {
						panic(rec)
					}

					logger.ErrorContext(r.Context(), "panic recovered",
						slog.Any("error", rec),
						slog.String("method", r.Method),
						slog.String("path", r.URL.Path),
						slog.String("request_id", GetRequestID(r.Context())),
						slog.String("stack", string(debug.Stack())),
					)

					response.Error(w, http.StatusInternalServerError, "internal server error")
				}
			}()

			next.ServeHTTP(w, r)
		})
	}
}
