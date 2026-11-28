package models

// Sector represents a seating section inside Barys Arena.
type Sector struct {
	ID              int     `json:"id"`
	Name            string  `json:"name"`
	Color           string  `json:"color"`
	PriceMultiplier float64 `json:"price_multiplier"`
	ViewImage       *string `json:"view_image"`
	TotalRows       int     `json:"total_rows"`
	SeatsPerRow     int     `json:"seats_per_row"`
}
