package config

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"time"
)

type Poll struct {
	Choices      []string
	Election     string
	Opens        time.Time
	Closes       time.Time
	Kiosk        string
	ClientSHA256 string
	Digest       string `json:"-"`
}

func VerifyPoll(raw, signature, public []byte) (*Poll, error) {
	if len(public) != ed25519.PublicKeySize || !ed25519.Verify(public, raw, signature) {
		return nil, errors.New("invalid poll signature")
	}
	var p Poll
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if dec.Decode(&p) != nil || dec.Decode(&struct{}{}) != io.EOF || p.Election == "" || p.Opens.IsZero() || !p.Closes.After(p.Opens) || p.Kiosk != "00000000-0000-4000-8000-000000000001" {
		return nil, errors.New("invalid demo poll or kiosk")
	}
	if len(p.Choices) < 2 || len(p.Choices) > 32 {
		return nil, errors.New("invalid choice count")
	}
	seen := map[string]bool{}
	for _, name := range p.Choices {
		if name == "" || seen[name] || len(name) > 80 {
			return nil, errors.New("invalid choice")
		}
		seen[name] = true
	}
	digest := sha256.Sum256(raw)
	p.Digest = hex.EncodeToString(digest[:])
	return &p, nil
}

func LoadPoll() (*Poll, error) {
	raw, err := os.ReadFile(os.Getenv("POLL_FILE"))
	if err != nil {
		return nil, err
	}
	sig, err := os.ReadFile(os.Getenv("POLL_FILE") + ".sig")
	if err != nil {
		return nil, err
	}
	public, err := hex.DecodeString(os.Getenv("POLL_PUBLIC_HEX"))
	if err != nil {
		return nil, err
	}
	return VerifyPoll(raw, sig, public)
}

func (p Poll) Open(now time.Time) bool { return !now.Before(p.Opens) && now.Before(p.Closes) }

// A signed certificate pin requires both a trusted client chain and this exact leaf.
func (p Poll) Transport() (*tls.Config, error) {
	ca := os.Getenv("KIOSK_CA_FILE")
	if p.ClientSHA256 == "" && ca == "" && os.Getenv("TLS_CERT_PATH") == "" && os.Getenv("TLS_KEY_PATH") == "" {
		return nil, nil
	}
	pin, err := hex.DecodeString(p.ClientSHA256)
	if err != nil || len(pin) != 32 {
		return nil, errors.New("missing or invalid kiosk pin")
	}
	pem, err := os.ReadFile(ca)
	if err != nil {
		return nil, err
	}
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(pem) {
		return nil, errors.New("invalid kiosk CA")
	}
	return &tls.Config{MinVersion: tls.VersionTLS13, ClientAuth: tls.RequireAndVerifyClientCert, ClientCAs: pool,
		VerifyConnection: func(s tls.ConnectionState) error {
			if len(s.VerifiedChains) == 0 || len(s.PeerCertificates) == 0 || sha256.Sum256(s.PeerCertificates[0].Raw) != [32]byte(pin) {
				return errors.New("unapproved kiosk")
			}
			return nil
		}}, nil
}
