-- 001_create_voters.sql
-- Electoral voter registration database
-- Contains voter eligibility information (read-only after pre-election)

CREATE TABLE IF NOT EXISTS voter_roll (
    voter_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    epic_number VARCHAR(16) UNIQUE NOT NULL,
    aadhaar_vid_token VARCHAR(64) UNIQUE,
    photo_hash VARCHAR(64) NOT NULL,
    booth_id INTEGER NOT NULL,
    age_group INTEGER CHECK (age_group BETWEEN 1 AND 4),
    registration_timestamp TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISPUTED', 'DECEASED')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_epic ON voter_roll(epic_number);
CREATE INDEX IF NOT EXISTS idx_aadhaar_vid ON voter_roll(aadhaar_vid_token);
CREATE INDEX IF NOT EXISTS idx_booth ON voter_roll(booth_id);
CREATE INDEX IF NOT EXISTS idx_status ON voter_roll(status);

-- Audit log for voter roll changes
CREATE TABLE IF NOT EXISTS voter_roll_audit (
    audit_id BIGSERIAL PRIMARY KEY,
    voter_id UUID,
    action VARCHAR(20) CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_values JSONB,
    new_values JSONB,
    changed_by VARCHAR(255),
    changed_at TIMESTAMPTZ DEFAULT NOW()
);

-- COMMENTS for documentation
COMMENT ON TABLE voter_roll IS 'Electoral database - voter eligibility records';
COMMENT ON COLUMN voter_roll.epic_number IS 'Unique EPIC (Voter ID) - primary identifier';
COMMENT ON COLUMN voter_roll.aadhaar_vid_token IS 'Tokenized Aadhaar Virtual ID (never raw Aadhaar)';
COMMENT ON COLUMN voter_roll.photo_hash IS 'SHA-256 hash of EPIC photo (for identity matching)';
