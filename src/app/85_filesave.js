
/* ================= Save into the dashboard file (data + accounts travel with the HTML) =================
   Browser storage is per computer and is often wiped when a company browser closes, and a file opened from
   OneDrive never changes by itself. "Save into file" writes the data, item master, settings and the user
   accounts INTO the HTML file (Chrome/Edge File System Access; the chosen file is remembered), sealed with the
   data key, so the file in the OneDrive folder opens with its data anywhere — and always asks for sign-in.
   Each saved file has its own id and its own browser storage, so its accounts can't be bypassed by data that
   another copy left in the same browser.                                                                       */
var EMB_TAG=document.getElementById("embedded-data"),FILE_ID=EMB_TAG?(EMB_TAG.getAttribute("data-file")||""):"";
var FILE_STATE={changedAt:"",savedAt:"",newerLocal:false,busy:false,gen:0}; /* gen (v4.1.1): each save has its own number, so a write that ends late never marks a newer one */
IDB.open=function(){var name="of_dashboard_v1"+(FILE_ID?"_"+FILE_ID:"");
  return new Promise(function(res){try{var rq=indexedDB.open(name,1);rq.onupgradeneeded=function(){rq.result.createObjectStore("kv");};
    rq.onsuccess=function(){IDB.db=rq.result;res(true);};rq.onerror=function(){res(false);};}catch(e){res(false);}});};
function newFileId(){var u=rnd?rnd(9):null,s="";if(u)for(var i=0;i<u.length;i++)s+=("0"+u[i].toString(16)).slice(-2);else s=Date.now().toString(36)+Math.random().toString(36).slice(2,10);return "f"+s;}
function htmlWithPayload(payload,fileId){
  return PRISTINE.replace(/<script type="application\/json" id="embedded-data"[^>]*>[\s\S]*?<\/script>/,function(){
    return '<script type="application/json" id="embedded-data"'+(payload&&fileId?' data-file="'+fileId+'"':'')+'>'+(payload?JSON.stringify(payload).replace(/</g,"\\u003c"):"")+'<\/script>';});}
/* load the payload of a saved file into its own storage; the file is the source of truth unless this browser has newer changes */
function loadEmbeddedPlain(baseLoad){
  var txt=EMB_TAG?EMB_TAG.textContent.trim():"";if(!txt)return Promise.resolve();
  if(!FILE_ID)return baseLoad();                                   // older copies keep their original behaviour
  var pl;try{pl=JSON.parse(txt);}catch(e){return Promise.resolve();}
  return Promise.all([IDB.get("data"),IDB.get("savedAt"),IDB.get("changedAt")]).then(function(x){
    var has=!!x[0],saved=x[1]||"",changed=x[2]||"";
    FILE_STATE.savedAt=saved;FILE_STATE.changedAt=changed;
    if(has&&changed>pl.exportedAt&&changed>saved){FILE_STATE.newerLocal=true;return;}   // unsaved local changes are newer than the file
    if(has&&saved>=pl.exportedAt)return;
    FILE_STATE.savedAt=pl.exportedAt;FILE_STATE.changedAt="";
    return Promise.all([pl.users&&pl.users.length?IDB.put("users",{users:pl.users}):IDB.del("users"),IDB.put("data",pl.data),
      pl.settings?IDB.put("settings",pl.settings):IDB.del("settings"),pl.audit?IDB.put("audit",pl.audit):IDB.del("audit"),IDB.put("savedAt",pl.exportedAt),IDB.del("changedAt")]);
  });
}
/* every saved change marks the file as out of date */
function markChanged(){FILE_STATE.changedAt=new Date().toISOString();IDB.put("changedAt",FILE_STATE.changedAt).catch(function(){});fsAutoLater();fileBar();}
function fileDirty(){return !!FILE_STATE.changedAt&&FILE_STATE.changedAt>(FILE_STATE.savedAt||"");}
var _saveData3=saveData;saveData=function(){return _saveData3().then(function(r){if(S.ready&&!S.scope&&!S.sso)markChanged();return r;});};
var _saveUsers3=saveUsers;saveUsers=function(){return _saveUsers3().then(function(r){if(!S.scope&&!S.sso)markChanged();return r;});};
var _saveSettings3=saveSettings;saveSettings=function(){return _saveSettings3().then(function(r){if(S.ready&&!S.scope&&!S.sso)markChanged();return r;});};
function canSaveFile(){return can("downloadData")&&!S.sso&&!S.scope&&(S.rows.length||S.sales.length||S.budget.length||S.im);}

/* ---------- the save itself ---------- */
function fileName(){var n="";try{n=decodeURIComponent((location.pathname||"").split("/").pop());}catch(e){}return /\.html?$/i.test(n)?n:"Order_Fulfillment_Dashboard.html";}
function buildSaved(){var fid=FILE_ID||newFileId(),chAt=FILE_STATE.changedAt;
  if(S.protected&&!S.dek)return Promise.reject(new Error("signed out")); /* never seal without the key: seal() would fall back to plain text */
  return Promise.all([sealZ(dataPayload()),seal(S.settings),sealZ((S.audit||[]).slice(-500))]).then(function(x){ /* v4.0.0: compressed, every row kept (48_zpack.js) */
    if(S.protected&&x.some(function(r){return !r||r.enc!==1;}))throw new Error("signed out");
    var pl={v:1,app:APP_BUILD,exportedAt:new Date().toISOString(),fileId:fid,users:S.users,data:x[0],settings:x[1],audit:x[2]};
    return {fid:fid,pl:pl,chAt:chAt,html:htmlWithPayload(pl,fid)};});}
function afterSaved(b,how,quiet){var first=!FILE_ID;FILE_STATE.savedAt=b.pl.exportedAt;FILE_STATE.newerLocal=false;
  var p=Promise.resolve();
  if(first){FILE_ID=b.fid;if(EMB_TAG)EMB_TAG.setAttribute("data-file",b.fid);
    // move this browser's copy to the file's own storage, so reopening the saved file finds it
    var keys=["users","data","settings","audit","scoped","savedAt","fileHandle"],vals={};
    p=Promise.all(keys.map(function(k){return IDB.get(k).then(function(v){vals[k]=v;});})).then(function(){return Promise.all([IDB.del("fileHandle"),IDB.del("changedAt")]).catch(function(){});}) /* v2.6.0: a copy opened without a file id must never find this file to auto-save into */
      .then(function(){var old=IDB.db;return IDB.open().then(function(){try{old&&old.close();}catch(e){}
      return Promise.all(keys.map(function(k){return vals[k]!==undefined?IDB.put(k,vals[k]):Promise.resolve();}));});}).then(function(){return Promise.all([IDB.put("data",b.pl.data),IDB.put("users",{users:S.users})]);});}
  return p.then(function(){var same=FILE_STATE.changedAt===b.chAt||first; /* a change made while the file was written is not in it: it stays unsaved */
    return Promise.all([IDB.put("savedAt",b.pl.exportedAt),same?IDB.del("changedAt"):Promise.resolve()]).then(function(){return same;});})
    .then(function(same){if(same)FILE_STATE.changedAt="";else fsAutoLater();if(!quiet)audit("Save into file",how);fileBar();if(!quiet)renderPage(true);else fsAutoStatus();});}
function writeHandle(h,html){return h.createWritable().then(function(w){return w.write(new Blob([html],{type:"text/html"})).then(function(){return w.close();});});}
/* v4.1.1 · a save never fails, or waits, without a word. You clicked Save and nothing happened; two causes were found and
   reproduced on synthetic data: (1) when the browser stopped the write itself (an AbortError — Chrome and Edge give one when a
   security check or a company policy blocks the file, "Aborted due to security policy" / "blocked by Safe Browsing"), it was
   taken for Cancel in the file dialog and dropped without a message; (2) a click while a save was still running (auto-save
   included) was ignored. Now only Cancel in the file dialog is silent. Any other failure is said in plain words with the
   browser's own message, on the bar, which offers Try again, Choose the file… and Download instead; a click during a save
   says what it is waiting for; and a write the browser has not finished after a minute is reported with the same choices
   (the changes stay in this browser; if that write ends later and nothing newer was saved, it counts as saved).            */
var FS_STEP={s:"",at:0,name:""},FS_WATCH_MS=60000; /* s: permission · picker · check (reading the file first) · prepare · write */
function fsStep(s,name){FS_STEP.s=s;FS_STEP.at=Date.now();if(name!=null)FS_STEP.name=name;fileBar();}
function fsWhy(e){var n=e&&e.name||"",m=String(e&&e.message!=null?e.message:e||"").replace(/\s+/g," ").trim().replace(/\.$/,"").slice(0,220),w;
  if(m==="signed out")return "you were signed out — sign in and save again";
  if(n==="AbortError")w=/security|safe ?browsing|policy|virus|malware|blocked/i.test(m)?"the browser or a company security check stopped the file from being written":"the browser stopped writing the file";
  else if(n==="NoModificationAllowedError")w="the file is in use — OneDrive may be syncing it, or it is open in another program";
  else if(n==="NotAllowedError"||n==="SecurityError")w="the browser did not allow writing to the file";
  else if(n==="NotFoundError")w="the file was moved, renamed or deleted — choose it again";
  else if(n==="InvalidStateError")w="the file changed on disk while it was being written";
  else if(n==="QuotaExceededError")w="the disk is full";
  else return m||"no reason given";
  return w+(m?" (the browser said: “"+m+"”)":"");}
function fsStepText(){return FS_STEP.s==="permission"?"waiting for your answer to the browser’s question near the address bar":FS_STEP.s==="check"?"reading the file first":FS_STEP.s==="prepare"?"preparing the data":"writing the file";}
function fsBusyMsg(){var sec=Math.max(0,Math.round((Date.now()-FS_STEP.at)/1000));
  return "Already saving into “"+(FS_STEP.name||fileName())+"” — "+fsStepText()+(FS_STEP.s==="permission"?".":", "+sec+" s so far."+(sec>=10&&FS_STEP.s!=="prepare"?" OneDrive or a security check may be holding the file; the changes are kept in this browser.":""));}
/* a read or write of the file the browser has not finished in FS_WATCH_MS: say so and free the buttons */
function fsWatch(g){return setTimeout(function(){if(FILE_STATE.gen!==g||!FILE_STATE.busy)return;
  FILE_STATE.busy=false;FS_AUTO.state="stuck";FS_AUTO.err="";var nm=FS_STEP.name||fileName();FS_STEP.s="";fileBar();fsAutoStatus();
  toast("The browser has not finished writing “"+nm+"” after "+Math.round(FS_WATCH_MS/1000)+" s. The changes are kept in this browser.",true);},FS_WATCH_MS);}
function saveIntoFile(opts){opts=opts||{};
  if(bigTooLarge()){toast(bigFileMsg(),true);return;} /* v3.0.0 */
  if(FILE_STATE.busy){toast(fsBusyMsg());return;} /* v4.1.1: a click during a save is answered */
  if(!canSaveFile()){toast("Your role can't save data into the file.",true);return;}
  if(!S.protected){protectThen(function(){saveIntoFile(opts);});return;}
  var g=++FILE_STATE.gen,wd=null,st=function(x,n){if(g===FILE_STATE.gen)fsStep(x,n);};FILE_STATE.busy=true;var picker=!!window.showSaveFilePicker&&!opts.download; /* Download instead (v4.1.1): the path of browsers without file access */
  var getHandle=opts.pick||!picker?Promise.resolve(null):IDB.get("fileHandle").then(function(h){if(!h)return null;
    return (h.queryPermission?h.queryPermission({mode:"readwrite"}):Promise.resolve("granted")).then(function(s){if(s==="granted")return h;st("permission",h.name);return h.requestPermission({mode:"readwrite"}).then(function(s2){return s2==="granted"?h:null;});});}).catch(function(){return null;});
  getHandle.then(function(h){
    if(h){FS_AUTO.h=h;return {h:h};}
    if(!picker)return {h:null};
    st("picker");
    return window.showSaveFilePicker({suggestedName:fileName(),types:[{description:"Dashboard (HTML)",accept:{"text/html":[".html",".htm"]}}]}).catch(function(e){if(e&&e.name==="AbortError")e.cancelled=true;throw e;}) /* only Cancel in the dialog is silent */
      .then(function(nh){FS_AUTO.h=nh;return IDB.put("fileHandle",nh).then(function(){return {h:nh};},function(){return {h:nh};});});
  }).then(function(t){st("prepare",t.h?t.h.name:fileName());return buildSaved().then(function(b){
    if(t.h){st("write",t.h.name);wd=fsWatch(g);return writeHandle(t.h,b.html).then(function(){clearTimeout(wd);if(g!==FILE_STATE.gen){markChanged();return;} /* a newer save started meanwhile: write the newest again */
      FS_AUTO.state="ok";FS_AUTO.at=b.pl.exportedAt;FS_AUTO.err="";return afterSaved(b,"saved to "+t.h.name).then(function(){var zn=zNote(b.pl.data,b.html.length);toast("Saved into “"+t.h.name+"”"+(zn?" ("+zn+")":"")+"."+(fsAuto()?" From now on every change is saved into it automatically.":" Opened from OneDrive or anywhere, it loads this data and asks for sign-in."));});});}
    saveBlob(fileName(),new Blob([b.html],{type:"text/html"}));
    return afterSaved(b,"downloaded").then(function(){if(FS_AUTO.state!=="ok")FS_AUTO.state="";fileBar();fsAutoStatus();
      modal("Replace the file in your OneDrive folder",'<div class="note-box">'+(opts.download?'The dashboard with the changes was <b>downloaded</b> as “'+esc(fileName())+'”, instead of being written into the file.':'This browser can’t write to the file directly, so the saved dashboard was <b>downloaded</b> as “'+esc(fileName())+'”.')+'<br><br>Move it into your OneDrive folder and <b>replace</b> the old file (same name). Opened from there, it loads this data and asks for sign-in.'+(opts.download?'':' In Chrome or Edge, Save writes straight into the file.')+'</div>',[{label:"OK",pri:true}],true);});
  });}).catch(function(e){clearTimeout(wd);if(e&&e.cancelled)return;if(g!==FILE_STATE.gen)return;console.error(e);
      FS_AUTO.state="error";FS_AUTO.by="save";FS_AUTO.err=fsWhy(e);fileBar();fsAutoStatus();toast("Couldn't save into the file: "+FS_AUTO.err+".",true);})
    .then(function(){if(g===FILE_STATE.gen){FILE_STATE.busy=false;FS_STEP.s="";fileBar();}});
}
/* ---------- auto-save (v2.6.0): after the first "Save into file", every saved change goes into the same file ----------
   A few seconds after the last change (a batch of changes gives one write), the file chosen at the first save is
   written again with the same sealed payload as a manual save — no dialog. Browsers let a page write to a file only
   while it holds the permission: within a session after the first save, or on every visit when the browser keeps it
   ("Allow on every visit"). Without it the bar asks once ("Allow and save" — a click is required by the browser), and
   every later change saves by itself again. Only for users who may save into the file, with sign-in on; a browser
   without file access keeps the download path. Switch: Data page → "Auto-save into the file" (this browser).      */
var FS_AUTO={h:null,timer:null,state:"",at:"",err:""}; /* state: "" not tried · ok · need (permission) · nofile · error */
function fsAuto(){return lsGet("of_fs_auto",true)!==false;}
function fsHandle(){if(FS_AUTO.h)return Promise.resolve(FS_AUTO.h);return IDB.get("fileHandle").then(function(h){if(h)FS_AUTO.h=h;return h||null;},function(){return null;});}
function fsAutoLater(){clearTimeout(FS_AUTO.timer);if(!fsAuto())return;FS_AUTO.timer=setTimeout(function(){fsAutoSave();},FS_AUTO_MS);}
var FS_AUTO_MS=2500;
/* the file on disk must still be this dashboard (same file id) and not saved later from elsewhere */
function fsCheckFile(h){if(!h.getFile)return Promise.resolve(true);
  return h.getFile().then(function(f){return f.text();}).then(function(t){var i=t.indexOf('id="embedded-data"'),seg=i<0?"":t.slice(i,i+800),fid=(seg.match(/data-file="(f[0-9a-f]+)"/)||[])[1]||"",ex=(seg.match(/"exportedAt":"([^"]+)"/)||[])[1]||"";
    if(fid&&fid!==FILE_ID)throw new Error("the file now holds another copy of the dashboard — use Save into file to choose the file");
    if(ex&&FILE_STATE.savedAt&&ex>FILE_STATE.savedAt)throw new Error("the file was saved from another computer or window after this one — reopen the file to load those changes");
    return true;});}
function fsAutoSave(granted){if(bigTooLarge())return Promise.resolve(false);if(!fsAuto()||!S.ready||!FILE_ID||!canSaveFile()||!S.protected||!S.dek||!fileDirty())return Promise.resolve(false);
  if(FILE_STATE.busy){fsAutoLater();return Promise.resolve(false);}
  return fsHandle().then(function(h){if(!h){FS_AUTO.state="nofile";fileBar();return false;}
    return (granted||!h.queryPermission?Promise.resolve("granted"):h.queryPermission({mode:"readwrite"}).catch(function(){return "prompt";})).then(function(p){if(p!=="granted"){FS_AUTO.state="need";fileBar();fsAutoStatus();return false;}
      if(!S.ready||!S.dek)return false; /* signed out while waiting */
      FILE_STATE.busy=true;var g=++FILE_STATE.gen,wd=null,st=function(x,n){if(g===FILE_STATE.gen)fsStep(x,n);};st("check",h.name);wd=fsWatch(g); /* v4.1.1: steps, a time limit on the file's read and write, and plain reasons */
      return fsCheckFile(h).then(function(){clearTimeout(wd);st("prepare");return buildSaved();}).then(function(b){if(!S.ready||!S.dek||b.fid!==FILE_ID)throw new Error("signed out");st("write");wd=fsWatch(g);
          return writeHandle(h,b.html).then(function(){clearTimeout(wd);if(g!==FILE_STATE.gen){markChanged();return false;}FS_AUTO.state="ok";FS_AUTO.at=b.pl.exportedAt;FS_AUTO.err="";return afterSaved(b,"auto-saved to "+h.name,true).then(function(){return true;});});})
        .then(function(r){return r;},function(e){clearTimeout(wd);if(g!==FILE_STATE.gen)return false;if(e&&e.message==="signed out"){FS_AUTO.state="";return false;}console.error(e);FS_AUTO.state="error";FS_AUTO.by="auto";FS_AUTO.err=fsWhy(e);fileBar();fsAutoStatus();return false;})
        .then(function(r){if(g===FILE_STATE.gen){FILE_STATE.busy=false;FS_STEP.s="";fileBar();}if(r&&fileDirty())fsAutoLater();return r;});});},function(){FS_AUTO.state="error";FS_AUTO.by="auto";fileBar();return false;});}
function fsAutoStatus(){var t=document.getElementById("dsAutoTxt");if(t)t.textContent=fsAutoText();}
function fsAutoText(){if(!fsAuto())return "Off — save with Save into file or Ctrl+S.";if(!S.protected||!FS_AUTO.h)return "Starts after the first Save into file.";
  return FS_AUTO.state==="need"?"Waiting for the browser’s permission (the bar above).":FS_AUTO.state==="error"?"Last attempt failed"+(FS_AUTO.err?": "+FS_AUTO.err:"")+".":FS_AUTO.state==="stuck"?"Last attempt: the browser has not finished writing the file (the bar above).":"On — into “"+FS_AUTO.h.name+"”"+(FS_AUTO.at?", last saved "+new Date(FS_AUTO.at).toLocaleString():"")+".";}
/* the bar's button when the browser asks again: the click is the permission */
function fsAllowAndSave(){fsHandle().then(function(h){if(!h||!h.requestPermission){saveIntoFile();return;}
  h.requestPermission({mode:"readwrite"}).then(function(p){if(p==="granted"){FS_AUTO.state="";return fsAutoSave(true).then(function(ok){if(ok)toast("Saved into “"+h.name+"”. Changes save by themselves again.");});}toast("The browser did not allow writing to the file — use Save into file to pick it again.",true);},function(){saveIntoFile({pick:true});});});}

/* data saved into a file always needs sign-in: set up the admin first when access control is off */
function protectThen(next){
  modal("Turn on sign-in to save the data into the file",'<div class="note-box">The file in your OneDrive folder can be opened by anyone who gets it, so its data is saved <b>encrypted</b> and the file asks for a username and password. Create your <b>Admin</b> account (keep the password safe — there is no recovery). Add Editors and Viewers later on the Access page.</div>'+
    '<div class="frow"><div class="fld"><label>Admin username</label><input id="ptU" autocomplete="username"></div><div class="fld"><label>Password (8+)</label><input id="ptP" type="password" autocomplete="new-password"></div><div class="fld"><label>Confirm</label><input id="ptP2" type="password" autocomplete="new-password"></div></div><div class="errline" id="ptErr"></div>',
    [{label:"Cancel"},{label:"Turn on sign-in and save",pri:true,onClick:function(back,close){var u=back.querySelector("#ptU").value.trim(),p=back.querySelector("#ptP").value,p2=back.querySelector("#ptP2").value,er=back.querySelector("#ptErr");
      if(!u){er.textContent="Enter a username.";return false;}if(!pwOK(p)){er.textContent=pwWhy(p);return false;}if(p!==p2){er.textContent="The passwords don't match.";return false;}
      er.textContent="Setting up…";
      newDEK().then(function(dek){S.dek=dek;return wrapFor(u,"admin",p,dek);}).then(function(rec){S.users=[rec];S.protected=true;S.user=u;S.role="admin";S.via="password";S.audit=[];
        return Promise.all([saveUsers(),saveData(),saveSettings()]);}).then(function(){audit("Access control on","admin "+u+" (from Save into file)");applyPermsUI();startIdle();close();next();})
        .catch(function(){er.textContent="Couldn't turn on sign-in.";});return false;}}],true);
}

/* ---------- UI: header button, status bar, Data page card, Ctrl+S, leave warning ---------- */
function fileBar(){var b=document.getElementById("filebar"),btn=document.getElementById("btnSaveFile");if(!b)return;
  if(btn){btn.classList.toggle("hidden",!canSaveFile());btn.classList.toggle("dirty",fileDirty());btn.title=fileDirty()?"Changes not saved into the dashboard file yet — click to save":"Save the data into the dashboard file";}
  var autoOk=fsAuto()&&S.protected&&(FS_AUTO.state==="ok"||FS_AUTO.state==="")&&!!FS_AUTO.h&&!FILE_STATE.newerLocal; /* auto-save will write it in a moment */
  var show=S.ready&&canSaveFile()&&(fileDirty()||FILE_STATE.newerLocal)&&!autoOk;
  b.classList.toggle("hidden",!show);if(!show)return;
  b.classList.remove("fb-multi");
  if(bigTooLarge()){b.innerHTML='<span class="t"><b>'+esc(bigFileHead())+'</b> '+esc(bigFileMsg())+'</span>';return;} /* v3.0.0 */
  if(FILE_STATE.busy&&FS_STEP.s&&FS_STEP.s!=="picker"){b.innerHTML='<span class="t"><b>'+(FS_STEP.s==="permission"?'The browser asks before it saves into “'+esc(FS_STEP.name||fileName())+'”.</b> Answer its question near the address bar.':'Saving into “'+esc(FS_STEP.name||fileName())+'”…</b> '+esc(fsStepText().replace(/^./,function(c){return c.toUpperCase();}))+'.')+'</span> <button type="button" class="btn pri" id="fbSave" disabled>Saving…</button>';return;} /* v4.1.1: the bar shows the save in progress */
  if(fsAuto()&&FS_AUTO.state==="need"){b.innerHTML='<span class="t"><b>Auto-save is waiting for your permission.</b> The browser asks once before this page writes to “'+esc(FS_AUTO.h&&FS_AUTO.h.name||fileName())+'” again; after that every change is saved into it by itself.</span> <button type="button" class="btn pri" id="fbSave">Allow and save</button>';
    document.getElementById("fbSave").addEventListener("click",fsAllowAndSave);return;}
  if(FS_AUTO.state==="stuck"||FS_AUTO.state==="error"){var nm=esc(FS_AUTO.h&&FS_AUTO.h.name||fileName()); /* v4.1.1: what stopped it, and three ways on */
    b.innerHTML='<span class="t">'+(FS_AUTO.state==="stuck"?'<b>The browser has not finished writing “'+nm+'”.</b> OneDrive may be syncing the file, or a security check may be holding it.':'<b>'+(FS_AUTO.by==="save"?"Couldn’t save into the file":"Auto-save could not write the file")+(FS_AUTO.err?": "+esc(FS_AUTO.err):"")+'.</b>')+' The changes are kept in this browser.</span> <span class="fb-acts"><button type="button" class="btn pri" id="fbSave">Try again</button>'+(window.showSaveFilePicker?'<button type="button" class="btn" id="fbPick">Choose the file…</button>':'')+'<button type="button" class="btn" id="fbDl">Download instead</button></span>';
    b.classList.add("fb-multi");document.getElementById("fbSave").addEventListener("click",function(){saveIntoFile();});var fp=document.getElementById("fbPick");if(fp)fp.addEventListener("click",function(){saveIntoFile({pick:true});});document.getElementById("fbDl").addEventListener("click",function(){saveIntoFile({download:true});});return;}
  /* v2.10 wording: one message per state (the auto-save error has its own bar above) */var fbNew=FILE_STATE.newerLocal;b.innerHTML='<span class="t"><b>'+(fbNew?"This browser has newer changes than the file.":"Not saved into the file yet.")+'</b> '+(fbNew?"Save into file so the dashboard file on OneDrive has them too.":"This data is only in this browser. Save it into the dashboard file to keep it on OneDrive, open it anywhere and protect it with sign-in.")+(fsAuto()&&window.showSaveFilePicker?" After that, changes are saved into the file automatically.":"")+'</span> <button type="button" class="btn pri" id="fbSave">Save into file</button>';
  document.getElementById("fbSave").addEventListener("click",function(){saveIntoFile();});}
(function(){var app=document.getElementById("btnApp");if(app&&!document.getElementById("btnSaveFile")){var b=document.createElement("button");b.className="hbtn hidden";b.id="btnSaveFile";b.type="button";
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg><span class="lbl">Save</span>';
    app.parentNode.insertBefore(b,app);b.addEventListener("click",function(){saveIntoFile();});}
  var sb=document.getElementById("syncbar");if(sb&&!document.getElementById("filebar")){var f=document.createElement("div");f.className="syncbar hidden";f.id="filebar";f.setAttribute("data-html2canvas-ignore","true");sb.parentNode.insertBefore(f,sb.nextSibling);}
  document.addEventListener("keydown",function(e){if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&(e.key==="s"||e.key==="S")&&S.ready&&canSaveFile()){e.preventDefault();saveIntoFile();}});
  window.addEventListener("beforeunload",function(e){if(S.ready&&canSaveFile()&&fileDirty()){e.preventDefault();e.returnValue="";return "";}});})();
var _applyPermsUI3=applyPermsUI;applyPermsUI=function(){_applyPermsUI3();fileBar();};
var _ready3=ready;ready=function(){_ready3();fileBar();fsHandle().then(function(){fileBar();fsAutoStatus();if(fileDirty())fsAutoLater();});};
var _lockFS=lock;lock=function(){clearTimeout(FS_AUTO.timer);return _lockFS.apply(this,arguments);}; /* signing out cancels a pending auto-save; the change stays in this browser and is saved at the next sign-in */ /* the remembered file: a change left unsaved last time is saved now (or the bar asks) */
var _pgData3=pgData;pgData=function(el){_pgData3(el);var grid=el.querySelector(".grid");if(!grid||!can("downloadData")||S.sso)return;
  var h='<div class="note-box">Uploaded data is kept in <b>this browser</b> only, and company browsers often clear it when they close. <b>Save into file</b> writes the data, the item master and the user accounts into the dashboard HTML itself — pick the file in your OneDrive folder once and it is remembered. Opened from OneDrive (or sent to someone), the file loads its data and <b>always asks for sign-in</b>; the data inside is encrypted.</div>'+
    '<div class="vnote">'+(FILE_STATE.savedAt?"Last saved into the file: <b>"+esc(new Date(FILE_STATE.savedAt).toLocaleString())+"</b>. ":"Not saved into a file yet. ")+(fileDirty()?'<span style="color:var(--warn)">There are changes since then.</span>':'')+(S.protected?"":" Saving turns on sign-in first.")+'</div>'+
    '<div class="frow" style="margin-top:8px"><button class="btn pri" id="dsSave" type="button">Save into file</button>'+(window.showSaveFilePicker?'<button class="btn" id="dsPick" type="button">Save into a different file…</button>':'')+'<span class="vnote" style="margin:0">Shortcut: Ctrl+S.'+(window.showSaveFilePicker?'':' This browser downloads the file — replace the one in OneDrive with it.')+'</span></div>'+
    (window.showSaveFilePicker?'<div class="frow" style="margin-top:8px;align-items:center"><label class="chk"><input type="checkbox" id="dsAuto"'+(fsAuto()?' checked':'')+'> Auto-save into the file after every change</label><span class="vnote" id="dsAutoTxt" style="margin:0">'+esc(fsAutoText())+'</span></div>':'');
  var d=document.createElement("div");d.innerHTML=visual(12,"Keep the data with the dashboard file","",h,"");grid.insertBefore(d.firstChild,grid.children[1]||null);
  document.getElementById("dsSave").addEventListener("click",function(){saveIntoFile();});var au=document.getElementById("dsAuto");if(au)au.addEventListener("change",function(){lsSet("of_fs_auto",au.checked);if(au.checked){FS_AUTO.state="";fsAutoLater();}else clearTimeout(FS_AUTO.timer);toast(au.checked?"Auto-save on: changes are saved into the file by themselves.":"Auto-save off: use Save into file (Ctrl+S).");renderPage(true);});var pk=document.getElementById("dsPick");if(pk)pk.addEventListener("click",function(){saveIntoFile({pick:true});});};
if(window.__TEST__)window.__FS={file:function(){return FILE_STATE;},step:function(){return FS_STEP;},watch:function(ms){if(ms!=null)FS_WATCH_MS=ms;return FS_WATCH_MS;},why:fsWhy,busyMsg:fsBusyMsg};
