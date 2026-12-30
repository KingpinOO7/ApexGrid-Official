> STATUS NOTE (4.5.22): the checkboxes below date from 4.1.0 and were not kept up to date. The current done / pending list is in ERP_CONTINUE_HERE.md. A full audit of this plan against the code is still to be done.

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

# ERP_PLAN_glass-settings-3d.md
Muscat Construction ERP, base version 4.1.0. Plan written 9 December 2026, revised after the owner's answers (decisions in section 6). Status: WORK STARTED (owner said "do whatever you need" on 9 December). Steps 1.1, 1.2, 1.3 done (second Claude account, 9 December). 1.4 done and verified (all suites incl. layout-check 0 of 156 problems). Stopped on limit 10 Dec 00:10. Extra work done 10 Dec: dropdown fixes, Day-theme backup labels, building Edit, PH, unit names, 12h clock, Admin label, per-user tabs and features, drawings attach (5.7a partly). Next: 1.5.

## 1. Goal
Turn the owner's list of requests (menu names on hover, auto-save, editable roles, owner-only automatic backups, logo and header, building dropdown, glass panels, Setup tab, realistic 3D with crane and drawing upload) into small, tested steps, without changing the layout.

## 2. How a second person resumes from files alone
1. Read ERP_CONTINUE_HERE.md (where the work stands) then this file (what is left).
2. Unzip the latest ERP.vX.Y.Z.zip into a new folder. Run `node --test tests/server.test.js tests/get-libs.test.js tests/gsheet.test.js tests/team.test.js`, then the browser checks (set CHROME to a Chromium path): `node tests/browser-check.js`, `team-browser-check.js`, `data-manager-check.js`, `layout-check.js` (about 15 minutes).
3. Continue at the first step marked [ ] or [~]. One step at a time. After each step: tests, mark it here, rewrite ERP_CONTINUE_HERE.md.

## 3. Owner requirements register (source: owner messages of 8 and 9 December)
| ID | Requirement | Steps |
|----|-------------|-------|
| R1 | Hovering a menu icon shows its name, styled to the theme (video shows no label today) | 1.1 |
| R2 | No time on the Save button. Auto-save added. Setting to turn it on or off | 1.2, 1.3, 2.3 |
| R3 | Owner can edit roles and switch ERP features on or off per role | 2.4 |
| R4 | Backup and reset buttons use plain words, move to Setup, owner-only, plus selected users the owner chooses | 2.5, 2.6 |
| R5 | Automatic full backup every day at 12:00 am local time, "Back up now", schedule option | 2.7, 2.9 |
| R6 | Record all activity (who, when, what) and include it in the backup | 2.8 |
| R7 | Logo chooser looks selected, can be edited or replaced, shows the full logo | 1.5 |
| R8 | Header: company name big, building name under it, full logo | 1.6 |
| R9 | Add-user form: buildings as a dropdown (one building or all) | 1.4 |
| R10 | All panels glass-transparent, with depth | 3.1, 3.2 |
| R11 | Setup tab to configure ERP options | 2.1, 2.2, 2.3 |
| R12 | 3D: auto-orbit works, no odd background, real site view, built from the project's own details, no error banner | 5.1, 5.2, 5.3 |
| R13 | 3D: realistic look like the reference pictures (crane, scaffolding, workers, trucks, materials, labels) | 5.4, 5.5 |
| R14 | 3D: click a floor for its blueprint; keep the display buttons (Complete 3D Mode, 3D Blueprint, Hologram, Live Progress); 2D drawings can be uploaded with the building and the realistic 3D follows them | 5.6, 5.7a to 5.7d |
| R15 | Existing charts keep their TYPES, data and layout; only their look changes to the reference style (glow, gradients, glass frame, hover) | 4.1 to 4.5 |
| R16 | Dashboard-click 3D fly-in (short); login boot animation stays | 6.1 |
| R17 | Day theme restyled | 7.1 |
| R18 | Final tests, written report for the client, no install before it | 8.1 to 8.3 |
| R19 | Preview pictures of the changes before building them | 0.1 |
| R20 | Dashboard tab is renamed "Command Centre" (internal ID kept) | 1.7 |
| R21 | New Maintenance tab: request a maintenance job, manually add building documents and details | 9.1 to 9.5 |
| R22 | Owner can switch tabs on or off under Setup (Maintenance can be hidden) | 2.10 |
| R23 | Custom roles allowed | 2.4b |
| R24 | Building details form (new and edit): number of floors, units, flats, shops, per-unit details, plus a place to attach 2D drawings | 1.8, 5.7a |
| R25 | The 3D always shows a realistic model for every building, never an error banner | 5.2, 5.7d |

Client conditions recorded earlier: no Maintenance tab shown to him (resolved by the tab switch in R22: Maintenance ships switched OFF), proof of test results before he tests, do not install before reporting and the theme/UI change are done.

## 4. Files to create or edit (exact paths)
Create:
- `public/js/tooltips.js` and `public/css/glass-v2.css` (CREATED in step 1.1; glass transparency, depth, tooltips, logo chooser, Setup look). Linked last in index.html.
- `public/js/settings.js` (Setup tab: auto-save toggle, effects switch, branding, roles editor, backup page, activity viewer).
- `public/js/site-layer.js` (crane, scaffolding, workers, trucks, materials, callout labels). Adds to the scene. Does NOT replace the existing building model.
- `public/js/maintenance.js` and `public/css/maintenance.css` (Maintenance tab).
- `public/js/drawing-import.js` (drawings for 3D, steps 5.7a to 5.7d).
- `tests/settings-check.js` (browser checks for steps 1.x and 2.x).
Edit:
- `public/index.html`: nav icons (data-tip), Save button (lines about 57-59), brand header, Setup tab renamed Setup (keep `data-tab="setup"`), backup buttons (about 652-656) moved, logo field, script and link tags.
- `public/js/muscat-erp.js`: `saveAll` (about 290-300), save status label (about 323-325), `AUTHORITY_MATRIX` and `ROLES` (about 64-80), `canPerform` (about 255), Setup renderer (about 905-940), backup handlers (about 1124-1140).
- `public/js/cockpit.js`: header block (about 78-82, `project-sub`, `.brand-mark`).
- `public/js/team.js` (public): add-user buildings field (about line 112), 3D note (about line 30, to be removed).
- `public/js/app-core.js`: 3D only: `autoRotate` (about 292, 2402, 2718, 2909), `PLOT` terrain (about 2843), `initThreeViewport` (about 2729-2935), hook to call site-layer after the model builds.
- `public/js/i18n-ar.js`: Arabic text for every new label.
- `public/js/enterprise-fx.js`: step 6.1 only.
- `server.js`: backup functions (about 70-125), `/api/backups` and `/api/restore` routes (about 197-226): add scheduler at 00:00, activity log, permission for backup managers.
- `team.js` (root): user record gets a `backupManager` flag (step 2.6).
- `tests/server.test.js`: new tests for the scheduler, the activity log and permissions.
- `CHANGELOG.md`, `HANDOFF.md`, `VERSION`, `package.json` at the end (step 8.3).

## 5. Must NOT change
- Layout: every panel's position, size, order and grid. Dashboard never scrolls on desktop. Scrollbars not added, hidden or restyled.
- 3D panel stays fixed top-centre. The existing 3D model code is not replaced; new things are added on top.
- DOM IDs, class names, function names, data keys (building 1 unprefixed, others `b2__` and so on), data bindings.
- Arabic and right-to-left, OMR with 3 decimals, prayer times, 24H clock, Asia/Muscat.
- All existing features and chart types. Excel upload and Google Sheet import.
- The Maintenance tab has its own storage (never reuse the task file) and ships switched OFF. The tab called Setup keeps its name. Product name stays "Muscat Construction ERP".
- The 28 server tests, 20 + 22 + 31 browser checks and the layout check keep passing after every step.
- No outside links or CDNs at run time. Fonts and files live in the project.
- Replies follow the owner's rules (start with a challenge, question or gap; tag claims; no agreement openers).

## 6. Decisions and open questions
Decided by the owner on 9 December:
- Q1. Keep the tab called "Setup" (no rename). Dashboard becomes "Command Centre".
- Q2. Add a Maintenance tab (requests, building documents and details added by hand). The owner switches it on or off under Setup. Assumption: it ships OFF so the client does not see it until the owner turns it on.
- Q4. Charts: same chart types, same data, same layout. Only the look changes to the reference style.
- Q5. Custom roles are allowed.
- Q6 / O2 (9 Dec, dictated): drawing upload IS wanted. Owner: whatever the model, when building details are saved there must be an option for floors, units, flats and shops, and an option to upload 2D drawings; the ERP shows a realistic 3D model according to them, as before, without any error. Reinstated as steps 5.7a to 5.7d.
Still open (owner to confirm; I use the assumption until told otherwise):
- O1 (was Q3). Is the server PC on at midnight? Owner to confirm with the client. Assumption: a missed 12:00 am backup runs once at the next start, and Backup shows "last backup" time.
- O2. Resolved (see Q6).
- O3. Maintenance default OFF, correct? (Owner has not answered; assumption stays.)
- O5. Which drawing files will be uploaded: PDF, pictures, DXF, DWG? [Certain] DWG cannot be read in a browser (save as DXF). [Likely] PDFs and pictures need the scale-and-trace tool.
- O6. Unit fields wanted: unit number, type, area, bedrooms. Add or remove?
- O4 (was Q7). RECEIVED 9 Dec: the 4 library files were sent and checked (three.min.js, OrbitControls.js, chart.umd.min.js, xlsx.full.min.js). Still wanted: Three.js files for my own testing: run get-libs.bat in the ERP.v4.1.0 folder and send the 4 files from `lib/` (three.min.js, OrbitControls.js, chart.umd.min.js, xlsx.full.min.js). They are the same for every version. Also the full-size aerial and login images.

## 7. Checklist
Status key: [ ] not started, [~] in progress, [x] done. Each step: change, test, status. After each step the note line is filled in.

### Phase 0: preview pictures (no ERP code)
- [ ] 0.1 (MOVED: do this just before phase 3 and phase 5, so previews exist for glass and 3D; owner said to proceed) Change: make preview pictures of the header and logo, menu tooltip, Setup tab (auto-save, roles, backup, branding), add-user dropdown, glass panels, and a 3D concept (labelled as an illustration, not a render). Test: owner looks at them. Note:
- [ ] 0.2 Gate (moved with 0.1): owner approves or lists changes. Note:

### Phase 1: small fixes
- [x] 1.1 Menu names on hover. Change: themed tooltip for the menu icons from their aria-label (Arabic follows i18n), shown on mouse hover and keyboard focus, Escape hides it, native slow title removed. Files: NEW public/js/tooltips.js, NEW public/css/glass-v2.css, public/index.html (2 tags), NEW tests/settings-check.js (planned file name settings.js was replaced by tooltips.js for this step). Test: settings-check 11 of 11; server tests 28/28; browser-check 20/20; team-browser-check 22/22; data-manager-check 31/31; layout subset 0 problems of 36. Note: DONE 9 Dec. Tooltip appears left of the right-hand rail; no layout change. REBUILT by account B on 9 Dec because account A's files were never zipped: the files tooltips.js, glass-v2.css, tests/settings-check.js in this zip are account B's versions. If account A still has his own copies, keep THESE (they are tested) and discard his.
- [x] 1.2 Save button without time. Change: Save button shows only "Auto-save on" / "Auto-save off" and a small tick when saved; time stays only in the hover text. Files: muscat-erp.js (about 323-325), index.html (about 57-59). Test: no clock pattern in the button text; 20 browser checks pass. Note: DONE 9 Dec (account B). Button shows "Auto-save on" or "Auto-save off", "Saving…" while waiting, and a gold tick after a save; time only in the hover text (button title). Edited index.html, muscat-erp.js (updateSaveBadge), i18n-ar.js (Arabic). settings-check 19/19.
- [x] 1.3 Auto-save. Change: after any edit, save after 2 seconds of quiet; setting `autoSave` (default on) kept in the settings store; skipped for the Viewer role; shows "Saving..." then "Saved". Files: muscat-erp.js `saveAll` caller, settings.js. Test: edit a field, no click, reload, value kept; switch off, edit, value not saved. Note: DONE 9 Dec (account B). The app already saved on most edits and every 30 s. New: a save 2 s after the last edit (muscat-erp.js scheduleAutoSave), a Setup switch #setup-autosave, NEW public/js/settings.js (ERPSettings, browser-local for now; step 2.2 moves it to the shared store), and saveAll(silent, force): with the switch off, automatic saves stop; the Save button, logout, building switch and backups always save (MuscatERP.saveAll is forced). Viewer role never auto-saves. Files: muscat-erp.js, settings.js, index.html, i18n-ar.js, tests/settings-check.js.
- [x] 1.4 Buildings dropdown in Add user. Change: replace the multi-select list with a dropdown of checkboxes ("All buildings" or specific buildings). Same field name and values. Files: public/js/team.js (about 112), glass-v2.css. Test: team-browser-check updated (22 pass); a saved user keeps the right buildings. Note:
- [ ] 1.5 Logo chooser. Change: styled Choose / Replace / Remove buttons, file name, preview, clear error for wrong type or over 500 KB; storage unchanged. Files: index.html (logo field), cockpit.js or settings.js, glass-v2.css. Test: pick a PNG, preview shows, reload keeps it; Remove works. Note:
- [ ] 1.6 Header. Change: company name in large type, building name under it, logo shown whole (no crop) in a wider tile. IDs kept. Files: cockpit.js (about 78-82), index.html, glass-v2.css. Test: screenshot at 1440x900 and in Arabic; layout-check 0 problems. Note:

- [ ] 1.7 Rename Dashboard to Command Centre. Change: visible label, tooltip and aria-label only; `data-tab="dashboard"` kept; Arabic text added; update any test that looks for the word "Dashboard". Files: index.html (nav and any heading), i18n-ar.js, tests. Test: all browser checks pass; layout-check 0 problems. Note:

- [ ] 1.8 Unit details in the building form (new and edit). Change: besides floors, a unit table per floor (unit number, type Flat/Shop/Office/Other, area in m2, bedrooms) with totals (floors, flats, shops, other); the existing fields (Floors above ground, Flats per floor, Ground floor shops) pre-fill it. Saved with the building and used to seed the flats panel and the 3D. Files: public/js/team.js (add-building form about line 91 and an edit form), team.js (root, building record), flat seeding code. Test: add a building with ground floor 4 shops and 3 floors of 4 flats; totals read 4 shops and 12 flats; flats panel and 3D agree. Note:

### Phase 2: Setup, roles, backups
- [ ] 2.1 Setup tab sections. Change: the Setup tab keeps its name and gets sections General, Appearance, Branding, Roles, Tabs, Backup, Activity, Users, added inside it. Internal ID `setup` kept. Test: tab opens, existing Setup content still there. Note:
- [ ] 2.2 Setup store. Change: global `erp_settings_v1` key in the existing store (not per building), with defaults and version. Test: unit check read, write, defaults; saved with the data. Note:
- [ ] 2.3 General and Appearance settings. Change: auto-save on/off, Effects High/Low, theme, language. Test: each switch changes behaviour and survives reload. Note:
- [ ] 2.4 Roles editor (the 5 built-in roles). Change: Owner edits the matrix (view, work, approve per role and module) and feature switches; Owner row locked on; saved in settings; `canPerform` reads the saved matrix, default stays the current table. Files: muscat-erp.js, settings.js, server.js role checks to match. Test: remove "work" from Site Engineer, log in as that role, action blocked; Owner cannot lock themselves out. Note:
- [ ] 2.4b Custom roles. Change: Owner can create, rename and delete custom roles, each with its own matrix; the add-user form and the server read the role list from settings; a role in use cannot be deleted. Files: muscat-erp.js `ROLES`, team.js (both), server.js role checks (about 197-198). Test: create "Foreman", give view+work on floors, add a user with it, check the limits on screen and at the API. Note:
- [ ] 2.10 Tab switches. Change: Owner turns tabs on or off under Setup (Maintenance default OFF; Setup and Command Centre cannot be switched off); a hidden tab's icon is removed and its page is unreachable. Files: settings.js, index.html nav, muscat-erp.js tab switcher. Test: switch Floors off, icon gone, reload keeps it; layout-check. Note:
- [ ] 2.5 Backup page, plain words. Change: move the four buttons to Setup > Backup and rename: "Back up now", "Restore a backup", "Export accounts (CSV)", "Reset to starting data" (two confirmations, Owner only). Remove the old block from Setup. Arabic text added. Test: old IDs still work for existing tests; data-manager-check passes. Note:
- [ ] 2.6 Backup permission. Change: Backup tab visible only to the Owner and users the Owner ticks as "Backup manager"; server enforces it. Files: team.js (root), server.js (about 197-226), settings.js. Test: other roles get no tab and a 403 from the API. Note:
- [ ] 2.7 Daily backup at 00:00. Change: server scheduler runs the full backup at 00:00 local time (time zone setting, default Asia/Muscat); a missed backup runs at the next start; keeps the last 30. Test: server test with an injected clock. Note:
- [ ] 2.8 Activity log. Change: append-only log (who, when, what) for sign-ins, saves, vouchers, role changes, backups, restores; owner viewer in Setup; the log is part of the backup. Test: server and browser checks. Note:
- [ ] 2.9 Backup schedule and list. Change: choose the backup time, "Back up now", list of backups with download for personal use. Test: create and download a backup; restore round trip. Note:
- [ ] CHECKPOINT after 2.9: full zip, ERP.v4.4.0 Note:

### Phase 3: glass
- [ ] 3.1 Glass panels. Change: `glass-v2.css` makes every panel semi-transparent with blur, text kept crisp; Effects Low removes blur and glow. Test: layout-check 0 problems; contrast of text at least 4.5:1 on a sample. Note:
- [ ] 3.2 Depth. Change: layered shadows and light top edge so overlapping cards show depth; no size or position change. Test: layout-check; screenshots. Note:

### Phase 4: chart look only (same types, data and layout)
- [ ] 4.1 Chart style helper. Change: shared look helper in `overview-charts.js` and the cockpit chart code (glow, gradient fill, dim grid, glass frame colours, hover crosshair), with an off state for Effects Low. No new chart types. Test: every existing chart still renders the same numbers (compare values before and after). Note:
- [ ] 4.2 Line and area charts. Test: screenshots; data identical. Note:
- [ ] 4.3 Bar and stacked bar charts. Test: screenshots; data identical. Note:
- [ ] 4.4 Donut, gauge and radar. Test: screenshots; data identical. Note:
- [ ] 4.5 Month grid and the small cockpit charts. Test: screenshots; layout-check 0 problems. Note:

### Phase 5: 3D (needs Three.js files and a real GPU test)
- [ ] 5.0 Owner supplies `lib/three.min.js`, `OrbitControls.js`, full-size aerial image, screenshots of the current 3D. Note:
- [ ] 5.1 Auto-orbit. Change: find why it is off or slow (`!t.isSoftwareGl` at about line 2402 turns it off on software rendering; speed 0.65 at about 2909); make it work and make speed adjustable in Setup. Test: orbit angle changes over 3 seconds. Note:
- [ ] 5.2 Model from project details. Change: build the 3D from the building's own floors and areas (Data Manager), remove the orange "reference 9-level model" banner; simple fallback shape when details are missing. Files: app-core.js, team.js (about 30). Test: building 1 and a new building each show their own floor count. Note:
- [ ] 5.3 Background. Change: remove the current dark terrain look; real site view from the owner's aerial image or a clean sky and ground; the background orbits with the model. Test: screenshot on a real GPU. Note:
- [ ] 5.4 Site layer. Change: tower crane, scaffolding, formwork, workers, mixer truck, excavator, material stacks, following progress, in `site-layer.js`. Test: object counts follow progress. Note:
- [ ] 5.5 Callout labels. Change: names like the "Building Structure" reference (tower crane, beam, slab, column, steel rebar, formwork, concrete walls, foundation, footing, piles, pile caps), shown with the Labels button. Test: toggle on and off. Note:
- [ ] 5.6 Floor blueprint. Change: click a floor to see its isometric blueprint of flats. Test: each floor opens its own plan. Note:
- [ ] 5.7a Drawings section. Change: in the building details, attach 2D drawings (PDF, PNG, JPG, DXF; size limit shown), list, view, replace, remove. Files: drawing-import.js, team.js (public), server store. Test: attach, reload, replace, remove. Note:
- [ ] 5.7b DXF outline. Change: read the building outline from a DXF automatically (walls or closed polylines, units converted to metres). Test: sample DXF gives the right footprint size. Note:
- [ ] 5.7c Trace tool. Change: for PDF or pictures, set the scale with two clicks and trace the outline. Test: traced rectangle gives the right size. Note:
- [ ] 5.7d Use in the model. Change: the 3D takes floors and units from the form and the outline from the drawing; with no drawing it uses a clean default outline from the total area; never shows an error. Files: app-core.js hook, site-layer.js. Test: three buildings (with DXF, with trace, with nothing) each show their own model. Note:
- [ ] 5.8 Slow-PC mode. Change: fewer shadows and objects when Effects is Low or software rendering. Test: frame rate check. Note:

### Phase 6: motion
- [ ] 6.1 Dashboard-click fly-in. Change: short (about 0.7 s) depth animation on transform and opacity only; boot-up at login stays; off when Effects is Low or reduced motion. Test: no scrollbar appears; layout-check. Note:

### Phase 7: Day theme
- [ ] 7.1 Day theme in the same look. Test: screenshots of all tabs in Day. Note:

### Phase 9: Maintenance tab (do after step 2.10; can be moved earlier)
- [ ] 9.1 Storage. Change: own key `maintenance_v1` per building (same prefix rules as other data), separate from tasks; record shapes for requests and documents. Test: write, read, reload. Note:
- [ ] 9.2 Tab shell. Change: new Maintenance nav icon and page, hidden unless the Setup switch is on; layout follows the other tabs; no page scrolling on desktop. Test: switch off hides it; layout-check. Note:
- [ ] 9.3 Maintenance requests. Change: form (building, area or unit, category, priority, description, photo up to 500 KB, requested by, date) and a list with status New, Assigned, In progress, Done; role permissions apply. Test: create, change status, reload keeps. Note:
- [ ] 9.4 Building documents and details. Change: owner or permitted users add a document by hand (building, title, type, date, notes, file up to 500 KB) and building details (manager, contacts, notes); list, view, edit, delete with confirm. Test: add, edit, delete, reload. Note:
- [ ] 9.5 Arabic text, tests and activity log entries for the Maintenance actions. Test: team and data-manager checks pass; new checks added to tests/settings-check.js. Note:
- Out of scope for now: unit register for 50 buildings and 500+ units, tenant portal, rent (HANDOFF item 3/4).

### Phase 8: finish
- [ ] 8.1 Full test run: all server tests, all browser checks, layout-check (156 cases), 3D checks on a real PC. Note:
- [ ] 8.2 Written test report for the client (what was tested, what was not). Note:
- [ ] 8.3 Version 4.2.0 (new features, MINOR), CHANGELOG, HANDOFF, ERP.v4.4.0.zip. Note:

## 8. Known risks
- [Certain] The 3D scene has never run on a real GPU; steps 5.x cannot be proven in a sandbox.
- [Certain] The midnight backup needs the server running at 00:00.
- [Likely] Auto-save and role changes can clash with the "second window must reload" rule; handle it in 1.3 and 2.4 with the existing conflict warning.
- [Likely] Photoreal output like the reference pictures is not possible with code-built 3D; the goal is a clean, realistic-style model.
- [Guessing] Fully automatic 2D-to-3D from any photo or PDF will not be reliable.


## Update 14-15 Dec 2026 (account B, v4.5.4)
- [x] Apexgrid voice + chat assistant (small talk, typo tolerance, ERP help, item/stock/accounts commands)
- [x] 2D to 3D builder (bim-builder.js)
- [x] ZAK Corp forms: Material Requisition, Payment Voucher, NEW Receipt Voucher; old company logo removed
- [x] Accounts Suite (receipts, journal, ledger, trial balance, P&L, balance sheet, bank reconciliation, aging, VAT)
- [x] Stock Items Register (many products with quantity)
- [x] Login: right-side panel, logos, About us, Forgot password (+ tools/reset-password.js)
- [x] Fonts bundled (Inter, Poppins)
- [ ] Login and home background: waiting for the owner's REAL photos
- [ ] Mobile Field App (PWA): waiting for the owner's answer
- [ ] tests/layout-check.js after the font change (it timed out finding [data-deck="progress"]; cause not found yet)
- [ ] Phone layout of main screens, Arabic text for new modules, make-demo.js, two PDFs

## Update 16 Dec 2026 (v4.5.5)
- [x] Login page like the owner's picture
- [x] Installable app (PWA)
- [ ] Field mode screen for site staff
- [ ] Home page background (real photo)
- [ ] Real phone install test over https


## Owner-approved additions — Workforce and company assets (18 Dec 2026)

| ID | Requirement | Acceptance condition |
|---|---|---|
| R36 | Workforce Management tab | Add without removing any of the 12 original tabs; distinguish salary employees, contractors/subcontractors and daily-wage workers. |
| R37 | Daily wage and contractor values | Capture trade/category, daily rate, days worked and calculated payable estimate; capture contractor contract value. Full date-wise attendance and payment approval still required. |
| R38 | Tools, Machinery & Vehicles tab | Add as a new tab; register tools, machinery and vehicles, preserving all existing UI and Command Centre layout. |
| R39 | Owned vs rented assets | Capture ownership; for rented assets require supplier, rental start, expected return and positive rate; capture actual return and returned status. |
| R40 | Photos | Allow photo upload for workforce and asset records; resize before saving and retain through backups. |
| R41 | Permanent unique code | Exactly three letters plus three digits; server-generated; no `000`; never reused or overwritten; archived records retain codes. Current class prefixes: EMP, CON, LAB, TOL, MAC, VEH. Each prefix has at most 999 codes under the approved six-character rule. |
| R42 | Dashboard and tab preservation | No Dashboard/Command Centre layout, font or panel changes; preserve all existing tabs and features. |
