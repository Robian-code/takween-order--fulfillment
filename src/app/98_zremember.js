/* ================= v3.0.2 · remember my password on this computer =================
   The sign-in screen gets a box "Remember my password on this computer" (off unless ticked). After a sign-in with the box
   ticked, the next time this dashboard file is opened in this browser the username and password are filled in: press
   Sign in. Everything else about signing in is unchanged (the same check, the same pause after wrong attempts, the same
   limits for a limited user, the same sign-out after inactivity).
   How it is kept, and where:
   - in this browser's storage for this dashboard file only (IndexedDB, the file's own database), never in the file, a
     shared copy, a backup or anything sent anywhere;
   - v3.0.16 (independent audit): the password itself is no longer kept. What is kept is the key the password turns into
     at sign-in (PBKDF2, the same 210,000 rounds and the account's own salt), held by the browser as "non-extractable":
     the page can use it, no script can read it out, and the password cannot be worked back from it. v3.0.17: the
     password box shows dots again (you read the empty box as "not saved"): they are a random stand-in made each time
     the screen opens, never the password, so nothing can copy the password from the form either. Before v3.0.16 the password was kept encrypted, and another HTML file opened
     from this computer in the same browser could decrypt it (pages opened from files share one storage); a password
     kept that way is turned into the key the first time the sign-in screen opens. Such a page could still use the kept
     key to open this dashboard's data, so the box is for your own computer only (the screen and the Guide say so);
   - not offered where the browser cannot keep it (no storage for the page, an online preview, no WebCrypto).
   It is forgotten when the box is unticked at a sign-in, with "Forget the saved password", and on its own when it stops
   working (the password was changed or the account removed): the screen says so. Anyone who can open this browser on
   this computer can then sign in as you, so it is for your own computer only (the Guide says so). */
var REM={on:false,pre:null,tok:""};
function remCan(){var framed=false;try{framed=window.self!==window.top;}catch(e){framed=true;}
  return !!(IDB.db&&window.crypto&&crypto.subtle&&!window.__takweenSoftCrypto&&typeof crypto.subtle.generateKey==="function"&&!framed);} /* the soft-crypto fallback (00_softcrypto.js) cannot keep a key out of reach, so the box is not offered with it */
function remRec(u){var l=String(u||"").toLowerCase();return (S.users||[]).filter(function(x){return x.u.toLowerCase()===l;})[0]||null;}
/* keep the key the password makes for this account (never the password) */
function remSave(u,p){var rec=remRec(u);if(!rec||!rec.salt)return remForget();
  return REM_DERIVE(p,new Uint8Array(bufFromB64(rec.salt))).then(function(k){return IDB.put("remember",{v:2,u:rec.u,salt:rec.salt,kek:k,at:new Date().toISOString()});}).then(function(){return IDB.del("remKey");});}
function remLoad(){if(!remCan())return Promise.resolve(null);
  return Promise.all([IDB.get("remember"),IDB.get("remKey")]).then(function(x){var r=x[0],k=x[1];if(!r)return null;
    if(r.v===2){var rec=remRec(r.u);if(!rec||rec.salt!==r.salt||!r.kek||r.kek.extractable!==false)return remForget().then(function(){return rec?{u:rec.u,stale:true}:null;}); /* the password was changed (a new salt) or the account removed */return {u:rec.u,kek:r.kek,salt:r.salt};}
    /* a password kept by an older version: turn it into the key once, then drop it */
    if(!k||!r.iv||!r.ct)return null;
    return crypto.subtle.decrypt({name:"AES-GCM",iv:r.iv},k,r.ct).then(function(b){var o=JSON.parse(new TextDecoder().decode(b));if(!(o&&typeof o.u==="string"&&typeof o.p==="string"&&o.u===r.u))return null;
      return remSave(o.u,o.p).then(function(){return remLoad();});});}).catch(function(){return null;});}
function remForget(){REM.pre=null;REM.tok="";return Promise.all([IDB.del("remember"),IDB.del("remKey")]).then(function(){},function(){});}
/* sign-in itself is unchanged: with the stand-in in the password box, deriveKEK hands back the kept key for that
   account's salt only, so the same check (unwrapFor), the same pause after wrong attempts and the same limits apply */
var REM_DERIVE=deriveKEK;deriveKEK=function(pw,salt){var P=REM.pre;if(P&&P.kek&&REM.tok&&pw===REM.tok&&salt&&b64FromBuf(salt)===P.salt)return Promise.resolve(P.kek);return REM_DERIVE(pw,salt);};
function remTok(){var a=crypto.getRandomValues(new Uint8Array(12)),t="";for(var i=0;i<a.length;i++)t+=String.fromCharCode(97+a[i]%26);return t;}
var _showLoginREM=showLogin;showLogin=function(msg){_showLoginREM(msg);if(!remCan())return;var pw=document.getElementById("lgP"),form=document.getElementById("lgForm");if(!pw||!form)return;
  var row=document.createElement("div");row.className="lgrem";
  row.innerHTML='<label class="lgrem-l"><input type="checkbox" id="lgRem"> Remember my password on this computer</label><button type="button" class="lgrem-f" id="lgForget" hidden>Forget the saved password</button><div class="lgrem-n" id="lgRemN" aria-live="polite"></div>';
  pw.closest(".fld").insertAdjacentElement("afterend",row);
  var n=row.querySelector("#lgRemN"),fg=row.querySelector("#lgForget"),cb=row.querySelector("#lgRem"),uu=document.getElementById("lgU");
  fg.addEventListener("click",function(){remForget().then(function(){pw.placeholder="";if(REM.pre===null&&pw.value&&uu.value){pw.value="";}cb.checked=false;fg.hidden=true;n.textContent="The saved password is forgotten on this computer.";uu.focus();});});
  remLoad().then(function(o){if(!o||!document.body.contains(pw))return;if(uu.value||pw.value)return; /* someone already typed */
    if(o.stale){uu.value=o.u;n.textContent="The saved password no longer works (it may have been changed), so it was forgotten. Type your password.";try{pw.focus();}catch(e){}return;}
    REM.tok=remTok();uu.value=o.u;pw.value=REM.tok;cb.checked=true;fg.hidden=false;REM.pre=o;n.textContent="Your password is saved on this computer. Press Sign in.";var b=document.getElementById("lgBtn");if(b)try{b.focus();}catch(e){}});
  /* a saved password that no longer works is forgotten, and the screen says so */
  var msg0=document.getElementById("lgMsg");if(msg0)new MutationObserver(function(){if(REM.pre&&/Wrong username or password/.test(msg0.textContent)&&pw.value===REM.tok&&uu.value.trim().toLowerCase()===REM.pre.u.toLowerCase()){
      remForget().then(function(){cb.checked=false;fg.hidden=true;pw.value="";pw.placeholder="";n.textContent="The saved password no longer works (it may have been changed), so it was forgotten. Type your password.";try{pw.focus();}catch(e){}});}}).observe(msg0,{childList:true,characterData:true,subtree:true});};
/* after a successful sign-in from the form: keep or forget, as the box says */
var _afterLoginREM=afterLogin;afterLogin=function(){var cb=document.getElementById("lgRem"),uu=document.getElementById("lgU"),pw=document.getElementById("lgP"),want=cb?cb.checked:null,u=S.user,p=pw?pw.value:"";
  var r=_afterLoginREM.apply(this,arguments);if(want===null||!remCan())return r;
  return Promise.resolve(r).then(function(v){var ok=!!(S.user&&S.user===u&&!document.getElementById("lgU"));if(!ok)return v;
    return (want?(REM.pre&&REM.tok&&p===REM.tok?Promise.resolve():p?remSave(u,p):remForget()):remForget()).then(function(){return v;},function(e){console.warn("remember",e);return v;});});};
/* the file's own storage moves when the dashboard is first saved into a file (85_filesave.js): the saved password moves with it */
var _afterSavedREM=afterSaved;afterSaved=function(b,how,quiet){var first=!FILE_ID;if(!first)return _afterSavedREM.apply(this,arguments);
  var keep=Promise.all([IDB.get("remember"),IDB.get("remKey")]).catch(function(){return [null,null];}),args=arguments,self=this;
  return keep.then(function(x){var r=_afterSavedREM.apply(self,args);return Promise.resolve(r).then(function(v){if(!x[0])return v;return Promise.all([IDB.put("remember",x[0])].concat(x[1]?[IDB.put("remKey",x[1])]:[])).then(function(){return v;},function(){return v;});});});};
if(window.__TEST__)window.__REM={can:function(){return remCan();},load:function(){return remLoad();},forget:function(){return remForget();},raw:function(){return Promise.all([IDB.get("remember"),IDB.get("remKey")]);}};
