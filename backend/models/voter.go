package models

import "time"

// VoterRecord represents a voter in the electoral roll
type VoterRecord struct {
	VoterID               string    `json:"voter_id" db:"voter_id"`
	EPICNumber            string    `json:"epic_number" db:"epic_number"`
	AadhaarVIDToken       string    `json:"aadhaar_vid_token" db:"aadhaar_vid_token"`
	PhotoHash             string    `json:"photo_hash" db:"photo_hash"`
	BoothID               int       `json:"booth_id" db:"booth_id"`
	AgeGroup              int       `json:"age_group" db:"age_group"`
	Status                string    `json:"status" db:"status"`
	RegistrationTimestamp time.Time `json:"registration_timestamp" db:"registration_timestamp"`
}
