package handlers

import (
	"log"
	"net/http"
	"time"

	"voting-rights.eci.gov.in/services"
)

// HandleAuthVerify handles POST /api/v1/auth/verify
func HandleAuthVerify(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	// Decode request
	var req services.AuthRequest
	if !readJSON(r, &req) {
		sendError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	defer r.Body.Close()

	if !allowedKiosk(r, req.KioskID) {
		sendError(w, 403, "unapproved kiosk")
		return
	}
	if req.AadhaarVID == "" || req.PhotoHash == "" {
		sendError(w, http.StatusBadRequest, "missing required fields")
		return
	}

	// Set timestamp if not provided
	if req.Timestamp.IsZero() {
		req.Timestamp = time.Now().UTC()
	}

	// Get AuthService from context
	authSvc := getAuthService(r)
	if authSvc == nil {
		sendError(w, http.StatusInternalServerError, "auth service not initialized")
		return
	}

	// Call VerifyVoter
	resp, err := authSvc.VerifyVoter(r.Context(), &req)
	if err != nil {
		log.Printf("auth verification error: %v", err)
		sendError(w, http.StatusInternalServerError, "verification failed")
		return
	}

	// Determine HTTP status based on verification result
	status := http.StatusOK
	switch resp.Status {
	case "VERIFIED":
		status = http.StatusOK
	case "REJECTED":
		status = http.StatusUnauthorized
	case "FLAGGED":
		status = http.StatusForbidden
	case "INELIGIBLE":
		status = http.StatusUnauthorized
	default:
		status = http.StatusInternalServerError
	}

	sendJSON(w, status, resp)
}
