-- 002_create_votes.sql
-- Vote storage (encrypted votes only - never decrypts except at official count)
-- Designed for maximum privacy: NO voter identity linkage possible

CREATE TABLE IF NOT EXISTS votes (
    vote_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vote_encrypted BYTEA NOT NULL,
    vote_nonce BYTEA NOT NULL,
    vote_signature_hash VARCHAR(64) NOT NULL UNIQUE,
    kiosk_id UUID NOT NULL,
    timestamp_cast TIMESTAMPTZ NOT NULL,
    receipt_pin_hash VARCHAR(255),
    receipt_id VARCHAR(64) UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- NOTE: Explicitly NO voter_id column (privacy by design)
-- Encrypted vote cannot be linked to any voter without decryption key

-- Indexes for aggregation queries (no voter linkage possible)
CREATE INDEX IF NOT EXISTS idx_kiosk_time ON votes(kiosk_id, timestamp_cast);
CREATE INDEX IF NOT EXISTS idx_receipt_id ON votes(receipt_id);
CREATE INDEX IF NOT EXISTS idx_timestamp ON votes(timestamp_cast DESC);
CREATE INDEX IF NOT EXISTS idx_vote_sig_hash ON votes(vote_signature_hash);

-- Vote signature hash index for fast deduplication check
CREATE UNIQUE INDEX IF NOT EXISTS uniq_vote_signature ON votes(vote_signature_hash);

-- Comments for documentation
COMMENT ON TABLE votes IS 'Encrypted votes - NO voter identity information';
COMMENT ON COLUMN votes.vote_encrypted IS 'AES-256-GCM encrypted ballot (never decrypted except at official count)';
COMMENT ON COLUMN votes.vote_nonce IS 'IV for AES-256-GCM decryption';
COMMENT ON COLUMN votes.vote_signature_hash IS 'Hash of blind signature (for deduplication, no voter linkage)';
COMMENT ON COLUMN votes.receipt_id IS 'Public receipt ID (does NOT reveal vote content)';
