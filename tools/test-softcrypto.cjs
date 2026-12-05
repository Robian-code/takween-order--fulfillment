/* Checks src/app/00_softcrypto.js against WebCrypto (byte-for-byte): node tools/test-softcrypto.cjs */
'use strict';
const { webcrypto } = require('crypto'), fs = require('fs'), path = require('path'), vm = require('vm');
const win = { crypto: { getRandomValues: (a) => webcrypto.getRandomValues(a) } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/00_softcrypto.js'), 'utf8'), { window: win, setTimeout, Promise, Uint8Array, Uint32Array, Int32Array, ArrayBuffer, Error, TypeError, Math, Object });
const soft = win.crypto.subtle, ref = webcrypto.subtle, TE = new TextEncoder();
const hex = (b) => Buffer.from(new Uint8Array(b)).toString('hex');
let fails = 0, n = 0; const ok = (name, c) => { n++; if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + name); };
(async () => {
  ok('installed as crypto.subtle', soft === win.TakweenSoftSubtle);
  for (const [pw, iters] of [['Takween#2026', 1], ['Takween#2026', 2], ['a', 1000], ['x'.repeat(70), 3], ['Pässwörd ✓', 50]]) {
    const salt = webcrypto.getRandomValues(new Uint8Array(16));
    const kr = await ref.deriveKey({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, await ref.importKey('raw', TE.encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const ks = await soft.deriveKey({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, await soft.importKey('raw', TE.encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    ok('PBKDF2 ' + pw.length + ' chars × ' + iters, hex(await ref.exportKey('raw', kr)) === hex(await soft.exportKey('raw', ks)));
  }
  const t0 = Date.now(), salt = new Uint8Array(16);
  await soft.deriveKey({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, await soft.importKey('raw', TE.encode('Takween#2026'), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, true, []);
  console.log('    210,000 iterations: ' + (Date.now() - t0) + ' ms');
  for (const len of [0, 1, 15, 16, 17, 31, 32, 100, 1000, 65537]) {
    for (const aadLen of [0, 9, 33]) {
      const raw = webcrypto.getRandomValues(new Uint8Array(32)), iv = webcrypto.getRandomValues(new Uint8Array(12)), aad = webcrypto.getRandomValues(new Uint8Array(aadLen)), pt = new Uint8Array(require('crypto').randomBytes(len));
      const kr = await ref.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']), ks = await soft.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
      const p = aadLen ? { name: 'AES-GCM', iv, additionalData: aad } : { name: 'AES-GCM', iv };
      const cr = await ref.encrypt(p, kr, pt), cs = await soft.encrypt(p, ks, pt);
      const same = hex(cr) === hex(cs), back = hex(await soft.decrypt(p, ks, cr)) === hex(pt), back2 = hex(await ref.decrypt(p, kr, cs)) === hex(pt);
      if (!(same && back && back2) || len === 1000) ok('AES-GCM ' + len + ' bytes, AAD ' + aadLen + ': identical ciphertext+tag, decrypts both ways', same && back && back2);
      else n++;
    }
  }
  for (const len of [0, 3, 55, 56, 63, 64, 65, 1000, 70000]) { const d = new Uint8Array(len).map((_, i) => (i * 31 + 7) & 255);
    ok('SHA-256 digest ' + len + ' bytes', hex(await ref.digest('SHA-256', d)) === hex(await soft.digest('SHA-256', d))); }
  const raw = new Uint8Array(32), iv = new Uint8Array(12), ks = await soft.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, []);
  const ct = new Uint8Array(await soft.encrypt({ name: 'AES-GCM', iv, additionalData: TE.encode('ayoub|admin') }, ks, TE.encode('secret')));
  let e1 = null; try { await soft.decrypt({ name: 'AES-GCM', iv, additionalData: TE.encode('ayoub|viewer') }, ks, ct); } catch (e) { e1 = e; }
  ok('wrong additional data (edited role) is rejected with OperationError', e1 && e1.name === 'OperationError');
  ct[0] ^= 1; let e2 = null; try { await soft.decrypt({ name: 'AES-GCM', iv }, ks, ct); } catch (e) { e2 = e; }
  ok('tampered ciphertext is rejected', e2 && e2.name === 'OperationError');
  const t1 = Date.now(), big = new Uint8Array(4 * 1048576); await soft.encrypt({ name: 'AES-GCM', iv }, ks, big);
  console.log('    4 MB AES-GCM: ' + (Date.now() - t1) + ' ms');
  console.log((n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})();
