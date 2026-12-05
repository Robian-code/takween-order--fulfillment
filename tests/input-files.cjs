// Each section of the input guide uses the column names from its linked sample.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');

const root = path.join(__dirname, '..');
const guidePath = 'docs/input-files.md';
assert.ok(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('](' + guidePath + ')'));
const sections = fs.readFileSync(path.join(root, guidePath), 'utf8').split(/^## /m).slice(1);
const samples = [
  'compiled-data-synthetic.xlsx', 'item-master-source-synthetic.csv', 'customer-master-synthetic.csv',
  'actual-sales-from-dispatch-synthetic.xlsx', 'meridian-trade-synthetic.xlsx',
];
const linked = [];
for (const section of sections) {
  const [, name] = section.match(/\]\(\.\.\/samples\/([^/)]+)\)/);
  linked.push(name);
  const workbook = XLSX.read(fs.readFileSync(path.join(root, 'samples', name)), { type: 'buffer', sheetRows: 15 });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  const columns = Array.from(section.matchAll(/`([^`]+)`/g), match => match[1]);
  assert.ok(columns.length > 0 && rows.some(row => {
    const headers = row.map(cell => String(cell).trim());
    return columns.every(column => headers.includes(column));
  }), 'Column names do not match the sample header in ' + name);
}
assert.deepEqual(linked.sort(), samples.sort());
console.log('All five linked samples contain the columns listed in the input guide.');
