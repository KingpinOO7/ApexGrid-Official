# ERP continue here — v4.11.0

Current phase: Phase 2 — Inventory, Requisitions, Workforce and Asset Management.
Current working release: ApexGrid v4.8.0 (feature release; not production-ready).

## 4.9.0
- [~] Save merge after server-side changes: `public/js/json-merge.js`, `storage.js` mergeSave. Unit and server tests pass; browser check remaining.
- [~] Theme mode "Phone setting": `theme.js` wantDark. Browser check remaining.

## Next, in this order
- [~] Data Sheet: 10 statuses (4.10.0). Remaining: leave cancelled items out of Stages work-item averages and charts; iPhone check.
- [~] Excel import preview (4.11.0). Remaining: iPhone check, Arabic text.
- [ ] Accounts: contra, sales, purchase, day book.

## Done in 4.8.1
- [x] Assistant text readable in light mode.

## Done in 4.8.0
- [x] Command Centre redesign, KPI cards, intelligence panel, 24-type chart studio.
- [x] 3D quality tiers and environment map (not verified on a phone).
- [x] Voucher note scale fix.
- [~] Marketing images: script in /home/claude/mk/cap.py (not part of the app).

## Pending from the 23 Dec redesign prompt
- [ ] Field app offline test and sync; concept screens per tab; OS theme detection; second 3D pass after a device test.

## Done in 4.7.0
- [x] Tab controls on the left rail (expandable), Sign out at the bottom, Arabic mirrors.
- [x] Assistant in the bottom-right corner.
- [x] 3D: project building detail, quiet grey neighbours.

## Done in 4.7.0
- [x] Left-side tab rail with Menu (names) and Sign out; assistant in the bottom-right corner.
- [x] 3D realism layer: detailed project building, quiet grey neighbours.

## Done in 4.6.0
- [x] No building on a fresh install (hidden reserved first slot; first building takes b1).
- [x] Smart Excel reader for unknown templates (English/Arabic), with a read report.
- [x] Reset tool with automatic backup (`reset-data.bat`, `reset-data.sh`).
- [x] Tests for all three.

## Pending
- [ ] Concept screens (owner's 10 pictures), one at a time: Floors table + exploded 3D, Stages Kanban with approval gates, Timeline Gantt with critical path, Inventory cards + ledger, Accounts tree + voucher list. Plan each first. Do not copy the pictures' made-up numbers or dollars.
- [ ] 3D: check balconies, shadows and glass reflections on a real device GPU.
- [ ] Concept screens (owner sent 10 images): Floors table + exploded 3D, Stages kanban with gates, Timeline Gantt, Inventory KPI view, Accounts tree + voucher list. One plan per screen, real data only, OMR 3 decimals.
- [ ] 3D: check shadows and reflections on a real phone GPU; add a user-visible quality switch if slow.
- [ ] Master prompt gap list (owner's 23 Dec prompt): comprehensive Data Sheet work catalogue (about 37 categories), 10-value status dropdown with consistent progress, weighted progress roll-up, import with column mapping / preview / duplicate detection, Documents module, floor-level unit editor, drawing-to-3D review workflow, workforce attendance and payroll depth, asset rental / maintenance / fuel, Arabic coverage, server-side permission audit. Plan first, then step by step.
- [ ] Owner decision: Data Sheet vs Data Manager naming; Add-user permission lists.
- [ ] Owner decision: packaging (installed app) after the data work.
- [ ] Server-side state rewrite making the next save fail (409): refresh-after-write design.
- [ ] Release gates: real phone, Arabic/RTL full, A5 print of every form, security review (HTTPS, encryption), production backup/restore drill.

## Notes
- `ApexGrid_v1_4_1.zip` (uploaded 23 Dec) is a separate code base and was not used.
- Do not deploy, migrate production data or push to GitHub without explicit authorization.
