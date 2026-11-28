package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// OrderRepository handles PostgreSQL persistence for ticket orders.
type OrderRepository struct {
	pool *pgxpool.Pool
}

// NewOrderRepository creates a new OrderRepository backed by the given connection pool.
func NewOrderRepository(pool *pgxpool.Pool) *OrderRepository {
	return &OrderRepository{pool: pool}
}

// Create inserts a new ticket order into the database and populates ID and CreatedAt.
func (r *OrderRepository) Create(ctx context.Context, order *models.Order) error {
	if order.ID == uuid.Nil {
		order.ID = uuid.New()
	}
	if order.Status == "" {
		order.Status = "pending"
	}
	if order.CreatedAt.IsZero() {
		order.CreatedAt = time.Now().UTC()
	}

	const query = `
		INSERT INTO orders (id, user_id, event_id, seat_id, total_price, status, payment_method, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at
	`

	err := r.pool.QueryRow(
		ctx,
		query,
		order.ID,
		order.UserID,
		order.EventID,
		order.SeatID,
		order.TotalPrice,
		order.Status,
		order.PaymentMethod,
		order.CreatedAt,
	).Scan(&order.ID, &order.CreatedAt)
	if err != nil {
		return fmt.Errorf("create order: %w", err)
	}

	return nil
}

// GetByID retrieves a single order with joined event, seat, and sector details.
func (r *OrderRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.OrderResponse, error) {
	const query = `
		SELECT
			o.id,
			o.user_id,
			o.event_id,
			o.seat_id,
			o.total_price,
			o.status,
			COALESCE(o.payment_method, ''),
			o.created_at,
			e.title,
			e.event_date,
			sec.name,
			s.row_number,
			s.seat_number
		FROM orders o
		INNER JOIN events e ON e.id = o.event_id
		INNER JOIN seats s ON s.id = o.seat_id
		INNER JOIN sectors sec ON sec.id = s.sector_id
		WHERE o.id = $1
	`

	res, err := scanOrderResponse(r.pool.QueryRow(ctx, query, id))
	if err != nil {
		return nil, fmt.Errorf("get order by id: %w", err)
	}

	return res, nil
}

// GetByUserID retrieves all orders belonging to a user ordered by creation time descending.
func (r *OrderRepository) GetByUserID(ctx context.Context, userID uuid.UUID) ([]models.OrderResponse, error) {
	const query = `
		SELECT
			o.id,
			o.user_id,
			o.event_id,
			o.seat_id,
			o.total_price,
			o.status,
			COALESCE(o.payment_method, ''),
			o.created_at,
			e.title,
			e.event_date,
			sec.name,
			s.row_number,
			s.seat_number
		FROM orders o
		INNER JOIN events e ON e.id = o.event_id
		INNER JOIN seats s ON s.id = o.seat_id
		INNER JOIN sectors sec ON sec.id = s.sector_id
		WHERE o.user_id = $1
		ORDER BY o.created_at DESC
	`

	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("get orders by user id: %w", err)
	}
	defer rows.Close()

	orders := make([]models.OrderResponse, 0)
	for rows.Next() {
		res, err := scanOrderResponse(rows)
		if err != nil {
			return nil, fmt.Errorf("scan order response: %w", err)
		}
		orders = append(orders, *res)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate orders: %w", err)
	}

	return orders, nil
}

// UpdateStatus updates the status of an order by its UUID.
func (r *OrderRepository) UpdateStatus(ctx context.Context, id uuid.UUID, status string) error {
	const query = `UPDATE orders SET status = $2 WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id, status)
	if err != nil {
		return fmt.Errorf("update order status: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("update order status: %w", pgx.ErrNoRows)
	}

	return nil
}

// IsBooked checks whether a seat already has an active (pending or paid) order for an event.
func (r *OrderRepository) IsBooked(ctx context.Context, eventID, seatID uuid.UUID) (bool, error) {
	const query = `
		SELECT EXISTS (
			SELECT 1
			FROM orders
			WHERE event_id = $1
			  AND seat_id = $2
			  AND status IN ('pending', 'paid')
		)
	`

	var booked bool
	if err := r.pool.QueryRow(ctx, query, eventID, seatID).Scan(&booked); err != nil {
		return false, fmt.Errorf("check seat booked: %w", err)
	}

	return booked, nil
}

func scanOrderResponse(row pgx.Row) (*models.OrderResponse, error) {
	var res models.OrderResponse
	err := row.Scan(
		&res.ID,
		&res.UserID,
		&res.EventID,
		&res.SeatID,
		&res.TotalPrice,
		&res.Status,
		&res.PaymentMethod,
		&res.CreatedAt,
		&res.EventTitle,
		&res.EventDate,
		&res.SectorName,
		&res.RowNumber,
		&res.SeatNumber,
	)
	if err != nil {
		return nil, err
	}

	return &res, nil
}
