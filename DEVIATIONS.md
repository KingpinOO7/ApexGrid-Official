## D-4110-1 — 29 Dec 2026

- **Rule affected:** change shared files as little as possible.
- **Rationale:** the preview has to run between choosing the file and applying it.
- **Implementation:** marked `B 4.11.0` lines in app-core.js and boot.js.
- **Impact:** every file upload now needs one more tap. Google Sheet sync is unchanged. iPhone not tested.
- **How to undo:** remove the import-preview.js boot line.

## D-4100-1 — 29 Dec 2026

- **Rule affected:** change shared files as little as possible; screenshots after every step.
- **Rationale:** status rules were written in several shared files and had to use one source.
- **Implementation:** marked `B 4.10.0` lines; new `work-status.js`.
- **Impact:** phone run not done. Cancelled items still lower Stages work-item averages.
- **How to undo:** use the 4.9.0 zip (saved new statuses would show as In Progress).

## D-490-1 — 29 Dec 2026

- **Rule affected:** send screenshots after every step; never call a feature finished without a test or screenshot; change shared files as little as possible.
- **Rationale:** The owner asked to keep implementing and run the full testing at once later.
- **Implementation:** no browser run or screenshots for 4.9.0; hooks in `public/js/storage.js`, `public/js/theme.js`, `public/index.html`.
- **Impact:** Both items are marked [~] until the browser and iPhone checks.
- **How to undo:** remove the json-merge.js script tag (saving then behaves as before) and the `system` theme mode.

# ApexGrid v4.8.0 — deviations and verification limits

Date: 18 Dec 2026

## Completed source changes

- The v4.5.20 source archive was unpacked and its incorrectly named inner folder (`apexgrid_v4519_work`) was replaced with the release folder name `ApexGrid_v4_5_21` in the final archive.
- Current version metadata, README title, continuation pointer and service-worker cache version now identify v4.5.21.
- Added the requested company-name fallback (`ZAK Corp`) for printed forms.
- All displayed 5D monetary costs use three decimal places in OMR.
- Added responsive wrapping for the 2D → 3D Builder action on narrow screens. No dashboard panels were moved, resized or reordered.
- Added `public/favicon.ico`; the source package previously had no root favicon resource. The server test confirms `GET /favicon.ico` returns HTTP 200 with an icon content type.
- Removed sample project details, progress, milestones, material examples, engineer visits, budget, site staff, sign-offs, compliance examples, workforce rows and sample requisition details from fresh-install defaults. Existing saved project data is not deleted. The generic reference 3D model remains as a product template, not a saved project record.

## Browser and screenshot deviation

- Genuine desktop and phone screenshots were not captured. The available Chromium browser was blocked by the execution environment for both local server URLs (`localhost` / `127.0.0.1`) and local `file://` pages with an organization policy page. Playwright is not installed; an attempted temporary package invocation timed out.
- Consequently, physical-device rendering, the actual phone button visibility, live browser console output, Arabic/RTL rendering and A5 print preview remain unverified. No substitute or fabricated screenshots are included.

## 404 investigation limit

- The source archive did not include a root `public/favicon.ico`, although browsers commonly request `/favicon.ico`. The file is now present and the HTTP route is verified to return 200.
- Because the browser could not load the app in this environment, the reported console 404 could not be captured and matched to its original URL. The favicon request is the identified missing root resource and has been repaired; if the reported 404 was a different URL, a real browser console/network log is still needed to identify that separate request.

## Not performed

- No GitHub push, production deployment, production data migration or destructive data reset was performed.
- Existing user data is intentionally preserved; only defaults used when creating a fresh project/install were cleaned.
- Production security review and production-like backup/restore drill remain outstanding.

## D-4522-1 — 19 Dec 2026

- **Rule affected:** "Do not change layout, DOM ids" and "Never call a feature finished without a test or screenshot".
- **Rationale:** The owner asked (many times) to remove the duplicate text block above the A5 Material Requisition preview, so entries show directly on the A5 sheet.
- **Implementation:** `public/index.html` (class `erp-dup-hide` on three elements), `public/css/release-4-5-22.css`. Elements and ids were not deleted, only hidden.
- **Impact:** The page above the A5 preview is shorter. Scripts that fill those ids still run. Not tested on a real phone.
- **How to undo:** remove the `erp-dup-hide` classes or the stylesheet link.

## D-4522-2 — 19 Dec 2026

- **Rule affected:** 4.5.21 report claim "fresh-install defaults contain no sample records".
- **Rationale:** A real browser run showed three sample vouchers on a fresh install (4.5.21 report missed them). Not a new deviation, a correction.
- **Implementation:** `seedDefaultLedger()` now returns before creating vouchers.
- **Impact:** Installs that already saved the sample vouchers keep them until the owner voids or removes them.
- **How to undo:** remove the added `return;` line.

## D-460-1 — 23 Dec 2026

- **Rule affected:** "Do not change layout, DOM ids" (building dropdown) and "No demo data on a fresh install".
- **Rationale:** The owner asked for no building at all on a fresh install. The code reserves id b1 and unprefixed keys for the first building, so a hidden reserved slot is used instead of removing it.
- **Implementation:** `team.js` `buildings()` returns the first building as a placeholder named "No building yet" until it has data; `/api/buildings` hides it; the first added building takes b1.
- **Impact:** The header dropdown shows "No building yet" until the first building exists. Data written to b1 before a building is added becomes the first building (never overwritten). Not tested with a real second device.
- **How to undo:** restore the old `buildings()` line in `team.js`.

## D-460-2 — 23 Dec 2026

- **Rule affected:** "Shared files: change as little as possible".
- **Rationale:** The Excel reader had to run inside the existing upload.
- **Implementation:** 3 marked lines in `app-core.js`; all logic is in the new `smart-excel.js`.
- **Impact:** A fault in the new reader is caught and logged; the old readers still run first.
- **How to undo:** remove the 3 `B 4.6.0` lines.

## D-470-1 — 23 Dec 2026

- **Rule affected:** "Do not change layout, DOM ids" and "3D controls".
- **Rationale:** The owner asked for the tab controls on the left and the assistant at the bottom-right, and for a more realistic project building.
- **Implementation:** `release-4-7-0.css` (above 760px only), `sidebar-nav.js` (adds Menu and Sign out buttons), `bim3d-realism.js` (extra meshes inside each level group; neighbour material tint).
- **Impact:** The nav rail is on the left (right in Arabic). Dashboard panels, DOM ids and 3D controls are unchanged. Not tested on a real phone or a real GPU (shadows, reflections).
- **How to undo:** remove the stylesheet link, the two boot lines and the three `B 4.7.0` hook lines.

## D-470-1 — 23 Dec 2026

- **Rule affected:** "Do not change layout, DOM ids, 3D controls".
- **Rationale:** The owner asked for the tab controls on the left (like his concept picture 1), the assistant in the bottom-right corner, and a more realistic 3D building.
- **Implementation:** CSS in `release-4-7-0.css` moves the rail; `sidebar-nav.js` adds two buttons to the rail; `bim3d-realism.js` adds meshes to the existing level groups. No id was renamed or removed. No 3D control was changed.
- **Impact:** The right-side rail is gone on screens wider than 760px. The extra 3D meshes cost some drawing time on weak phones. Not tested on a real phone.
- **How to undo:** remove the `release-4-7-0.css` link, the two boot lines and the 3 `B 4.7.0` hook lines.

## D-480-1 — 26 Dec 2026

- **Rule affected:** layout and panel rules; "Company name from Setup" (header only); earlier "retain voice".
- **Rationale:** The owner's 23 Dec redesign prompt gave design freedom and asked for a text chatbot, and the owner asked for "ApexGrid" only next to the logo.
- **Implementation:** release-4-8-0.css, cc-intel.js, header hooks. Voice buttons are hidden by CSS; their code remains. The "Current Ongoing Tasks" panel is hidden and shown as a tab.
- **Impact:** Forms and prints still use the Setup company name. Phone layout of the new panels needs a real-phone check.
- **How to undo:** remove the release-4-8-0.css link and the cc-intel.js boot line.

## Known open items after 4.5.22

- Arabic covers about 300 phrases; many panels and the newer tabs are still English.
- Server-side writes to the main project state (requisition approval, stock issue, field updates) can leave the open page with an old version; the next save then fails with "Updated by another user". Needs a refresh-after-write design.
- Not tested: real phone, real GPU, A5 print of every form, company name from Setup on every form, real authenticator app.
