package models

import (
	"time"

	"github.com/google/uuid"
)

// Event status constants.
const (
	EventStatusUpcoming  = "upcoming"
	EventStatusOngoing   = "ongoing"
	EventStatusCompleted = "completed"
	EventStatusCancelled = "cancelled"
)

// Event represents a match or scheduled event at Barys Arena.
type Event struct {
	ID          uuid.UUID `json:"id"`
	Title       string    `json:"title"`
	Description *string   `json:"description"`
	Opponent    *string   `json:"opponent"`
	EventDate   time.Time `json:"event_date"`
	Status      string    `json:"status"`
	PosterURL   *string   `json:"poster_url"`
	CreatedAt   time.Time `json:"created_at"`
}
