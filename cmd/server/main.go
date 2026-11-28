package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Amadeus105/barys-arena/internal/config"
	"github.com/Amadeus105/barys-arena/internal/database"
	"github.com/Amadeus105/barys-arena/internal/handlers"
	"github.com/Amadeus105/barys-arena/internal/repository"
	"github.com/Amadeus105/barys-arena/internal/router"
	"github.com/Amadeus105/barys-arena/internal/service"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load configuration", slog.Any("error", err))
		os.Exit(1)
	}

	dbCtx, dbCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer dbCancel()

	pool, err := database.Connect(dbCtx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("failed to connect to database", slog.Any("error", err))
		os.Exit(1)
	}
	defer pool.Close()

	// Run database migrations.
	migCtx, migCancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer migCancel()
	if err := database.RunMigrations(migCtx, pool, "migrations"); err != nil {
		slog.Error("failed to run migrations", slog.Any("error", err))
		os.Exit(1)
	}

	// Initialize repositories.
	userRepo := repository.NewUserRepository(pool)
	eventRepo := repository.NewEventRepository(pool)
	seatRepo := repository.NewSeatRepository(pool)
	orderRepo := repository.NewOrderRepository(pool)

	// Initialize services.
	authService := service.NewAuthService(userRepo, cfg.JWTSecret, cfg.JWTRefreshSecret)
	eventService := service.NewEventService(eventRepo)
	bookingService := service.NewBookingService(seatRepo, orderRepo)
	paymentService := service.NewPaymentService(orderRepo)

	// Initialize handlers.
	authHandler := handlers.NewAuthHandler(authService)
	eventHandler := handlers.NewEventHandler(eventService)
	seatHandler := handlers.NewSeatHandler(bookingService)
	orderHandler := handlers.NewOrderHandler(bookingService, paymentService)

	r := router.New(cfg, authHandler, eventHandler, seatHandler, orderHandler)

	srv := &http.Server{
		Addr:              ":" + cfg.ServerPort,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("starting Barys Arena API server",
			slog.String("port", cfg.ServerPort),
			slog.String("url", "http://localhost:"+cfg.ServerPort),
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	sigCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	select {
	case err := <-errCh:
		if err != nil {
			slog.Error("HTTP server failed", slog.Any("error", err))
			os.Exit(1)
		}
	case <-sigCtx.Done():
		slog.Info("shutdown signal received, gracefully stopping HTTP server")
	}

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("HTTP server graceful shutdown failed", slog.Any("error", err))
		os.Exit(1)
	}

	slog.Info("HTTP server stopped cleanly")
}
