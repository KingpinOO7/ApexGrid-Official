# ApexGrid v4.5.18 — Phase 2 working test report

Date: 18 Dec 2026  
Baseline: user-provided v4.5.16 archive, via v4.5.17 working increment  
Status: Phase 2 working increment; not production-ready.

## Implementation change

Workforce and asset event writes now require a client idempotency key. The server stores a SHA-256 fingerprint of the event's meaningful fields. An exact retry returns the original event and does not append another record. Reusing the same key with changed content (including payroll or rental payment amount) is rejected with HTTP 409. Older saved events without fingerprints are checked against their persisted fields.

## Automated verification

- `npm test`: **123 passed, 0 failed**.
- Added regression assertions for missing event IDs, exact retry behavior, changed payroll amount, changed rental-payment amount, and protection against duplicate financial entries.
- `node --check`: all JavaScript files passed (count recorded in final verification below).

## Scope and preservation

- No Command Centre/dashboard, layout, navigation or font changes in this increment.
- Original v4.5.13 and v4.5.16 source archives remain untouched.
- No production data migration, deployment or GitHub push.

## Release limitations

The Node browser suite cannot start because the `playwright` package is not installed. A Python Playwright run using `/usr/bin/chromium` was attempted, but Chromium rejected localhost navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`. No UI screenshots or physical-device pass are claimed. Production security review, representative backup/restore drill and production data migration review remain required before deployment.
