package models

import (
	"time"

	"github.com/google/uuid"
)

// Order status constants.
const (
	OrderStatusPending   = "pending"
	OrderStatusPaid      = "paid"
	OrderStatusCancelled = "cancelled"
)

// Order represents a ticket booking stored in the orders table.
type Order struct {
	ID            uuid.UUID `json:"id"`
	UserID        uuid.UUID `json:"user_id"`
	EventID       uuid.UUID `json:"event_id"`
	SeatID        uuid.UUID `json:"seat_id"`
	TotalPrice    float64   `json:"total_price"`
	Status        string    `json:"status"`
	PaymentMethod *string   `json:"payment_method"`
	CreatedAt     time.Time `json:"created_at"`
}

// CreateOrderRequest defines the payload for booking a seat for an event.
type CreateOrderRequest struct {
	EventID       uuid.UUID `json:"event_id"`
	SeatID        uuid.UUID `json:"seat_id"`
	PaymentMethod string    `json:"payment_method"`
}

// OrderResponse represents an order enriched with event, sector, and seat details.
type OrderResponse struct {
	Order
	EventTitle string    `json:"event_title"`
	EventDate  time.Time `json:"event_date"`
	SectorName string    `json:"sector_name"`
	RowNumber  int       `json:"row_number"`
	SeatNumber int       `json:"seat_number"`
}
