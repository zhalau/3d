package service

import (
	"context"
	"errors"
	"fmt"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/internal/repository"
	"github.com/google/uuid"
)

// BookingService handles seat availability, order creation, and cancellation.
type BookingService struct {
	seatRepo  *repository.SeatRepository
	orderRepo *repository.OrderRepository
}

// NewBookingService creates a new BookingService.
func NewBookingService(seatRepo *repository.SeatRepository, orderRepo *repository.OrderRepository) *BookingService {
	return &BookingService{
		seatRepo:  seatRepo,
		orderRepo: orderRepo,
	}
}

// GetSectors returns all arena sectors.
func (s *BookingService) GetSectors(ctx context.Context) ([]models.Sector, error) {
	sectors, err := s.seatRepo.GetAllSectors(ctx)
	if err != nil {
		return nil, fmt.Errorf("get sectors: %w", err)
	}
	return sectors, nil
}

// GetAvailableSeats returns seats for an event filtered by sector, with availability status.
func (s *BookingService) GetAvailableSeats(ctx context.Context, eventID uuid.UUID, sectorID int) ([]models.SeatWithStatus, error) {
	seats, err := s.seatRepo.GetAvailableByEvent(ctx, eventID, sectorID)
	if err != nil {
		return nil, fmt.Errorf("get available seats: %w", err)
	}
	return seats, nil
}

// CreateOrder books a seat for a user at an event.
func (s *BookingService) CreateOrder(ctx context.Context, userID uuid.UUID, req models.CreateOrderRequest) (*models.OrderResponse, error) {
	// Check if the seat is already booked for this event.
	booked, err := s.orderRepo.IsBooked(ctx, req.EventID, req.SeatID)
	if err != nil {
		return nil, fmt.Errorf("check seat availability: %w", err)
	}
	if booked {
		return nil, errors.New("seat is already booked for this event")
	}

	// Get seat details to calculate price.
	seat, err := s.seatRepo.GetByID(ctx, req.SeatID)
	if err != nil {
		return nil, fmt.Errorf("get seat details: %w", err)
	}

	// Get sector for price multiplier.
	sector, err := s.seatRepo.GetSectorByID(ctx, seat.SectorID)
	if err != nil {
		return nil, fmt.Errorf("get sector details: %w", err)
	}

	totalPrice := seat.BasePrice * sector.PriceMultiplier

	order := &models.Order{
		UserID:        userID,
		EventID:       req.EventID,
		SeatID:        req.SeatID,
		TotalPrice:    totalPrice,
		Status:        models.OrderStatusPending,
		PaymentMethod: &req.PaymentMethod,
	}

	if err := s.orderRepo.Create(ctx, order); err != nil {
		return nil, fmt.Errorf("create order: %w", err)
	}

	// Return enriched response.
	orderResponse, err := s.orderRepo.GetByID(ctx, order.ID)
	if err != nil {
		return nil, fmt.Errorf("get created order: %w", err)
	}

	return orderResponse, nil
}

// GetUserOrders retrieves all orders for a user.
func (s *BookingService) GetUserOrders(ctx context.Context, userID uuid.UUID) ([]models.OrderResponse, error) {
	orders, err := s.orderRepo.GetByUserID(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get user orders: %w", err)
	}
	return orders, nil
}

// CancelOrder cancels a pending order owned by the user.
func (s *BookingService) CancelOrder(ctx context.Context, userID, orderID uuid.UUID) error {
	// Verify order belongs to user and is cancellable.
	order, err := s.orderRepo.GetByID(ctx, orderID)
	if err != nil {
		return fmt.Errorf("get order: %w", err)
	}
	if order.UserID != userID {
		return errors.New("order does not belong to this user")
	}
	if order.Status != models.OrderStatusPending {
		return fmt.Errorf("cannot cancel order with status '%s'", order.Status)
	}

	if err := s.orderRepo.UpdateStatus(ctx, orderID, models.OrderStatusCancelled); err != nil {
		return fmt.Errorf("cancel order: %w", err)
	}

	return nil
}
