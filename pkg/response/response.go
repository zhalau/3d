package response

import (
	"bytes"
	"encoding/json"
	"net/http"
)

// Envelope defines the standard JSON API response structure.
type Envelope struct {
	Success bool   `json:"success"`
	Data    any    `json:"data,omitempty"`
	Error   string `json:"error,omitempty"`
}

// JSON writes a successful JSON response wrapped in the standard Envelope.
func JSON(w http.ResponseWriter, status int, data any) {
	writeJSON(w, status, Envelope{
		Success: true,
		Data:    data,
	})
}

// Error writes an error JSON response wrapped in the standard Envelope.
func Error(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, Envelope{
		Success: false,
		Error:   message,
	})
}

// ValidationError writes a 400 Bad Request response containing field-level validation errors.
func ValidationError(w http.ResponseWriter, errors map[string]string) {
	writeJSON(w, http.StatusBadRequest, Envelope{
		Success: false,
		Data:    errors,
		Error:   "validation failed",
	})
}

func writeJSON(w http.ResponseWriter, status int, payload Envelope) {
	if status == http.StatusNoContent {
		w.WriteHeader(status)
		return
	}

	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(payload); err != nil {
		http.Error(w, http.StatusText(http.StatusInternalServerError), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write(buf.Bytes())
}
