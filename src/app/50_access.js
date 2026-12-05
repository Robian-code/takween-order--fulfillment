
/* ================= Access control additions (takween-auth-gate behaviour) =================
   - Per-user data limits (Products / Channels / Regions / Depots), sealed into the user's key:
     the limits are part of the AES-GCM additionalData, so editing them in storage breaks that login.
   - Shared copies with data always require sign-in: Download app sets up access control first.
   - Badge menu: Change my password · Activity log · Users & settings · Sign out.
   - data-auth-min / data-auth-role attributes on any element; window.TakweenAuth API.
   - Optional company sign-in (Microsoft Entra via /.auth/me or server-injected meta tags) for copies
     hosted on a company site; opened from a file, those copies fall back to password sign-in.
   Everything is client-side; see the limits on the Access page.                                   */
var SCOPE_DIMS=[["p","Products"],["ch","Channels"],["rg","Regions"],["dp","Depots"]];
var ROLE_RANK={viewer:1,editor:2,admin:3};
var LIMITED_BLOCK={import:1,remove:1,downloadData:1,users:1,settings:1,formulas:1,audit:1};
function scopeKey(sc){if(!sc)return "";return SCOPE_DIMS.filter(function(d){return sc[d[0]]&&sc[d[0]].length;}).map(function(d){return d[0]+"="+sc[d[0]].slice().sort().join(",");}).join(";");}
function scopeClean(sc){if(!sc)return null;var o={};SCOPE_DIMS.forEach(function(d){if(sc[d[0]]&&sc[d[0]].length)o[d[0]]=sc[d[0]].slice().sort();});return Object.keys(o).length?o:null;}
function scopeText(sc){sc=scopeClean(sc);if(!sc)return "";var t=SCOPE_DIMS.filter(function(d){return sc[d[0]];}).map(function(d){return d[1]+": "+sc[d[0]].join(", ");}).join(" · ");
  return ' <span class="pill" title="'+esc(t)+'">limited</span>';}
function scopeValues(dim){var v=uniq(S.rows.map(function(r){return r[dim];}).filter(function(x){return x&&x.charAt(0)!=="(";}));
  if(dim==="p")v=uniq(PRODUCTS.concat(v));if(dim==="ch")v=uniq(CHANNELS.filter(function(c){return c!=="Unassigned";}).concat(v));if(dim==="rg")v=uniq(REGIONS.concat(v));return sortVals(dim,v);}
function scopeFormHtml(prefix,sc){sc=sc||{};
  return '<div class="scopebox" data-scope="'+prefix+'"><div class="vnote" style="margin:8px 0 4px"><b>Data limits</b> (optional, for Editors and Viewers) — the user only sees these values. Leave a list empty for all. A limited user gets only their slice of the data, encrypted with its own key, and can’t load, remove or download data.</div><div class="frow">'+
    SCOPE_DIMS.map(function(d){var vals=scopeValues(d[0]),sel=sc[d[0]]||[];vals=uniq(vals.concat(sel));
      return '<div class="fld"><label>'+d[1]+'</label><select multiple size="4" data-sc="'+d[0]+'" style="min-width:150px">'+vals.map(function(v){return '<option'+(sel.indexOf(v)>=0?' selected':'')+'>'+esc(v)+'</option>';}).join("")+'</select></div>';}).join("")+'</div></div>';}
function readScopeForm(root,prefix,role){if(role==="admin")return null;var box=root.querySelector('[data-scope="'+prefix+'"]');if(!box)return null;var sc={};
  box.querySelectorAll("select[data-sc]").forEach(function(s){var v=Array.prototype.filter.call(s.options,function(o){return o.selected;}).map(function(o){return o.value;});if(v.length)sc[s.getAttribute("data-sc")]=v;});return scopeClean(sc);}

/* key wrapping now binds the data limits too (records without limits keep the original format) */
aadFor=function(u,role,sc){var k=scopeKey(scopeClean(sc));return TE.encode(String(u).toLowerCase()+"|"+role+(k?"|"+k:""));};
wrapFor=function(u,role,pw,dek,sc){sc=role==="admin"?null:scopeClean(sc);var salt=rnd(16),iv=rnd(12);
  return Promise.all([deriveKEK(pw,salt),crypto.subtle.exportKey("raw",dek)]).then(function(x){
    return crypto.subtle.encrypt({name:"AES-GCM",iv:iv,additionalData:aadFor(u,role,sc)},x[0],x[1]);}).then(function(ct){
    var rec={u:u,role:role,salt:b64FromBuf(salt),iv:b64FromBuf(iv),wrapped:b64FromBuf(ct),created:new Date().toISOString()};if(sc)rec.scope=sc;return rec;});};
unwrapFor=function(rec,pw){return deriveKEK(pw,new Uint8Array(bufFromB64(rec.salt))).then(function(kek){
  return crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(bufFromB64(rec.iv)),additionalData:aadFor(rec.u,rec.role,rec.scope)},kek,bufFromB64(rec.wrapped));}).then(function(raw){
  return crypto.subtle.importKey("raw",raw,{name:"AES-GCM",length:256},true,["encrypt","decrypt"]);});};

/* permissions: limited users and hosted (SSO) copies are read-only */
var _can1=can;can=function(p){if(S.sso&&(p==="import"||p==="remove"||p==="users"||p==="settings"||p==="formulas"||p==="downloadData"))return false;if(S.scope&&LIMITED_BLOCK[p])return false;return _can1(p);};
function hasRole(r){if(!S.protected)return true;return (ROLE_RANK[S.role]||0)>=(ROLE_RANK[r]||9);}
/* apply the signed-in user's limits to everything loaded (never saved back) */
function scopeApply(){var sc=S.scope;if(!sc)return;var sets={};Object.keys(sc).forEach(function(k){sets[k]=inSet(sc[k]);});
  function ok(r,chKey){for(var k in sets){var v=k==="ch"?(r.ch||normChan(r[chKey]||"")):r[k];if(v===undefined||v===null||v==="")continue;if(!sets[k][v])return false;}return true;}
  S.rows=S.rows.filter(function(r){return ok(r);});S.sales=S.sales.filter(function(r){return ok(r,"ach");});S.budget=S.budget.filter(function(r){return ok(r,"ach");});rebuildIndex();}
var _applyLoaded1=applyLoaded;applyLoaded=function(obj){_applyLoaded1(obj);scopeApply();};
var _saveData1=saveData;saveData=function(){if(S.scope||S.sso)return Promise.resolve();return _saveData1();};

/* ---------- data-auth-* attributes, badge menu, TakweenAuth API ---------- */
function applyAuthAttrs(root){(root||document).querySelectorAll("[data-auth-min],[data-auth-role]").forEach(function(n){var show=true;
  if(n.hasAttribute("data-auth-min"))show=hasRole(n.getAttribute("data-auth-min"));
  if(show&&n.hasAttribute("data-auth-role")&&S.protected)show=n.getAttribute("data-auth-role").split(/[\s,]+/).indexOf(S.role)>=0;
  n.classList.toggle("hidden",!show);});}
var _applyPermsUI1=applyPermsUI;applyPermsUI=function(){_applyPermsUI1();applyAuthAttrs(document);badgeExtras();};
var _renderPage1=renderPage;renderPage=function(k){_renderPage1(k);applyAuthAttrs(document.getElementById("page"));};
function badgeExtras(){var ub=document.getElementById("userBadge");if(!ub)return;var mb=document.getElementById("acctBtn");
  if(!mb){var w=document.createElement("span");w.className="menuwrap";w.innerHTML='<button class="hbtn" id="acctBtn" type="button" aria-haspopup="menu" title="Account">▾</button><div class="menu hidden" id="acctMenu" role="menu"></div>';
    ub.insertBefore(w,document.getElementById("btnLock"));mb=document.getElementById("acctBtn");
    mb.addEventListener("click",function(e){e.stopPropagation();var m=document.getElementById("acctMenu");if(!m.classList.contains("hidden")){m.classList.add("hidden");return;}
      var items=[["pw","Change my password"]];if(S.via!=="sso"&&can("audit"))items.push(["log","Activity log"]);if(can("users"))items.push(["users","Users & settings"]);items.push(["out","Sign out"]);
      m.innerHTML=(S.scope?'<div class="vnote" style="padding:6px 10px;margin:0">Your view is limited: '+esc(SCOPE_DIMS.filter(function(d){return S.scope[d[0]];}).map(function(d){return d[1]+" "+S.scope[d[0]].join(", ");}).join(" · "))+'</div>':'')+
        items.filter(function(x){return !(x[0]==="pw"&&S.via==="sso");}).map(function(x){return '<button type="button" data-acct="'+x[0]+'">'+x[1]+'</button>';}).join("");m.classList.remove("hidden");});
    document.addEventListener("click",function(e){var m=document.getElementById("acctMenu");if(!m)return;var b=e.target.closest("[data-acct]");if(!b){if(!e.target.closest("#acctMenu"))m.classList.add("hidden");return;}
      m.classList.add("hidden");var a=b.getAttribute("data-acct");if(a==="pw")changeMyPassword();else if(a==="log")activityLog();else if(a==="users")goPage("admin");else if(a==="out")lock("manual");});}
  var role=document.getElementById("userRole");if(role)role.title=S.scope?"Limited view":"";
  if(role&&S.scope&&role.textContent.indexOf("limited")<0)role.textContent=S.role+" · limited";
  if(role&&S.via==="sso")role.textContent=S.role+" · SSO";}
function changeMyPassword(){var me=S.users.filter(function(x){return x.u.toLowerCase()===String(S.user).toLowerCase();})[0];if(!me){toast("No password account for this sign-in.",true);return;}
  modal("Change my password",'<div class="fld"><label>Current password</label><input id="cpOld" type="password" autocomplete="current-password"></div><div class="fld"><label>New password (8+ characters)</label><input id="cpNew" type="password" autocomplete="new-password"></div><div class="fld"><label>Confirm new password</label><input id="cpNew2" type="password" autocomplete="new-password"></div><div class="errline" id="cpErr"></div>',
    [{label:"Cancel"},{label:"Change password",pri:true,onClick:function(back,close){var o=back.querySelector("#cpOld").value,n=back.querySelector("#cpNew").value,n2=back.querySelector("#cpNew2").value,er=back.querySelector("#cpErr");
      if(!pwOK(n)){er.textContent=pwWhy(n,"The new password");return false;}if(n!==n2){er.textContent="The new passwords don't match.";return false;}er.textContent="Checking…";
      unwrapFor(me,o).then(function(){return wrapFor(me.u,me.role,n,S.dek,me.scope);}).then(function(rec){S.users=S.users.map(function(x){return x.u===me.u?rec:x;});return saveUsers();})
        .then(function(){audit("Change password",me.u);toast("Password changed.");close();},function(){er.textContent="The current password is wrong.";});return false;}}],true);}
function activityLog(){var au=(S.audit||[]).slice(-500).reverse();
  modal("Activity log",au.length?'<div class="tblwrap" style="max-height:60vh"><table class="mx"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Detail</th></tr></thead><tbody>'+au.map(function(a){return '<tr><td>'+esc(new Date(a.t).toLocaleString())+'</td><td style="text-align:left">'+esc(a.u)+'</td><td style="text-align:left">'+esc(a.a)+'</td><td style="text-align:left;white-space:normal">'+esc(a.d)+'</td></tr>';}).join("")+'</tbody></table></div>':emptyBox("No activity recorded yet."),
    [{label:"Close"},{label:"Export CSV",onClick:function(){var L=["When,User,Action,Detail"].concat(au.map(function(a){return [a.t,a.u,a.a,a.d].map(function(v){return csvCell(v==null?"":String(v));}).join(",");}));
      saveBlob("Activity_log.csv",new Blob(["\ufeff"+L.join("\r\n")],{type:"text/csv"}));return false;}}]);}
var AUTH_READY_RES=null;
window.TakweenAuth={ready:new Promise(function(r){AUTH_READY_RES=r;}),get user(){return S.user;},get role(){return S.user?S.role:null;},
  hasRole:function(r){return !!S.user&&hasRole(r);},can:function(p){return ROLE_RANK[p]?hasRole(p):can(p);},
  log:function(a,d){audit(a,d);},signOut:function(){lock("manual");},refresh:function(){applyAuthAttrs(document);},
  seal:function(o){return seal(o);},open:function(r){return unseal(r);},
  store:{set:function(n,o){return seal(o).then(function(rec){return IDB.put("app:"+n,rec);});},get:function(n){return IDB.get("app:"+n).then(unseal);},del:function(n){return IDB.del("app:"+n);}}};
var _ready1=ready;ready=function(){_ready1();if(S.user||!S.protected){if(AUTH_READY_RES)AUTH_READY_RES({user:S.user,role:S.protected?S.role:"admin",via:S.via||(S.protected?"password":"open")});
  try{window.dispatchEvent(new CustomEvent("takween-auth:ready",{detail:{user:S.user,role:S.role,via:S.via}}));}catch(e){}}};
var _lock1=lock;lock=function(reason){try{window.dispatchEvent(new CustomEvent("takween-auth:signout",{detail:{reason:reason}}));}catch(e){}
  if(S.sso){location.reload();return;}S.scope=null;_lock1(reason);};

/* ---------- Access page: extra notes and SSO defaults ---------- */
var _pgAdmin1=pgAdmin;pgAdmin=function(el){_pgAdmin1(el);if(!S.protected||!can("users"))return;var grid=el.querySelector(".grid");if(!grid)return;
  var sso=S.settings.sso||{};
  var h='<div class="form"><div class="note-box">For a copy published on a company site behind Microsoft Entra ID (Azure App Service / Static Web Apps, or a server that adds <code>&lt;meta name="takween-user"&gt;</code> and <code>&lt;meta name="takween-groups"&gt;</code>), people can sign in with their company account. Map Entra group names or IDs (comma-separated) to roles. Create the copy with <b>Download app → For hosting with company sign-in</b>.</div>'+
    ['admin','editor','viewer'].map(function(r){return '<div class="fld"><label>'+r.charAt(0).toUpperCase()+r.slice(1)+' groups</label><input data-ssog="'+r+'" value="'+esc((sso[r]||[]).join(", "))+'" placeholder="e.g. SupplyChain-Planners"></div>';}).join("")+
    '<div><button class="btn pri" id="btnSso" type="button">Save SSO groups</button></div><div class="vnote">A hosted copy can’t be encrypted with a password key, so its data is protected by the company site. Opened from a file, it falls back to password sign-in, which hides the page but doesn’t encrypt the file.</div></div>';
  var d=document.createElement("div");d.innerHTML=visual(6,"Company sign-in (SSO) for hosted copies","",h,"")+
    visual(6,"How shared copies are protected","",'<div class="note-box"><b>Download app → With my data</b> always uses sign-in: the data inside the file is encrypted with this dashboard’s key, and only the accounts listed on this page can open it. Each person’s role and data limits are sealed into their key — editing them breaks that login. 5 wrong passwords pause sign-in (30 s, doubling to 15 min); idle sign-out after '+S.settings.autolockMin+' minutes.</div><div class="vnote">Limits: this is protection inside a browser file, with no server. Anyone who can sign in sees what the page shows them. A limited user’s password opens a separate key that decrypts only their slice of the data, so even editing the file shows them nothing more. Give accounts only to people allowed to see what they’ll get. Lost passwords can’t be recovered; keep a second Admin.</div>',"");
  while(d.firstChild)grid.appendChild(d.firstChild);
  document.getElementById("btnSso").addEventListener("click",function(){var o={};grid.querySelectorAll("[data-ssog]").forEach(function(i){o[i.getAttribute("data-ssog")]=i.value.split(/[,;]/).map(function(x){return x.trim();}).filter(Boolean);});
    S.settings.sso=o;saveSettings().then(function(){audit("Settings","SSO groups saved");toast("SSO groups saved.");});});};

/* ---------- Download app: shared data always needs sign-in ---------- */
function recipientRowHtml(i){return '<div class="frow rcp" data-rcp="'+i+'"><div class="fld"><label>Username</label><input data-r="u" autocomplete="off"></div><div class="fld"><label>Role</label><select data-r="role"><option value="viewer">Viewer</option><option value="editor">Editor</option></select></div><div class="fld"><label>Temporary password</label><input data-r="p" type="password" autocomplete="new-password"></div></div>'+scopeFormHtml("rc"+i,null);}
downloadApp=function(){
  if(!can("download"))return;var dataOK=can("downloadData")&&S.rows.length;
  var users=S.protected?S.users.map(function(u){return esc(u.u)+' <span class="pill">'+esc(u.role)+'</span>'+scopeText(u.scope);}).join(" · "):"";
  var body='<div class="note-box">Saves this dashboard as a single HTML file that works offline in Chrome or Edge — double-click to open.</div>'+
    '<div class="form" style="margin-top:10px"><label class="chk"><input type="radio" name="dlMode" value="plain" checked> <b>Without data</b> — a clean copy</label>'+
    (dataOK?'<label class="chk"><input type="radio" name="dlMode" value="data"> <b>With my data</b> ('+fmtKg(S.rows.length)+' rows'+(S.im?' + item master':'')+') — encrypted; people must sign in to open it</label>'+
      (can("users")||!S.protected?'<label class="chk"><input type="radio" name="dlMode" value="sso"> <b>For hosting with company sign-in (SSO)</b> — for a company site behind Microsoft Entra ID</label>':''):'')+'</div>'+
    '<div id="dlMore"></div>';
  var md=modal("Download app",body,[{label:"Cancel"},{label:"Download",pri:true,onClick:function(back,close){return dlGo(back,close);}}],false);
  var back=md.el,more=back.querySelector("#dlMore"),nr=0;
  function draw(){var mode=back.querySelector('input[name="dlMode"]:checked').value;
    if(mode==="plain"){more.innerHTML="";return;}
    var h='';
    if(!S.protected)h+='<div class="filecard"><h4>1 · Turn on sign-in (required to share data)</h4><div class="vnote" style="margin-top:0">Creates your <b>Admin</b> account and encrypts the data in this browser too — you’ll sign in from now on. Keep the password safe: there is no recovery.</div>'+
      '<div class="frow"><div class="fld"><label>Your admin username</label><input id="dlAu" autocomplete="username"></div><div class="fld"><label>Password (8+)</label><input id="dlAp" type="password" autocomplete="new-password"></div><div class="fld"><label>Confirm</label><input id="dlAp2" type="password" autocomplete="new-password"></div></div></div>';
    else h+='<div class="vnote"><b>Accounts that can open it:</b> '+users+'</div>';
    var canAdd=!S.protected||can("users");
    if(canAdd)h+='<div class="filecard"><h4>'+(S.protected?'Add recipients (optional)':'2 · Add recipients')+'</h4><div class="vnote" style="margin-top:0">Give each person their username and temporary password directly (not in the same email as the file). Their role and data limits are sealed into their key.</div><div id="rcpList"></div><button class="btn" type="button" id="rcpAdd">+ Add a recipient</button></div>';
    else h+='<div class="vnote">Only an Admin can add accounts. Ask an Admin to create accounts for the people you send this to.</div>';
    if(mode==="sso"){var sso=S.settings.sso||{};h+='<div class="filecard"><h4>Company sign-in groups</h4><div class="vnote" style="margin-top:0">Entra group names or IDs, comma-separated. Members get that role; anyone else sees “No access”.</div>'+
      ['admin','editor','viewer'].map(function(r){return '<div class="fld"><label>'+r+' groups</label><input data-dlsso="'+r+'" value="'+esc((sso[r]||[]).join(", "))+'"></div>';}).join("")+
      '<div class="warnline">A hosted copy can’t be encrypted with a password key: its data is protected by the company site, so publish it only there. Opened from a file, it asks for a password (accounts above), which hides the page but doesn’t encrypt the file.</div></div>';}
    else h+='<div class="warnline">Anyone with the file and a valid account will see the data that account is allowed to see.</div>';
    more.innerHTML=h;nr=0;var list=more.querySelector("#rcpList");if(!list)return;
    function addRow(){list.insertAdjacentHTML("beforeend",recipientRowHtml(nr++));}
    if(!S.protected)addRow();
    more.querySelector("#rcpAdd").addEventListener("click",addRow);}
  back.querySelectorAll('input[name="dlMode"]').forEach(function(r){r.addEventListener("change",draw);});
  function dlGo(back,close){
    var mode=back.querySelector('input[name="dlMode"]:checked').value;
    if(mode==="plain"){writeApp(null,false,close);return false;}
    var rc=[],bad=null;back.querySelectorAll(".rcp").forEach(function(row){var u=row.querySelector('[data-r="u"]').value.trim(),p=row.querySelector('[data-r="p"]').value,role=row.querySelector('[data-r="role"]').value;
      if(!u&&!p)return;if(!u||S.users.concat(rc).some(function(x){return x.u.toLowerCase()===u.toLowerCase();})){bad="Each recipient needs a new, unique username.";return;}if(!pwOK(p)){bad=pwWhy(p,"Each recipient’s temporary password");return;}
      rc.push({u:u,p:p,role:role,scope:readScopeForm(back,"rc"+row.getAttribute("data-rcp"),role)});});
    var adm=null;if(!S.protected){adm={u:(back.querySelector("#dlAu").value||"").trim(),p:back.querySelector("#dlAp").value,p2:back.querySelector("#dlAp2").value};
      if(!adm.u)bad=bad||"Enter your admin username.";else if(!pwOK(adm.p))bad=bad||pwWhy(adm.p,"Your admin password");else if(adm.p!==adm.p2)bad=bad||"Your passwords don't match.";
      else if(rc.some(function(x){return x.u.toLowerCase()===adm.u.toLowerCase();}))bad=bad||"A recipient has the same username as you.";}
    if(bad){toast(bad,true);return false;}
    var ssoMap=null;if(mode==="sso"){ssoMap={};back.querySelectorAll("[data-dlsso]").forEach(function(i){ssoMap[i.getAttribute("data-dlsso")]=i.value.split(/[,;]/).map(function(x){return x.trim();}).filter(Boolean);});
      if(!ssoMap.admin.length&&!ssoMap.editor.length&&!ssoMap.viewer.length){toast("Enter at least one Entra group.",true);return false;}}
    toast("Preparing the encrypted copy…");
    var p=Promise.resolve();
    if(adm)p=p.then(function(){return newDEK();}).then(function(dek){S.dek=dek;return wrapFor(adm.u,"admin",adm.p,dek);}).then(function(rec){S.users=[rec];S.protected=true;S.user=adm.u;S.role="admin";S.via="password";S.audit=[];
      return Promise.all([saveUsers(),saveData(),saveSettings()]);}).then(function(){audit("Access control on","admin "+adm.u+" (from Download app)");applyPermsUI();startIdle();});
    rc.forEach(function(x){p=p.then(function(){return wrapFor(x.u,x.role,x.p,S.dek,x.scope);}).then(function(rec){S.users.push(rec);audit("Add user",x.u+" as "+x.role+(rec.scope?" (limited)":""));});});
    if(rc.length)p=p.then(saveUsers);
    if(ssoMap)p=p.then(function(){S.settings.sso=ssoMap;return saveSettings();});
    p.then(function(){writeApp(mode,true,close,ssoMap);}).catch(function(e){console.error(e);toast("Couldn't prepare the copy.",true);});
    return false;}
};
function writeApp(mode,withData,close,ssoMap){
  var p;if(withData&&bigTooLarge()){toast(bigFileMsg(),true);return;} /* v3.0.0 */
  if(!withData)p=Promise.resolve(null);
  else if(mode==="sso")p=sealZ(dataPayload(),null).then(function(d){return {v:1,exportedAt:new Date().toISOString(),sso:ssoMap,users:S.users,data:d,settings:{enc:0,v:JSON.stringify(S.settings)},audit:null};}); /* v4.0.0: compressed (open: the hosting site signs people in) */
  else p=Promise.all([sealZ(dataPayload()),seal(S.settings),sealZ(S.audit.slice(-500))]).then(function(x){return {v:1,exportedAt:new Date().toISOString(),users:S.users,data:x[0],settings:x[1],audit:x[2]};});
  p.then(function(payload){if(payload)payload.fileId=FILE_ID||newFileId();var html=htmlWithPayload(payload,payload?payload.fileId:"");
    var name=!withData?"Order_Fulfillment_Dashboard.html":(mode==="sso"?"Order_Fulfillment_Dashboard_hosted_SSO.html":"Order_Fulfillment_Dashboard_with_data.html");
    saveBlob(name,new Blob([html],{type:"text/html"}));audit("Download app",!withData?"without data":(mode==="sso"?"for hosting (SSO)":"with data, encrypted, "+S.users.length+" account(s)"));
    toast(withData?"Downloaded. Recipients sign in with the accounts on the Access page.":"App downloaded.");if(close)close();renderPage();});
}

/* ---------- company sign-in for hosted copies ---------- */
function ssoPayload(){var el=document.getElementById("embedded-data"),t=el?el.textContent.trim():"";if(!t)return null;try{var pl=JSON.parse(t);return pl&&pl.sso?pl:null;}catch(e){return null;}}
function parseAuthMe(j){if(!j)return null;var user=null,groups=[];
  var cp=j.clientPrincipal||(Array.isArray(j)?null:null);
  if(cp){user=cp.userDetails||cp.userId;groups=(cp.userRoles||[]).slice();(cp.claims||[]).forEach(function(c){if(/groups|roles/i.test(c.typ))groups.push(c.val);});}
  else if(Array.isArray(j)&&j[0]){user=j[0].user_id;(j[0].user_claims||[]).forEach(function(c){if(/(^|\/)(groups|roles|role)$/i.test(c.typ))groups.push(c.val);if(!user&&/name$/i.test(c.typ))user=c.val;});}
  return user?{user:user,groups:groups}:null;}
function ssoIdentity(){var mu=document.querySelector('meta[name="takween-user"]'),mg=document.querySelector('meta[name="takween-groups"]');
  if(mu&&mu.content)return Promise.resolve({user:mu.content,groups:(mg&&mg.content||"").split(/[,;]/).map(function(x){return x.trim();}).filter(Boolean)});
  if(!/^https?:$/.test(location.protocol)||!window.fetch)return Promise.resolve(null);
  // same-origin identity lookup on the hosting site; sends no dashboard data
  return fetch("/.auth/me",{credentials:"same-origin",headers:{Accept:"application/json"}}).then(function(r){return r.ok?r.json():null;}).then(parseAuthMe).catch(function(){return null;});}
function ssoRoleFor(map,groups){var g=groups.map(function(x){return String(x).toLowerCase();});
  for(var i=0,R=["admin","editor","viewer"];i<R.length;i++){var want=(map[R[i]]||[]).map(function(x){return String(x).toLowerCase();});if(want.some(function(w){return g.indexOf(w)>=0;}))return R[i];}return null;}
function ssoNoAccess(user){document.getElementById("loading").classList.add("hidden");document.getElementById("page").innerHTML="";
  document.getElementById("loginRoot").innerHTML='<div class="login"><div class="box"><div class="brandtile"><img src="'+LOGO_FULL+'" alt="Takween"></div><h2>No access</h2><p>You are signed in as <b>'+esc(user)+'</b>, but your account isn’t in a group allowed to open this dashboard. Ask the dashboard owner to add you.</p></div></div>';}
var _loadEmbedded1=loadEmbedded;loadEmbedded=function(){
  var pl=ssoPayload();if(!pl)return loadEmbeddedPlain(_loadEmbedded1);
  return ssoIdentity().then(function(id){
    if(!id)return loadEmbeddedPlain(_loadEmbedded1); // not behind company sign-in (e.g. opened from a file) → password sign-in
    var role=ssoRoleFor(pl.sso||{},id.groups);if(!role){ssoNoAccess(id.user);return new Promise(function(){});}
    S.protected=true;S.sso=true;S.via="sso";S.users=pl.users||[];S.user=id.user;S.role=role;S.dek=null;
    var set=null;try{set=pl.settings&&pl.settings.v?JSON.parse(pl.settings.v):null;}catch(e){}
    /* v4.0.0: the data may be compressed (zOpen); an older hosted copy holds it as text */
    return (pl.data&&pl.data.z?zOpen(pl.data,null):Promise.resolve().then(function(){return JSON.parse(pl.data.v);})).catch(function(e){console.error(e);return null;}).then(function(data){
    applyLoaded(data);if(set)S.settings=Object.assign(S.settings,set);S.audit=[];
    document.getElementById("loading").classList.add("hidden");ready();startIdle();applyPermsUI();
    return new Promise(function(){});}); // the normal start-up must not continue
  });
};
