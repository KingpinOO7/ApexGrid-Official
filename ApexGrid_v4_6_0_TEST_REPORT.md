# ApexGrid v4.6.0 — test report

Date: 23 Dec 2026

## 1. Automated tests (`npm test`)
Result: **151 passed, 0 failed** at packaging time (138 before this release, plus 13 new).
- New: 9 Excel-reader tests (flat table, floor heading blocks, Arabic headers and digits, floor-by-work-item grid, materials in any column order, engineer visits plus project details, schedule, flat tracker, unknown sheet, rows without a floor).
- New: 4 zero-start tests (no building listed on a fresh install, first building takes b1, reset tool backs up and empties data and keeps sign-in, Excel upload hook present).
- Existing tests that assumed "Building 1" exists now create a first building first.
Kinds: logic tests, server/API tests on a temporary database, and source-text checks. Source-text checks only prove a line exists.

## 2. Real browser run (Chromium, desktop 1440x900)
- Fresh install: header "No building yet", Buildings tab has 0 rows. [Verified]
- Uploaded a 2-sheet Excel in a template the old parsers do not know (English wording, "Level 2" and "2nd floor" headings, status words "done" and "ongoing"): floors, tasks, client, location, materials were read; Command Centre showed 3 floors and 67% completion. [Verified]
- After upload and after a page reload the header shows the project name. [Verified]
- No 404 and no page error in the run. [Verified]
- A second, Arabic template was read in an earlier run (4 items, 3 floors). [Verified in that run; not repeated after the last edit]
- Screenshots: `evidence/4.6.0/`.

## 3. JavaScript syntax
`node --check`: 81 files, 0 errors.

## 4. NOT tested
- Real phone, real GPU, Safari.
- Phone layout of the new read-report window.
- Arabic on every tab (still only partly translated).
- Excel files you actually use. Only synthetic templates were tested. Please upload 3 to 5 real files.
- The reset tool on your real saved data (it was tested on a temporary database only).
- A5 print of every form; HTTPS, encryption; production backup/restore drill.
