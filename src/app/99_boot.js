/* ================= start-up ================= */
function ready(){compileFormulas();S.ready=true;document.getElementById("loading").classList.add("hidden");applyPermsUI();renderSlicers();if(!S.rows.length&&can("import"))S.page="data";goPage(S.page);}
function loadEmbedded(){
  var el=document.getElementById("embedded-data"),txt=el?el.textContent.trim():"";if(!txt)return Promise.resolve();
  var pl;try{pl=JSON.parse(txt);}catch(e){return Promise.resolve();}
  if(lsGet("of_embedded_seen","")===pl.exportedAt)return Promise.resolve();
  return IDB.get("data").then(function(cur){
    var has=cur&&(cur.enc||cur.z||(cur.v&&JSON.parse(cur.v).rows.length));
    lsSet("of_embedded_seen",pl.exportedAt);
    if(has&&!confirm("This file contains dashboard data exported on "+new Date(pl.exportedAt).toLocaleString()+".\n\nReplace the data stored in this browser with it?"))return;
    return Promise.all([pl.users&&pl.users.length?IDB.put("users",{users:pl.users}):IDB.del("users"),IDB.put("data",pl.data),pl.settings?IDB.put("settings",pl.settings):Promise.resolve(),pl.audit?IDB.put("audit",pl.audit):IDB.del("audit")]);
  });
}
(function boot(){
  IDB.open().then(function(ok){S.storeOK=ok;if(!ok)syncMsg("This browser can't store data for pages opened this way — data is kept only until you close the page.");return loadEmbedded();})
  .then(function(){return IDB.get("users");}).then(function(u){
    S.users=(u&&u.users)||[];S.protected=S.users.length>0;
    if(S.protected){document.getElementById("loading").classList.add("hidden");applyPermsUI();showLogin();return;}
    return Promise.all([IDB.get("data"),IDB.get("settings")]).then(function(x){
      if(x[0]&&x[0].enc){document.getElementById("loading").innerHTML="The stored data is encrypted but no user accounts were found. Open the copy of the dashboard it came from, or clear this browser's site data to start again.";return;}
      return Promise.all([unseal(x[0]),unseal(x[1])]).then(function(v){applyLoaded(v[0]);if(v[1])S.settings=Object.assign(S.settings,v[1]);ready();});
    });
  }).catch(function(e){console.error(e);document.getElementById("loading").textContent="Couldn't start the dashboard. Reload the page.";});
})();
if(window.__TEST__)window.__T={S:S,agg:agg,slice:slice,filterRows:filterRows,emailOpening:emailOpening,parseFile:parseFile,groupBy:groupBy,insights:insights};
})();
