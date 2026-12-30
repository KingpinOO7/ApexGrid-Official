# ApexGrid ERP — v4.5.20 handover

Date: 18 Dec 2026  
Phase: 2 — Inventory, Requisitions, Workforce and Asset Management  
Status: Working increment; not production-ready.

## Implemented in this increment

- Extended inventory ledger integration coverage for exact Issue to Site retries. An exact retry returns the original movement and does not reduce stock a second time.
- Added regression assertions that reusing an Issue to Site movement ID with a different construction stage or floor is rejected with HTTP 409.
- Asserted that construction stage and floor are persisted on site-issue ledger entries.
- Aligned package metadata, README title, VERSION file and continue-here pointer with v4.5.20.

## Verification

- `npm test`: 123 passed, 0 failed.
- JavaScript syntax checks: 75 files passed.
- ZIP integrity: verified after packaging.
- No HTML/CSS, dashboard, navigation, layout or font files changed in this increment.

## Preserved constraints

- Command Centre/dashboard layout remains untouched.
- All 14 documented navigation tabs remain preserved.
- Stage 1 and Stage 2 remain distinct.
- Original archives remain untouched.
- No production data migration, deployment or GitHub push was performed.

## Release limitations

- Browser/device verification and genuine screenshots remain outstanding; this environment does not have the required browser automation dependency available.
- Arabic/RTL and A5 print-preview validation remain unverified.
- Production security review and representative backup/restore drill remain required before deployment.
