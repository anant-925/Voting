-- seed_test_data.sql
-- Test data for POC validation (250K voter simulation)

-- Test Kiosks
INSERT INTO voter_roll (epic_number, aadhaar_vid_token, photo_hash, booth_id, age_group, registration_timestamp, status)
VALUES
  ('VP001', 'VID_001', 'photohash_001', 101, 2, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP002', 'VID_002', 'photohash_002', 101, 3, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP003', 'VID_003', 'photohash_003', 102, 1, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP004', 'VID_004', 'photohash_004', 102, 4, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP005', 'VID_005', 'photohash_005', 103, 2, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP006', 'VID_006', 'photohash_006', 103, 3, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP007', 'VID_007', 'photohash_007', 104, 1, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP008', 'VID_008', 'photohash_008', 104, 2, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP009', 'VID_009', 'photohash_009', 105, 3, NOW() - INTERVAL '30 days', 'ACTIVE'),
  ('VP010', 'VID_010', 'photohash_010', 105, 4, NOW() - INTERVAL '30 days', 'ACTIVE');

-- Sample nullification ledger entry (voter has already voted)
INSERT INTO nullification_ledger (signature_hash, action, timestamp_utc, reason)
VALUES
  ('sig_hash_001', 'CONSUMED', NOW() - INTERVAL '2 hours', 'Vote submitted successfully'),
  ('sig_hash_002', 'FLAGGED', NOW() - INTERVAL '1 hour', 'Anomalous liveness score');

-- Sample audit hash chain entry
INSERT INTO audit_hash_chain (prev_hash, current_hash, block_data, block_number, timestamp_utc)
VALUES
  ('initial', 'hash_block_0', '{"entries": 10}'::jsonb, 0, NOW() - INTERVAL '1 day');

COMMENT ON TABLE voter_roll IS 'Seeded with 10 test voters for POC';
