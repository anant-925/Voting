# Local simulation only

Earlier production claims and launch instructions are superseded. Use synthetic data on an isolated workstation. The mock identity provider accepts public fixture values. Anyone with local access can impersonate a profile. The issuer can link credentials to ballots. The browser derives encryption keys from a nonce and has no election key custody or recovery protocol. There is no valid tally, independent audit trail or proof of ballot correctness.

## Run a fresh simulation

Use Node 24, a supported Go toolchain with Go 1.22 routing or later, and a dedicated empty PostgreSQL 16 database. This version requires a fresh database. Keep previous databases unchanged. Apply migrations 001 through 005 from infra/database/migrations in order with errors set to stop. Do not load seeds. Redis is no longer required.

1. From a private empty folder outside the checkout, run the generator using its absolute path. For example, use the following command with UTC times adjusted to the test window.

       node C:/Users/anant/Documents/Projects/VotingRights/infra/demo/create-poll.mjs practice 2026-12-20T09:00:00Z 2026-12-20T10:00:00Z

2. Keep demo.env, poll.json and poll.json.sig together. The generator discards the signing key. Protect the trust anchor and demo key separately from the files served to the browser. Never commit demo.env. Run the compiled backend from this private directory with the contents of demo.env loaded into its process environment. For PowerShell, the following loads only the generated settings. Set DATABASE_URL separately using the disposable database credentials.

       Get-Content -LiteralPath ./demo.env | ForEach-Object {
           $name, $value = $_ -split '=', 2
           [Environment]::SetEnvironmentVariable($name, $value, 'Process')
       }

   Alternatively use go run . from backend with the generated settings loaded and POLL_FILE set to the absolute path of poll.json. Keep the original key and exact signed files across restarts. Changing the poll requires a new database. Startup checks the signature, database binding and recording integrity. Authentication and submission are allowed from opening inclusive until closing exclusive according to the server clock.

3. From frontend/web run npm ci then npm run dev -- --host 127.0.0.1. Open http://127.0.0.1:3000. The API defaults to http://127.0.0.1:8080. Legacy mock and endpoint settings are ignored. VITE_BROWSER_SIMULATION=true explicitly enables a development-only browser mock without durable records or voter uniqueness guarantees.

4. Choose a fictional profile, submit a ballot and verify its receipt. Retry with the same profile and confirm rejection. Restart and check the receipt again. GET /health/live checks the process. GET /health/ready checks database integrity. A closed poll can remain healthy for receipt lookup.

## Transport and operational limits

For mutual TLS pass a kiosk leaf certificate PEM path as the fourth generator argument after the closing time. Set KIOSK_CA_FILE, TLS_CERT_PATH and TLS_KEY_PATH on the server. The browser must trust a server certificate for 127.0.0.1 and hold the matching client certificate and key. Set VITE_DEMO_API_ORIGIN=https://127.0.0.1:8080 before starting Vite. The server requires TLS 1.3, a valid client chain and the exact signed leaf fingerprint in this mode. Without those settings the default is loopback HTTP. Do not expose the demo through a proxy.

The signature covers the window, kiosk ID, election label, synthetic choices and optional client pin. A local administrator controlling the environment can replace trust settings. The API validates ciphertext format only. It cannot check the encrypted selection. The audit trigger records a digest in the same transaction as each ballot. A database owner can subvert these controls. Keep an independently protected audit system and externally witnessed records as requirements for any future design.

The browser retries one ambiguous submission with the original request ID, credential and ciphertext. A changed ballot is rejected. Recovery requires the original valid credential and open poll. If both responses are lost, stop and reconcile using the ledger and recording audit. Never assume the ballot was absent.

## Verification

Use infra/database/check_recording.sql only in an empty disposable database after migrations. The script rolls fixture data back. The Linux recording workflow provisions PostgreSQL, runs that script and sets VOTING_DISPOSABLE_TEST_DSN for the concurrent Go test. This database test intentionally commits one synthetic recording. Run frontend tests with npm test -- --run tests/recording.test.ts.

## Required verification before any broader pilot

Run go test -race ./... on an approved runner, go vet ./..., npm run type-check and npm run build. Exercise simultaneous submissions against PostgreSQL, rollback after ledger insertion, loss of the commit response, mismatched keys, restore from backup, and receipt privacy. Require independent review of the eligibility and secrecy protocol, signed election configuration, verifiable tally and recount procedures, kiosk integrity, key custody, accessibility and incident response. Obtain authorization from the responsible election and security authorities before handling sensitive data.
