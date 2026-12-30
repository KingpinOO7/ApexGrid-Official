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

- Command Centre: 6 KPI cards, intelligence panel (Alerts, Milestones, Field, Ongoing), grouped left menu, header shows "ApexGrid" only.
- Analytics tab with 24 chart types, data and floor filters, date range, drill-down to a floor, PNG and CSV export.
- Assistant: answers from saved records (summary, alerts, workforce, milestones, approvals); asks before changing floor progress; voice buttons hidden.
- 3D: quality tiers (high, medium, low), environment map reflections, shadows on real GPUs, automatic step down, `?quality=` and `?pr=` switches.
- Fix (phones): unstyled Menu and Sign out buttons in the tab row (since 4.7.0) are hidden; wide tables scroll sideways.
- Fix: the Floor-wise voucher note showed OMR 1,000 times too large in 4.5.22 to 4.7.0.
- Not done: Field app offline testing, concept screens for other tabs, OS-based theme detection, external AI service.

---
## 4.7.0 — Left-side tab controls, bottom-right assistant, 3D realism (23 Dec 2026)

- **Tab controls on the left.** The 14 tabs sit in an icon rail on the left (Arabic mirrors it to the right). A Menu button expands it to icons plus names, drawn over the page so the Command Centre layout does not move. A Sign out button sits at the bottom. On phones (760px and narrower) the top row stays.
- **Assistant** is in the far bottom-right corner on every screen size; its panel opens above it.
- **3D realism.** The project building now has plaster texture, floor-edge bands, window frames with a cross bar, stone sills and lintels, balconies with glass rails on typical floors, reflective glass, and a dark site pad with a gold outline. Neighbouring buildings are cool grey with softer window glow, so the project building is clearly the subject.
- Limits: tested with software graphics only (no shadows or reflections shown). Balconies could not be confirmed in the screenshots. Not tested on a real phone GPU.

---
## 4.7.0 — Left-side tab controls, bottom-right assistant, more realistic 3D (23 Dec 2026)

- **Tab controls on the left.** The 14 tabs moved from the right edge to a left icon rail (Arabic mirrors it to the right). A Menu button expands the rail to icons plus names, drawn over the page, so the Command Centre layout does not shift. Choosing a tab, pressing Esc or tapping outside closes it. A Sign out button sits at the bottom. Phones (760px and narrower) keep the top row.
- **Assistant** is now in the far bottom-right corner, with its panel opening above it.
- **3D: project building vs neighbours.** The project building now has plaster texture, slab-edge fascia bands, window frames with a cross-bar, stone sills and lintels, balconies with glass rails on typical floors, reflective glass, and a dark site pad with a gold outline. The neighbouring buildings are cool grey with softer window glow, so the project is clearly the subject.
- Honest limit: this is better detail, not photo realism. Shadows and reflections could not be checked here (the test browser has no graphics card).
- Tests: 4 new (layout rules, assistant position, nav buttons and boot order, 3D module safety).

---
## 4.6.0 — Zero start and a smarter Excel reader (23 Dec 2026)

- **No building on a fresh install.** The building list is empty. The header shows "No building yet". The first building you add, or the first project name, floors or Excel data you load, becomes the first building. Existing buildings are not changed.
- **Excel reader that works from content.** New file `public/js/smart-excel.js`. When a sheet does not match a known template, the ERP now reads every cell: it finds the header row, guesses each column (English and Arabic), reads floor headings, work items, status and percent, materials, engineer visits, schedules, project details and floor-by-work-item grids, and fills the Data Sheet and the dashboard. Known templates still use the old readers.
- **Read report.** After every upload a window shows each sheet, what it was understood as, how sure the reader is, rows and cells read, items used, and the words it could not match.
- **Reset tool.** `reset-data.bat` / `reset-data.sh` / `node tools/reset-data.js --yes` empties all project data after saving a backup copy. Sign-in accounts and the company name stay (add `--all` to clear the company too).
- Tests: 9 Excel-template tests, 4 zero-start and reset tests.
- Limits: "any template" cannot be promised. Unknown layouts are shown in the report and kept as raw data. Not tested on a real phone.

---
## 4.5.22 — Fixes found in a real browser run (19 Dec 2026)

- Fresh install no longer creates 3 sample payment vouchers (Accounts showed Total Spent 314,000.000 and the assistant repeated it). Existing saved vouchers are not deleted.
- Users: the Workforce and Tools/Machinery (Assets) tabs were offered in "Tabs this person can open" but the server refused them ("Unknown tab in the list"). Fixed; a test now checks every navigation tab is accepted.
- A building with no floor records now shows a 0.000 3D BOQ budget (it used the 9-level reference model).
- The Floor-wise voucher note shows OMR with 3 decimals instead of "314k".
- No more console 404 on first load for registers that do not exist yet (for example `erp_inventory_pro`).
- If the sign-in session ends (server restart or 12 hours), the app returns to the sign-in screen instead of "Could not load workforce and asset registers (401)".
- "Updated by another user - Reload" no longer fires for task, requisition and workforce registers that reload themselves.
- Material Requisition: the duplicate text summary (project header, Target Level line, signature row) is hidden. The A5 sheet is the only preview. Element ids are kept.
- Aligned version labels; added WORKLOG entry; test count corrected in ERP_CONTINUE_HERE.md.
- Still open: Arabic covers only part of the screens; a server-side rewrite of the main project state can still make the next save fail (409); Tally-level accounting scope not started. See ERP_CONTINUE_HERE.md.

---
## 4.5.21 — Fixes-only package and fresh-install cleanup (18 Dec 2026)

- Corrected the package's inner folder and archive name to `ApexGrid_v4_5_21`; aligned version metadata, README, service-worker cache and continuation pointer.
- Added `DEVIATIONS.md` and v4.5.21 handover/test reports.
- Printed company forms now fall back to `ZAK Corp` rather than `ApexGrid` when no company name has been configured.
- 5D cost panel currency values now display OMR to three decimal places.
- The Command Centre 2D → 3D Builder button now wraps at phone widths to avoid text clipping; dashboard panels were not moved, resized or reordered.
- Added a root `favicon.ico` and a server regression test confirming the endpoint returns HTTP 200.
- Removed sample project/progress/material/engineer-visit/budget/workforce/sign-off/compliance/requisition data from fresh-install defaults. Existing saved data is preserved.
- Validation: `npm test` **130 passed, 0 failed**; all 76 JavaScript files pass `node --check`.
- Browser screenshots and live console verification remain blocked by the environment; see `DEVIATIONS.md`. This remains a working increment, not production-ready.

## 4.5.20 — Stock issue retry and stage/floor integrity (18 Dec 2026)

- Added regression coverage for exact Issue to Site retries: the original movement is returned and stock is not reduced twice.
- Added regression coverage proving a movement ID cannot be reused for a different construction stage or floor.
- Recorded stage and floor on site-issue movements and asserted the persisted ledger values.
- Aligned package metadata, README title and continue-here pointer with v4.5.20.
- Validation: automated test suite and JavaScript syntax checks recorded in the v4.5.20 test report.
- No dashboard, navigation, UI layout or font changes. Phase 2 working increment; not production-ready.

## 4.5.19 — Stock movement retry integrity (18 Dec 2026)

- Hardened stock movement idempotency: a movement ID now represents the full transaction meaning, including item, movement type, quantity, requisition reference, building, delivery/site note, stage and floor.
- Exact retries remain safe and do not post stock twice. Reusing a movement ID after changing the delivery/site note or any other tracked transaction field is rejected with HTTP 409 rather than being silently accepted as a duplicate.
- Added a regression test for changed-note retries.
- Validation: `npm test` **123 passed, 0 failed**; JavaScript syntax validation is recorded in the v4.5.19 test report.
- No UI, dashboard, navigation, layout or font changes. Phase 2 working increment; not production-ready.

## 4.5.18 — Workforce and asset event retry integrity (18 Dec 2026)

- Hardened workforce and asset event writes with mandatory idempotency keys. The UI already creates a stable key per submission and retains it after failed requests; the server now rejects event submissions that omit the key.
- Added a server-calculated SHA-256 fingerprint of the submitted event meaning. A retry with the same key and same event returns the original event without posting twice; reusing the key with a different amount, action, date, attendance status, reference, period, location, custodian or notes returns HTTP 409 instead of silently treating the changed request as a duplicate.
- Updated the event form to retain its idempotency key for safe retries and clear a stale key after the server rejects a changed payload, allowing a corrected submission to receive a fresh key. Added regression assertions for mismatched payroll and rental-payment retries, mandatory event keys, and unchanged financial event counts.
- Validation: `npm test` **123 passed, 0 failed**; all JavaScript files pass `node --check`. No visual layout changes were made in this increment.
- This is a Phase 2 working increment, not production-ready. Browser/device, security and production-like recovery checks remain separate release gates.

## 4.5.17 (18 Dec 2026)
- Added a server-side stock movement endpoint for Receive Stock and Issue to Site. It enforces building access, validates quantities, preserves a movement ID for retry safety, prevents negative stock, and records the actor, building, request reference and delivery/site note.
- Apexgrid assistant Receive/Issue commands now use the same server-confirmed stock movement API and retain the same movement ID across retries and page reloads using a pending-movement session record.
- Receiving against an approved office or Field requisition now updates the canonical building stock register and the corresponding project material line together. Partial receipts update received quantity, balance and status; pending/rejected requests and over-receipts are blocked. Approval itself still does not increase stock.
- Added idempotent recovery for a stock receipt when the stock ledger write succeeds but the project-material update needs retry. A repeated movement ID does not double-post stock or receipt quantities.
- Added server protection for requisition-managed project material rows: receipt quantities, balances, status, item identity, stage/floor and required quantity cannot be manually overwritten or deleted through ordinary project-data saves. Data Sheet and Data Manager controls are locked for those fields; supplier, expected date and remarks remain editable.
- BOQ Live Stock now maps each stock product to one explicit BOQ category. New products and bulk imports can set a category or explicitly remain unlinked; legacy names use a most-specific single-category inference to prevent one item being counted in multiple BOQ groups. Unit compatibility remains explicit.
- Legacy stock snapshots are reconciled into opening/adjustment movements for the BOQ movement summary without duplicating movements on reload. The next normal stock save persists the reconciliation.
- Workforce and asset records now include building/project allocation and server-enforced building visibility. Non-Owner/Admin creators must select an active building; only Owner/Admin can create company-wide records or remove a building assignment.
- Added rental payment entries and paid totals for hired assets, validation of rental period/rate/return dates, and idempotent event IDs to prevent duplicate payroll or rental-payment posting on retries.
- Reassigning a pending material request immediately revokes the previous approver. Server decisions now require the assigned user to remain active and assigned to that building.
- Added integration coverage for office and Field requisition receipts, retry safety, over-receipt prevention, stock issue limits, building isolation, protected project material fields, BOQ category mapping and legacy stock reconciliation. `npm test`: 123 passed, 0 failed. All 75 JavaScript files pass `node --check`.
- Browser suite could not run: the available Chromium executable rejects navigation with `ERR_BLOCKED_BY_ADMINISTRATOR` even for the local test server. No browser screenshots or real-device pass are claimed.
- The v4.5.16 baseline comparison shows only two new Building/Project selectors in `public/index.html`; the Command Centre dashboard section and all 14 navigation tabs remain unchanged. No production migration, deployment or GitHub push.

## 4.5.15 (18 Dec 2026)
- Unified the BOQ Live Stock summary with the per-building Stock Items Register: receipts, issues and on-hand balances now come from the register; the old BOQ-derived receipt override is no longer an independent stock ledger. Unit conversions are explicit for rebar kg/tonnes, cement kg/bags and supported material units; incompatible units are not silently combined.
- Product archive is now soft archive: movement history and product codes are retained; archived products cannot receive/issue stock and codes are not reused.
- Added a persisted multi-item office requisition ledger with Pending / Approved / Rejected decisions, building scope, Stage 1 / Stage 2 and floor assignment. Only the single global Owner/Admin can decide. Approval does not change stock on hand.
- Office and Field material approvals are projected into the correct building/stage/floor project material records with immutable request IDs for retry-safe deduplication; Field approvals are mirrored into the same building-scoped requisition ledger. Field request inbox remains in the Stock Items Register.
- Added date-wise attendance controls for workforce records, half-day/leave status, payroll/payment entries and payment totals/balance display; asset history controls now cover maintenance, repair, fuel, usage, transfer, issue and return.
- Asset registration now supports up to 8 photos, supplier contact, rental deposit, stage allocation and next-service date reminders. Asset date/deposit and workforce financial inputs receive server validation.
- Added refresh-on-focus/visibility and 30-second refresh for stock, requisitions and workforce/asset registers.
- Added automated tests for multi-item requisitions, Owner/Admin approval, building isolation, Field-to-office requisition mirroring, Stage 2 retention, asset photo arrays, product archiving and backup/restore retention of photos/history/decisions. `npm test`: 119 passed, 0 failed.
- Browser automation remains unverified: Node Playwright is absent, and a Python Playwright attempt was blocked by the environment's Chromium navigation policy. No browser screenshots or device pass are claimed.
- Original Command Centre/dashboard section and protected dashboard files remain unchanged.

## 4.5.14 (18 Dec 2026)
- Connected the Field workflow routes to the authenticated main ERP server; Field requests now reach the office API instead of calling unhandled routes.
- Field material request cards now identify approval eligibility per request; only Owner can approve/reject material requests. Supervisor progress approval remains unchanged.
- Added a Field Material Requests inbox below the existing Stock Items Register, with refresh, request status, and Owner-only decision controls.
- Material requisition form now supports additional editable material lines while retaining the existing first-item fields; the A5 print template fills multiple items in its existing 16-row table.
- Added product-name suggestions from the Stock Items Register to the existing requisition material field.
- Automated tests: 113 passed, 0 failed. Browser suite remains blocked because Playwright is not installed; no browser screenshots or real-device test are claimed.
- Still pending: full single-source reconciliation between BOQ Live Stock and the Stock Items Register, receiving/issuing workflow integration, persisted office requisition register, broader workforce/asset event UI, role/device regression, backup/restore photo drill, and browser evidence.

## 4.5.13 (17 Dec 2026)
- Removed the floating Field button from the main dashboard (public/js/auth.js). Field screen stays at /field.html; Foreman still goes there automatically.
- npm test run after the change. No new screenshot.

## 4.5.12 (17 Dec 2026)
- Field screen: My tasks (Start / Done), English and Arabic. File: public/js/field-tasks.js. Needs a connection (no offline queue).
- npm test 112/112. Browser check: Start then Done worked, no page errors. Screenshots phone, desktop, Arabic. No clips. Not tested on a real phone.
- Next: drop-downs check, Arabic text for new screens, tests/layout-check.js, https and disk encryption, 3D building.

## 4.5.11 (17 Dec 2026)
- Two-step sign-in (authenticator app), optional per user. Turn on: account menu > Two-step sign-in. Lost phone: Admin sets a new password, or tools/reset-password.js. Files: twostep.js, public/security.html, public/js/security.js.
- npm test 112/112. Screenshots of code field and setup, desktop and phone. No clips. Not tested: a real authenticator app, account-menu link click.
- Security still open: database, users.json and backups are not encrypted; no https.
- Next: https and disk encryption, My tasks, drop-downs, Arabic text, layout-check, 3D building.

## 4.5.10 (17 Dec 2026)
- Fixed tests/forgot-password.test.js: it used a role that does not exist ('Engineer'). Now 'Site Engineer'. It closes the server on failure, and is part of npm test.
- npm test 110/110. No app screen or feature changed, so no new screenshots.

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

# Changelog

## Versioning (from 3.0.0)
Semantic Versioning, MAJOR.MINOR.PATCH:
- MAJOR: a feature is removed or changed so that users or saved data must adapt
- MINOR: a new feature that keeps everything else working
- PATCH: bug fixes only
Older entries keep their original numbers.

## 4.5.1
- Live A5 Material Requisition preview in Site & Safety: the printable A5 sheet updates while you type the item, quantity and floor (exactly what prints).
- A5 field alignment fixed: filled text now sits perfectly on top of the bottom line (flex-end, like the payment details), not below it, in both templates.
- Print right-side cropping fixed: `@media print` width/max-width rules keep the table and totals inside the A5 page, aligned like the left side.
- Payment Voucher: column renamed from "Product / Item Description" to the official Accounts title "Payment Details"; middle rows stay empty except the watermark; descriptions now use official Accounts account names (e.g. Contractor 1 - Civil & Steel, Materials, Salaried Payroll) instead of category codes.
- Payment amounts use thousands commas, decimal point and the OMR sign per value by default, e.g. `120,000.000 OMR`.

## 4.5.0
- Integrated exact A5 Payment Voucher and Material Requisition templates (`public/forms/payment-voucher.html` and `public/forms/material-requisition.html`) with `public/js/print-helper.js`.
- Payment Vouchers print in the exact A5 format when clicking the "Print" button in the Accounts ledger table or Site & Safety tab.
- Site & Safety tab: the Material Requisition button prints using the A5 Material Requisition template, and the new "Print Latest Payment Voucher" button prints the most recent voucher in A5 format.

## 4.4.0
- Automatic backups: the server makes a daily backup at 12:00 AM Muscat time (even if the PC clock is set to another zone), and within a minute after anyone saves (the newest 120 are kept; 30 daily backups are kept). Backups only happen while the server window is open.
- Second backup folder (USB drive, OneDrive folder or another PC): every backup is also copied there. Set it in Setup > Backup; a clear message shows if the folder cannot be reached.
- Activity log (Setup > Backup, Admin only): who signed in, saved, added or changed users and buildings, backed up or restored, and when. Passwords and record contents are never logged.
- New server routes (Admin only): /api/backup-status, /api/backup-settings, /api/activity. Restore accepts the new rolling backups.
- Messages say "Admin" instead of "Owner". New tests: tests/backup-schedule.test.js, tests/backup-ui-check.js.

## 4.3.0
- Menu icons show their name on hover and keyboard focus (themed tooltip, Arabic aware).
- Auto-save switch in Setup; the Save button shows Auto-save on/off, Saving, Save failed (red). The clock time was removed from the Save button.
- Add user: tick-box dropdown for buildings; new per-user "Tabs this person can open" and "What this person can do". Users can be limited to chosen tabs and features.
- Visible Sign out button. Buildings and Users pages show a clear message with Retry when the server cannot be reached.
- Setup > Backup page (plain-word buttons). The old developer-style backup buttons were removed from General.
- Buildings > Edit (name, type, plot, location, client, budget, penthouse, flat and shop names); PH penthouse floor; custom flat and shop names; attach 2D drawings (PDF, PNG, JPG, DXF, up to 2 MB each).
- Tasks: "Assign to" is a tick-box dropdown. Day theme: dropdowns and backup buttons are readable.
- Clock is 12-hour by default with a Time format switch in Setup. "Admin" is shown instead of "Owner" (the saved role key stays Owner).
- Versioning: a new feature raises the middle number (4.3.0, 4.4.0), a bug fix raises the last number (4.3.1, 4.3.2). No dev tags. The zip ERP.v4.3.0.zip holds the folder ERP.v4.3.0, and VERSION, package.json, README and CHANGELOG carry the same number.

## 4.1.0
- New executive "obsidian glass" look (css/enterprise.css): #050507 canvas, smoked-glass cards, 1px luminous borders, HUD-pill 3D buttons. Palette: gold = completed/KPI, electric blue = active 3D modes/telemetry, orange = active floor/ongoing work, red = Behind schedule. Colours only; layout, IDs, data, Arabic/RTL, OMR and prayer times are unchanged.
- Sign-in screen restyled with the construction photo (assets/login-bg.jpg) and a glass panel.
- One-time boot-up after sign-in (sessionStorage flag, js/enterprise-fx.js) and the reverse sequence on sign-out. Skipped for reduced-motion or ?fx=0.
- 3D (app-core.js): PBR materials (procedural concrete bump, tinted glass), golden-hour sun with soft shadows, ACES tone mapping, sky reflections, rebar cages with stirrups, orange/gold finishing layers, aerial Plot 412 terrain (assets/plot-412-aerial.png) with edge vignette, Top view oriented to the site map. Neon glow stays in Hologram and Blueprint only.
- The theme now starts in Night by default (Auto/Day/Night button unchanged).
- NOT run in a real GPU browser yet: the 3D scene (Three.js files are not in lib/). Test it on the owner's PC after get-libs.bat.

## 4.0.0
- Sign-in is now required (breaking change, hence the major number). Passwords are stored as scrypt hashes.
- Multiple buildings, each with separate project data, accounts, history and change log. Existing data becomes the first building.
- Task assignment to one or several users, with priority, due date, status, notes and an open-task badge.
- User management with roles and per-building access. Server-side permission checks.
- Open screens are told when someone else saved changes; idle screens no longer rewrite data.
- `start-network.bat` for use on a trusted office network.
- Mobile header and menu wrap instead of being cut off.

## 3.1.0
- New, optional Google Sheet Import in Data Manager (new code): paste a sheet link, match columns, preview, import into the ERP database. A backup is made first.

## 3.0.0 (built earlier as 02.5.0.0)
- Dashboard fits one screen with no scrolling on desktop monitors: project details top-left, 3D model top-centre, charts in tabs below. Mobile scrolls normally.
- Navigation moved to a side rail.
- New Data Manager: company and logo, project, tasks, flats, milestones, materials, visits, workforce, change history, backups.
- Google Sheets controls hidden and auto-sync switched off. Excel upload kept.

## 02.4.1.0 - Stage B2: app split into a real project
- `indexx.html` split into `index.html`, `css/base.css`, `css/theme.css` and 6 JS files. Rendering checked pixel-identical to v02.3.1.0 on 4 tabs.
- Ledger, project state and Google Sheets settings now save to the server (`data/`) instead of browser storage.
- New `boot.js`: loads saved data first, then the app; shows a status chip and clear error messages instead of a blank page.
- Conflict protection between two windows; warning before closing with an unsaved write.
- Reset now takes a backup first, overrides on purpose, and only reloads if the reset really succeeded.
- `get-libs.bat` downloads the three libraries into `lib/`.
- Tests: 14 server/downloader tests, 20 real-browser checks.
- App logic unchanged from v02.3.1.0 apart from the storage calls and the Reset handler.

## 02.4.0.0 - Stage B1 scaffold
Server, atomic store, backups, start scripts, draft licence.

## 02.3.1.0 and earlier
Single-file `indexx.html` builds (theme, charts, ledger fixes, Excel import fixes, Arabic).


## 4.5.5 (16 Dec 2026)
- Installable app (PWA): manifest, service worker, icons (normal + maskable), offline page, "Install ApexGrid app" button on the login page, assistant command "install app". Android Chrome/Edge: install button. iPhone: Share, Add to Home Screen. Needs https (or localhost) to install.
- Login redesigned to match the approved picture: gold on dark glass, About ApexGrid card on the left, sign-in card on the right, eye icon, Remember me (saves the username only), Forgot Password, new office background made from the owner's picture.
- Server: manifest and font file types served correctly.

## 4.5.4 (14 Dec 2026)
- Forms: new Material Requisition, Payment Voucher and NEW Receipt Voucher (ZAK Corp). Text is centred between lines. Fonts bundled.
- Accounts Suite (Accounts tab): receipts, journal entries, chart of accounts, general ledger, trial balance, profit and loss, balance sheet, bank reconciliation, payables aging, VAT, CSV export.
- Stock Items Register (Inventory tab): many products with quantity, minimum level, price, receive / issue, order, CSV.
- Apexgrid assistant: small talk ("how are you"), typo tolerance, ERP help answers, add item / receive / issue, bank balance, trial balance, profit and loss, reconciliation, aging. Mic: English, Arabic, Hindi. Panel is now solid and readable.
- Login: sign-in panel on the right, ZAK Corp and ApexGrid logos, About us, Forgot password (request goes to the Admin, who sets a temporary password; banner in Users tab). tools/reset-password.js for a locked-out Admin.
- Fonts: Inter and Poppins are now bundled (public/fonts), mapped to the names the app already uses.
- Old company logo files removed.

## 4.5.3 (13 Dec 2026)
- Apexgrid voice and text assistant (English + Arabic): set floor progress, floor status, budget audit (OMR 3 decimals), stock, order, 3D views, camera, open tabs.
- 2D to 3D Builder: pure-JS canvas vectorizer, builds walls from a floor-plan picture, saved and re-applied at start; button to go back to the default building.
- Forms (Material Requisition, Invoice / Payment Voucher): company is ZAK Corp, original ZAK Corp logo, dummy C.R./P.O. Box/phone/fax. Old company logo files removed.
- ApexGrid logo on sign-in, ApexGrid icon as header mark, favicon and apple-touch icon.
- Theme: default is now Auto (Day/Night by Muscat time) when nothing is stored.
- Version 4.5.2 was an intermediate hand-over; 4.5.3 contains all its changes.

## 4.5.16 (18 Dec 2026)
- Material requisition decisions are restricted to the global Owner/Admin or the exact active user assigned to that individual request by Owner/Admin.
- Added Owner/Admin approver assignment controls to the office requisition inbox and Field material-request inbox.
- Enforced assignment and decision permissions server-side for office and Field workflows; assignment is building-scoped and only pending requests can be reassigned.
- Assigned Field approvers can decide their assigned material request even when their normal role is not a progress supervisor; progress-update approval rules remain unchanged.
- Persisted approver identity, assignment metadata and decision identity in requisition records and the shared material-request ledger.
- Added regression coverage for unauthorized users, explicit assignment, assigned Foreman approval, and duplicate decisions.
