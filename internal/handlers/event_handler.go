package handlers

import (
	"context"
	"net/http"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/pkg/response"
	"github.com/google/uuid"
)

// EventService defines the event query operations required by EventHandler.
type EventService interface {
	List(ctx context.Context) ([]models.Event, error)
	GetByID(ctx context.Context, id uuid.UUID) (*models.Event, error)
}

// EventHandler handles HTTP endpoints for querying arena events.
type EventHandler struct {
	eventService EventService
}

// NewEventHandler creates a new EventHandler with the provided EventService.
func NewEventHandler(eventService EventService) *EventHandler {
	return &EventHandler{eventService: eventService}
}

// List handles GET /api/events requests and returns all upcoming and active events.
func (h *EventHandler) List(w http.ResponseWriter, r *http.Request) {
	events, err := h.eventService.List(r.Context())
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	if events == nil {
		events = []models.Event{}
	}

	response.JSON(w, http.StatusOK, events)
}

// GetByID handles GET /api/events/{id} requests and returns a single event by UUID.
func (h *EventHandler) GetByID(w http.ResponseWriter, r *http.Request) {
	eventID, ok := parseUUIDParam(w, r, "id")
	if !ok {
		return
	}

	event, err := h.eventService.GetByID(r.Context(), eventID)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusOK, event)
}
