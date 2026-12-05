/* Runs the acceptance ledger in GATES.md: every "- [ ] Gn: …" line with a "CHECK: <command>" under it.
 * Run:  node tools/gates.cjs [--status] [G1 G2 …]
 * A gate passes only if its command exits 0. Nothing is marked done in the file; the run prints the evidence. */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), statusOnly = args.includes('--status'), only = args.filter((a) => /^G\d+$/i.test(a)).map((a) => a.toUpperCase());
const lines = fs.readFileSync(path.join(ROOT, 'GATES.md'), 'utf8').split(/\r?\n/), gates = [];
lines.forEach((l, i) => { const m = /^- \[[ x]\] (G\d+): (.*)$/.exec(l); if (!m) return; const c = /^\s+CHECK: (.+)$/.exec(lines[i + 1] || ''); gates.push({ id: m[1], name: m[2], cmd: c ? c[1].trim() : null }); });
const run = gates.filter((g) => !only.length || only.includes(g.id));
if (!run.length) { console.error('No gates matched.'); process.exit(2); }
let fails = 0; const res = [];
for (const g of run) {
  console.log('\n' + g.id + ' — ' + g.name + '\n  $ ' + (g.cmd || '(no CHECK line)'));
  if (statusOnly) continue;
  if (!g.cmd) { fails++; res.push([g.id, 'NO CHECK', 0]); continue; }
  const t0 = Date.now(), r = spawnSync(g.cmd, { cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), out = (r.stdout || '') + (r.stderr || ''), s = Math.round((Date.now() - t0) / 1000);
  // every failed check is printed (so a failure is never hidden behind later "no console errors" lines), then the summary
  const all = out.trim().split('\n'), bad = (x) => /^\s*✗/.test(x), sum = (x) => /^\s*(FAILED )?\d+\/\d+ .*passed\s*$/.test(x);
  const tail = all.filter(bad).slice(0, 25).concat(all.filter(sum), all.filter((x) => !bad(x) && !sum(x) && /Error:|sha256/.test(x)).slice(-3));
  tail.forEach((x) => console.log('  ' + x.trim()));
  const ok = r.status === 0; if (!ok) fails++; res.push([g.id, ok ? 'PASS' : 'FAIL (exit ' + r.status + ')', s]);
}
if (!statusOnly) { console.log('\nGate        Result            Time'); res.forEach((r) => console.log(r[0].padEnd(12) + r[1].padEnd(18) + r[2] + ' s')); console.log('\n' + (res.length - fails) + '/' + res.length + ' gates passed'); }
process.exit(fails ? 1 : 0);
