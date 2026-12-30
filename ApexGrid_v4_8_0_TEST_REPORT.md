# ApexGrid v4.8.0 — test report (26 Dec 2026)

## Automated (`npm test`)
165 tests, 0 failed. New: 4 chart-engine tests (all 24 types draw from data; empty data draws nothing; escaping; CSV) and 5 source checks for 4.8.0.
An older 4.5.22 test required the wrong money scale; it was corrected.

## JavaScript syntax
`node --check`: 89 files, 0 errors.

## Real browser (Chromium, software graphics)
- Command Centre at 1920x1080 rendered with KPI cards, menu, 3D, intelligence panel and Analytics tab.
- Tabs 2-14 captured at 4K and phone size in English and Arabic (marketing images, sample data).
- Command Centre images: see the images delivered with this release.

## NOT tested
Real phone or real GPU; Safari; Analytics studio controls, PNG/CSV export and drill-down by clicking; assistant confirmation flow in the browser; Field app offline; Arabic completeness.
