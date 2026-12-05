/* ================= v3.0.0 · keeping a very large load in the browser =================
   Chromium refuses one stored value above about 127 MB, so a load of a million rows failed to save ("Loaded, but saving
   in this browser failed"), and the rows were gone after a reload. The stored record for "data" is one long text (the
   rows as JSON, or their ciphertext when the file is protected); "scoped" holds one sealed text per set of limits. A text
   longer than BIG_PART characters is now stored in parts:
     "data"                     the record as before, with its long text emptied and __parts: {gen, f: [{p, n, len}]}
     "data#<gen>#<f>.<i>"       part i of long text f
   IDB.get puts the parts back together (read with the head in one step), so every reader (start-up, sign-in, backup,
   limited sign-in) sees the record in its usual shape. A record at or below BIG_PART is stored exactly as before, so
   ordinary files keep the v2.13.0 shape in both directions.
   Order and clean-up (independent review, finding 2):
   - reads, writes and removals of one key run one after the other, in the order they were asked for, and saveData
     writes in the order it was called, so an earlier, larger save can no longer land after a later one;
   - a write puts its parts first, under a new generation id, then the head; the parts of the head it replaces are
     removed in the same step as the head is written, so a write that stops half way leaves the earlier data readable;
   - parts no head points to (a write that stopped half way) are removed once they are older than BIG_STALE. A fresh
     generation is never touched: it may be a save in progress in another tab.
   Nothing is sent anywhere. */
var BIG_PART=16*1048576,BIG_KEYS={data:1,scoped:1},BIG_STALE=3600000;
var _idbPutBig=IDB.put,_idbGetBig=IDB.get,_idbDelBig=IDB.del;
var BIG_GONE="The data kept in this browser is incomplete. Load the files again.";
/* the long texts of a record: its own v or ct, or the ct of each entry one level down (the limited users' slices) */
function bigPaths(v){var out=[];if(!v||typeof v!=="object"||Array.isArray(v))return out;
  ["v","ct"].forEach(function(f){if(typeof v[f]==="string"&&v[f].length>BIG_PART)out.push([f]);});
  Object.keys(v).forEach(function(k){var o=v[k];if(k!=="__parts"&&o&&typeof o==="object"&&!Array.isArray(o)&&typeof o.ct==="string"&&o.ct.length>BIG_PART)out.push([k,"ct"]);});return out;}
function bigGen(){return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);}
function bigGenAge(gen){var t=parseInt(String(gen).split("-")[0],36);return isFinite(t)?Date.now()-t:Infinity;}
function bigPartKey(k,gen,f,i){return k+"#"+gen+"#"+f+"."+i;}
function bigKeyGen(k,key){return String(key).slice(k.length+1).split("#")[0];}
/* one transaction on the store: fn issues its requests; the promise settles when the transaction does */
function bigTx(mode,fn){return new Promise(function(res,rej){var out={},tx;try{tx=IDB.db.transaction("kv",mode);fn(tx.objectStore("kv"),out);}catch(e){rej(e);return;}
  tx.oncomplete=function(){res(out.v);};tx.onerror=function(){rej(tx.error);};tx.onabort=function(){rej(tx.error||new Error("The browser stopped the save."));};});}
/* inside a transaction: remove the parts of generation "gone" (the head being replaced) and of every generation that no
   head points to and is older than BIG_STALE; generation "keep" (the head being written) always stays */
function bigSweep(st,k,keep,gone){var rq=st.getAllKeys(IDBKeyRange.bound(k+"#",k+"#￿"));
  rq.onsuccess=function(){(rq.result||[]).forEach(function(key){var g=bigKeyGen(k,key);if(g===keep)return;if(g===gone||bigGenAge(g)>=BIG_STALE)st.delete(key);});};}
/* one key at a time, in the order asked */
var BIG_Q=Object.create(null);
function bigQueue(k,fn){var p=(BIG_Q[k]||Promise.resolve()).then(function(){return fn();});BIG_Q[k]=p.then(function(){},function(){});return p;}
IDB.put=function(k,v){if(!IDB.db||!BIG_KEYS[k])return _idbPutBig.call(IDB,k,v);
  return bigQueue(k,function(){var P=bigPaths(v),swap=function(head,gen){return bigTx("readwrite",function(st){var rq=st.get(k);rq.onsuccess=function(){var o=rq.result&&rq.result.__parts;st.put(head,k);bigSweep(st,k,gen,o?o.gen:null);};});};
    if(!P.length)return swap(v,null); /* an ordinary record, stored exactly as before */
    var gen=bigGen(),head=Object.assign({},v),list=[],jobs=[];
    P.forEach(function(path,fi){var one=path.length===1,s=one?v[path[0]]:v[path[0]][path[1]],n=Math.ceil(s.length/BIG_PART);list.push({p:path,n:n,len:s.length});
      if(one)head[path[0]]="";else{head[path[0]]=Object.assign({},v[path[0]]);head[path[0]][path[1]]="";}
      for(var i=0;i<n;i++)jobs.push([fi,i,s]);});
    head.__parts={gen:gen,f:list};var j=0;
    function next(){if(j>=jobs.length)return Promise.resolve();var x=jobs[j++],part=x[2].substr(x[1]*BIG_PART,BIG_PART);return bigTx("readwrite",function(st){st.put(part,bigPartKey(k,gen,x[0],x[1]));}).then(next);}
    return next().then(function(){return swap(head,gen);}).catch(function(e){ /* what this write left behind goes; the earlier head and its parts were not touched */
      return bigTx("readwrite",function(st){var rq=st.getAllKeys(IDBKeyRange.bound(k+"#"+gen+"#",k+"#"+gen+"#￿"));rq.onsuccess=function(){(rq.result||[]).forEach(function(key){st.delete(key);});};}).catch(function(){}).then(function(){throw e;});});});};
IDB.get=function(k){if(!IDB.db||!BIG_KEYS[k])return _idbGetBig.call(IDB,k);
  return bigQueue(k,function(){return bigTx("readonly",function(st,out){var rq=st.get(k);rq.onsuccess=function(){var v=rq.result,P=v&&v.__parts;out.v={v:v,parts:null};if(!P||!Array.isArray(P.f))return;
      var parts=out.v.parts=P.f.map(function(){return [];});
      P.f.forEach(function(x,fi){for(var i=0;i<x.n;i++)(function(i){var r2=st.get(bigPartKey(k,P.gen,fi,i));r2.onsuccess=function(){parts[fi][i]=r2.result;};})(i);});};})
    .then(function(o){var v=o.v,P=v&&v.__parts;bigTidy(k);if(!P)return v;if(!o.parts)throw new Error(BIG_GONE);var out=Object.assign({},v);delete out.__parts;
      P.f.forEach(function(x,fi){var a=o.parts[fi],bad=a.length!==x.n;for(var i=0;i<x.n&&!bad;i++)if(typeof a[i]!=="string")bad=true;var s=bad?"":a.join("");if(bad||s.length!==x.len)throw new Error(BIG_GONE);
        if(x.p.length===1)out[x.p[0]]=s;else{out[x.p[0]]=Object.assign({},out[x.p[0]]);out[x.p[0]][x.p[1]]=s;}});
      return out;});});};
IDB.del=function(k){if(!IDB.db||!BIG_KEYS[k])return _idbDelBig.call(IDB,k);
  return bigQueue(k,function(){return bigTx("readwrite",function(st){var rq=st.get(k);rq.onsuccess=function(){var o=rq.result&&rq.result.__parts;st.delete(k);bigSweep(st,k,null,o?o.gen:null);};});});};
/* once per page and store, after the first read of a key: remove stale parts that no head points to */
var BIG_TIDY=new WeakMap();
function bigTidy(k){var db=IDB.db;if(!db)return;var m=BIG_TIDY.get(db);if(!m){m={};BIG_TIDY.set(db,m);}if(m[k])return;m[k]=1;
  bigQueue(k,function(){return bigTx("readwrite",function(st){var rq=st.get(k);rq.onsuccess=function(){var o=rq.result&&rq.result.__parts;bigSweep(st,k,o?o.gen:null,null);};});}).catch(function(){});}
/* saveData seals at once (the state and the key of the moment it is called, as before) and writes in the order it was
   called. Sealing a larger load takes longer, so without the order an Undo followed by "Clear all" could finish the other
   way round and bring the cleared rows back on the next visit. BIG_SAVED: whether the last write of the data succeeded. */
var BIG_SAVE=Promise.resolve(),BIG_SAVED=null;
saveData=function(){var p=seal(dataPayload());p.catch(function(){});
  var job=BIG_SAVE.then(function(){return p;}).then(function(rec){return IDB.put("data",rec);});
  BIG_SAVE=job.then(function(){bigSaved(true);},function(){bigSaved(false);});return job;};
function bigSaved(ok){var was=BIG_SAVED;BIG_SAVED=ok;if(was!==ok&&bigTooLarge()&&typeof fileBar==="function")try{fileBar();}catch(e){}}
/* Above BIG_FILE_ROWS rows the data is not written into the dashboard file, a shared copy or a backup: the file would be
   hundreds of megabytes. v4.0.0: files and backups are compressed (48_zpack.js) — 314,552 synthetic rows went from 74.8 MB
   to 3.7 MB — so the limit is 1,500,000 rows (1,286,374 rows saved into a file and opened again, every row the same). The app says so instead of trying, and says truthfully whether this browser holds the data
   (finding 5): not when the browser cannot store for this page, and not when the last save failed. */
var BIG_FILE_ROWS=1500000;
function bigTooLarge(){return (S.rows?S.rows.length:0)+(S.sales?S.sales.length:0)>BIG_FILE_ROWS;}
function bigKept(){return !!S.storeOK&&BIG_SAVED!==false;}
function bigFileHead(){return bigKept()?"Kept in this browser only.":"Not kept: on this page only.";}
function bigFileMsg(){var t="This load is too large to keep inside a dashboard file or a backup ("+fmtKg(S.rows.length+S.sales.length)+" rows; the limit is "+fmtKg(BIG_FILE_ROWS)+"). ";
  if(!S.storeOK)return t+"This browser cannot store data for a page opened this way, so the load stays only until the page is closed. Load the source files again next time.";
  if(BIG_SAVED===false)return t+"Saving it in this browser failed, so the load stays only until the page is closed. Load the source files again next time.";
  return t+"It is kept in this browser. On another computer, load the source files again.";}
if(window.__TEST__)window.__BIG={part:function(n){if(n)BIG_PART=n;return BIG_PART;},stale:function(n){if(n!==undefined)BIG_STALE=n;return BIG_STALE;},
  raw:function(k){return _idbGetBig.call(IDB,k);},keys:function(k){return bigTx("readonly",function(st,out){var rq=st.getAllKeys(IDBKeyRange.bound(k+"#",k+"#￿"));rq.onsuccess=function(){out.v=rq.result;};});},
  rawPut:function(k,v){return _idbPutBig.call(IDB,k,v);},put:function(k,v){return IDB.put(k,v);},get:function(k){return IDB.get(k);},del:function(k){return IDB.del(k);},
  tooLarge:function(){return bigTooLarge();},fileRows:function(n){if(n)BIG_FILE_ROWS=n;return BIG_FILE_ROWS;},saved:function(v){if(v!==undefined)BIG_SAVED=v;return BIG_SAVED;},kept:function(){return bigKept();},msg:function(){return bigFileMsg();},head:function(){return bigFileHead();}};
