package router

import (
	"net/http"

	"github.com/Amadeus105/barys-arena/internal/config"
	"github.com/Amadeus105/barys-arena/internal/handlers"
	"github.com/Amadeus105/barys-arena/internal/middleware"
	"github.com/Amadeus105/barys-arena/pkg/response"
	"github.com/go-chi/chi/v5"
)

// New configures and returns the chi router with global middleware and API routes.
func New(
	cfg *config.Config,
	authHandler *handlers.AuthHandler,
	eventHandler *handlers.EventHandler,
	seatHandler *handlers.SeatHandler,
	orderHandler *handlers.OrderHandler,
) *chi.Mux {
	r := chi.NewRouter()

	// Global middleware stack; CORS runs before RateLimit so preflight and 429 responses include CORS headers.
	r.Use(middleware.RequestID)
	r.Use(middleware.SecurityHeaders)
	r.Use(middleware.CORS(cfg.FrontendURL))
	r.Use(middleware.Logger)
	r.Use(middleware.Recovery)
	r.Use(middleware.RateLimit(cfg.RateLimitRPS, cfg.RateLimitBurst))

	r.Route("/api", func(r chi.Router) {
		r.Get("/health", healthCheck)

		// Public authentication endpoints
		r.Route("/auth", func(r chi.Router) {
			r.Post("/register", authHandler.Register)
			r.Post("/login", authHandler.Login)
			r.Post("/refresh", authHandler.RefreshToken)
		})

		// Public event and arena seating endpoints
		r.Get("/events", eventHandler.List)
		r.Get("/events/{id}", eventHandler.GetByID)
		r.Get("/sectors", seatHandler.GetSectors)
		r.Get("/events/{eventID}/seats", seatHandler.GetAvailableSeats)

		// Protected ticket booking and payment endpoints
		r.Group(func(r chi.Router) {
			r.Use(middleware.JWTAuth(cfg.JWTSecret))

			r.Post("/orders", orderHandler.Create)
			r.Get("/orders", orderHandler.List)
			r.Post("/orders/{id}/pay", orderHandler.Pay)
			r.Delete("/orders/{id}", orderHandler.Cancel)
		})
	})

	return r
}

func healthCheck(w http.ResponseWriter, r *http.Request) {
	response.JSON(w, http.StatusOK, map[string]string{
		"status": "ok",
	})
}
