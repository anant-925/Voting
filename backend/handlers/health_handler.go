package handlers

import (
	"net/http"
	"time"
)

const AppVersion = "1.0.0"

// HandleHealthCheck handles GET /health and GET /health/live
func HandleHealthCheck(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	sendJSON(w, http.StatusOK, map[string]string{
		"status":    "ok",
		"version":   AppVersion,
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}
