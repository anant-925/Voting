package services

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"testing"
	"time"
	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/storage"
)

// The CI job supplies a fresh migrated disposable database.
func TestPostgresRecording(t *testing.T) {
	dsn := os.Getenv("VOTING_DISPOSABLE_TEST_DSN")
	if dsn == "" {
		t.Skip("no disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	db, err := storage.NewPostgresDB(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	raw, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer raw.Close()
	if err = db.BindDemoKey(ctx, crypto.SHA256HashString("test")); err != nil {
		t.Fatal(err)
	}
	if db.BindDemoKey(ctx, crypto.SHA256HashString("other")) == nil {
		t.Fatal("key changed")
	}
	cc := crypto.NewDemoContext([32]byte{1})
	svc := NewVoteService(db, db, nil, cc, nil)
	ct, iv, err := crypto.EncryptVote([]byte("demo"), [32]byte{1})
	if err != nil {
		t.Fatal(err)
	}
	kiosk := "00000000-0000-4000-8000-000000000001"
	req := VoteRequest{VoteEncrypted: ct, VoteNonce: iv, KioskID: kiosk, BlindSignature: cc.DemoCredential("v", kiosk, time.Now())}
	bad := req
	bad.KioskID = "invalid"
	bad.BlindSignature = cc.DemoCredential("v", "invalid", time.Now())
	if _, err = svc.SubmitVote(ctx, &bad); err == nil {
		t.Fatal("expected insert failure")
	}
	const n = 12
	results := make(chan error, n)
	for i := 0; i < n; i++ {
		attempt := req
		attempt.RequestID = fmt.Sprintf("%032x", i)
		go func(a VoteRequest) { _, e := svc.SubmitVote(ctx, &a); results <- e }(attempt)
	}
	wins := 0
	for i := 0; i < n; i++ {
		switch e := <-results; e {
		case nil:
			wins++
		case ErrDuplicate:
		default:
			t.Fatal(e)
		}
	}
	if wins != 1 {
		t.Fatalf("recorded %d", wins)
	}
	var count int
	if err = raw.QueryRowContext(ctx, "SELECT count(*) FROM recording_audit").Scan(&count); err != nil || count != 1 {
		t.Fatal(count, err)
	}
	if err = db.CheckRecording(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err = raw.ExecContext(ctx, "UPDATE votes SET receipt_id=receipt_id WHERE false"); err == nil {
		t.Fatal("append-only protection missing")
	}
}
