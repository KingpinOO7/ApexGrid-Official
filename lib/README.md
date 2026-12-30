# lib/ - local copies of third-party libraries

Put the library files here so the app never depends on the internet. The server serves them at `/lib/...`.

Needed (use the same versions your app currently loads from cdnjs/jsdelivr):
- `three.min.js` (Three.js, MIT)
- `chart.umd.min.js` (Chart.js, MIT)
- `xlsx.full.min.js` (SheetJS community edition)

Then in `public/index.html` use `<script src="/lib/three.min.js"></script>` etc.
Check each library's licence text and copy it into `THIRD_PARTY_NOTICES.md`.
