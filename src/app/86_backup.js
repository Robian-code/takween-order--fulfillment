/* ================= Backup after every load, and restore into a new version of the dashboard =================
   Every time new data is loaded (compiled data, sales, budget, item or customer master, harvest plan or actual harvest)
   the dashboard takes a backup a moment later:
     · it keeps the last 5 backups in this browser, and
     · it downloads a backup file (Order_Fulfillment_backup_….json) when the user may download data — switch off on the Data page.
   A backup holds exactly what “Save into file” writes: the data (sealed with the data key when sign-in is on), the
   settings, the user accounts and the activity log. On a new version of the dashboard (after an enhancement), Data →
   Restore takes a backup file — or the previous dashboard HTML saved with its data — and loads it in one step; with
   sign-in on, the same usernames and passwords open it. Nothing leaves this computer.                              */
var BK_MAX=5,BK_TIMER=null,BK_LAST=null;
function bkAuto(){return lsGet("of_bk_auto",true)!==false;}
function bkAllowed(){return S.ready&&!S.scope&&!S.sso&&(!S.protected||!!S.dek)&&(S.rows.length||S.sales.length||S.budget.length||(S.hvAct||[]).length||Object.keys(S.hvPlan||{}).length);}
function bkSummary(){var w=0;Object.keys(S.hvPlan||{}).forEach(function(p){w+=((S.hvPlan[p]||{}).weeks||[]).length;});
  return {rows:S.rows.length,sales:S.sales.length,budget:S.budget.length,itemMaster:!!S.im,customerMaster:!!S.cm,hvWeeks:w,hvAct:(S.hvAct||[]).length,users:S.protected?S.users.length:0,encrypted:!!S.dek};}
function bkPayload(reason){return Promise.all([sealZ(dataPayload()),seal(S.settings),sealZ((S.audit||[]).slice(-500))]).then(function(x){ /* v4.0.0: compressed, every row kept (48_zpack.js) */
  return {kind:"of-backup",v:1,app:APP_BUILD,exportedAt:new Date().toISOString(),reason:reason||"",fileId:FILE_ID||"",users:S.protected?S.users:[],data:x[0],settings:x[1],audit:x[2],summary:bkSummary()};});}
function bkName(pl){return "Order_Fulfillment_backup_"+pl.exportedAt.slice(0,16).replace(/[-:]/g,"").replace("T","_")+".json";}
function bkList(){return IDB.get("backups").then(function(v){return Array.isArray(v)?v:[];},function(){return [];});}
function bkStore(pl){return bkList().then(function(L){var kd=function(x){var r=(x&&x.reason)||"";return /settings/i.test(r)?"s":/cleaning/i.test(r)?"c":"";},st=kd(pl);if(st&&L[0]&&kd(L[0])===st)L[0]=pl;else L.unshift(pl);return IDB.put("backups",L.slice(0,BK_MAX));});} /* settings changes share one slot, so the backups from before each load are kept */
function bkDownload(pl){var b=new Blob([JSON.stringify(pl)],{type:"application/json"});saveBlob(bkName(pl),b);return b.size;}
function bkRun(reason,opts){opts=opts||{};if(!bkAllowed())return Promise.resolve(null);
  if(bigTooLarge()){if(!opts.quiet)toast(bigFileMsg(),opts.download===true);return Promise.resolve(null);} /* v3.0.0: no backup of a load this large, and no "Backup taken" message for one that could not be kept */
  return bkPayload(reason).then(function(pl){BK_LAST=pl;return bkStore(pl).catch(function(){}).then(function(){var dl=opts.download!=null?opts.download:bkAuto();
    var got=dl&&can("downloadData"),sz=got?bkDownload(pl):0,zn=got?zNote(pl.data,sz):""; /* v4.0.0: the size of the file, and that it is compressed */
    if(!opts.quiet)toast("Backup taken"+(got?" and downloaded"+(zn?" ("+zn+")":""):" (kept in this browser)")+".");if(S.page==="data")renderPage(true);return pl;});}).catch(function(e){console.warn("backup failed",e);return null;});}
/* a backup after every new load — loads end with an audit entry; wait a moment so a batch of files gives one backup */
var BK_RE=/^(Import|Item master|Customer master|Harvest plan|Actual harvest|Load actual|Settings|Customer (code|grouping|name|health)|Item (code|codes|description)|Tray weights|Cleaning)/i;
/* v4.7.0 · a cleaning change (the master cleaning tool) is kept in a backup too: in this browser, quietly, in one place
   shared by the cleaning changes in a row, so the backups of the loads before them stay; a file when the cleaning tab is left */
var BK_CLEAN_RE=/^(Customer (code|grouping|name|health)|Item (code|codes|description)|Tray weights|Cleaning)/i; /* v2.6.0: a settings change (the midnight rule among them) is kept in a backup too, in this browser only */
var BK_DL_RE=/^(Import|Item master|Customer master|Load actual)/i,BK_PEND=null;
var _auditBK=audit;audit=function(action,detail){_auditBK(action,detail);var a=String(action||"");if(!BK_RE.test(a))return;
  // new files (and weeks uploaded in bulk) also download a file; an edit of the plan is kept in this browser only
  var dl=BK_DL_RE.test(a)||/^uploaded/i.test(String(detail||""));var cl=BK_CLEAN_RE.test(a),rs=cl?"after cleaning":"after "+a.toLowerCase();BK_PEND={reason:cl&&BK_PEND&&!/cleaning/i.test(BK_PEND.reason)?BK_PEND.reason:rs,dl:(BK_PEND&&BK_PEND.dl)||dl};
  clearTimeout(BK_TIMER);BK_TIMER=setTimeout(function(){var q=BK_PEND;BK_PEND=null;bkRun(q.reason,{download:q.dl&&bkAuto(),quiet:/settings|cleaning/i.test(q.reason)&&!q.dl});},1500);};

/* ---------- restore ---------- */
/* v4.6.2 · a damaged or wrong file showed the reader's own message ("Unexpected token …", with the file's first characters) */
function bkJson(t){try{return JSON.parse(t);}catch(e){throw new Error("This file is not a backup or a saved dashboard, or it is damaged. Nothing was restored.");}}
function bkFromText(txt,name){txt=String(txt||"");var pl=null;
  if(/<html|<!doctype/i.test(txt.slice(0,2000))||/\.html?$/i.test(name||"")){var m=/<script type="application\/json" id="embedded-data"[^>]*>([\s\S]*?)<\/script>/.exec(txt);
    if(!m||!m[1].trim())throw new Error("That dashboard file has no saved data inside — use a backup file, or a dashboard saved with “Save into file”. Nothing was restored.");pl=bkJson(m[1]);}
  else pl=bkJson(txt);
  if(!pl||!pl.data||(pl.data.enc==null&&!pl.data.v&&!pl.data.ct))throw new Error("This is not a dashboard backup. Nothing was restored.");
  if(pl.data.enc&&!(pl.users&&pl.users.length))throw new Error("The data in this backup is encrypted but has no user accounts to open it.");return pl;}
/* v3.0.16 (independent audit): with sign-in on, no backup kept in this browser may hold readable rows. Backups taken before
   sign-in was turned on are dropped as soon as the users are saved or anyone signs in (covers every way of turning it on:
   setup, the download dialog, save into file, Entra), and "Clear all" removes the backups too — the question says ALL data. */
function bkDropOpen(){if(!S.protected)return Promise.resolve(false);if(BK_LAST&&!(BK_LAST.data&&BK_LAST.data.enc))BK_LAST=null;
  return bkList().then(function(L){var K=L.filter(function(pl){return pl&&pl.data&&pl.data.enc;});return K.length===L.length?false:IDB.put("backups",K).then(function(){return true;});}).catch(function(){return false;});}
var _saveUsersBK=saveUsers;saveUsers=function(){var r=_saveUsersBK.apply(this,arguments);return Promise.resolve(r).then(function(v){return bkDropOpen().then(function(){return v;});});};
var _applyPermsBK=applyPermsUI;applyPermsUI=function(){var r=_applyPermsBK.apply(this,arguments);bkDropOpen();return r;};
var _persistBK=persist;persist=function(action){if(action==="Clear all"){BK_LAST=null;IDB.del("backups").catch(function(){});}return _persistBK.apply(this,arguments);};
function bkCanRestore(){return !S.protected||(can("users")&&!S.scope&&!S.sso);}
/* v4.0.0: an open compressed backup is opened once before anything is replaced, so a damaged one is refused and the data
   in this dashboard stays as it is (a sealed one is checked when its users sign in: the key is theirs) */
function bkRestore(pl){if(!bkCanRestore()){toast("Only an Admin can restore a backup.",true);return Promise.resolve(false);}
  if(pl&&pl.data&&pl.data.z&&!pl.data.enc)return zOpen(pl.data,null).then(function(){return bkRestore2(pl);},function(e){toast("This backup is damaged or incomplete, so nothing was restored. "+((e&&e.message)||""),true);return false;});
  return bkRestore2(pl);}
function bkRestore2(pl){
  var s=pl.summary||{},when=pl.exportedAt?new Date(pl.exportedAt).toLocaleString():"unknown date";
  if(!confirm("Restore the backup of "+when+(s.rows!=null?" ("+fmtKg(s.rows)+" rows"+(s.hvWeeks?", "+s.hvWeeks+" HP weeks":"")+(s.users?", "+s.users+" user account(s)":"")+")":"")+"?\n\nIt replaces the data, settings"+(pl.users&&pl.users.length?" and user accounts":"")+" in this dashboard. The page reloads"+(pl.users&&pl.users.length?" and asks for the backup's username and password":"")+"."))return Promise.resolve(false);
  var now=new Date().toISOString();
  return Promise.all([pl.users&&pl.users.length?IDB.put("users",{users:pl.users}):IDB.del("users"),IDB.put("data",pl.data),pl.settings?IDB.put("settings",pl.settings):IDB.del("settings"),pl.audit?IDB.put("audit",pl.audit):IDB.del("audit"),IDB.del("scoped"),IDB.put("changedAt",now)])
    .then(function(){try{sessionStorage.setItem("of_restored",JSON.stringify({at:now,from:pl.exportedAt||"",app:pl.app||""}));}catch(e){}location.reload();return true;});}
function bkPickFile(){var i=document.createElement("input");i.type="file";i.accept=".json,.html,.htm";i.addEventListener("change",function(){var f=i.files&&i.files[0];if(!f)return;var r=new FileReader();
  r.onload=function(){try{bkRestore(bkFromText(r.result,f.name));}catch(e){toast(e.message||"Couldn't read that file.",true);}};r.readAsText(f);});i.click();}
/* after the reload: say what came back */
var _ready_BK=ready;ready=function(){_ready_BK();var r=null;try{r=JSON.parse(sessionStorage.getItem("of_restored")||"null");sessionStorage.removeItem("of_restored");}catch(e){}
  if(r){FILE_STATE.changedAt=new Date().toISOString();if(typeof fileBar==="function")fileBar();}if(r)setTimeout(function(){toast("Backup of "+(r.from?new Date(r.from).toLocaleString():"?")+" restored"+(r.app?" (made with v"+r.app+")":"")+". Use Save into file to keep it in this dashboard file.");if(typeof fileBar==="function")fileBar();},400);};

/* ---------- Data page card ---------- */
var _pgDataBK=pgData;pgData=function(el){_pgDataBK(el);var grid=el.querySelector(".grid");if(!grid||!(can("import")||!S.protected)||S.sso||S.scope)return;
  bkList().then(function(L){if(!document.body.contains(grid))return;var ok=bkAllowed(),dl=can("downloadData");
    var h='<div class="note-box">A backup is taken automatically a moment after every new load and kept in this browser (the last '+BK_MAX+')'+(dl?', and downloaded as a file':'')+'. When you get a new version of the dashboard, open it and <b>Restore</b> the latest backup file — or the previous dashboard file saved with its data — instead of loading every file again. Backups and dashboard files saved with data are <b>compressed</b>: a fraction of the size, with every row kept.</div>'+
      '<div class="frow" style="margin-top:8px;align-items:center">'+(ok?'<button class="btn pri" type="button" id="bkNow">Take a backup now'+(dl?' (download)':'')+'</button>':'')+(bkCanRestore()?'<button class="btn" type="button" id="bkRestore">Restore from a backup or saved dashboard…</button>':'')+
      (dl?'<label class="chk"><input type="checkbox" id="bkAuto"'+(bkAuto()?' checked':'')+'> download a backup file automatically after every load</label>':'')+'</div>'+
      (L.length?'<div class="tblwrap" style="margin-top:8px"><table class="mx"><thead><tr><th style="text-align:left">Backup in this browser</th><th style="text-align:left">After</th><th>Rows</th><th>HP weeks</th><th>Actual harvest rows</th><th>Version</th><th></th></tr></thead><tbody>'+
        L.map(function(b,i){var s=b.summary||{};return '<tr><td style="text-align:left">'+esc(new Date(b.exportedAt).toLocaleString())+'</td><td style="text-align:left">'+esc(b.reason||"")+'</td><td>'+fmtKg(s.rows||0)+'</td><td>'+(s.hvWeeks||0)+'</td><td>'+fmtKg(s.hvAct||0)+'</td><td>'+esc(b.app||"")+'</td><td style="white-space:nowrap">'+(dl?'<button class="btn" type="button" data-bkdl="'+i+'">Download</button> ':'')+(bkCanRestore()?'<button class="btn" type="button" data-bkre="'+i+'">Restore</button>':'')+'</td></tr>';}).join("")+'</tbody></table></div>':'<div class="vnote">No backup in this browser yet.</div>');
    var d=document.createElement("div");d.innerHTML=visual(12,"Backup and restore","",h,note(S.dek?"Backups are encrypted with the data key: the same usernames and passwords open them.":"Sign-in is off, so backup files are not encrypted — keep them in a private folder, or turn sign-in on."));
    grid.insertBefore(d.firstChild,grid.children[1]||null);
    var b=document.getElementById("bkNow");if(b)b.addEventListener("click",function(){bkRun("taken by hand",{download:true});});
    var r=document.getElementById("bkRestore");if(r)r.addEventListener("click",bkPickFile);
    var a=document.getElementById("bkAuto");if(a)a.addEventListener("change",function(){lsSet("of_bk_auto",a.checked);toast(a.checked?"A backup file will be downloaded after every load.":"Backups stay in this browser only.");});
    grid.querySelectorAll("[data-bkdl]").forEach(function(x){x.addEventListener("click",function(){bkDownload(L[+x.getAttribute("data-bkdl")]);});});
    grid.querySelectorAll("[data-bkre]").forEach(function(x){x.addEventListener("click",function(){bkRestore(L[+x.getAttribute("data-bkre")]);});});});};
