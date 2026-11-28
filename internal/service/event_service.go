package service

import (
	"context"
	"fmt"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/internal/repository"
	"github.com/google/uuid"
)

// EventService handles event listing and retrieval.
type EventService struct {
	eventRepo *repository.EventRepository
}

// NewEventService creates a new EventService.
func NewEventService(eventRepo *repository.EventRepository) *EventService {
	return &EventService{eventRepo: eventRepo}
}

// List returns all upcoming events.
func (s *EventService) List(ctx context.Context) ([]models.Event, error) {
	events, err := s.eventRepo.GetAll(ctx)
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	return events, nil
}

// GetByID retrieves a single event by UUID.
func (s *EventService) GetByID(ctx context.Context, id uuid.UUID) (*models.Event, error) {
	event, err := s.eventRepo.GetByID(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("get event: %w", err)
	}
	return event, nil
}
