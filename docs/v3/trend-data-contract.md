# v3.0.0 Trend Explorer: data contract (approved at checkpoint 1, 9 Nov 2026)

**Baseline:** v2.13.0, commit `c6f0c0b`, file sha256 `95a7d99e663d…`, worktree branch `release/v3.0.0`. Code
references point into this worktree. Measurements used synthetic data only: the repo generator, `make(dir, 15000)`,
gives 27,168 operational rows plus synthetic sales and Meridian files.

## A. Calendar

### A1. Timezone
- **Dates are stored as calendar strings** (`YYYY-MM-DD`). `toISO` (`src/app/01_base.js:176`) takes the date as written
  and drops any time of day or zone suffix. Excel serial dates go through `XLSX.SSF.parse_date_code`, which has no
  timezone.
- **No business timezone is named in the code.** The business days are Saudi (Asia/Centralia, UTC+3, no daylight saving)
  by inference only.
- **The explorer will bucket the calendar strings directly.** It uses the existing UTC-safe helpers `addDays`
  (`01_base.js:73`), `daysInMonth` (`:74`) and `isoWeek` (`:71`), never local `Date` getters. A row dated 6 November
  stays in 6 November's day, week and month in every browser timezone.

### A2. Weeks: two conventions already exist (decision needed)
| Convention | Where the code uses it |
|---|---|
| **ISO weeks, Monday to Sunday** (`isoWeek`, `01_base.js:71`) | Trend page weekly table (`01_base.js:794`), Analyze (`60_analyze.js:8`), drill-down by week (`78_drill.js:57`), Dune heatmap (`92_amviz.js:17,32`), hairline cells (`94_hairline.js:172`) |
| **Saturday to Friday** | The weekly Daily FC forecast files and the Compiled Data builder (`44_cbuild.js:7,72–85,210`): "a week starting on another day would sit beside its neighbours" |

**Your decision (checkpoint 1):** the explorer uses **Saturday to Friday** weeks, the planning week of the Daily FC
files. A week is labelled by its Saturday. The existing pages keep their ISO weeks, unchanged. The explorer says
"Week (Sat–Fri)" wherever it shows weeks, so the two are never confused.

### A3. Buckets
- **Day:** the date.
- **Week:** Saturday to Friday. Each week is labelled with its first and last date ("Sat 5 Sep – Fri 11 Sep 2026").
- **Month:** the calendar month ("September 2026").
- **Partial buckets:** when the selected range cuts a week or month, that first or last bucket is marked
  **partial**, with its day count ("partial: 3 of 7 days"; "partial: 24 of 30 days").
- **Days with no rows:** shown as **no data**, never as zero.

## B. Metric catalogue
All operational measures come from `agg` (`01_base.js:297`, via `aggAdd` `:293` and `aggFinish` `:300`). The
formulas are the active ones (`FORM_DEFAULT`, `01_base.js:311`), or your customised ones from the Formulas page through
`evalF`.

- **Deviation grain:** `S.settings.grain`, default `p_s` (product × size). The other levels are `p_s_ch`, `p_s_c`, `p`
  and `all` (`01_base.js:293`).
- **How deviations are taken:** after summing the cell's rows, within each grain key.
- **Rates:** always recomputed from the summed inputs of the cell, never averaged.

| Metric | Formula (default) and code | Numerator / denominator | Unit | Source | Status |
|---|---|---|---|---|---|
| Fulfillment (Daily) | `max(0, 1 − DEV_AF / DFC)`; `DEV_AF = Σ_grain abs(Dispatch − Daily FC)` | DFC − DEV_AF / DFC | % | Dispatch + Daily FC rows (`k:"a"`, `k:"f"`) | actual |
| Attainment | `DISP / DFC` | Dispatch / Daily FC | % | same | actual |
| Dispatch | `Σ a` | — | KG | `k:"a"` | actual |
| Daily FC | `Σ f` | — | KG | `k:"f"` | actual |
| CDP | `Σ cdp` | — | KG | `k:"cdp"` | actual (plan) |
| Monthly FC | `Σ m` | — | KG | `k:"m"` | actual (plan); hidden when "Use Monthly FC" is off |
| Shortfall | `Σ_grain min(0, Dispatch − Daily FC)`, shown as a positive KG | — | KG | Dispatch + Daily FC | actual, **not additive** (B1) |
| Oversupply | `Σ_grain max(0, Dispatch − Daily FC)` | — | KG | same | actual, **not additive** (B1) |
| Forecast accuracy | `max(0, 1 − DEV_FC / CDP)`; `DEV_FC = Σ_grain abs(Daily FC − CDP)` | CDP − DEV_FC / CDP | % | Daily FC + CDP | actual |
| Bias | `(DFC − CDP) / CDP` | Daily FC − CDP / CDP | % | Daily FC + CDP | actual |
| Monthly Fulfillment | `DISP / CDP` | Dispatch / CDP | % | Dispatch + CDP | actual |
| Actual sales | `sagg(rows).q` in the sales unit (`01_base.js:1254`, `salesQ` `:1230`) | — | KG (setting) | Sales file (`S.sales`, `salesView` `:1239`) | actual |
| Budget achievement | `sales q / Σ budget q × monthFactor` (`budSum` `:1253`, `monthFactor` `:1252`) | sales / prorated budget | % | `S.budget`, monthly by major channel | actual where a budget file is loaded (none in the synthetic set); prorated by days in month |
| Meridian sales | `Σ kg` of eligible Meridian rows (`mtRows`, `96_meridian.js:63`) | — | KG | Meridian file (`S.mt`) | actual, per invoice date |
| Meridian 1:1 proxy | CDP = Daily FC = Dispatch = the month's net KG (`mtMonthly`, `96_meridian.js:83`) | — | KG / % | `S.mt` | **modeled**, monthly only, never mixed into the actual measures |

A zero denominator shows "—" (unavailable), as the dashboard does today. A valid zero, such as 0 KG dispatched on a
day that has Daily FC, stays 0 %.

### B1. What adds up, and what does not (measured on the synthetic set, September)
| Measure | Month | Sum of days | Sum of customers | Sum of product × size |
|---|---|---|---|---|
| Dispatch KG | 1,149,843 | 1,149,843 | equal | equal |
| Daily FC KG | 1,228,120 | 1,228,120 | equal | equal |
| Shortfall KG | 90,712 | **138,270** | **123,538** | 90,712 |
| Oversupply KG | 12,435 | **59,993** | **45,261** | 12,435 |

**Why:** the dashboard nets over- and under-dispatch within each product × size over the whole selection. A day short
and the next day over cancel out in the month. Each day, or each customer, keeps its own gap.

**Rule (approved at checkpoint 1):**
- Every cell (a group × bucket) is recomputed with the dashboard's own formula on that cell's rows. It equals what the
  dashboard shows for the same filters and dates.
- Volumes (KG of Dispatch, Daily FC, CDP, Monthly FC, sales, Meridian) add up from day to week to month, and from child
  to parent. The fixtures prove it.
- Rates and the deviation measures (shortfall, oversupply, DEV) are recomputed per cell and never summed. The table
  marks them "not additive". The fixtures prove each cell equals the dashboard for that cell.
- They do add up across groups that split the grain key (product × size by default).

## C. Support matrix (metric × dimension × grain)
**Key:** ✓ supported · ◐ shared-grain context only (shown at the grain the source has, labelled) · ✗ unavailable.

| Metric \ Dimension | Total | Product | Category | Item source | SKU | Size | Product group | Customer | Channel | Region | Depot | Reason code |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dispatch, Daily FC, Fulfillment, Attainment, Shortfall, Oversupply | ✓ | ✓ | ✓ | ✓¹ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓² |
| CDP, Monthly FC, FC accuracy, Bias, Monthly Fulfillment | ✓ | ✓ | ✓ | ✓¹ | ✓ | ✓ | ✓ | **✗³** | ✓ | ✓ | ✓ | ✗ |
| Actual sales | ✓ | ✓ | ✓ | ✓⁴ | ✓ | ✓ | ✓ | ✓ (sales customer) | ◐ major channel only | ✓ | ✓ | ✗ |
| Budget achievement | ✓ | ✓⁵ | ✓⁵ | ✗ | ✗ | ✗ | ✗ | ✗ | ◐ major channel | ✓⁵ | ✓⁵ | ✗ |
| Meridian sales (actual) | ✓ | ✓ | ✓ | Trade/Imports only | ✗ | ✓⁶ | ✓⁶ | ✓ | ✓ | ✓⁶ | ✓⁶ | ✗ |
| Meridian 1:1 proxy (modeled) | ◐ monthly | ◐ monthly | ✗ | Trade/Imports only | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

| Grain | Operational | Sales | Budget | Meridian sales | Meridian proxy |
|---|---|---|---|---|---|
| Day | ✓ | ✓ | ◐ prorated (day share of the month) | ✓ | ✗ |
| Week | ✓ | ✓ | ◐ prorated | ✓ | ✗ |
| Month | ✓ | ✓ | ✓ | ✓ | ✓ |

Notes:
1. Needs the item master's Source column (`41_source.js`). Without it every row is "(not set)".
2. Reason codes split the fulfillment delta only (`fdCalc`). Each code's KG and % of Daily FC, for the delta measures.
3. CDP and Monthly FC rows carry one placeholder customer (observed cardinality 1). By customer, these show the total
   as shared context, labelled, or are left out.
4. The sales file's own Source field (`srcg`).
5. Only where the budget file carries that field (`dimUsed`, `01_base.js:1239`). The synthetic set has no budget file,
   so budget achievement is **unavailable** in every test until one is generated.

## D. Dimension catalogue (observed on the synthetic set)
| Dimension | Field | Cardinality (Dispatch / Daily FC / CDP / Monthly FC) | Unknown or unmapped shows as |
|---|---|---|---|
| Total | — | 1 | — |
| Product (species) | `p` | 2 / 2 / 2 / 2 | "(blank)" |
| Category | `c` | 3 / 3 / 3 / 3 | "(blank)" |
| Item source | from the item master Source (`41_source.js`) | 4 | "(not set)" / "(not in item master)" (`SRC_NOT`, `IM_NONE`) |
| SKU | `sku` + `desc` | 73 / 73 / 74 / 74 | "(blank)" |
| Size (HO/WR) | `s` | 18 / 18 / 19 / 19 | "(blank)" |
| Product group | `g` | 5 / 5 / 5 / 5 | "(blank)" |
| Customer (BP) | `bp` (+ customer master name) | 41 / 41 / **1** / **1** | the code when no name; "(blank)" |
| Channel | `ch` | 7 / 6 / 7 / 7 | "(blank)" |
| Region | `rg` | 1 / 1 / 2 / 2 | "(blank)" |
| Depot | `dp` | 5 / 4 / 4 / 4 | "(blank)" |
| Reason code | `fdCalc` codes | about 12 | "Other reasons (n)" |
| Sales: major channel, salesperson, sales customer | `ach`, `sp`, `cu`/`cun` | from the sales file | "(blank)" |

At real volume, SKU and customer reach the hundreds. The table therefore renders in bounded pages, and the chart shows
the top N plus "Other".

## E. Orvex
- **One Orvex KPI**, as everywhere today.
- **With the item master Source loaded:** TAKWEEN-own and Trade/Imports drill-downs by item source (`xs`), as the
  Overall Summary's combined view does (`96_meridian.js`, `97_sourceview.js`). Without it, no split.
- **Meridian:** Orvex rows are never Trade direct (the Meridian eligibility excludes TAKWEEN products and the workbook
  overlap).
- ⁶ **v3.0.3:** Meridian rows imported from v3.0.3 carry the size group (HO Size Range, as the workbook's HO/WR Size), the
  product group (Sub Group Prd), the depot (Channel Minor, through the workbook's depot map) and the channel region
  (`mtDim`, `96_meridian.js`); a row imported earlier groups as "(not in the Meridian file)" until the same file is loaded
  again. SKU stays ✗: the Meridian item codes are not Ledgra's. The overlap rule is now "the same sale" (product, day,
  customer code, KG) by default; the v2.0 product-month rule is a setting (`S.settings.mtOverlap`).

## F. Performance budget (proposed)
| Step | Target | At what volume |
|---|---|---|
| Regroup or re-bucket (change grain, group or metric) | under 500 ms | 5× the synthetic set (about 136,000 rows) |
| First render of the explorer | under 2 s | same |
| Measured on | this container's headless Chromium (slower than a mid-range laptop); laptop figures UNVERIFIED | |

## G. Plan for Phases 3–9 (one commit per step)
3. **Engine** (`src/app/99a_trend.js`, pure, no DOM):
   - `trendCells(rows, {grain, group1, group2, metric})` builds each group × bucket, recomputed with `aggStart`,
     `aggAdd` and `aggFinish`, carrying the states actual / modeled / unavailable, partial and no data;
   - sales and Meridian through their own paths;
   - role scope applied before (the slicer path `filterRows` / `slice`);
   - fixtures with hand-computed values (`tests/trend-fixtures.cjs`, run in a page). **Checkpoint.**
4. **UI:** a new page, "Trend Explorer" (approved: Performance group, beside Trend; Trend stays as it is). It has:
   - the executive strip;
   - the controls (presets plus any range; Day / Week / Month; a group and an optional second group);
   - a top-N chart with "Other" (Chart.js, as on other pages);
   - a searchable, sortable, paged table.
5. **Integration:** "Open in Trend Explorer" with the current filters from Trend, Overview, the Decision Room and
   Executive 3D; the state kept in `S.settings` and per-browser `ls`.
6. **Compare:** the preceding equal window (`hlPrevRange`, `94_hairline.js:128`) and matched days (as in the Decision
   Room); coverage flags; the source and denominator per value; drill-down to the contributing rows (`openDrill`).
7. **Export:** Excel of exactly the view (`90_chartxl.js` path), with a test that exported totals equal on-screen
   totals for 3 filter sets, including SKU × customer.
8. **Performance, keyboard, screen readers, themes, phone at 375 px:** benchmarks at 1× and 5×.
9. **Gates 6/6 on the exact file.** A file saved by v2.13.0 opens. Role-scoped drill-downs.

## Decisions at checkpoint 1 (9 Nov 2026)
1. **Weeks:** Saturday to Friday.
2. **Additivity:** each cell is recomputed with the dashboard's formula. Volumes add up; shortfall, oversupply and
   rates are marked "not additive".
3. **Placement:** a new "Trend Explorer" page beside Trend, with Trend unchanged.
4. **Third-party notices, added in v3.0.0:**
   - a Guide section with the full licence texts (SheetJS Apache-2.0, Inter OFL, TeX Gyre Adventor GUST, and the MIT
     texts of Chart.js, chartjs-plugin-datalabels, html2canvas, @kurkle/color, Three.js and VengeanceUI);
   - the Skiper UI comment reworded to "inspired by", since no code from it is copied.

## As built (v3.0.0, after the independent review of 9 Nov 2026)
Where the release differs from the text above, this section is what the code does.
1. **Module names.** The engine is `src/app/46_trend.js` (not `99a_trend.js`); the page is `98_trendx.js`.
2. **The kept view.** Period, groupings, measure, top N and Compare are kept in this browser (`of_trx`), not in
   `S.settings`, so one user's view does not travel in the file to another. Dates and slicers are the dashboard's own
   (`S.f`) and are not kept.
3. **Links into the explorer.** Trend, Channel, Category, Size, Depot, Customers, SKUs, Executive 3D and the Decision
   Room carry the button; the Overview does not.
4. **Top N.** Groups are ranked by the base of the measure (Daily FC for fulfillment, CDP for FC accuracy, the volume
   itself for a volume), not by the measure, so a tiny group with a 0% rate does not push a large one off the chart.
   The chart note says which base ranks.
5. **Reason code.** Marked "supported" in C, but it is not a grouping: a reason code belongs to a matched order line
   of the 360° engine, not to a row. The reason codes of the window are listed in the Compare panel, each marked
   recorded or inferred.
6. **Item-master and customer-master attributes.** They work as slicers. They are not offered as groupings.
7. **Sales, budget and Meridian totals.** A group total and the grand total are the sum of their cells (KG adds up, so
   the value equals a recomputation), and budget achievement is recomputed from those sums. Operational totals are
   recomputed from rows, as in B1.
8. **Not reported is not zero (added after the review).** C treats 0 KG of dispatch against a Daily FC as a valid
   zero. That holds up to the dispatch reporting date (the last date with a dispatch row in everything loaded). After
   it the measures that read dispatch (fulfillment, attainment, dispatch, shortfall, oversupply, Monthly Fulfillment)
   show "—" by period, marked "dispatch not reported yet", and are left out of the largest exception. A period the
   reporting date cuts keeps its value and says how many of its days are reported. Range totals stay the dashboard's
   own. A limited user's reporting date is the last dispatch date of their own rows.
9. **Sales without rows, and snapshots (added after the review).** A cell with a budget and no sales row has no
   achievement. A cumulative snapshot is counted on its as-of date: a period that holds only part of its days is
   labelled, and budget achievement is not shown for it.
10. **Meridian and slicers (added after the review).** Meridian rows can be checked on product, category, channel,
    customer and Source. Any other active slicer makes the Meridian measure unavailable, with the slicer's name.
