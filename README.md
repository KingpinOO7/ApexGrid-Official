# ApexGrid v4.11.0 (Construction ERP by ZAK Corp)

## New in 4.0.0: sign-in, many buildings, task assignment

**Upgrading from 3.x:** close the old app, then copy its `data`, `backups` and `lib` folders into this folder. Your existing project becomes the first building. Keep the old folder until you have checked the new one.

**First start:** run `start.bat` on the main PC and create the Owner account. A fresh install opens with an empty project: no sample construction progress, material records, workforce, sign-offs, compliance entries or budget are preloaded. Then:
1. **Buildings** tab: add each building (floors, flats per floor, ground shops, location, budget). Switch buildings with the list in the top bar.
2. **Users** tab: add each person with a role and the buildings they may open.
3. **Tasks** tab: assign a task to one or several users, with priority, due date and floor or flat. Assigned users update the status and add notes.

**Other computers on the office network:** run `start-network.bat` instead, allow it in the Windows firewall prompt (private networks only), and open `http://MAIN-PC-IP:8080` on the other computers. The connection is plain HTTP: use it only on a trusted office network. Never open it to the internet.

| Role | Can do |
|---|---|
| Owner (all buildings) | Everything, including users, buildings, company profile and backups |
| Owner (some buildings) | Everything inside those buildings, including accounts |
| Site Engineer | Edit building data, create and assign tasks |
| QA/QC, Storekeeper | Edit building data as their role allows on screen, update their own tasks |
| Viewer | Read only; may update the status of tasks assigned to them |

**Limits to know**
- The server enforces sign-in, building access, read-only Viewers, Owner-only accounts, and task and user rights. The finer rules between Site Engineer, QA/QC and Storekeeper are enforced on screen only.
- If two people edit the same building at the same moment, the second save is refused and that person is asked to reload; their last change must be typed again.
- The 3D model is still the fixed 9-level reference building; it does not take the shape of other buildings.
- Ground floor shops appear in the floor title only; they are not tracked one by one.
- The Arabic/English and 12/24-hour choices are saved with the building, so they are shared by its users.
- Restoring a backup restores all buildings and tasks. User accounts are not inside backups: copy `data/auth` separately.
- Forgot the only Owner password: close the app, rename `data/auth/users.json`, start again and create a new Owner (then add the other users again).

## First-time setup (once)
1. Install Node.js LTS from https://nodejs.org
2. Double-click `get-libs.bat` (needs internet once). It saves the 3D, chart and Excel libraries into `lib/`. After that the app works with no internet.

## Run it every day
- Windows: double-click `start.bat`. Mac/Linux: `./start.sh`.
- The browser opens http://localhost:8080. Keep the black window open while you work.
- A small chip at the bottom-left shows where your data is saved. Green = saved on the server. Amber = "Browser-only" (the server is not running, do not rely on it).

## Dashboard and Data Manager (v3.0.0)
- The dashboard fits the screen without scrolling. Switch chart groups with the tabs under the 3D model.
- Data Manager (database icon in the side rail) replaces Google Sheets: edit data, add your company logo, see change history, make and restore backups.
- The "actual" progress line gains one point for each day the app is opened.

## Google Sheet Import (optional)
Data Manager > Google Sheet Import. Share the sheet as "Anyone with the link: Viewer", paste the tab's address, check the column matching and preview, then import. It is a one-time copy each time you press it; nothing is written back to Google. Stage task sheets can have one row per floor and work item, or a Floor column with one column per work item (names must match the ERP's). While link sharing is on, anyone who has the link can read the sheet; turn it off afterwards if needed.

## Folder map
| Path | Purpose |
|---|---|
| `server.js` | Local server and data store. No packages to install. |
| `team.js` | Sign-in, permissions, buildings, tasks. |
| `public/js/auth.js`, `team.js` | Sign-in screen; building, task and user screens. |
| `public/index.html` | Page structure only. |
| `public/css/base.css`, `theme.css` | Styles and Day/Night/liquid-glass theme. |
| `public/js/boot.js` | Starts the app safely: loads saved data first, then the files below, shows errors. |
| `public/js/storage.js` | Saves to the server. Warns if two windows edit at once. |
| `public/js/app-core.js` | State, rendering, 3D view, Google Sheets sync. |
| `public/js/accounting.js` | OMR double-entry ledger engine. |
| `public/js/muscat-erp.js` | Accounts UI, backup/restore, Excel importer glue. |
| `public/js/overview-charts.js` | Dashboard overview charts. |
| `public/js/i18n-ar.js` | Arabic translation. |
| `public/js/cockpit.js`, `css/cockpit.css` | One-screen dashboard. |
| `public/js/data-manager.js` | Data Manager. |
| `public/js/theme.js` | Auto Day/Night. |
| `public/storage-check.html` | Small page to test that saving works. |
| `lib/` | Third-party libraries (filled by `get-libs.bat`). |
| `data/` | Your live data (created on first save). **Back this folder up.** |
| `backups/` | Automatic daily backups (last 30 kept), manual backups, safety copies before restore or reset. |
| `tests/` | Automated tests. |

## Why the file no longer "opens differently each time"
Data lives in `data/`, not inside each browser. Chrome, Safari and any other browser on the same server see the same information. Each save is written to a temporary file and then swapped in, and the previous copy is kept, so a crash cannot leave a half-written file.

## Safety behaviour
- Two windows editing at once: the second one to save is refused and shows a red "Reload" warning, so newer data is never silently overwritten.
- Setup > Reset to Baseline takes a backup first. Restore from Data Manager > Backups.
- Closing a tab with an unsaved write pending shows a browser warning.
- Theme choice stays per browser (it is a device preference, not project data).

## Tests
- `npm test` (or `node --test tests/server.test.js tests/get-libs.test.js`): server, store, backups, restore, downloader.
- `node tests/browser-check.js`: drives real Chrome through the app (needs Playwright installed).

## Limits (be honest with clients)
- No login yet. The server listens on this computer only. Do not expose it to a network until login exists.
- One company per server. Not multi-tenant.
- The 3D view and Excel import need the files in `lib/`. They have not been tested here (no libraries were available).
