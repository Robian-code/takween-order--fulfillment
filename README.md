# Order Fulfillment Dashboard — 180 Takween Solutions

A single-file, offline HTML dashboard for order fulfillment in a fresh-food supply chain: Monthly FC, CDP, Daily FC and
Dispatch, with Actual Sales, a trade partner's direct sales and item / customer masters on top.

- **Private by design.** Every file is read and analysed in the browser. The app sends no data anywhere: no external
  APIs, no analytics, no telemetry. The libraries it uses are inlined in the build, so it runs fully offline.
- **One file.** `dist/Order_Fulfillment_Dashboard.html` is the whole app. Open it in a browser and load your files on the
  Data page.
- **Synthetic data only.** Every test makes its own files from a fixed seed (`tools/make-test-data.cjs`,
  `tools/synth.js`, `tools/make-partner.cjs`). The company, customers, item codes and figures in them are invented.

![The Overview page on the sample data](docs/screenshots/overview.png)

## Try it in two minutes

1. Download `dist/Order_Fulfillment_Dashboard.html` and open it in Chrome or Edge. Nothing to install, no account.
2. Download the files in [`samples/`](samples/) (synthetic data). See [input files and columns](docs/input-files.md) to prepare your own.
3. On the **Data** page, drop the workbook and the two masters together, then the sales file, then the trade file in its
   own box. Every page fills in.

## What it does

- Fulfillment, attainment, FC accuracy and coverage at a deviation level you choose, with the formulas editable.
- Pages by channel, category, size, depot, customer and SKU; trend, forecast quality and root-cause views.
- Actual Sales against Dispatch (Plan vs Sales), with a yield check per item code.
- A trade partner's direct sales on their own page, never mixed into the KPIs.
- Item and customer masters with a cleaning tool; depot clean-up rules.
- Dates by day, week or month; month chips that merge months; a midnight rule for loads after 12 am.
- Excel export (full report, row-level data with the month as counted, sales lines), screenshots and an email builder.
- An Executive file: a password-locked export of summarised figures with its own pages, slicers and visuals.
- Sign-in with roles, file encryption and a read-only lock.

| Trade products | The Executive file |
|---|---|
| ![Trade products](docs/screenshots/trade-products.png) | ![The Executive file](docs/screenshots/executive-file.png) |

## Build and test

```
node build.mjs                      # writes dist/Order_Fulfillment_Dashboard.html
node tests/e2e.cjs                  # the end-to-end suite (Playwright + Chromium)
node tools/gates.cjs                # the six release gates (see GATES.md)
```

The tests need Node 22 and Playwright with Chromium.

## Contributing and security

Issues and ideas are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Never attach real files; use `samples/`.
Report a security problem privately: see [SECURITY.md](SECURITY.md).

## Licence

The app's own code is released under the [MIT License](LICENSE).

## Third-party code

The libraries in `vendor/` and the fonts are used under their own licences; see `src/notices/` and `src/fonts/`.

## Compatibility

`tests/compat-v213.cjs` opens data saved by an earlier version (v2.13.0) in this build. That build is kept in
`tests/fixtures/Order_Fulfillment_Dashboard_v2.13.0.html`, so the test needs nothing from outside the repository.

The name and logo are 180 Takween Solutions'. The products, channels, depots, customers, item codes and figures are
invented; the repository holds no real data.
