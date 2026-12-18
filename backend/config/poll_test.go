package config

import (
	"crypto/ed25519"
	"encoding/json"
	"testing"
	"time"
)

func TestSignedPoll(t *testing.T) {
	pub, key, err := ed25519.GenerateKey(nil)
	if err != nil {
		t.Fatal(err)
	}
	start := time.Unix(100, 0)
	raw, _ := json.Marshal(Poll{Choices: []string{"A", "B"}, Election: "demo", Opens: start, Closes: start.Add(time.Minute), Kiosk: "00000000-0000-4000-8000-000000000001"})
	sig := ed25519.Sign(key, raw)
	p, err := VerifyPoll(raw, sig, pub)
	if err != nil || !p.Open(start) || p.Open(start.Add(-time.Second)) || p.Open(p.Closes) {
		t.Fatal("invalid window", err)
	}
	raw[2] ^= 1
	if _, err := VerifyPoll(raw, sig, pub); err == nil {
		t.Fatal("modified poll accepted")
	}
}
