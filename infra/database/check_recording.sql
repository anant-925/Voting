-- Run only against a fresh disposable database. All fixture rows roll back.
BEGIN;
DO $$
BEGIN
    IF NOT (SELECT healthy FROM recording_integrity) THEN RAISE EXCEPTION 'unhealthy baseline'; END IF;
    INSERT INTO nullification_ledger(signature_hash,action,timestamp_utc)
        VALUES ('fixture','CONSUMED',now());
    IF (SELECT healthy FROM recording_integrity) THEN RAISE EXCEPTION 'orphan not detected'; END IF;
    INSERT INTO votes(vote_encrypted,vote_nonce,vote_signature_hash,kiosk_id,timestamp_cast,receipt_id)
        VALUES (decode(repeat('ab',32),'hex'),decode(repeat('01',12),'hex'),'fixture',gen_random_uuid(),now(),'fixture');
    IF NOT (SELECT healthy FROM recording_integrity) OR (SELECT count(*) FROM recording_audit)<>1
        THEN RAISE EXCEPTION 'missing audit'; END IF;
    BEGIN
        INSERT INTO nullification_ledger(signature_hash,action,timestamp_utc) VALUES ('fixture','CONSUMED',now());
        RAISE EXCEPTION 'duplicate consumed';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        UPDATE votes SET receipt_id='changed' WHERE receipt_id='fixture';
        RAISE EXCEPTION 'update allowed';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'append-only election records' THEN RAISE; END IF;
    END;
END $$;
ROLLBACK;
DO $$
BEGIN
 IF EXISTS (SELECT FROM recording_audit) OR EXISTS (SELECT FROM votes) OR EXISTS (SELECT FROM nullification_ledger)
 THEN RAISE EXCEPTION 'incomplete rollback'; END IF;
END $$;
