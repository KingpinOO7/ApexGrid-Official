# ApexGrid v4.5.21 — test report

Date: 18 Dec 2026

## Automated tests

Command: `npm test`

Result: **130 passed, 0 failed**.

New release regression coverage verifies:
- Fresh-install project records start empty and contain no seeded construction progress or sample records.
- Printed-form company fallback is `ZAK Corp`.
- 5D currency output uses exactly three decimal places.
- The phone CSS permits the 2D → 3D Builder button to wrap rather than remain clipped by a no-wrap rule.
- Root favicon exists and the running server returns HTTP 200 with `image/x-icon`.
- Fresh-install budget, floor data, workforce, sign-offs and compliance examples are not preloaded.

## JavaScript syntax

Command: `find . -type f -name '*.js' -not -path './node_modules/*' -print0 | xargs -0 -n1 node --check`

Result: **76 files passed; 0 syntax errors**.

## Scope and preservation

- No dashboard panels were moved, resized or reordered.
- All existing navigation tabs remain present.
- Stage 1 and Stage 2 remain separate.
- Existing saved project data is not cleared; only fresh-install defaults were changed.

## Not verified

- Browser automation and screenshots: Chromium navigation to both local server and local file URLs was blocked by the environment's organization policy; Playwright was unavailable.
- Live browser console 404 attribution, phone rendering, Arabic/RTL, A5 print preview, production security review and production-like backup/restore drill remain outstanding.
- No deployment, production migration or GitHub push was performed.

See `DEVIATIONS.md` for the full limitations and the favicon 404 investigation note.
