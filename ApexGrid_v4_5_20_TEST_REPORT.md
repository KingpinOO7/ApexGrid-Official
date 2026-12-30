# ApexGrid v4.5.20 — test report

Date: 18 Dec 2026

## Automated tests

Command: `npm test`

Result: **123 passed, 0 failed**.

The inventory ledger integration test additionally verifies:
- Exact Issue to Site retries return the original movement and do not decrement stock twice.
- A movement ID reused with a changed construction stage is rejected with HTTP 409.
- A movement ID reused with a changed floor is rejected with HTTP 409.
- Stage and floor values persist on the movement record.

## JavaScript syntax

Command: `find . -type f -name '*.js' -not -path './node_modules/*' -print0 | xargs -0 -n1 node --check`

Result: **75 files passed; 0 syntax errors**.

## Layout scope

No HTML/CSS, dashboard, navigation, layout or font files were modified in this increment. No visual changes are claimed and no screenshots are fabricated.

## Not verified

Real-browser and physical-device testing, Arabic/RTL rendering, A5 print preview, production security review and production-like backup/restore drill remain outstanding. No deployment, production migration or GitHub push was performed.
