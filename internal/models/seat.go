package models

import "github.com/google/uuid"

// Seat status constants used when querying seat availability for an event.
const (
	SeatStatusAvailable = "available"
	SeatStatusReserved  = "reserved"
	SeatStatusSold      = "sold"
)

// Seat represents a physical seat in a sector.
type Seat struct {
	ID         uuid.UUID `json:"id"`
	SectorID   int       `json:"sector_id"`
	RowNumber  int       `json:"row_number"`
	SeatNumber int       `json:"seat_number"`
	BasePrice  float64   `json:"base_price"`
}

// SeatWithStatus represents a seat enriched with availability status and sector name from joined queries.
type SeatWithStatus struct {
	Seat
	Status      string `json:"status"`
	SectorName  string `json:"sector_name"`
	SectorColor string `json:"sector_color"`
}
