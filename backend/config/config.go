package config

import (
	"fmt"
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

// Config holds all configuration for the voting system
type Config struct {
	DatabaseURL   string
	RedisURL      string
	HTTPPort      int
	HSMKeyPath    string
	LogLevel      string
	TLSCertPath   string
	TLSKeyPath    string
	MasterKeyPath string
}

// Load loads configuration from environment variables
func Load() (*Config, error) {
	// Try to load .env file (optional)
	_ = godotenv.Load()

	cfg := &Config{}

	// Database URL (required)
	cfg.DatabaseURL = os.Getenv("DATABASE_URL")
	if cfg.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL environment variable not set")
	}

	// Optional legacy cache
	cfg.RedisURL = os.Getenv("REDIS_URL")

	// HTTP Port (optional, default 8080)
	httpPortStr := os.Getenv("HTTP_PORT")
	if httpPortStr == "" {
		cfg.HTTPPort = 8080
	} else {
		port, err := strconv.Atoi(httpPortStr)
		if err != nil {
			return nil, fmt.Errorf("invalid HTTP_PORT: %w", err)
		}
		cfg.HTTPPort = port
	}

	// HSM Key Path (optional)
	cfg.HSMKeyPath = os.Getenv("HSM_KEY_PATH")
	if cfg.HSMKeyPath == "" {
		cfg.HSMKeyPath = "/etc/voting/hsm_public.pem"
	}

	// Log Level (optional, default INFO)
	cfg.LogLevel = os.Getenv("LOG_LEVEL")
	if cfg.LogLevel == "" {
		cfg.LogLevel = "INFO"
	}

	// TLS Cert Path (optional)
	cfg.TLSCertPath = os.Getenv("TLS_CERT_PATH")
	if cfg.TLSCertPath == "" {
		cfg.TLSCertPath = "/etc/voting/tls.crt"
	}

	// TLS Key Path (optional)
	cfg.TLSKeyPath = os.Getenv("TLS_KEY_PATH")
	if cfg.TLSKeyPath == "" {
		cfg.TLSKeyPath = "/etc/voting/tls.key"
	}

	// Master Key Path (optional)
	cfg.MasterKeyPath = os.Getenv("MASTER_KEY_PATH")
	if cfg.MasterKeyPath == "" {
		cfg.MasterKeyPath = "/etc/voting/master.key"
	}

	return cfg, nil
}
