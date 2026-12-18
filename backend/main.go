package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	"voting-rights.eci.gov.in/config"
	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/handlers"
	"voting-rights.eci.gov.in/services"
	"voting-rights.eci.gov.in/storage"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	poll, err := config.LoadPoll()
	if err != nil {
		log.Fatal(err)
	}
	transport, err := poll.Transport()
	if err != nil {
		log.Fatal(err)
	}
	if os.Getenv("VOTING_MODE") != "local-demo" {
		log.Fatal("Only VOTING_MODE=local-demo is supported. Synthetic data only.")
	}
	key, err := hex.DecodeString(os.Getenv("DEMO_KEY_HEX"))
	if err != nil || len(key) != 32 || [32]byte(key) == [32]byte{} {
		log.Fatal("Set DEMO_KEY_HEX to a persistent random 32-byte hex key")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Step 2: Connect to PostgreSQL
	db, err := storage.NewPostgresDB(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("Failed to connect to PostgreSQL")
	}
	defer db.Close()
	if err := db.BindDemoKey(ctx, crypto.SHA256HashString(crypto.SHA256Hash(key)+poll.Digest)); err != nil {
		log.Fatal("Demo database key check failed. Check migrations, database and original key.")
	}

	if err := db.CheckRecording(ctx); err != nil {
		log.Fatal("Recording audit unavailable or inconsistent")
	}
	cryptoSuite := crypto.NewDemoContext(sha256.Sum256(append(key, []byte(poll.Digest)...)))
	// Step 5: Initialize services
	// Auth service with mock identity provider
	identityProvider := services.NewMockIdentityProvider()
	authSvc := services.NewAuthService(identityProvider, db, cryptoSuite)

	// Vote service

	voteSvc := services.NewVoteService(db, db, nil, cryptoSuite, nil)

	// Nullification service
	nullSvc := services.NewNullificationService(db, nil)
	log.Println("Services initialized")

	// Step 6: Create HTTP router
	router := http.NewServeMux()

	// Register endpoints
	router.HandleFunc("POST /api/v1/auth/verify", handlers.PollGuard(*poll, handlers.HandleAuthVerify))
	router.HandleFunc("POST /api/v1/votes/submit", handlers.PollGuard(*poll, handlers.HandleVoteSubmit))

	router.HandleFunc("POST /api/v1/public/verify-receipt", handlers.HandleVerifyReceipt)
	router.HandleFunc("GET /health", handlers.HandleHealthCheck)
	router.HandleFunc("GET /health/live", handlers.HandleHealthCheck)
	router.HandleFunc("GET /health/ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := db.CheckRecording(ctx); err != nil {
			http.Error(w, "not ready", 503)
			return
		}
		handlers.HandleHealthCheck(w, r)
	})
	// Election data endpoints (ECI-compatible)
	router.HandleFunc("GET /election/candidates", handlers.DemoCandidates(*poll))
	router.HandleFunc("GET /election/constituency", handlers.DemoConstituency(*poll))

	handler := handlers.ChainMiddleware(
		router,
		handlers.RecoveryMiddleware,
		handlers.SecurityHeadersMiddleware,
		handlers.RateLimitMiddleware,

		handlers.LoggingMiddleware,
		handlers.CORSMiddleware,
		handlers.ContextInjectionMiddleware(authSvc, voteSvc, nullSvc),
	)

	// Step 8: Configure server
	server := &http.Server{
		Addr:              fmt.Sprintf("127.0.0.1:%d", cfg.HTTPPort),
		Handler:           http.MaxBytesHandler(handler, 32<<10),
		ReadHeaderTimeout: 5 * time.Second,
		MaxHeaderBytes:    16 << 10,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	if transport != nil {
		server.TLSConfig = transport
		log.Fatal(server.ListenAndServeTLS(cfg.TLSCertPath, cfg.TLSKeyPath))
	}
	log.Printf("Synthetic demo only at http://%s", server.Addr)
	log.Fatal(server.ListenAndServe())
}
