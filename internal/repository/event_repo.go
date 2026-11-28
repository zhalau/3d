package repository

import (
	"context"
	"fmt"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EventRepository handles PostgreSQL persistence for hockey match events.
type EventRepository struct {
	pool *pgxpool.Pool
}

// NewEventRepository creates a new EventRepository backed by the given connection pool.
func NewEventRepository(pool *pgxpool.Pool) *EventRepository {
	return &EventRepository{pool: pool}
}

// GetAll returns all upcoming and active events ordered by event_date ascending.
func (r *EventRepository) GetAll(ctx context.Context) ([]models.Event, error) {
	const query = `
		SELECT
			id,
			title,
			COALESCE(description, ''),
			COALESCE(opponent, ''),
			event_date,
			status,
			COALESCE(poster_url, ''),
			created_at
		FROM events
		WHERE status IN ('upcoming', 'active')
		ORDER BY event_date ASC
	`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	defer rows.Close()

	events := make([]models.Event, 0)
	for rows.Next() {
		ev, err := scanEvent(rows)
		if err != nil {
			return nil, fmt.Errorf("scan event: %w", err)
		}
		events = append(events, *ev)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate events: %w", err)
	}

	return events, nil
}

// GetByID retrieves a single event by its UUID.
func (r *EventRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.Event, error) {
	const query = `
		SELECT
			id,
			title,
			COALESCE(description, ''),
			COALESCE(opponent, ''),
			event_date,
			status,
			COALESCE(poster_url, ''),
			created_at
		FROM events
		WHERE id = $1
	`

	ev, err := scanEvent(r.pool.QueryRow(ctx, query, id))
	if err != nil {
		return nil, fmt.Errorf("get event by id: %w", err)
	}

	return ev, nil
}

func scanEvent(row pgx.Row) (*models.Event, error) {
	var ev models.Event
	err := row.Scan(
		&ev.ID,
		&ev.Title,
		&ev.Description,
		&ev.Opponent,
		&ev.EventDate,
		&ev.Status,
		&ev.PosterURL,
		&ev.CreatedAt,
	)
	if err != nil {
		return nil, err
	}

	return &ev, nil
}
