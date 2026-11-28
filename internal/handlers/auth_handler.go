package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
	"unicode/utf8"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/pkg/response"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

const (
	maxRequestBodyBytes = 1 << 20 // 1 MiB
	minPasswordLength   = 8
	maxUserNameLength   = 100
)

// AuthService defines the authentication operations required by AuthHandler.
type AuthService interface {
	Register(ctx context.Context, req models.RegisterRequest) (*models.AuthResponse, error)
	Login(ctx context.Context, req models.LoginRequest) (*models.AuthResponse, error)
	RefreshToken(ctx context.Context, refreshToken string) (*models.AuthResponse, error)
}

// RefreshRequest defines the JSON payload for refreshing an access token.
type RefreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

// AuthHandler handles HTTP endpoints for user registration, login, and token refresh.
type AuthHandler struct {
	authService AuthService
}

// NewAuthHandler creates a new AuthHandler with the provided AuthService.
func NewAuthHandler(authService AuthService) *AuthHandler {
	return &AuthHandler{authService: authService}
}

// Register handles POST /api/auth/register requests to create a new user account.
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req models.RegisterRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	req.Email = strings.TrimSpace(req.Email)
	req.Name = strings.TrimSpace(req.Name)

	fieldErrors := make(map[string]string)
	if req.Email == "" {
		fieldErrors["email"] = "email is required"
	} else if !isValidEmail(req.Email) {
		fieldErrors["email"] = "invalid email format"
	}

	if req.Password == "" {
		fieldErrors["password"] = "password is required"
	} else if utf8.RuneCountInString(req.Password) < minPasswordLength {
		fieldErrors["password"] = "password must be at least 8 characters"
	}

	if req.Name == "" {
		fieldErrors["name"] = "name is required"
	} else if utf8.RuneCountInString(req.Name) > maxUserNameLength {
		fieldErrors["name"] = "name must not exceed 100 characters"
	}

	if len(fieldErrors) > 0 {
		response.ValidationError(w, fieldErrors)
		return
	}

	res, err := h.authService.Register(r.Context(), req)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusCreated, res)
}

// Login handles POST /api/auth/login requests to authenticate a user.
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	req.Email = strings.TrimSpace(req.Email)

	fieldErrors := make(map[string]string)
	if req.Email == "" {
		fieldErrors["email"] = "email is required"
	} else if !isValidEmail(req.Email) {
		fieldErrors["email"] = "invalid email format"
	}

	if req.Password == "" {
		fieldErrors["password"] = "password is required"
	}

	if len(fieldErrors) > 0 {
		response.ValidationError(w, fieldErrors)
		return
	}

	res, err := h.authService.Login(r.Context(), req)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusOK, res)
}

// RefreshToken handles POST /api/auth/refresh requests to issue new tokens.
func (h *AuthHandler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	var req RefreshRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	req.RefreshToken = strings.TrimSpace(req.RefreshToken)
	if req.RefreshToken == "" {
		response.ValidationError(w, map[string]string{
			"refresh_token": "refresh_token is required",
		})
		return
	}

	res, err := h.authService.RefreshToken(r.Context(), req.RefreshToken)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusOK, res)
}

func isValidEmail(email string) bool {
	addr, err := mail.ParseAddress(email)
	if err != nil || addr.Address != email {
		return false
	}
	_, domain, ok := strings.Cut(addr.Address, "@")
	return ok &&
		strings.Contains(domain, ".") &&
		!strings.HasPrefix(domain, ".") &&
		!strings.HasSuffix(domain, ".") &&
		!strings.Contains(domain, "..")
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	if r.Body == nil {
		response.Error(w, http.StatusBadRequest, "request body is required")
		return false
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	dec := json.NewDecoder(r.Body)

	if err := dec.Decode(dst); err != nil {
		var maxBytesErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxBytesErr):
			response.Error(w, http.StatusRequestEntityTooLarge, "request body is too large")
		case errors.Is(err, io.EOF):
			response.Error(w, http.StatusBadRequest, "request body must not be empty")
		default:
			response.Error(w, http.StatusBadRequest, "invalid JSON request body")
		}
		return false
	}

	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		response.Error(w, http.StatusBadRequest, "request body must contain a single JSON object")
		return false
	}

	return true
}

func parseUUIDParam(w http.ResponseWriter, r *http.Request, paramNames ...string) (uuid.UUID, bool) {
	var raw string
	for _, name := range paramNames {
		if v := chi.URLParam(r, name); v != "" {
			raw = v
			break
		}
	}

	id, err := uuid.Parse(raw)
	if err != nil || id == uuid.Nil {
		response.Error(w, http.StatusBadRequest, "invalid uuid parameter")
		return uuid.Nil, false
	}

	return id, true
}

type statusCoder interface {
	StatusCode() int
}

func writeServiceError(w http.ResponseWriter, r *http.Request, err error) {
	var sc statusCoder
	if errors.As(err, &sc) {
		code := sc.StatusCode()
		if code >= http.StatusInternalServerError {
			slog.ErrorContext(r.Context(), "service error", slog.Any("error", err))
			response.Error(w, code, "internal server error")
			return
		}
		response.Error(w, code, err.Error())
		return
	}

	if errors.Is(err, context.DeadlineExceeded) {
		response.Error(w, http.StatusGatewayTimeout, "request timed out")
		return
	}

	if errors.Is(err, pgx.ErrNoRows) {
		response.Error(w, http.StatusNotFound, "resource not found")
		return
	}

	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			response.Error(w, http.StatusConflict, "resource already exists")
			return
		case "23503", "22P02":
			response.Error(w, http.StatusBadRequest, "invalid reference or input")
			return
		default:
			slog.ErrorContext(r.Context(), "database error", slog.String("code", pgErr.Code), slog.Any("error", err))
			response.Error(w, http.StatusInternalServerError, "internal server error")
			return
		}
	}

	msg := strings.ToLower(err.Error())
	switch {
	case strings.Contains(msg, "not found"), strings.Contains(msg, "does not exist"):
		response.Error(w, http.StatusNotFound, err.Error())
	case strings.Contains(msg, "invalid credentials"),
		strings.Contains(msg, "wrong password"),
		strings.Contains(msg, "invalid token"),
		strings.Contains(msg, "expired token"),
		strings.Contains(msg, "invalid or expired"),
		strings.Contains(msg, "unauthorized"):
		response.Error(w, http.StatusUnauthorized, err.Error())
	case strings.Contains(msg, "forbidden"),
		strings.Contains(msg, "permission"),
		strings.Contains(msg, "access denied"),
		strings.Contains(msg, "not allowed"),
		strings.Contains(msg, "does not belong"):
		response.Error(w, http.StatusForbidden, err.Error())
	case strings.Contains(msg, "already exists"),
		strings.Contains(msg, "already booked"),
		strings.Contains(msg, "already paid"),
		strings.Contains(msg, "already cancelled"),
		strings.Contains(msg, "already taken"),
		strings.Contains(msg, "conflict"),
		strings.Contains(msg, "duplicate"):
		response.Error(w, http.StatusConflict, err.Error())
	case strings.Contains(msg, "invalid"),
		strings.Contains(msg, "required"),
		strings.Contains(msg, "must be"),
		strings.Contains(msg, "cannot cancel"),
		strings.Contains(msg, "cannot pay"):
		response.Error(w, http.StatusBadRequest, err.Error())
	default:
		slog.ErrorContext(r.Context(), "unexpected service error", slog.Any("error", err))
		response.Error(w, http.StatusInternalServerError, "internal server error")
	}
}
