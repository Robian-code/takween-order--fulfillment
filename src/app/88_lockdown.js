/* ================= File lock: keep a shared file from being changed or opened up =================
   An HTML file can always be opened in Notepad, so the protection does not depend on hiding the code:
   1. Separate keys for data limits. A limited user's password unlocks a key made only for their limits
      (derived one-way from the data key), and the file carries their slice encrypted with it. Their key
      can't open the full data, so editing the code or the file shows them nothing more.
   2. Read-only lock (on by default). Only Admins can load or remove data, change formulas, save the file
      or download it with data. Users and settings were already Admin-only.
   3. Tamper check. Each save seals a fingerprint (SHA-256) of the dashboard's program code inside the
      encrypted settings. If the code in the file is changed, other users can't sign in, and an Admin is warned.
   4. For everyone but Admins: right-click, view-source and developer-tool shortcuts are blocked (a deterrent). */
function hexOf(buf){var u=new Uint8Array(buf),s="";for(var i=0;i<u.length;i++)s+=("0"+u[i].toString(16)).slice(-2);return s;}
function codeText(){return Array.prototype.filter.call(document.querySelectorAll("script"),function(s){return !s.src&&s.id!=="embedded-data"&&!/json/i.test(s.type||"");})
  .map(function(s){return s.textContent;}).join("\n/*--*/\n");}
var CODE_HASH_VAL="",CODE_HASH=(function(){try{return crypto.subtle.digest("SHA-256",TE.encode(codeText())).then(function(b){CODE_HASH_VAL=hexOf(b);return CODE_HASH_VAL;},function(){return "";});}catch(e){return Promise.resolve("");}})();
function fullSession(){return S.protected&&!!S.dek&&!S.scope&&!S.sso;}

/* ---------- 1. a key per set of data limits ---------- */
function scopeDekFrom(dek,sc){var k=scopeKey(scopeClean(sc));
  return crypto.subtle.exportKey("raw",dek).then(function(raw){return crypto.subtle.importKey("raw",raw,"PBKDF2",false,["deriveKey"]);})
    .then(function(b){return crypto.subtle.deriveKey({name:"PBKDF2",salt:TE.encode("takween-scope|"+k),iterations:1,hash:"SHA-256"},b,{name:"AES-GCM",length:256},true,["encrypt","decrypt"]);});}
function sealWith(key,obj){var iv=rnd(12);return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},key,TE.encode(JSON.stringify(obj))).then(function(ct){return {enc:1,iv:b64FromBuf(iv),ct:b64FromBuf(ct)};});}
function unsealWith(key,rec){if(rec&&rec.z)return zOpen(rec,key);return crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(bufFromB64(rec.iv))},key,bufFromB64(rec.ct)).then(function(b){return JSON.parse(TD.decode(b));});}
var _wrapFor8=wrapFor;wrapFor=function(u,role,pw,dek,sc){sc=role==="admin"?null:scopeClean(sc);
  if(!sc)return _wrapFor8(u,role,pw,dek,null);
  // a limited user changing their own password already holds their limits' key (or, on older records, the shared key)
  var own=!!S.scope,kp=own?Promise.resolve(dek):scopeDekFrom(dek,sc),sk=own?!!S.skSession:true;
  return kp.then(function(k){return _wrapFor8(u,role,pw,k,sc);}).then(function(rec){if(sk)rec.sk=1;return rec;});};
/* the slice of the data one set of limits may see (same rules as scopeApply) */
function scopedPayload(sc){var sets={};Object.keys(sc).forEach(function(k){sets[k]=inSet(sc[k]);});
  function ok(r,chKey){for(var k in sets){var v=k==="ch"?(r.ch||normChan(r[chKey]||"")):r[k];if(v===undefined||v===null||v==="")continue;if(!sets[k][v])return false;}return true;}
  var keep={rows:S.rows,sales:S.sales,budget:S.budget,im:S.im,cm:S.cm,hvAct:S.hvAct,hvPlan:S.hvPlan},out,pOk=function(p){return !sets.p||!!sets.p[p];};
  try{S.rows=keep.rows.filter(function(r){return ok(r);});S.sales=keep.sales.filter(function(r){return ok(r,"ach");});S.budget=keep.budget.filter(function(r){return ok(r,"ach");});
    if(keep.im){var codes={},descs={};S.rows.concat(S.sales).forEach(function(r){if(r.sku)codes[r.sku]=1;if(r.desc)descs[r.desc]=1;});
      S.im=Object.assign({},keep.im,{items:keep.im.items.filter(function(it){return it[0].some(function(x){return codes[x];})||it[1].some(function(x){return descs[x];});})});}
    // harvest plan and actual harvest are per product: only the products the limits allow
    if(keep.cm){var bps={};S.rows.forEach(function(r){if(r.bp)bps[cmCode(r.bp)]=1;});S.cm=Object.assign({},keep.cm,{items:keep.cm.items.filter(function(it){return it[0].some(function(c){return bps[c];});})});} // only their customers
    S.hvAct=(keep.hvAct||[]).filter(function(r){return pOk(r.p);});S.hvPlan={};Object.keys(keep.hvPlan||{}).forEach(function(p){if(pOk(p))S.hvPlan[p]=keep.hvPlan[p];});
    out=dataPayload();}
  finally{S.rows=keep.rows;S.sales=keep.sales;S.budget=keep.budget;S.im=keep.im;S.cm=keep.cm;S.hvAct=keep.hvAct;S.hvPlan=keep.hvPlan;}
  return out;}
var SCOPED_CACHE=null;
function buildScoped(){if(!fullSession())return Promise.resolve(SCOPED_CACHE);
  var seen={},list=S.users.filter(function(u){var k=u.sk&&u.scope?scopeKey(u.scope):"";if(!k||seen[k])return false;seen[k]=1;return true;});
  if(!list.length)return Promise.resolve(null);
  var settings=Object.assign({},S.settings);delete settings.sso;var map={};
  return Promise.all(list.map(function(u){var k=scopeKey(u.scope);
    var st=settings;if(u.scope.p&&settings.harvest&&settings.harvest.products){var hp={};u.scope.p.forEach(function(p){if(settings.harvest.products[p])hp[p]=settings.harvest.products[p];});st=Object.assign({},settings,{harvest:Object.assign({},settings.harvest,{products:hp})});}
    return scopeDekFrom(S.dek,u.scope).then(function(key){return sealZ({data:scopedPayload(u.scope),settings:st},key);}) /* v4.0.0: compressed */.then(function(rec){map[k]=rec;});})).then(function(){return map;});}
/* v3.0.0 (review, finding 2): one refresh at a time, in the order asked, so the slices written last are the ones built last */
var SCOPED_Q=Promise.resolve();
function refreshScoped(){if(!fullSession())return Promise.resolve();
  var run=function(){if(!fullSession())return Promise.resolve();return CODE_HASH.then(function(h){if(h)S.settings.codeSeal=h;return buildScoped();}).then(function(m){SCOPED_CACHE=m;return m?IDB.put("scoped",m):IDB.del("scoped");});};
  var p=SCOPED_Q.then(run);SCOPED_Q=p.then(function(){},function(){});return p;}
var _saveData8=saveData;saveData=function(){return _saveData8().then(function(r){return refreshScoped().then(function(){return r;});});};
var _saveUsers8=saveUsers;saveUsers=function(){return _saveUsers8().then(function(r){return refreshScoped().then(function(){return r;});});};
var _saveSettings8=saveSettings;saveSettings=function(){if(S.skSession)return Promise.resolve();if(fullSession()&&CODE_HASH_VAL)S.settings.codeSeal=CODE_HASH_VAL;
  return _saveSettings8().then(function(r){return refreshScoped().then(function(){return r;});});};
var _saveAudit8=saveAudit;saveAudit=function(){if(S.skSession)return Promise.resolve();return _saveAudit8();}; // a limited key can't write the shared log
/* the slices travel in every encrypted copy of the file */
var _buildSaved8=buildSaved;buildSaved=function(){return refreshScoped().then(function(){return _buildSaved8();}).then(function(b){
  if(SCOPED_CACHE){b.pl.scoped=SCOPED_CACHE;b.html=htmlWithPayload(b.pl,b.fid);}return b;});};
var _htmlWithPayload8=htmlWithPayload;htmlWithPayload=function(payload,fileId){
  if(payload&&!payload.sso&&payload.data&&payload.data.enc&&!payload.scoped&&SCOPED_CACHE)payload.scoped=SCOPED_CACHE;return _htmlWithPayload8(payload,fileId);};
var _writeApp8=writeApp;writeApp=function(mode,withData,close,ssoMap){var p=withData&&mode!=="sso"?refreshScoped():Promise.resolve();
  p.then(function(){_writeApp8(mode,withData,close,ssoMap);},function(e){console.error(e);toast("Couldn't prepare the copy.",true);});};
var _loadEmbeddedPlain8=loadEmbeddedPlain;loadEmbeddedPlain=function(baseLoad){var txt=EMB_TAG?EMB_TAG.textContent.trim():"",pl=null;try{pl=txt?JSON.parse(txt):null;}catch(e){}
  return _loadEmbeddedPlain8(baseLoad).then(function(r){if(!pl||!FILE_ID||FILE_STATE.newerLocal||FILE_STATE.savedAt!==pl.exportedAt)return r;
    return (pl.scoped?IDB.put("scoped",pl.scoped):IDB.del("scoped")).then(function(){return r;});});};
/* sign-in with a limits key opens only that slice */
function scopedLogin(){
  return Promise.all([IDB.get("scoped"),IDB.get("data")]).then(function(x){
    if(x[1]&&!x[1].enc)return _afterLogin8(); // a hosted (SSO) copy opened from a file keeps its plain data; scopeApply still filters it
    var rec=x[0]&&x[0][scopeKey(S.scope)];if(!rec)throw {code:"noslice"};
    return unsealWith(S.dek,rec).then(function(o){applyLoaded(o.data);if(o.settings)S.settings=Object.assign(S.settings,o.settings);S.audit=[];
      document.getElementById("loginRoot").innerHTML="";ready();startIdle();});
  }).catch(function(e){S.dek=null;S.skSession=false;S.user=null;S.scope=null;
    showLogin(e&&e.code==="noslice"?"Your account is in this file, but your part of the data isn’t saved yet. Ask the Admin to save the file again and send you the new copy.":"Signed in, but the stored data couldn't be opened.");});}
var _afterLogin8=afterLogin;afterLogin=function(){var me=S.users.filter(function(x){return x.u.toLowerCase()===String(S.user).toLowerCase();})[0];
  S.skSession=!!(me&&me.sk&&me.scope&&S.scope);
  return CODE_HASH.then(function(){if(S.skSession)return scopedLogin();
    return _afterLogin8().then(function(){if(fullSession())refreshScoped().catch(function(){});});});};
var _lock8=lock;lock=function(reason){_lock8(reason);S.skSession=false;};

/* ---------- 2. read-only lock: only Admins change anything ---------- */
var LOCK_EDIT={import:1,remove:1,formulas:1,downloadData:1};
function editLocked(){return S.protected&&S.settings.lockEdits!==false;}
var _can8=can;can=function(p){if(editLocked()&&S.user&&S.role!=="admin"&&LOCK_EDIT[p])return false;return _can8(p);};

/* ---------- 3. tamper check on sign-in ---------- */
function tampered(){return S.protected&&!S.sso&&!!S.user&&!!S.settings.codeSeal&&!!CODE_HASH_VAL&&S.settings.codeSeal!==CODE_HASH_VAL;}
var _ready8=ready;ready=function(){
  if(tampered()&&S.role!=="admin"){var who=S.user;audit("Blocked sign-in","program code changed outside the dashboard ("+who+")");
    S.dek=null;S.user=null;S.scope=null;S.skSession=false;S.rows=[];S.sales=[];S.budget=[];S.datasets=[];S.im=null;_cache={};stopIdle();
    document.getElementById("loading").classList.add("hidden");applyPermsUI();
    showLogin("This file was changed outside the dashboard, so it won’t open. Ask the owner for a fresh copy.");return;}
  _ready8();
  if(tampered())modal("This file’s program code has changed",'<div class="warnline">The dashboard code in this file is different from the version you last saved. That is expected only if you replaced the file with a newer version of the dashboard yourself. Otherwise someone edited the file — sign out and use your own copy.</div><div class="vnote">Until you accept, other users can’t sign in to this file.</div>',
    [{label:"Sign out",onClick:function(){lock("manual");}},{label:"I updated it — accept this version",pri:true,onClick:function(){S.settings.codeSeal=CODE_HASH_VAL;saveSettings().then(function(){audit("Accepted new program code","");toast("Accepted. Save the file so other users can open it.");});}}],true);};

/* ---------- 4. deterrent: no right-click or developer shortcuts for non-admins ---------- */
function guardOn(){return S.protected&&S.settings.blockDevTools!==false&&!(S.user&&S.role==="admin");}
document.addEventListener("contextmenu",function(e){if(guardOn()&&!e.target.closest("input,textarea"))e.preventDefault();},true);
document.addEventListener("keydown",function(e){if(!guardOn())return;var k=(e.key||"").toLowerCase(),c=e.ctrlKey||e.metaKey;
  if(k==="f12"||(c&&e.shiftKey&&(k==="i"||k==="j"||k==="c"||k==="k"))||(c&&e.altKey&&(k==="i"||k==="j"||k==="u"))||(c&&!e.shiftKey&&(k==="u"||(k==="s"&&!(S.ready&&typeof canSaveFile==="function"&&canSaveFile()))))){e.preventDefault();e.stopPropagation();}},true);

/* ---------- Access page: lock settings and status ---------- */
var _pgAdmin8=pgAdmin;pgAdmin=function(el){_pgAdmin8(el);if(!S.protected||!can("users"))return;var grid=el.querySelector(".grid");if(!grid)return;
  var old=S.users.filter(function(u){return u.scope&&!u.sk;}),seal=S.settings.codeSeal;
  var h='<div class="form"><label class="chk"><input type="checkbox" id="lkEdit"'+(editLocked()?' checked':'')+'> <b>Read-only lock</b> — only Admins can load or remove data, change formulas, save the file or download it with data</label>'+
    '<label class="chk"><input type="checkbox" id="lkDev"'+(S.settings.blockDevTools!==false?' checked':'')+'> Block right-click, view source (Ctrl+U) and developer tools (F12) for everyone except Admins</label>'+
    '<div><button class="btn pri" id="btnLk" type="button">Save lock settings</button></div>'+
    '<div class="vnote"><b>Tamper check:</b> '+(seal?(seal===CODE_HASH_VAL?'on — the program code matches the version last saved.':'<span style="color:var(--warn)">the program code differs from the version last saved.</span>'):'switches on the next time you save the file.')+
    ' If anyone edits the code inside the file, other users can’t sign in to it.</div>'+
    (old.length?'<div class="warnline">'+old.map(function(u){return esc(u.u);}).join(", ")+(old.length>1?' were':' was')+' given limits before the separate limit keys existed and can still recover the shared key. Use <b>Reset / change role</b> to give them a new password, then save the file.</div>':'')+
    '<div class="vnote">The file can still be opened in a text editor — nothing can stop that — but its data stays encrypted, a limited user’s key opens only their slice, and changed code is refused.</div></div>';
  var d=document.createElement("div");d.innerHTML=visual(12,"File lock","",h,"");grid.insertBefore(d.firstChild,grid.children[1]||null);
  document.getElementById("btnLk").addEventListener("click",function(){S.settings.lockEdits=document.getElementById("lkEdit").checked;S.settings.blockDevTools=document.getElementById("lkDev").checked;
    saveSettings().then(function(){audit("Settings","file lock "+(S.settings.lockEdits?"on":"off")+", dev tools "+(S.settings.blockDevTools?"blocked":"allowed"));toast("Lock settings saved. Save the file to apply them to shared copies.");applyPermsUI();});});};
