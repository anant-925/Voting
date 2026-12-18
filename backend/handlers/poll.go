package handlers

import (
	"context"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"time"
	"voting-rights.eci.gov.in/config"
)

type pollContextKey struct{}

func PollGuard(p config.Poll, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !p.Open(time.Now()) {
			sendError(w, 403, "poll closed")
			return
		}
		ctx, cancel := context.WithDeadline(r.Context(), p.Closes)
		defer cancel()
		next(w, r.WithContext(context.WithValue(ctx, pollContextKey{}, p.Kiosk)))
	}
}
func allowedKiosk(r *http.Request, id string) bool {
	expected, ok := r.Context().Value(pollContextKey{}).(string)
	return ok && id == expected
}
func readJSON(r *http.Request, target any) bool {
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "application/json" || r.URL.RawQuery != "" {
		return false
	}
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	return d.Decode(target) == nil && d.Decode(&struct{}{}) == io.EOF
}

func DemoCandidates(p config.Poll) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("constituency_id") != "1" {
			sendError(w, 404, "unknown constituency")
			return
		}
		var choices []Candidate
		for i, name := range p.Choices {
			choices = append(choices, Candidate{ID: i + 1, SerialNo: i + 1, Name: name, Party: "Synthetic option"})
		}
		sendJSON(w, 200, CandidatesResponse{Candidates: choices})
	}
}
func DemoConstituency(p config.Poll) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("id") != "1" {
			sendError(w, 404, "unknown constituency")
			return
		}
		sendJSON(w, 200, Constituency{ID: 1, Name: p.Election, State: "Simulation", BoothCount: 1, ElectionType: "Demo", Date: p.Opens.UTC().Format(time.DateOnly)})
	}
}
