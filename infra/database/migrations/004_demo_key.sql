-- Only one demo election per database.
CREATE TABLE IF NOT EXISTS demo_key (
    singleton boolean PRIMARY KEY CHECK (singleton),
    fingerprint char(64) NOT NULL
);
