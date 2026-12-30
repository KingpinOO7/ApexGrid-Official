## 4.11.0 — Excel import preview (29 Dec 2026)

- New: after you choose an Excel file, a window shows each sheet, what it was understood as, column matching for unknown layouts, repeated rows, and a warning that import replaces the current data. Nothing changes until Import.
- New file `public/js/import-preview.js`; changes in smart-excel.js; hooks in app-core.js and boot.js; styles in release-4-8-0.css.
- Limits: known templates have no column matching. A sheet with no readable header row cannot be matched by hand.

## 4.10.0 — Ten work statuses (29 Dec 2026)

- New: Data Sheet and Data Manager offer 10 statuses. Completed = 100%, Not Started and Cancelled = 0%, waiting or stopped statuses keep the percentage. Cancelled work is left out of floor averages.
- New file `public/js/work-status.js`; hooks in app-core.js, bim-ops.js, muscat-erp.js, data-manager.js, gsheet-import.js, smart-excel.js, boot.js.
- Still open: the Stages work-item averages and some charts count cancelled items as 0%.

## 4.9.0 — Safer saving, theme follows the phone (29 Dec 2026)

- Fix: after a change made on the server (stock issue, requisition or field approval), the next save merges both changes instead of failing. If both changed the same value, it still stops and keeps the server value.
- New: the theme button has a fourth mode, "Phone setting". Default stays Auto (Muscat day and night).
- New file `public/js/json-merge.js`; hooks in `storage.js`, `theme.js`, `index.html` (B 4.9.0). New tests in `tests/save-merge.test.js`.
- Browser and iPhone checks not yet run.

## 4.8.1 — Assistant readable in light mode (29 Dec 2026)

- Fix: in light mode the assistant's title and replies were dark text on a dark panel. Changed only `public/css/release-4-8-0.css`; one test added.

## 4.8.0 — Command Centre redesign, chart studio, GPU quality (26 Dec 2026)

- New: `public/js/chart-lib.js`, `public/js/cc-intel.js`, `public/js/bim3d-quality.js`, `public/css/release-4-8-0.css`, `tests/chart-lib.test.js`, `tests/release-480.test.js`, `IPHONE_3D_TEST.md`.
- Hooks in shared files (`B 4.8.0`): app-core.js (header title), cockpit.js (header subtitle, base height 790, baisa to OMR), apexgrid.js (confirm, smart answers), bim3d.js (quality and environment map), boot.js, index.html, sidebar-nav.js (group labels), sw.js.

## 4.7.0 — Left-side tab controls, bottom-right assistant, 3D realism (23 Dec 2026)

- New: `public/css/release-4-7-0.css`, `public/js/sidebar-nav.js`, `public/js/bim3d-realism.js`, `tests/release-470.test.js`.
- Hooks in shared files (marked `B 4.7.0`): `public/index.html` (1 stylesheet link), `public/js/boot.js` (2 script lines), `public/js/bim3d.js` (1 line after `buildLevels`), `public/js/bim3d-env.js` (1 call in `facadeMat`, darker roof colour), `public/sw.js` (cache name).
- Real-browser measures (1440x900): rail x 8-56, assistant button bottom-right with 16px margin, dashboard height 900 = window height (no scroll), all 14 tabs open, tab click closes the menu, Arabic puts the rail on the right.

## 4.7.0 — Left-side tab controls, bottom-right assistant, more realistic 3D (23 Dec 2026)

- New: `public/css/release-4-7-0.css`, `public/js/sidebar-nav.js`, `public/js/bim3d-realism.js`, `tests/release-470.test.js`.
- Hooks in shared files (marked `B 4.7.0`): `public/index.html` (1 stylesheet link), `public/js/boot.js` (2 script lines), `public/js/bim3d.js` (1 line after `levelRecords`), `public/js/bim3d-env.js` (neighbour material + cooler roofs), `public/sw.js` (cache name).
- The old right-side rail rules were not deleted; the new stylesheet overrides them above 760px.

## 4.6.0 — Zero start and a smarter Excel reader (23 Dec 2026)

- New: `public/js/smart-excel.js`, `tests/smart-excel.test.js`, `tests/release-460.test.js`, `tools/reset-data.js`, `reset-data.bat`, `reset-data.sh`.
- Hooks in shared files (marked `B 4.6.0`): `team.js` (placeholder first building, first building reuses b1 without overwriting records, `stored()` strips the flag), `public/js/team.js` (header label), `public/js/app-core.js` (3 lines in `handleWorkbookUpload`), `public/js/boot.js` (script list), `public/index.html` (tooltip on the Excel button), `public/sw.js` (cache name).
- Existing tests that assumed Building 1 exists now create "Main Tower" first (it takes id b1).
- The uploaded `ApexGrid_v1_4_1.zip` is a different code base (own server, SQL.js, Capacitor shells, sample data on first run). It was NOT used: the highest-version rule keeps this 4.x line.

## 4.5.22 — Fixes found in a real browser run (19 Dec 2026)

- Ran the app in Chromium (desktop 1440x900 and phone 390x844), all 14 tabs, assistant and Arabic switch. Screenshots in `evidence/4.5.22/`.
- Files changed: `public/js/muscat-erp.js` (seedDefaultLedger returns early), `team.js` (TAB_KEYS +workforce +assets), `public/js/cockpit.js` (3-decimal OMR), `public/js/bim3d.js` (zero BOQ without floors), `public/js/storage.js` (no GET for missing keys; 401 reload), `public/js/workforce-assets.js` (401 reload), `public/js/team.js` (banner filter), `public/index.html` (3 class hooks + 1 stylesheet link), new `public/css/release-4-5-22.css`, new `tests/release-4522.test.js`.
- Hooks in shared files (all marked `// B 4.5.22`): muscat-erp.js 1 line, team.js 2 lines (client banner, server tabs), storage.js 3 lines, bim3d.js 1 line, cockpit.js 1 line, index.html 4 attributes/links.

## 4.5.20 — Stock issue retry regression coverage (18 Dec 2026)

- Extended the inventory ledger integration test to retry an exact Issue to Site transaction and verify stock remains unchanged on retry.
- Verified reusing the same movement ID with a different stage or floor returns HTTP 409.
- Verified persisted issue movements retain their construction stage and floor.
- Corrected package version and release pointers to 4.5.20.

## 4.5.18 — Workforce / asset event retry integrity (18 Dec 2026)

- Audited the workforce and asset activity endpoint and found that an existing idempotency key was previously treated as a duplicate even when the retried payload had a different amount or activity details. That could conceal a changed payroll or rental-payment submission.
- Server now requires a client event ID for every workforce/asset event. It calculates and stores a SHA-256 fingerprint of the event's meaningful fields. Exact retries return the original saved event; a reused ID with changed content is rejected with HTTP 409. Legacy events without a stored fingerprint are compared using their persisted event fields.
- Updated the event form to retain its idempotency key for safe retries and clear a stale key after a changed-payload conflict. Added tests proving a changed payroll amount and changed rental payment amount cannot be posted under an existing event ID, exact retries do not duplicate, and missing IDs are rejected.
- Full automated suite: **123 passed, 0 failed**. JavaScript syntax checks: **75 passed**.
- No layout, navigation or dashboard changes. No production migration, deployment or GitHub push.

## 4.5.17 — Stock ledger, requisition receiving and building-scoped workforce/assets (18 Dec 2026)

- Implemented `/api/inventory/move` for server-confirmed stock receipts and issues. Apexgrid assistant Receive/Issue commands use the same server API and retry-safe movement IDs that survive page reloads through a pending-movement session record. Movement IDs make retries idempotent; the server enforces active building access, positive quantities, matching stock item/unit, available quantity and no negative stock.
- Added receipt-to-requisition linkage for both office and Field requests. Only approved request lines can be received; partial receipt quantities and balances are updated in the building's project materials, while stock-on-hand changes only on physical receipt/issue.
- Added recovery for partial multi-key writes: a retry with the same movement ID completes the project-material update without posting stock twice.
- Protected requisition-generated material rows from manual edits/deletion through the project state API. The Data Sheet and Data Manager lock server-managed quantities/status and request identity while retaining supplier, expected date and remarks editing.
- Reworked BOQ Live Stock matching to one explicit BOQ category per stock item, including an explicit Not linked option and most-specific legacy inference. Added a legacy snapshot-to-movement reconciliation so opening stock and movement totals agree without duplicate reconciliation on reload.
- Added building/project selectors to Workforce Management and Tools, Machinery & Vehicles. Server-side access filtering and write checks prevent cross-building access; non-admins must assign records to an active building.
- Added rental payment event tracking and paid totals, stronger rental date/rate/period validation, and idempotent workforce/asset event keys for payroll and rental payments.
- Hardened approver reassignment and active-user checks for office and Field requests.
- Automated verification: `npm test` — 123 passed, 0 failed; 75 JavaScript files pass `node --check`. Browser automation attempted with the available Playwright JS runtime but blocked by Chromium `ERR_BLOCKED_BY_ADMINISTRATOR` at localhost. No screenshots or device testing claimed.
- Source comparison against the attached v4.5.16 baseline: `public/index.html` differs only by the two approved Building/Project selectors. Dashboard markup remains identical; 14 tabs remain.
- Working copy only. No production data migration, deployment, or GitHub push.


## 4.5.15 (18 Dec 2026) — Phase 2 continuation

- `public/js/bim-ops.js` now reads actual receipt, issue and on-hand values from `InventoryPro`; the old BOQ receipt override no longer controls the displayed stock balance. The BOQ summary is a projection over the canonical register. Unit conversions are explicit; unmatched or incompatible units are not aggregated.
- `InventoryPro` product archive is soft-delete; history remains and product codes are not recycled. Receive/Issue movement types are validated.
- Added `/api/material-requisitions` GET/POST/PATCH. Office multi-line requests persist in a separate building-scoped requisition ledger; each line is validated; status is Pending/Approved/Rejected; only the global Owner/Admin can decide. Approval does not receive stock.
- Approved Field material requests are mirrored into the same building-scoped requisition ledger, and retain their stage. Office approvals project each material line into the matching building/stage/floor project material records; request IDs make retries idempotent. The Field material picker now exposes both Stage 1 and Stage 2 floors; server validation matches both stage and floor, preventing the first matching floor from silently forcing Stage 1.
- The Office requisition UI submits the existing multi-item editable form, preserves A5 print preview, displays request decisions, and refreshes on visibility return / every 30 seconds.
- Workforce UI now records date-wise attendance for employees/contractors/daily workers, payroll/payment entries, and recent event history. Payment summary shows paid amounts and known balances.
- Asset UI now records maintenance, repair, fuel, usage, transfer, issue and return events; supports up to eight photos, supplier contact, rental deposit, construction stage and next-service dates. Service due dates are flagged in the register.
- Added `ErpStore.refresh(key)` and refresh-on-focus/visibility / 30-second refresh for stock; workforce/asset and requisition lists also refresh.
- Server validation added for workforce financial fields, asset dates/deposits/photos, requisition stage/floor/items and building scope.
- Automated suite: `npm test` **119 passed, 0 failed**. Backup/restore integration tests confirm multi-photo asset arrays, asset history/status and approved requisition decisions survive a server backup/restore cycle.
- Browser verification remains blocked. `playwright` is not installed for Node tests; the available system Chromium returned `ERR_BLOCKED_BY_ADMINISTRATOR` for both localhost and file navigation through Python Playwright. No genuine screenshots/device tests are claimed.
- Original source archive remains untouched. Dashboard section comparison against a fresh baseline extraction is byte-for-byte identical; all 12 original navigation tabs remain, with the 2 approved tabs added (14 total). No production migration, deployment or GitHub push.

## 4.5.14 (18 Dec 2026)
- Main server now dispatches authenticated Field routes; office ERP displays a Field material-request inbox; Owner-only material decisions are exposed per request.
- Existing requisition form supports multiple editable material lines and fills the A5 template's item table. Stock item names are available as suggestions.
- `npm test`: 113/113 pass. Browser tests blocked by missing Playwright; no screenshots/device tests claimed.
- Still open: authoritative inventory reconciliation, persisted office requisition workflow, workforce/asset event UI, browser/device and backup/restore verification.

## 18 Dec 2026 — additional Phase 2 corrections

- Material requisitions submitted through Field now require Owner/Admin approval; existing authorized supervisor approval for progress updates is unchanged. Added an integration test proving Site Engineer cannot approve material while Owner can.
- Field My Tasks now refreshes when the page regains focus, when visibility returns, and every 30 seconds while online; overlapping refresh requests are prevented.
- Workforce/assets register key is shared across buildings for eligible non-Foreman users; existing Viewer write restrictions remain enforced.
- Expanded record editing while preserving immutable code and classification; rental return and maintenance status choices are available.
- Added test coverage for uploaded image data and rental-field validation.

## 18 Dec 2026 — Owner-approved Workforce and Assets increment (working copy)

- Recovered the original v4.5.13 ZIP and verified SHA-256 against the prior baseline; edits remain in a separate extracted copy.
- Added Workforce Management and Tools, Machinery & Vehicles tabs; retained all 12 original tabs (14 total).
- Added worker classifications (company salary employee, contractor/subcontractor, daily-wage worker), wage/day and contract value fields, photo upload, project/stage and generated record codes.
- Added owned/rented asset registration for tools, machinery and vehicles, rental supplier/period/rate/return data, photos, location/custodian and asset statuses.
- Added server-side permanent code allocation with six-character codes and retained inactive records. Added integration tests for parallel allocation and non-reuse.
- `npm test`: 113/113 pass. JS syntax checks pass.
- Confirmed Command Centre section, core dashboard JS, 3D viewport JS and dashboard/font CSS are unchanged; original tabs preserved.
- Browser test remains blocked by missing Playwright; install attempt timed out. No before/after screenshots captured yet. Do not claim visual browser verification.
- Phase 2 is not complete. Date-wise attendance/payroll, deeper contractor payment tracking, asset maintenance/usage history, browser evidence and earlier inventory/requisition integration remain open.

## 4.5.9 (16 Dec 2026)
- Storage moved to SQLite (data/apexgrid.db), needs Node 22.13+ (older Node keeps JSON files). Old files are moved once to data/json-before-database. Last 20 versions of each record kept.
- Not encrypted. No two-step login yet. Users and activity log are still files.
- npm test 109/109. tests/forgot-password.test.js (not in npm test) fails on create user, as it did on 4.5.7.
- Not tested: migration of a real office data folder, or on Windows.

## 4.5.8 (16 Dec 2026)
- Field screen (/field.html): progress, material request, problem report; photo, voice file, English/Arabic, offline queue while the page is open.
- New role Foreman: no dashboard data, cannot write. Owner, Site Engineer, QA/QC approve. Nothing changes before approval.
- Approved progress updates the floor work (not flat-level). Approved material goes to materials as Pending.
- Not built: My tasks on the Field screen. Not tested: real phone, real offline drop, LAN photo/voice.
- npm test 108/108.

## 4.5.7 (16 Dec 2026)
- Forms: ZAK Corp name, logo and dummy address removed. Header shows the company saved under Setup, else ApexGrid. Checked on payment voucher.
- Tick-box drop-downs on Users now float.
- Not changed: login page ZAK Corp text, 3D, field screen (suggestion only).

## 4.5.6 (16 Dec 2026)
- New font ApexGrid New (from Bitter, SIL OFL, 1% slant) in the app and the 3 forms.
- Day theme off-white and gold, Night black and gold, one text colour, raised lit panels.
- 3D building NOT changed. Drop-downs NOT changed or tested open. Arabic font look not checked. Forms not print-tested.
- npm test 107/107. Screenshots: day, night, phone, requisition. No video clips.

# WORKLOG - ApexGrid v4.5.2 (work in progress)
Account B. Date: 13 Dec 2026. Base: ApexGrid_v4_5_2_WIP_continue.zip.

## Done in this session
- [x] public/js/apexgrid.js: full Apexgrid voice + chat assistant (was an empty stub). English + Arabic parser, number words, Arabic digits. Commands: set floor progress (GF, F1-F7, PH, stage 1/2), floor status, budget audit (OMR 3 decimals), stock / low stock, order material (pre-fills the requisition form), 3D view (Complete, Blueprint, Hologram, Live Progress), camera (iso, front, top), orbit, open tab, language switch, help. Mic uses Web Speech API (en-US / ar-OM toggle), text fallback, optional spoken replies. Uses the same edit right as the Data Sheet.
- [x] public/forms/material-requisition.html and payment-voucher.html: company name changed to ZAK Corp (page title and logo). New ZAK Corp logo drawn (gold skyline + text) and used for the header logo and the watermark. Same layout. C.R. No., P.O. Box, postal code, phone and fax are now dummy numbers (English and Arabic side). No real address or C.R. number is left.
- [x] tests/apexgrid.test.js (31 parser tests, all pass) added to npm test.
- [x] tests/apexgrid-check.js (browser test, needs playwright).

- [x] 13 Dec (later): ORIGINAL ZAK Corp logo (from ZAK_Corp_ApexGrid_Presentation_Video.pptx, image1) now on both forms (header, plus faint watermark made from it). Old old company logo files deleted from public/assets.
- [x] ApexGrid own logo (twin towers, IMG_6580.jpeg) on the sign-in screen; ApexGrid icon (rounded gold-frame icon) as header brand mark, browser favicon and apple-touch icon. New files: public/assets/apexgrid-logo.jpg, apexgrid-icon.png, apexgrid-icon-192/64/32.png, zak-corp-logo.jpg, zak-corp-watermark.png. Edited: public/index.html (favicon links, brand mark), public/js/auth.js (login logo; brand text now "ZAK Corp · ApexGrid"), public/css/enterprise.css (.lg-logo).
- Note: the ZAK logo has a dark background, so it shows as a dark square on the white forms. A transparent version needs the original artwork file.

## Test results (honest)
- npm test: 70 of 70 passed (includes 31 assistant parser tests). Form header checked by screenshot (material requisition).
- Not screenshot-checked: invoice form header, sign-in screen, header brand mark.
- Browser test (headless, software 3D): PASSED fab, panel, mic button, help, set floor 3 to 60% (ERP data really 60), Arabic set floor 2 to 40%, floor status, budget (EN and AR), stock (EN and AR), low stock, order cement pre-fills requisition, 4 view modes.
- NOT confirmed: camera top, open tab, unknown text, mic click, console errors check (run timed out in slow software 3D). Rerun: node tests/apexgrid-check.js
- NOT tested: real microphone and speech (needs Chrome/Edge on a real PC), real GPU 3D, full npm test and layout-check after this change, forms printed on paper.

## Not changed (owner rules)
Layout and DOM ids, Arabic/RTL, OMR 3 decimals, prayer times, 3D controls, top-centre 3D panel, no scrolling on desktop dashboard.

## Left as is, please confirm
- "Al Humriyyah Development" (project name on sign-in, letterhead, app-core.js defaults) is a project name, not the company, so it was NOT renamed. Say if it must also become ZAK Corp.
- "Muscat Construction ERP" product name and README/package text unchanged.

## Added after the first hand-over (still 13 Dec)
- [x] public/js/bim-builder.js written (was a stub); tests/bim-builder.test.js (4 pass, IoU 1.0 on a clean synthetic plan only).
- [x] theme.js default is now Auto. Version raised to 4.5.3 (4.5.2 had already been sent).
- [~] Stopped on owner's "limit". See ERP_CONTINUE_HERE.md for the pending list.

## 14 Dec 2026 (v4.5.4)
- [x] Forms (3), fonts bundled, Accounts Suite, Stock Items Register, assistant upgrade, login redesign + forgot password, reset tool, assistant panel look.
- Tests: 68 new unit tests pass (assistant 53+, builder 4, accounts 7, inventory 4). Desktop UI tour passed all checks (login, right-side panel, forgot password, accounts, inventory, Admin banner, assistant chat/commands, no console errors). Phone tour: login, forgot password, wrong password, Users banner passed; the run was stopped before the rest finished. The phone inventory check failed only because the desktop run had already added the same items.
- Not run: tests/layout-check.js and other browser tests after the font change.

## 16 Dec 2026 (v4.5.5)
- [x] Login rebuilt like the owner's picture (picture used as background after removing its baked-in text).
- [x] PWA (installable app): manifest, sw.js, pwa.js, offline.html, icons.
- Tests: assistant unit tests 53 pass. UI tour 25 passed, 4 failed. The 4 failures are test problems, not app bugs: the phone run used an older check text for the About heading, two checks expected an empty stock list but the desktop run had already added the same items, and one assistant add-item reply said "already exists" for the same reason. Desktop: every check passed (login, right-side panel, forgot password, accounts, inventory, Admin banner, assistant, manifest valid, service worker active, app opens offline, no console errors).
- Not tested: a real install on a phone (needs https), real microphone, tests/layout-check.js (timed out before; cause not found), printing forms on paper.
- Install needs https: on plain http://192.168.x.x Chrome will not offer Install. Use https (a domain, a tunnel such as Cloudflare Tunnel, or Tailscale).

## 4.5.10 (17 Dec 2026)
- Fixed tests/forgot-password.test.js: it used a role that does not exist ('Engineer'). Now 'Site Engineer'. It closes the server on failure, and is part of npm test.
- npm test 110/110. No app screen or feature changed, so no new screenshots.

## 4.5.11 (17 Dec 2026)
- Two-step sign-in (authenticator app), optional per user. Turn on: account menu > Two-step sign-in. Lost phone: Admin sets a new password, or tools/reset-password.js. Files: twostep.js, public/security.html, public/js/security.js.
- npm test 112/112. Screenshots of code field and setup, desktop and phone. No clips. Not tested: a real authenticator app, account-menu link click.
- Security still open: database, users.json and backups are not encrypted; no https.
- Next: https and disk encryption, My tasks, drop-downs, Arabic text, layout-check, 3D building.

## 4.5.12 (17 Dec 2026)
- Field screen: My tasks (Start / Done), English and Arabic. File: public/js/field-tasks.js. Needs a connection (no offline queue).
- npm test 112/112. Browser check: Start then Done worked, no page errors. Screenshots phone, desktop, Arabic. No clips. Not tested on a real phone.
- Next: drop-downs check, Arabic text for new screens, tests/layout-check.js, https and disk encryption, 3D building.

## 4.5.13 (17 Dec 2026)
- Removed the floating Field button from the main dashboard (public/js/auth.js). Field screen stays at /field.html; Foreman still goes there automatically.
- npm test run after the change. No new screenshot.

## 18 Dec 2026 — workforce event ledger API (working copy)

- Added `POST /api/workforce-assets/event` for server-validated, append-only workforce and asset events.
- Daily attendance records support present / half-day / absent / leave, reject impossible dates and duplicate worker/date entries, and calculate daily-wage payable values from the recorded rate.
- Existing manually recorded days worked are preserved as `attendanceOpeningDays`; date-wise attendance adds to that opening balance instead of erasing historical totals.
- Contractor/subcontractor and daily-wage payment events record amount, date, reference and covered period.
- Asset history events support maintenance, repair, fuel, usage, transfer, issue and return, including costs, operating hours, fuel litres, location and custodian details.
- Event creation uses the existing register write permission, appends a unique server-generated event ID, persists in the shared register and is included in normal backups.
- Added integration tests for half-day payable calculation, duplicate attendance rejection, invalid status/date rejection, contractor payment recording, fuel log recording and invalid asset action rejection.
- `npm test`: 113 passed, 0 failed. `node --check server.js` and `node --check tests/workforce-assets.test.js`: PASS.
- This is a backend/API increment only. No attendance/payment/history UI was added because the exact visual reference for those additional controls has not yet been approved. Browser suite still blocked by missing Playwright.

## 4.5.16 — Request-specific material approval assignment (18 Dec 2026)
- User clarified: only Owner/Admin and the exact user assigned by Owner/Admin may accept or reject a request.
- Implemented server-side approver assignment for office material requisitions (`PATCH /api/material-requisitions`, `action: assign`) and Field material requests (`POST /api/field/assign`).
- Assignment requires global Owner/Admin authority, an active user, and access to the request's building. Only pending requests may be assigned.
- Decision endpoints now authorize global Owner/Admin or the exact `approverId` saved on that request. Other users cannot decide it. Field assigned users can approve material requests irrespective of their general progress-supervisor role; progress approval remains unchanged.
- Office and Field inboxes expose assignment controls to Owner/Admin and decision controls only to the authorized user. The Field request list is filtered so unrelated users do not see another user's assigned material request.
- Approver ID/name, assignment actor/time and decision actor ID are persisted with request records; Field approvals mirror the approver/decision metadata into the central requisition ledger.
- Validation: `npm test` — 119 passed, 0 failed. Focused office/Field approval tests passed. Browser/device testing remains outstanding.


## 18 Dec 2026 — v4.5.19 stock movement retry integrity

- Reviewed the stock movement API and found that an existing movement ID was checked against item/type/quantity/request reference, but a retry with a changed note (or changed stage/floor metadata) could still be accepted as an exact duplicate.
- Updated duplicate validation to include the sanitized transaction note, building, stage and floor as well as item/type/quantity/request reference.
- Added regression coverage proving a changed delivery note with the same movement ID returns HTTP 409.
- Full `npm test`: 123 passed, 0 failed. JavaScript syntax validation: 75 files passed.
- No UI files were changed; dashboard and navigation remain untouched. Browser/device verification remains an external release gate.

## 18 Dec 2026 — v4.5.21 fixes-only increment

- Used the uploaded v4.5.20 package as the shared source baseline; corrected the previous inner directory name and packaged the completed increment as `ApexGrid_v4_5_21`.
- Updated current version metadata, README, service-worker cache version and continuation pointers.
- Changed printed-form company fallback to ZAK Corp; all 5D displayed currency values now use three decimal OMR formatting.
- Added phone-width wrapping to the 2D → 3D Builder action without changing the Command Centre layout.
- Added `public/favicon.ico`; added an automated HTTP 200 regression test for the root favicon route.
- Removed sample project details, progress, milestones, materials, engineer visits, budget, site staff, sign-offs, compliance and requisition examples from fresh-install defaults. Existing saved data is untouched.
- `npm test`: 130 passed, 0 failed. JavaScript syntax checks: 76 files passed.
- Browser/device screenshots and live console capture remain blocked by the organization policy on local URLs and file URLs; documented in `DEVIATIONS.md`. No screenshots fabricated.
- No GitHub push, deployment or production migration.
