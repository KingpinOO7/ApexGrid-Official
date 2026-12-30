# ApexGrid v4.7.0 — test report

Date: 23 Dec 2026

## 1. Automated tests (`npm test`)
Result: **156 passed, 0 failed** (151 before, plus 5 new in `tests/release-470.test.js`).
The 5 new tests are source checks: they prove the files and hooks exist. They do not prove the screen looks right.

## 2. Real browser run (Chromium, software graphics)
Measured on a fresh install with an Excel file loaded:
- Desktop 1440x900: tab rail at x 8–56 on the left; assistant button in the bottom-right corner with a 16px margin; dashboard height equals window height (no scroll); all 14 tabs open; clicking a tab closes the expanded menu. [Verified]
- Expanded menu (icons plus names, Sign out at the bottom) is drawn over the page; the page does not move. [Verified, screenshot 2]
- Arabic: the rail moves to the right and the page margin flips. [Verified]
- 1300x760 ("desktop mode" on a phone): rail on the left, no sideways overflow, assistant bottom-right. [Verified]
- 390x844 phone: top row kept, no sideways overflow, assistant bottom-right. [Verified]
- 3D before/after pictures: `evidence/4.7.0/8-3d-before-complete.png` and `8-3d-after-complete.png`. After: window frames, floor-edge bands, gold-outlined site pad, quieter neighbours. [Verified]
Screenshots: `evidence/4.7.0/`.

## 3. JavaScript syntax
`node --check`: 84 files, 0 errors.

## 4. NOT tested
- A real phone and a real GPU. Software graphics draw no shadows and no reflections, so glass reflection and shadows are unchecked.
- Balconies on typical floors: added by code but not visible in the screenshots. Unconfirmed.
- Phone touch use of the Menu button.
- Drawing speed on weak phones with the extra 3D parts.
- The concept screens (Floors, Stages, Timeline, Inventory, Accounts) are not built yet.
