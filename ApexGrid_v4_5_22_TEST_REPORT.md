# ApexGrid v4.5.22 — test report

Date: 19 Dec 2026

## 1. Automated tests (`npm test`)
Result: **138 passed, 0 failed** (130 before + 8 new in `tests/release-4522.test.js`).

What kind of tests these are:
- **Logic tests (about 75):** assistant sentence parser and chat replies, number words, ledger / trial balance / reconciliation, unit conversion, inventory maths, TOTP code, CSV parser. They call functions directly. They never open a screen.
- **Server/API tests (about 45):** start the real server on a temporary database and call it over HTTP: login, roles, buildings, tasks, backups and restore, stock movements, requisitions, workforce codes, favicon.
- **Source-text checks (about 12, 7 of them new):** read a file and check a line exists (for example that the sample-voucher seed returns early). They prove the code was changed, not that the screen looks right.
- **Real browser tests:** NOT part of `npm test`. They are separate scripts in `tests/browser-audit/` (Python Playwright).

## 2. Real browser run (Chromium, this release)
- Desktop 1440x900 and phone 390x844, fresh install, all 14 tabs opened.
- Verified on fresh install: Accounts shows 0.000 everywhere, 3D BOQ budget 0.000, no sample vouchers, no 404 or console error, duplicate MR block hidden, A5 sheet scrolls sideways on phone.
- Screenshots: `evidence/4.5.22/` (desktop and phone: dashboard, accounts, material requisition sheet, assets, users).
- Earlier full run (before the fixes) found the bugs now fixed; its tab sizes and errors are in WORKLOG.

## 3. JavaScript syntax
`node --check` on all JS files: **77 files, 0 errors**.

## 4. NOT tested
- A real phone (touch, keyboard, camera, voice note) and a real GPU.
- Opening Add-user in the browser and ticking Workforce/Assets (the API accepts them; the click path was not run).
- A5 print preview of every form; company name from Setup on every form.
- Arabic on every tab (known to be only partly translated).
- Real authenticator app, HTTPS, encryption, production backup/restore drill.
- The "Updated by another user" banner on a second real device. The filter was added from reading the code, not reproduced with two sessions.
