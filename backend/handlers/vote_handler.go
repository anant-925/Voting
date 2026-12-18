package handlers

import (
	"net/http"

	"time"

	"voting-rights.eci.gov.in/services"
)

// HandleVoteSubmit handles POST /api/v1/votes/submit
func HandleVoteSubmit(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	// Decode request
	var req services.VoteRequest
	if !readJSON(r, &req) {
		sendError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	defer r.Body.Close()

	if !allowedKiosk(r, req.KioskID) {
		sendError(w, 403, "unapproved kiosk")
		return
	}
	if req.RequestID == "" || req.VoteEncrypted == "" || req.VoteNonce == "" {
		sendError(w, http.StatusBadRequest, "missing request ID, encrypted vote or nonce")
		return
	}

	// Set timestamp if not provided
	if req.TimestampCast.IsZero() {
		req.TimestampCast = time.Now().UTC()
	}

	// Get VoteService from context
	voteSvc := getVoteService(r)
	if voteSvc == nil {
		sendError(w, http.StatusInternalServerError, "vote service not initialized")
		return
	}

	// Call SubmitVote
	resp, err := voteSvc.SubmitVote(r.Context(), &req)
	if err != nil {
		if err == services.ErrInvalidVote {
			sendError(w, 400, "invalid vote or credential")
			return
		}

		if err == services.ErrDuplicate {
			sendJSON(w, http.StatusConflict, map[string]string{
				"error": "DUPLICATE_VOTE_DETECTED",
			})
			return
		}
		sendError(w, http.StatusInternalServerError, "submission unavailable")
		return
	}

	sendJSON(w, http.StatusCreated, resp)
}

// ReceiptVerifyRequest represents a receipt verification request
type ReceiptVerifyRequest struct {
	ReceiptID  string `json:"receipt_id"`
	ReceiptPIN string `json:"receipt_pin"`
}

// HandleVerifyReceipt checks recording only.
func HandleVerifyReceipt(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		sendError(w, 405, "method not allowed")
		return
	}
	var req ReceiptVerifyRequest
	if !readJSON(r, &req) {
		sendError(w, 400, "invalid request body")
		return
	}
	receiptID, receiptPIN := req.ReceiptID, req.ReceiptPIN
	if receiptID == "" {
		sendError(w, http.StatusBadRequest, "missing receipt_id")
		return
	}

	// Get VoteService from context
	voteSvc := getVoteService(r)
	if voteSvc == nil {
		sendError(w, http.StatusInternalServerError, "vote service not initialized")
		return
	}

	resp, err := voteSvc.VerifyReceipt(r.Context(), receiptID, receiptPIN)
	if err != nil {

		sendError(w, http.StatusInternalServerError, "receipt_verification_failed")
		return
	}

	sendJSON(w, http.StatusOK, resp)
}
