package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
)

// ── Election Data Models ──────────────────────────────────────────────────────

type Candidate struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Party    string `json:"party"`
	Symbol   string `json:"symbol"`
	SerialNo int    `json:"serial_no"`
}

type Constituency struct {
	ID            int    `json:"id"`
	Name          string `json:"name"`
	State         string `json:"state"`
	BoothCount    int    `json:"booth_count"`
	ElectionType  string `json:"election_type"`
	Date          string `json:"date"`
}

type CandidatesResponse struct {
	Candidates []Candidate `json:"candidates"`
}

type TallyEntry struct {
	CandidateID   int    `json:"candidate_id"`
	CandidateName string `json:"candidate_name"`
	Party         string `json:"party"`
	Symbol        string `json:"symbol"`
	VoteCount     int    `json:"vote_count"`
}

type TallyResponse struct {
	ConstituencyID   int          `json:"constituency_id"`
	ConstituencyName string       `json:"constituency_name"`
	TotalVotesCast   int          `json:"total_votes_cast"`
	TotalEligible    int          `json:"total_eligible"`
	TurnoutPercent   float64      `json:"turnout_percent"`
	Tally            []TallyEntry `json:"tally"`
	Status           string       `json:"status"` // "COUNTING", "DECLARED", "PENDING"
}

// ── Mock Data ─────────────────────────────────────────────────────────────────

var mockConstituencies = map[int]Constituency{
	1: {ID: 1, Name: "New Delhi", State: "Delhi", BoothCount: 50, ElectionType: "Lok Sabha", Date: "2026-05-15"},
	2: {ID: 2, Name: "Mumbai South", State: "Maharashtra", BoothCount: 45, ElectionType: "Lok Sabha", Date: "2026-05-15"},
	3: {ID: 3, Name: "Chennai Central", State: "Tamil Nadu", BoothCount: 38, ElectionType: "Lok Sabha", Date: "2026-05-15"},
}

var mockCandidates = map[int][]Candidate{
	1: {
		{ID: 1, Name: "Raj Kumar", Party: "INC", Symbol: "✋", SerialNo: 1},
		{ID: 2, Name: "Priya Sharma", Party: "BJP", Symbol: "🌸", SerialNo: 2},
		{ID: 3, Name: "Ahmed Hassan", Party: "DMK", Symbol: "⭐", SerialNo: 3},
		{ID: 4, Name: "Deepak Gupta", Party: "AAP", Symbol: "🧹", SerialNo: 4},
	},
	2: {
		{ID: 5, Name: "Sunita Rao", Party: "BJP", Symbol: "🌸", SerialNo: 1},
		{ID: 6, Name: "Vikram Mehta", Party: "INC", Symbol: "✋", SerialNo: 2},
		{ID: 7, Name: "Fatima Khan", Party: "NCP", Symbol: "🕰️", SerialNo: 3},
	},
	3: {
		{ID: 8, Name: "Murugan S", Party: "AIADMK", Symbol: "🎭", SerialNo: 1},
		{ID: 9, Name: "Kavitha R", Party: "DMK", Symbol: "⭐", SerialNo: 2},
		{ID: 10, Name: "John Peter", Party: "INC", Symbol: "✋", SerialNo: 3},
	},
}

// HandleGetCandidates serves GET /election/candidates?constituency_id=1
func HandleGetCandidates(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	idStr := r.URL.Query().Get("constituency_id")
	id, err := strconv.Atoi(idStr)
	if err != nil || id < 1 {
		id = 1 // default
	}

	candidates, ok := mockCandidates[id]
	if !ok {
		// Fall back to constituency 1
		candidates = mockCandidates[1]
	}

	sendJSON(w, http.StatusOK, CandidatesResponse{Candidates: candidates})
}

// HandleGetConstituency serves GET /election/constituency?id=1
func HandleGetConstituency(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	idStr := r.URL.Query().Get("id")
	id, err := strconv.Atoi(idStr)
	if err != nil || id < 1 {
		id = 1
	}

	constituency, ok := mockConstituencies[id]
	if !ok {
		constituency = mockConstituencies[1]
	}

	sendJSON(w, http.StatusOK, constituency)
}

// HandleGetTally serves GET /election/tally?constituency_id=1
// Returns mock vote counts for the results dashboard
func HandleGetTally(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		sendError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	idStr := r.URL.Query().Get("constituency_id")
	id, err := strconv.Atoi(idStr)
	if err != nil || id < 1 {
		id = 1
	}

	constituency, ok := mockConstituencies[id]
	if !ok {
		constituency = mockConstituencies[1]
	}

	candidates, ok := mockCandidates[id]
	if !ok {
		candidates = mockCandidates[1]
	}

	// Generate deterministic mock vote counts based on candidate ID
	totalVotes := 0
	tally := make([]TallyEntry, len(candidates))
	voteCounts := []int{58234, 47891, 31102, 19445} // mock results
	for i, c := range candidates {
		count := 0
		if i < len(voteCounts) {
			count = voteCounts[i]
		}
		tally[i] = TallyEntry{
			CandidateID:   c.ID,
			CandidateName: c.Name,
			Party:         c.Party,
			Symbol:        c.Symbol,
			VoteCount:     count,
		}
		totalVotes += count
	}

	totalEligible := 250000
	turnout := float64(totalVotes) / float64(totalEligible) * 100

	resp := TallyResponse{
		ConstituencyID:   constituency.ID,
		ConstituencyName: constituency.Name,
		TotalVotesCast:   totalVotes,
		TotalEligible:    totalEligible,
		TurnoutPercent:   turnout,
		Tally:            tally,
		Status:           "COUNTING",
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}
