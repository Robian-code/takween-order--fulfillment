# Contributing

Thank you for looking. Bug reports, ideas and fixes are all welcome.

## Before anything else: never share real data

The dashboard exists so that sensitive supply-chain files never leave the computer. Please keep it that way here too:

- **Never attach a real file** (dispatch, forecast, sales, item or customer master) to an issue or a pull request, and
  never paste real rows, customer names or codes. Use the files in `samples/`, or make your own with
  `tools/make-test-data.cjs`.
- **No network calls.** The app must not send data anywhere: no APIs, analytics or telemetry. Libraries are inlined in
  the build and checked against `vendor/SHA256SUMS`. A change that adds a network request will not be merged.

## Build and test

Node 22 and Playwright with Chromium.

```
node build.mjs                 # dist/Order_Fulfillment_Dashboard.html
node tests/e2e.cjs             # the end-to-end suite
node tools/gates.cjs G1 G2 G3  # quick: build, offline and privacy, encryption
node tools/gates.cjs           # all six release gates (about 90 minutes)
```

Every test makes its own synthetic files from a fixed seed, so results are the same on every machine.

## Making a change

1. Open an issue first for anything larger than a small fix, so we can agree on the approach.
2. Keep the app a single offline file. The source is `src/app/*.js`, joined in filename order by `build.mjs`.
3. Add or update a test in `tests/` that fails without your change and passes with it.
4. Run at least the quick gates and the suites your change touches. Say in the pull request what you ran.
5. Describe what changed and why, in plain words, with a screenshot for anything visible.

## Good first contributions

- A bug you hit with the sample files, with the steps to see it.
- Clearer wording on a page, in the guide or in this README.
- A test for a case that is not covered yet.
- Firefox or Safari checks: the tests run on Chromium only.
