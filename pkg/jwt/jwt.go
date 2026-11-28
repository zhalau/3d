package jwt

import (
	"errors"
	"fmt"
	"time"

	"github.com/Amadeus105/barys-arena/internal/models"
	jwtlib "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// Default token expiration durations.
const (
	AccessTokenDuration  = 15 * time.Minute
	RefreshTokenDuration = 7 * 24 * time.Hour
)

// GenerateAccessToken signs a short-lived JWT access token for the given user.
// If duration is non-positive, AccessTokenDuration (15 minutes) is used.
func GenerateAccessToken(userID uuid.UUID, role, secret string, duration time.Duration) (string, error) {
	if duration <= 0 {
		duration = AccessTokenDuration
	}
	return generateToken(userID, role, secret, duration)
}

// GenerateRefreshToken signs a long-lived JWT refresh token for the given user.
// If duration is non-positive, RefreshTokenDuration (7 days) is used.
func GenerateRefreshToken(userID uuid.UUID, role, secret string, duration time.Duration) (string, error) {
	if duration <= 0 {
		duration = RefreshTokenDuration
	}
	return generateToken(userID, role, secret, duration)
}

// ValidateToken parses and verifies a JWT string using the provided HMAC secret.
func ValidateToken(tokenString, secret string) (*models.TokenClaims, error) {
	if tokenString == "" {
		return nil, errors.New("token string is required")
	}
	if secret == "" {
		return nil, errors.New("jwt secret is required")
	}

	claims := &models.TokenClaims{}
	token, err := jwtlib.ParseWithClaims(
		tokenString,
		claims,
		func(t *jwtlib.Token) (any, error) {
			if _, ok := t.Method.(*jwtlib.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
			}
			return []byte(secret), nil
		},
		jwtlib.WithValidMethods([]string{jwtlib.SigningMethodHS256.Alg()}),
	)
	if err != nil {
		return nil, fmt.Errorf("parse token: %w", err)
	}

	if !token.Valid {
		return nil, errors.New("invalid token")
	}

	return claims, nil
}

func generateToken(userID uuid.UUID, role, secret string, duration time.Duration) (string, error) {
	if userID == uuid.Nil {
		return "", errors.New("user ID is required")
	}
	if secret == "" {
		return "", errors.New("jwt secret is required")
	}

	now := time.Now().UTC()
	claims := models.TokenClaims{
		UserID: userID,
		Role:   role,
		RegisteredClaims: jwtlib.RegisteredClaims{
			ID:        uuid.NewString(),
			Subject:   userID.String(),
			Issuer:    "barys-arena",
			IssuedAt:  jwtlib.NewNumericDate(now),
			NotBefore: jwtlib.NewNumericDate(now),
			ExpiresAt: jwtlib.NewNumericDate(now.Add(duration)),
		},
	}

	token := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(secret))
	if err != nil {
		return "", fmt.Errorf("sign token: %w", err)
	}

	return signed, nil
}
