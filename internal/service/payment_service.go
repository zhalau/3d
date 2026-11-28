package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/internal/repository"
	"github.com/google/uuid"
)

// PaymentService handles payment processing for ticket orders.
// Currently uses a mock implementation — ready for Stripe/Kaspi integration.
type PaymentService struct {
	orderRepo *repository.OrderRepository
}

// NewPaymentService creates a new PaymentService.
func NewPaymentService(orderRepo *repository.OrderRepository) *PaymentService {
	return &PaymentService{orderRepo: orderRepo}
}

// ProcessPayment simulates payment processing and updates the order status to "paid".
// TODO: Integrate with real payment gateway (Stripe, Kaspi Pay, etc.)
func (s *PaymentService) ProcessPayment(ctx context.Context, userID, orderID uuid.UUID) (*models.OrderResponse, error) {
	// Get the order and verify ownership.
	order, err := s.orderRepo.GetByID(ctx, orderID)
	if err != nil {
		return nil, fmt.Errorf("get order for payment: %w", err)
	}
	if order.UserID != userID {
		return nil, errors.New("order does not belong to this user")
	}
	if order.Status != models.OrderStatusPending {
		return nil, fmt.Errorf("cannot pay for order with status '%s'", order.Status)
	}

	// --- Mock payment processing ---
	slog.Info("processing mock payment",
		"order_id", orderID.String(),
		"amount", order.TotalPrice,
		"payment_method", order.PaymentMethod,
	)
	// In production, you would call Stripe/Kaspi API here and handle webhooks.
	// --- End mock ---

	if err := s.orderRepo.UpdateStatus(ctx, orderID, models.OrderStatusPaid); err != nil {
		return nil, fmt.Errorf("update order status to paid: %w", err)
	}

	// Return updated order.
	updatedOrder, err := s.orderRepo.GetByID(ctx, orderID)
	if err != nil {
		return nil, fmt.Errorf("get paid order: %w", err)
	}

	return updatedOrder, nil
}
