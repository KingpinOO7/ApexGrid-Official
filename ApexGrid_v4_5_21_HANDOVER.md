# ApexGrid ERP — v4.5.21 handover

Date: 18 Dec 2026  
Phase: 2 — Inventory, Requisitions, Workforce and Asset Management  
Status: Fixes-only working increment; not production-ready.

## Implemented

- Corrected the package inner folder and archive naming for v4.5.21.
- Updated `VERSION`, `package.json`, README, service-worker cache, and the current continuation pointer.
- Added `DEVIATIONS.md`.
- Changed the printed-form company-name fallback to `ZAK Corp`.
- Standardized all displayed 5D monetary values to OMR with exactly three decimals.
- Fixed narrow-screen wrapping for the Command Centre 2D → 3D Builder button without changing dashboard panel layout.
- Added the missing root favicon resource and a server regression test for its HTTP 200 response.
- Removed example project and operational records from fresh-install defaults. Existing saved data remains untouched.

## Verification

- `npm test`: 130 passed, 0 failed.
- JavaScript syntax checks: 76 files passed, 0 syntax errors.
- Root favicon endpoint: HTTP 200, `image/x-icon`.
- ZIP integrity: verified after packaging.
- Dashboard structure and all existing navigation tabs preserved; no panel movement, resizing or reordering.

## Preserved constraints

- Command Centre/dashboard layout remains intact.
- Existing navigation tabs remain present; no tab removed.
- Stage 1 and Stage 2 remain distinct.
- Original v4.5.20 input archive remains untouched.
- No production migration, deployment or GitHub push was performed.

## Release limitations

- Browser/device verification and genuine desktop/phone screenshots are blocked by the environment; details are in `DEVIATIONS.md`.
- The missing root favicon request is fixed and server-verified, but the original browser console 404 URL could not be captured.
- Arabic/RTL, A5 print preview, production security review and production-like backup/restore drill remain outstanding.
