BEGIN;
-- Fresh demo databases only. Never infer an audit history from existing records.
CREATE TABLE recording_audit (
    vote_id uuid PRIMARY KEY REFERENCES votes(vote_id),
    digest bytea NOT NULL CHECK (octet_length(digest)=32)
);
ALTER TABLE votes ADD CONSTRAINT consumed_reference FOREIGN KEY (vote_signature_hash)
    REFERENCES nullification_ledger(signature_hash);
ALTER TABLE votes ALTER COLUMN receipt_id SET NOT NULL;

CREATE FUNCTION recording_digest(v votes) RETURNS bytea
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT sha256(uuid_send(v.vote_id) || uuid_send(v.kiosk_id) ||
      timestamptz_send(v.timestamp_cast) || sha256(v.vote_encrypted) || sha256(v.vote_nonce) ||
      sha256(convert_to(v.vote_signature_hash,'UTF8')) || sha256(convert_to(v.receipt_id,'UTF8')) ||
      sha256(convert_to(coalesce(v.receipt_pin_hash,''),'UTF8')))
$$;

CREATE FUNCTION audit_recording() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT FROM nullification_ledger WHERE
        signature_hash=NEW.vote_signature_hash AND action='CONSUMED') THEN
        RAISE EXCEPTION 'consumption required';
    END IF;
    INSERT INTO recording_audit VALUES (NEW.vote_id,recording_digest(NEW));
    RETURN NEW;
END
$$;
CREATE TRIGGER audit_ballot AFTER INSERT ON votes FOR EACH ROW EXECUTE FUNCTION audit_recording();

CREATE FUNCTION reject_record_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'append-only election records';
END
$$;
CREATE TRIGGER preserve_votes BEFORE UPDATE OR DELETE OR TRUNCATE ON votes
    FOR EACH STATEMENT EXECUTE FUNCTION reject_record_change();
CREATE TRIGGER preserve_ledger BEFORE UPDATE OR DELETE OR TRUNCATE ON nullification_ledger
    FOR EACH STATEMENT EXECUTE FUNCTION reject_record_change();
CREATE TRIGGER preserve_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON recording_audit
    FOR EACH STATEMENT EXECUTE FUNCTION reject_record_change();
CREATE TRIGGER preserve_key BEFORE UPDATE OR DELETE OR TRUNCATE ON demo_key
    FOR EACH STATEMENT EXECUTE FUNCTION reject_record_change();

CREATE VIEW recording_integrity AS
SELECT NOT EXISTS (
    SELECT FROM votes v
    FULL JOIN recording_audit a ON a.vote_id=v.vote_id
    FULL JOIN (SELECT signature_hash FROM nullification_ledger WHERE action='CONSUMED') l
        ON l.signature_hash=v.vote_signature_hash
    WHERE v.vote_id IS NULL OR l.signature_hash IS NULL OR a.digest IS DISTINCT FROM recording_digest(v)
) AND EXISTS (
    SELECT FROM pg_trigger WHERE tgrelid='votes'::regclass AND tgname='audit_ballot' AND tgenabled IN ('O','A')
) AS healthy;
COMMIT;
