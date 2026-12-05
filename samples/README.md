# Sample files

Synthetic data made by `tools/make-test-data.cjs` (fixed seed). Every company, customer, product, code and figure is
invented. Use them to try the dashboard and to show a bug.

| File | What it is | Where to load it |
|---|---|---|
| `compiled-data-synthetic.xlsx` | September 2026: Monthly FC, CDP, Daily FC and Dispatch lines | Data page: drop it in the box |
| `item-master-source-synthetic.csv` | The item master: category, size, yield, packing | Data page, with the workbook |
| `customer-master-synthetic.csv` | The customer master: channel, region, depot | Data page, with the workbook |
| `actual-sales-from-dispatch-synthetic.xlsx` | Actual Sales for the same month | Data page, after the workbook |
| `meridian-trade-synthetic.xlsx` | A trade partner's direct sales | Data page: the Meridian box |

Open `dist/Order_Fulfillment_Dashboard.html`, go to **Data**, drop the first three files together, then the sales file,
then the trade file in its own box.
