# Input files

On the Data page, load the compiled workbook and the two masters together. Then load Actual Sales.
Use the separate Meridian box for the trade partner's sales. The links below open synthetic samples.

## Compiled workbook

[Compiled Data sample](../samples/compiled-data-synthetic.xlsx). Include `Date`, `Data`, `Product` and
`Volume` on the same header row within the first 15 rows. Each row's `Data` value identifies Monthly FC,
CDP, Daily FC or Dispatch; `Volume` supplies the quantity.

Optional columns include `BP`, `Channel`, `Depot`, `ItemCode`, `Description`, `Frs/Frz`, `Ho Size Group`,
`Sub Group Prd`, `Channel Region`, `Channel / Depot` and `Depot Group as per DG-Plan` for grouping
and matching. `Weight` and `YIELD` provide the corresponding weight and yield.

## Item master

[Item master sample](../samples/item-master-source-synthetic.csv). Use `ITEM CODE` to match the SKU.
Automatic detection also looks for at least two attribute columns. Choose which attributes to import, for
example `Quality`, `Product Type`, `Packing Type` or `HO Size Range`. Optional matching columns include
`Item Code 2` and `Item Descriptions`; the description can recover a match if a CSV rounded a long code.
Include `Source` to distinguish the company's own products from trade imports.

## Customer master

[Customer master sample](../samples/customer-master-synthetic.csv). Supply one row per customer and a
customer code such as `LN Customer` or `Meridian Code` that matches the workbook. `Customer Name` is an
optional display name. Optional attributes include `Channel - Final`, `Channel Major`, `Channel Region`,
`Depot`, `RSM`, `Area` and `Customer Group`.

## Actual Sales

[Actual Sales sample](../samples/actual-sales-from-dispatch-synthetic.xlsx). For Plan vs Sales, match
`Invoice Date` (or select an as-of date), `Channel Major-2`, a customer (`Customer` or `Customer Name`),
a product (`Product-2` or `Item 2`) and a quantity (`Weight` in product KG or `HO Volume-2` in
HO-equivalent KG). You can supply both quantities.

Optional fields include `Invoice Number`, `Item Description 2`, `Frzn/Frsh`, `CP/ Types`, `HO Size`,
`Amount -SAR 2`, `Channel Region-2`, `RSM` and `Terrotory` (the sample's spelling, used for retail depot).

## Trade partner sales

[Meridian trade sample](../samples/meridian-trade-synthetic.xlsx). Match `Invoice Date`, `Invoice Number`,
`Customer` (code) and `Weight` (net quantity, negative for credits). Supply a recognizable `Product-2`
for the row to count. If the file has no `UOM` column, choose the unit in the import dialog. Only KG
quantities count.

Optional columns include `Sales Order`, `Sales Order Status`, `Item 2`, `Item Description 2`, `Size 2`,
`HO Size Range`, `Sub Group Prd 2`, `Quality-2`, `Frzn/Frsh`, `Customer Name`, `Channel Major-2`,
`Channel Minor-2`, `Channel Region-2` and `Terrotory`. This import uses quantities, so prices are unnecessary.
