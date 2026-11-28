package middleware

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/pkg/jwt"
	"github.com/Amadeus105/barys-arena/pkg/response"
)

type userContextKey struct{}

// ErrUserNotInContext is returned when authenticated user claims are not present in context.
var ErrUserNotInContext = errors.New("user claims not found in context")

// JWTAuth validates the Bearer JWT token from the Authorization header and
// stores the parsed TokenClaims in the request context.
func JWTAuth(jwtSecret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				response.Error(w, http.StatusUnauthorized, "missing authorization header")
				return
			}

			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				response.Error(w, http.StatusUnauthorized, "invalid authorization header format")
				return
			}

			tokenStr := strings.TrimSpace(parts[1])
			if tokenStr == "" {
				response.Error(w, http.StatusUnauthorized, "missing bearer token")
				return
			}

			claims, err := jwt.ValidateToken(tokenStr, jwtSecret)
			if err != nil || claims == nil {
				response.Error(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			ctx := context.WithValue(r.Context(), userContextKey{}, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// GetUserFromContext extracts the authenticated user's TokenClaims from context.
func GetUserFromContext(ctx context.Context) (*models.TokenClaims, error) {
	if ctx == nil {
		return nil, ErrUserNotInContext
	}
	claims, ok := ctx.Value(userContextKey{}).(*models.TokenClaims)
	if !ok || claims == nil {
		return nil, ErrUserNotInContext
	}
	return claims, nil
}

// RequireRole restricts access to users whose role matches one of the specified roles.
// It must be applied after JWTAuth so user claims are available in context.
func RequireRole(roles ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(roles))
	for _, role := range roles {
		allowed[role] = struct{}{}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := GetUserFromContext(r.Context())
			if err != nil {
				response.Error(w, http.StatusUnauthorized, "authentication required")
				return
			}

			if _, ok := allowed[claims.Role]; !ok {
				response.Error(w, http.StatusForbidden, "insufficient permissions")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
