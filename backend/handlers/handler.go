package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"

	"voting-rights.eci.gov.in/services"
)

// sendJSON encodes data to JSON and sends it
func sendJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Printf("failed to encode JSON response: %v", err)
	}
}

// sendError sends an error response
func sendError(w http.ResponseWriter, status int, message string) {
	errorResp := map[string]string{"error": message}
	sendJSON(w, status, errorResp)
}

// Context keys for service injection
type contextKey string

const (
	authServiceKey       contextKey = "authService"
	voteServiceKey       contextKey = "voteService"
	nullServiceKey       contextKey = "nullificationService"
)

// getAuthService retrieves AuthService from request context
func getAuthService(r *http.Request) *services.AuthService {
	svc, ok := r.Context().Value(authServiceKey).(*services.AuthService)
	if !ok {
		log.Printf("AuthService not found in context")
		return nil
	}
	return svc
}

// getVoteService retrieves VoteService from request context
func getVoteService(r *http.Request) *services.VoteService {
	svc, ok := r.Context().Value(voteServiceKey).(*services.VoteService)
	if !ok {
		log.Printf("VoteService not found in context")
		return nil
	}
	return svc
}

// getNullificationService retrieves NullificationService from request context
func getNullificationService(r *http.Request) *services.NullificationService {
	svc, ok := r.Context().Value(nullServiceKey).(*services.NullificationService)
	if !ok {
		log.Printf("NullificationService not found in context")
		return nil
	}
	return svc
}

// withServices creates a new context with injected services
func withServices(ctx context.Context, authSvc *services.AuthService, voteSvc *services.VoteService, nullSvc *services.NullificationService) context.Context {
	ctx = context.WithValue(ctx, authServiceKey, authSvc)
	ctx = context.WithValue(ctx, voteServiceKey, voteSvc)
	ctx = context.WithValue(ctx, nullServiceKey, nullSvc)
	return ctx
}
