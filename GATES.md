# Gates: Order Fulfillment dashboard — full-setup check

The acceptance ledger for a release, in the spirit of [unlazy](https://github.com/Leonxlnx/unlazy):
write the gates first, run every check, and report only what the evidence supports.
Each gate is a requirement and the command that proves it. Run them all with:

```text
node tools/gates.cjs            # runs every CHECK in order, stops at nothing, exits 1 if any gate fails
node tools/gates.cjs --status   # lists the gates and their commands without running anything
node tools/gates.cjs G2         # runs one gate
```

G4 and G5 need Playwright and Chromium (`NODE_PATH` pointing at a global Playwright install is enough). G6 needs
`@playwright/cli` (`npm i -D --ignore-scripts @playwright/cli@0.1.22`, or `PLAYWRIGHT_CLI=/path/to/playwright-cli`); set `PW_CHROMIUM` to use an
installed Chromium.
All gates use synthetic data only — never a real export.
Install nothing unread: scan a package, skill or repository before installing it, pin an exact version at least two
weeks old, and install with `--ignore-scripts` (see CLAUDE.md).

- [ ] G1: the single-file build succeeds
  CHECK: node build.mjs
- [ ] G2: offline and private — every library inlined, no external load, no data-carrying network call, no AI API, no analytics, no embedded data; the five bundled libraries match `vendor/SHA256SUMS` (the official npm builds; Chart.js without its source-map comment line; Three.js r170 since v2.11)
  CHECK: node tools/gate-offline.cjs
- [ ] G3: file encryption and the read-only lock (PBKDF2 + AES-GCM, soft-crypto fallback)
  CHECK: node tools/test-softcrypto.cjs
- [ ] G4: end-to-end on synthetic data — the Trend Explorer engine fixtures first (hand-computed values, in browsers at UTC, UTC−10 and UTC+14, then the full synthetic set), then data saved by v2.13.0 opening in this build (browser storage, a saved dashboard, and a protected dashboard with a limited user; the v2.13.0 build kept in tests/fixtures/Order_Fulfillment_Dashboard_v2.13.0.html), then the independent review's findings through the real entry points (tests/review-v3.cjs), then the v3.0.1 speed work (every page the same with the remembered results on and off, tests/speed-v301.cjs), then “Remember my password on this computer” through the sign-in screen (tests/remember-v302.cjs), then the v3.0.3 Meridian direct sales of two species with their size group on the Channel, Depot and Size pages and in the email (tests/meridian-v303.cjs), then v3.0.4's one species left out while the other shows — named with its reason, counted on request, whole-month dates, the email and the tables agreeing (tests/meridian-v304.cjs), then v3.0.5's Dispatch Data view under its three quantity choices, cell by cell against the raw dispatch lines (tests/dispatch-v305.cjs), then v3.0.6's large Actual Sales workbook (synthetic, over 150 MB of cells) through the piece-by-piece reader to the Sales column matching and loaded at the generator's totals, and the Meridian box through the same reader (tests/sales-v306.cjs), then v3.0.7's trays at SKU level — finished-product weight ÷ the item master's Packing, every SKU against sums worked out in the test, the Consumer Pack panel and Excel (tests/trays-v307.cjs), then v3.0.8's masters winning over the files (item master: category, size, product group; customer master: channel, region, depot), the files' values kept and saved, and Plan vs Sales by product, customer and depot against sums worked out in the test (tests/masters-v308.cjs), then the 360 Consumer Pack page — the CP 360 Dashboard carried gzipped and checked, opened from a blob with its own CSP, no sample data, Order Fulfillment untouched (tests/clean-v309, cp-v309.cjs), then every page and theme, measures against the workbook formulas, exports, Dune tools, permissions, no console errors, no network requests
  CHECK: node tests/trend-fixtures.cjs && node tests/compat-v213.cjs && node tests/review-v3.cjs && node tests/speed-v301.cjs && node tests/remember-v302.cjs && node tests/meridian-v303.cjs && node tests/meridian-v304.cjs && node tests/dispatch-v305.cjs && node tests/sales-v306.cjs && node tests/trays-v307.cjs && node tests/masters-v308.cjs && node tests/clean-v309.cjs && node tests/cp-v309.cjs && node tests/cpunit-v3010.cjs && node tests/slicers-v3010.cjs && node tests/diff-v3011.cjs && node tests/packs-v3012.cjs && node tests/glow-v3013.cjs && node tests/hallmark-v3014.cjs && node tests/hallmark-v3015.cjs && node tests/audit-v3016.cjs && node tests/v3017.cjs && node tests/v3018.cjs && node tests/v3019.cjs && node tests/v400.cjs && node tests/v410.cjs && node tests/v411.cjs && node tests/v420.cjs && node tests/v430.cjs && node tests/v440.cjs && node tests/v441.cjs && node tests/v450.cjs && node tests/v451.cjs && node tests/v460.cjs && node tests/v461.cjs && node tests/v462.cjs && node tests/v470.cjs && node tests/v471.cjs && node tests/v472.cjs && node tests/v480.cjs && node tests/v490.cjs && node tests/v500.cjs && node tests/v510.cjs && node tests/e2e.cjs
- [ ] G5: security (strix-style attacks) — hostile text in every uploaded column never runs (XSS) on any page, theme or tool; CSV downloads neutralise spreadsheet formulas; Excel cells are text; no prototype pollution; weak passwords refused; nothing leaves the browser
  CHECK: node tests/security.cjs
- [ ] G6: playwright-cli smoke — Microsoft's agent CLI opens the file (served on 127.0.0.1 only): title and version, every button named, no console errors, no outside request
  CHECK: node tools/cli-smoke.cjs
