package repository

import (
	"context"
	"fmt"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// SeatRepository handles PostgreSQL queries for arena sectors and seats.
type SeatRepository struct {
	pool *pgxpool.Pool
}

// NewSeatRepository creates a new SeatRepository backed by the given connection pool.
func NewSeatRepository(pool *pgxpool.Pool) *SeatRepository {
	return &SeatRepository{pool: pool}
}

// GetBySector returns all seats belonging to the given sector ordered by row and seat number.
func (r *SeatRepository) GetBySector(ctx context.Context, sectorID int) ([]models.Seat, error) {
	const query = `
		SELECT id, sector_id, row_number, seat_number, base_price
		FROM seats
		WHERE sector_id = $1
		ORDER BY row_number ASC, seat_number ASC
	`

	rows, err := r.pool.Query(ctx, query, sectorID)
	if err != nil {
		return nil, fmt.Errorf("get seats by sector: %w", err)
	}
	defer rows.Close()

	seats := make([]models.Seat, 0)
	for rows.Next() {
		s, err := scanSeat(rows)
		if err != nil {
			return nil, fmt.Errorf("scan seat: %w", err)
		}
		seats = append(seats, *s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seats: %w", err)
	}

	return seats, nil
}

// GetByID retrieves a single seat by its UUID.
func (r *SeatRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.Seat, error) {
	const query = `
		SELECT id, sector_id, row_number, seat_number, base_price
		FROM seats
		WHERE id = $1
	`

	s, err := scanSeat(r.pool.QueryRow(ctx, query, id))
	if err != nil {
		return nil, fmt.Errorf("get seat by id: %w", err)
	}

	return s, nil
}

// GetAvailableByEvent returns seats for a sector (or all sectors when sectorID is 0)
// along with their booking status ('available' or 'booked') for the specified event.
func (r *SeatRepository) GetAvailableByEvent(ctx context.Context, eventID uuid.UUID, sectorID int) ([]models.SeatWithStatus, error) {
	const query = `
		SELECT
			s.id,
			s.sector_id,
			s.row_number,
			s.seat_number,
			s.base_price,
			CASE WHEN o.seat_id IS NOT NULL THEN 'booked' ELSE 'available' END AS status,
			sec.name,
			COALESCE(sec.color, '')
		FROM seats s
		INNER JOIN sectors sec ON sec.id = s.sector_id
		LEFT JOIN (
			SELECT DISTINCT seat_id
			FROM orders
			WHERE event_id = $1
			  AND status IN ('pending', 'paid')
		) o ON o.seat_id = s.id
		WHERE ($2 = 0 OR s.sector_id = $2)
		ORDER BY s.sector_id ASC, s.row_number ASC, s.seat_number ASC
	`

	rows, err := r.pool.Query(ctx, query, eventID, sectorID)
	if err != nil {
		return nil, fmt.Errorf("get available seats by event: %w", err)
	}
	defer rows.Close()

	seats := make([]models.SeatWithStatus, 0)
	for rows.Next() {
		var s models.SeatWithStatus
		err := rows.Scan(
			&s.ID,
			&s.SectorID,
			&s.RowNumber,
			&s.SeatNumber,
			&s.BasePrice,
			&s.Status,
			&s.SectorName,
			&s.SectorColor,
		)
		if err != nil {
			return nil, fmt.Errorf("scan seat with status: %w", err)
		}
		seats = append(seats, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate seats with status: %w", err)
	}

	return seats, nil
}

// GetAllSectors returns all arena sectors ordered by ID ascending.
func (r *SeatRepository) GetAllSectors(ctx context.Context) ([]models.Sector, error) {
	const query = `
		SELECT
			id,
			name,
			COALESCE(color, ''),
			price_multiplier,
			COALESCE(view_image, ''),
			total_rows,
			seats_per_row
		FROM sectors
		ORDER BY id ASC
	`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("get all sectors: %w", err)
	}
	defer rows.Close()

	sectors := make([]models.Sector, 0)
	for rows.Next() {
		sec, err := scanSector(rows)
		if err != nil {
			return nil, fmt.Errorf("scan sector: %w", err)
		}
		sectors = append(sectors, *sec)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate sectors: %w", err)
	}

	return sectors, nil
}

// GetSectorByID retrieves a single sector by its ID.
func (r *SeatRepository) GetSectorByID(ctx context.Context, id int) (*models.Sector, error) {
	const query = `
		SELECT
			id,
			name,
			COALESCE(color, ''),
			price_multiplier,
			COALESCE(view_image, ''),
			total_rows,
			seats_per_row
		FROM sectors
		WHERE id = $1
	`

	sec, err := scanSector(r.pool.QueryRow(ctx, query, id))
	if err != nil {
		return nil, fmt.Errorf("get sector by id: %w", err)
	}

	return sec, nil
}

func scanSeat(row pgx.Row) (*models.Seat, error) {
	var s models.Seat
	err := row.Scan(
		&s.ID,
		&s.SectorID,
		&s.RowNumber,
		&s.SeatNumber,
		&s.BasePrice,
	)
	if err != nil {
		return nil, err
	}

	return &s, nil
}

func scanSector(row pgx.Row) (*models.Sector, error) {
	var sec models.Sector
	err := row.Scan(
		&sec.ID,
		&sec.Name,
		&sec.Color,
		&sec.PriceMultiplier,
		&sec.ViewImage,
		&sec.TotalRows,
		&sec.SeatsPerRow,
	)
	if err != nil {
		return nil, err
	}

	return &sec, nil
}
