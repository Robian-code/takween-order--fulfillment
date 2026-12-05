/* ================= v4.0.0 · compressed backups and dashboard files — every row kept =================
   You asked that the backup, and the dashboard file saved with its data, be compressed while keeping the full data: the
   file had grown to about 140 MB and grows with every load. The data (Daily FC, Dispatch, CDP, Monthly FC, Actual Sales,
   budget, the masters and the cleaning rules) is now written gzip-compressed — with the browser's own CompressionStream,
   no library and nothing sent anywhere — before it is encrypted, so a protected file stays sealed exactly as before:
     · Save into file, Download app with data, the hosted (SSO) copy and each limited user's slice;
     · every backup — the file downloaded after a load, and the 5 kept in this browser.
   The record says so: {enc:1, z:"gzip", n, iv, ct} (sealed) or {enc:0, z:"gzip", n, ct} (open), ct being the compressed
   bytes (sealed: their ciphertext) in base64 and n the length of the data before compression.
   Nothing is lost: before a compressed record is used, it is opened again and compared character by character with the
   data it came from; if they differ in any way (never seen), the data is written uncompressed, as before. Opening checks
   the gzip checksum (and, when sealed, the AES-GCM tag), so a damaged file is refused instead of read wrong.
   Older files and backups (no z) open as before. A record below Z_MIN characters, or a browser without CompressionStream,
   keeps the earlier shape. A file or backup written by v4.0.0 needs v4.0.0 or later to open. */
var Z_MIN=65536,Z_CHUNK=1048576,Z_LAST=null;
/* the browser compresses on the page's own thread (workers are off in this file), so the text goes in 1 MB pieces with a
   pause between them: the page keeps answering clicks while a large backup is written (measured: the longest pause of the
   page fell from about 0.6 s to a few hundredths at 315,000 rows) */
function zYield(){return new Promise(function(r){var c=new MessageChannel();c.port1.onmessage=function(){c.port1.close();r();};c.port2.postMessage(0);});}
function zOK(){return typeof CompressionStream==="function"&&typeof DecompressionStream==="function";}
/* the text → gzip bytes, fed in pieces so no second copy of a very long text is made at once */
function zGzip(txt){var cs=new CompressionStream("gzip"),w=cs.writable.getWriter(),rd=cs.readable.getReader(),parts=[],n=0;
  var pump=(function loop(){return rd.read().then(function(x){if(x.done)return;parts.push(x.value);n+=x.value.length;return loop();});})();
  var feed=Promise.resolve();for(var i=0;i<txt.length;i+=Z_CHUNK)(function(a){feed=feed.then(function(){return w.write(TE.encode(txt.slice(a,a+Z_CHUNK)));}).then(zYield);})(i);
  return feed.then(function(){return w.close();}).then(function(){return pump;}).then(function(){var out=new Uint8Array(n),o=0;parts.forEach(function(p){out.set(p,o);o+=p.length;});return out;});}
/* gzip bytes → the text; a wrong checksum or a cut-off stream rejects */
function zGunzip(u8){var ds=new DecompressionStream("gzip"),w=ds.writable.getWriter(),rd=ds.readable.getReader(),td=new TextDecoder("utf-8",{fatal:true}),out=[],cur="";
  var pump=(function loop(){return rd.read().then(function(x){if(x.done){cur+=td.decode();out.push(cur);return;}cur+=td.decode(x.value,{stream:true});if(cur.length>8*Z_CHUNK){out.push(cur);cur="";}return loop();});})();
  var wr=Promise.resolve(),Q=262144;for(var i=0;i<u8.length;i+=Q)(function(a){wr=wr.then(function(){return w.write(u8.subarray(a,a+Q));}).then(zYield);})(i);wr=wr.then(function(){return w.close();});
  return Promise.all([wr,pump]).then(function(){return out.join("");});}
/* seal an object for a file or a backup: compressed, then encrypted with key (undefined → the data key; null → open) */
function sealZ(obj,key){if(key===undefined)key=S.dek||null;var json=JSON.stringify(obj);
  var plain=function(){if(!key)return Promise.resolve({enc:0,v:json});var iv=rnd(12);return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},key,TE.encode(json)).then(function(ct){return {enc:1,iv:b64FromBuf(iv),ct:b64FromBuf(ct)};});};
  if(!zOK()||json.length<Z_MIN)return plain();
  return zGzip(json).then(function(gz){return zGunzip(gz).then(function(back){
      if(back!==json){console.warn("compression check failed; written uncompressed");Z_LAST={n:json.length,z:0,ok:false};return plain();}
      Z_LAST={n:json.length,z:gz.length,ok:true};
      if(!key)return {enc:0,z:"gzip",n:json.length,ct:b64FromBuf(gz)};
      var iv=rnd(12);return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},key,gz).then(function(ct){return {enc:1,z:"gzip",n:json.length,iv:b64FromBuf(iv),ct:b64FromBuf(ct)};});});},
    function(e){console.warn("compression failed; written uncompressed",e);Z_LAST={n:json.length,z:0,ok:false};return plain();});}
/* open a compressed record (key: the data key, a limited user's key, or null for an open record) */
function zOpen(rec,key){if(rec.z!=="gzip")return Promise.reject(new Error("This file was written in a format this version cannot read ("+String(rec.z).slice(0,20)+")."));
  if(!zOK())return Promise.reject(new Error("This browser cannot open compressed data. Open the dashboard in a current Chrome or Edge."));
  var bytes=rec.enc?(key?crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(bufFromB64(rec.iv))},key,bufFromB64(rec.ct)):Promise.reject({code:"locked"})):Promise.resolve(bufFromB64(rec.ct));
  return bytes.then(function(b){return zGunzip(new Uint8Array(b));}).then(function(t){if(rec.n!=null&&t.length!==rec.n)throw new Error("The data in this file is incomplete (it opened to "+t.length+" of "+rec.n+" characters).");return JSON.parse(t);});}
/* every reader of a sealed record goes through unseal (start-up, sign-in, restore) — it now opens compressed ones too */
var _unsealZ=unseal;unseal=function(rec){if(rec&&rec.z)return zOpen(rec,S.dek||null);return _unsealZ(rec);};
/* a short note for the messages: "3.7 MB — the data (56 MB) compressed, every row kept" */
function zMB(n){return (n/1048576).toFixed(n<10485760?1:0)+" MB";}
function zNote(rec,fileBytes){if(!rec||!rec.z||!rec.n)return "";return zMB(fileBytes||0)+" — the data ("+zMB(rec.n)+") compressed, every row kept";}
if(window.__TEST__)window.__Z={ok:zOK,gzip:zGzip,gunzip:zGunzip,seal:sealZ,open:zOpen,last:function(){return Z_LAST;},min:function(n){if(n!=null)Z_MIN=n;return Z_MIN;}};
