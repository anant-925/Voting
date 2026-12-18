-- 003_create_nullification_ledger.sql
-- Immutable nullification ledger (detects double-voting in real-time)
-- Key design: signature hash only (NOT voter identity), enabling dedup without privacy breach

CREATE TABLE IF NOT EXISTS nullification_ledger (
    ledger_id BIGSERIAL PRIMARY KEY,
    signature_hash VARCHAR(64) NOT NULL UNIQUE,
    action VARCHAR(20) CHECK (action IN ('CONSUMED', 'FLAGGED', 'REJECTED')),
    timestamp_utc TIMESTAMPTZ NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Immutable ledger: no DELETE/UPDATE permissions (enforced at application layer)
-- All queries are INSERT-only (append-only log)

-- Indexes for fast lookups
-- The UNIQUE constraint already creates an index.
CREATE INDEX IF NOT EXISTS idx_timestamp ON nullification_ledger(timestamp_utc DESC);
CREATE INDEX IF NOT EXISTS idx_action ON nullification_ledger(action);

-- Audit hash chain: each entry includes previous entry hash for tamper detection
CREATE TABLE IF NOT EXISTS audit_hash_chain (
    chain_id BIGSERIAL PRIMARY KEY,
    prev_hash VARCHAR(64),
    current_hash VARCHAR(64) NOT NULL UNIQUE,
    block_data JSONB,
    block_number BIGINT UNIQUE,
    timestamp_utc TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chain_sequence ON audit_hash_chain(block_number DESC);
CREATE INDEX IF NOT EXISTS idx_chain_current ON audit_hash_chain(current_hash);

-- Comments for documentation
COMMENT ON TABLE nullification_ledger IS 'Immutable voter deduplication ledger (append-only)';
COMMENT ON COLUMN nullification_ledger.signature_hash IS 'Hash of blind signature (enables dedup without voter linkage)';
COMMENT ON COLUMN nullification_ledger.action IS 'CONSUMED=voted, FLAGGED=fraud suspected, REJECTED=invalid attempt';
COMMENT ON TABLE audit_hash_chain IS 'Tamper-detection hash chain for audit trail';
COMMENT ON COLUMN audit_hash_chain.current_hash IS 'Hash(prev_hash || new_data) - detects any tampering of ledger entries';
