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

// UserRepository handles PostgreSQL persistence for users.
type UserRepository struct {
	pool *pgxpool.Pool
}

// NewUserRepository creates a new UserRepository backed by the given connection pool.
func NewUserRepository(pool *pgxpool.Pool) *UserRepository {
	return &UserRepository{pool: pool}
}

// Create inserts a new user into the database and populates its ID and CreatedAt fields.
func (r *UserRepository) Create(ctx context.Context, user *models.User) error {
	if user.ID == uuid.Nil {
		user.ID = uuid.New()
	}
	if user.Role == "" {
		user.Role = "user"
	}
	if user.CreatedAt.IsZero() {
		user.CreatedAt = time.Now().UTC()
	}

	const query = `
		INSERT INTO users (id, email, password_hash, name, role, is_verified, verification_token, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at
	`

	err := r.pool.QueryRow(
		ctx,
		query,
		user.ID,
		user.Email,
		user.PasswordHash,
		user.Name,
		user.Role,
		user.IsVerified,
		user.VerificationToken,
		user.CreatedAt,
	).Scan(&user.ID, &user.CreatedAt)
	if err != nil {
		return fmt.Errorf("create user: %w", err)
	}

	return nil
}

// GetByID retrieves a user by their UUID.
func (r *UserRepository) GetByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	const query = `
		SELECT
			id,
			email,
			password_hash,
			name,
			role,
			is_verified,
			COALESCE(verification_token, ''),
			COALESCE(reset_token, ''),
			reset_token_expires,
			created_at
		FROM users
		WHERE id = $1
	`

	u, err := scanUser(r.pool.QueryRow(ctx, query, id))
	if err != nil {
		return nil, fmt.Errorf("get user by id: %w", err)
	}

	return u, nil
}

// GetByEmail retrieves a user by their email address.
func (r *UserRepository) GetByEmail(ctx context.Context, email string) (*models.User, error) {
	const query = `
		SELECT
			id,
			email,
			password_hash,
			name,
			role,
			is_verified,
			COALESCE(verification_token, ''),
			COALESCE(reset_token, ''),
			reset_token_expires,
			created_at
		FROM users
		WHERE email = $1
	`

	u, err := scanUser(r.pool.QueryRow(ctx, query, email))
	if err != nil {
		return nil, fmt.Errorf("get user by email: %w", err)
	}

	return u, nil
}

// UpdateVerified updates the email verification status for a user.
func (r *UserRepository) UpdateVerified(ctx context.Context, id uuid.UUID, verified bool) error {
	const query = `UPDATE users SET is_verified = $2 WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id, verified)
	if err != nil {
		return fmt.Errorf("update user verified: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("update user verified: %w", pgx.ErrNoRows)
	}

	return nil
}

// SetVerificationToken sets the email verification token for a user.
func (r *UserRepository) SetVerificationToken(ctx context.Context, id uuid.UUID, token string) error {
	const query = `UPDATE users SET verification_token = $2 WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id, token)
	if err != nil {
		return fmt.Errorf("set verification token: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("set verification token: %w", pgx.ErrNoRows)
	}

	return nil
}

// SetResetToken stores a password reset token and its expiration timestamp for a user.
func (r *UserRepository) SetResetToken(ctx context.Context, id uuid.UUID, token string, expires time.Time) error {
	const query = `UPDATE users SET reset_token = $2, reset_token_expires = $3 WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id, token, expires)
	if err != nil {
		return fmt.Errorf("set reset token: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("set reset token: %w", pgx.ErrNoRows)
	}

	return nil
}

// ClearResetToken removes the password reset token and expiration timestamp for a user.
func (r *UserRepository) ClearResetToken(ctx context.Context, id uuid.UUID) error {
	const query = `UPDATE users SET reset_token = '', reset_token_expires = NULL WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("clear reset token: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("clear reset token: %w", pgx.ErrNoRows)
	}

	return nil
}

// UpdatePassword updates the bcrypt password hash for a user.
func (r *UserRepository) UpdatePassword(ctx context.Context, id uuid.UUID, hash string) error {
	const query = `UPDATE users SET password_hash = $2 WHERE id = $1`

	tag, err := r.pool.Exec(ctx, query, id, hash)
	if err != nil {
		return fmt.Errorf("update password: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("update password: %w", pgx.ErrNoRows)
	}

	return nil
}

func scanUser(row pgx.Row) (*models.User, error) {
	var u models.User
	err := row.Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.Name,
		&u.Role,
		&u.IsVerified,
		&u.VerificationToken,
		&u.ResetToken,
		&u.ResetTokenExpires,
		&u.CreatedAt,
	)
	if err != nil {
		return nil, err
	}

	return &u, nil
}
