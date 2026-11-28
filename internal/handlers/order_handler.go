package handlers

import (
	"context"
	"net/http"
	"strings"

	"github.com/Amadeus105/barys-arena/internal/middleware"
	"github.com/Amadeus105/barys-arena/internal/models"
	"github.com/Amadeus105/barys-arena/pkg/response"
	"github.com/google/uuid"
)

// OrderBookingService defines the ticket order operations required by OrderHandler.
type OrderBookingService interface {
	CreateOrder(ctx context.Context, userID uuid.UUID, req models.CreateOrderRequest) (*models.OrderResponse, error)
	GetUserOrders(ctx context.Context, userID uuid.UUID) ([]models.OrderResponse, error)
	CancelOrder(ctx context.Context, userID, orderID uuid.UUID) error
}

// PaymentService defines the payment processing operations required by OrderHandler.
type PaymentService interface {
	ProcessPayment(ctx context.Context, userID, orderID uuid.UUID) (*models.OrderResponse, error)
}

// OrderHandler handles HTTP endpoints for creating, listing, paying, and cancelling orders.
type OrderHandler struct {
	bookingService OrderBookingService
	paymentService PaymentService
}

// NewOrderHandler creates a new OrderHandler with the given booking and payment services.
func NewOrderHandler(bookingService OrderBookingService, paymentService PaymentService) *OrderHandler {
	return &OrderHandler{
		bookingService: bookingService,
		paymentService: paymentService,
	}
}

// Create handles POST /api/orders requests to reserve a seat for the authenticated user.
func (h *OrderHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID, ok := authenticatedUserID(w, r)
	if !ok {
		return
	}

	var req models.CreateOrderRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	req.PaymentMethod = strings.TrimSpace(req.PaymentMethod)

	fieldErrors := make(map[string]string)
	if req.EventID == uuid.Nil {
		fieldErrors["event_id"] = "event_id is required"
	}
	if req.SeatID == uuid.Nil {
		fieldErrors["seat_id"] = "seat_id is required"
	}
	if len(fieldErrors) > 0 {
		response.ValidationError(w, fieldErrors)
		return
	}

	order, err := h.bookingService.CreateOrder(r.Context(), userID, req)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusCreated, order)
}

// List handles GET /api/orders requests and returns all orders belonging to the authenticated user.
func (h *OrderHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := authenticatedUserID(w, r)
	if !ok {
		return
	}

	orders, err := h.bookingService.GetUserOrders(r.Context(), userID)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	if orders == nil {
		orders = []models.OrderResponse{}
	}

	response.JSON(w, http.StatusOK, orders)
}

// Pay handles POST /api/orders/{id}/pay requests to process payment for an existing order.
func (h *OrderHandler) Pay(w http.ResponseWriter, r *http.Request) {
	userID, ok := authenticatedUserID(w, r)
	if !ok {
		return
	}

	orderID, ok := parseUUIDParam(w, r, "id", "order_id")
	if !ok {
		return
	}

	order, err := h.paymentService.ProcessPayment(r.Context(), userID, orderID)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusOK, order)
}

// Cancel handles DELETE /api/orders/{id} requests to cancel a user's order.
func (h *OrderHandler) Cancel(w http.ResponseWriter, r *http.Request) {
	userID, ok := authenticatedUserID(w, r)
	if !ok {
		return
	}

	orderID, ok := parseUUIDParam(w, r, "id", "order_id")
	if !ok {
		return
	}

	if err := h.bookingService.CancelOrder(r.Context(), userID, orderID); err != nil {
		writeServiceError(w, r, err)
		return
	}

	response.JSON(w, http.StatusOK, map[string]string{
		"message": "order cancelled",
	})
}

func authenticatedUserID(w http.ResponseWriter, r *http.Request) (uuid.UUID, bool) {
	claims, err := middleware.GetUserFromContext(r.Context())
	if err != nil || claims == nil || claims.UserID == uuid.Nil {
		response.Error(w, http.StatusUnauthorized, "authentication required")
		return uuid.Nil, false
	}
	return claims.UserID, true
}
