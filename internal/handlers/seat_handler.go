package handlers

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/pkg/response"
	"github.com/google/uuid"
)

// SeatBookingService defines the arena seating query operations required by SeatHandler.
type SeatBookingService interface {
	GetSectors(ctx context.Context) ([]models.Sector, error)
	GetAvailableSeats(ctx context.Context, eventID uuid.UUID, sectorID int) ([]models.SeatWithStatus, error)
}

// SeatHandler handles HTTP endpoints for arena sectors and seat availability.
type SeatHandler struct {
	bookingService SeatBookingService
}

// NewSeatHandler creates a new SeatHandler with the provided SeatBookingService.
func NewSeatHandler(bookingService SeatBookingService) *SeatHandler {
	return &SeatHandler{bookingService: bookingService}
}

// GetSectors handles GET /api/sectors requests and returns all arena sectors.
func (h *SeatHandler) GetSectors(w http.ResponseWriter, r *http.Request) {
	sectors, err := h.bookingService.GetSectors(r.Context())
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	if sectors == nil {
		sectors = []models.Sector{}
	}

	response.JSON(w, http.StatusOK, sectors)
}

// GetAvailableSeats handles GET /api/events/{eventID}/seats requests and returns
// seats with their booking status, optionally filtered by sector_id query parameter.
func (h *SeatHandler) GetAvailableSeats(w http.ResponseWriter, r *http.Request) {
	eventID, ok := parseUUIDParam(w, r, "eventID", "event_id")
	if !ok {
		return
	}

	sectorID := 0
	if rawSectorID := strings.TrimSpace(r.URL.Query().Get("sector_id")); rawSectorID != "" {
		parsed, err := strconv.Atoi(rawSectorID)
		if err != nil || parsed < 0 {
			response.Error(w, http.StatusBadRequest, "invalid sector_id query parameter")
			return
		}
		sectorID = parsed
	}

	seats, err := h.bookingService.GetAvailableSeats(r.Context(), eventID, sectorID)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	if seats == nil {
		seats = []models.SeatWithStatus{}
	}

	response.JSON(w, http.StatusOK, seats)
}
