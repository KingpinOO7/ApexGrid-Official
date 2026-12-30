# ApexGrid v4.5.19 — test report

Date: 18 Dec 2026  
Scope: Phase 2 stock movement retry integrity  

## Regression addressed

A stock movement retry previously compared its idempotency key against the product, movement type, quantity and requisition reference, but did not compare all transaction metadata. A caller could reuse the same movement ID with a changed delivery/site note and have the altered request treated as an exact duplicate.

The server now validates the sanitized note, building, stage and floor too. Changed transaction content returns HTTP 409. Exact retries remain idempotent.

## Automated tests

- `npm test`: **123 passed, 0 failed**.
- New assertion: changed delivery note with an existing movement ID returns HTTP 409.
- JavaScript syntax checks: **75 passed, 0 failed**.
- ZIP integrity test: passed.

## Scope and limitations

- No UI/layout/dashboard/navigation changes.
- Browser and physical-device checks were not performed; no screenshots are claimed.
- No production migration, deployment or GitHub push.
- Not production-ready.
