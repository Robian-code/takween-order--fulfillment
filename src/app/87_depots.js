/* ================= Depot cleaner — merge depots that run as one route, per channel =================
   Some depots share one CDP and Monthly FC while each dispatches on its own (mostly Retail), so one shows a forecast
   with no dispatch and the others dispatch with no forecast — every depot figure is wrong until they are read together.
   A rule merges a depot into a route for one channel (Retail by default) or for all channels: every matching row reads
   the route's name everywhere (Depot page, slicers, 360°, exports, data limits); the original depot stays on the row
   (r.odp) and is saved, so rules can change or be removed at any time.
   The rules are a setting (S.settings.depotRules = [{ch, dp, to}]): they apply to every file loaded from now on, survive
   Replace ALL / Clear all data, and go into every backup and the saved dashboard file; Download / Load setup carries
   them to another copy. They are mirrored into the data (depotRules) so a limited user's copy reads the same.     */
var DM_BAD=/^(__proto__|constructor|prototype)$/,DM_ALL="*",DM_SEP="\u0001";
function dmName(v,n){return typeof v==="string"?v.replace(/\s+/g," ").trim().slice(0,n||80):"";}
function dmCleanRules(a){var out=[],seen={};if(!Array.isArray(a))return out;a.slice(0,1000).forEach(function(r){if(out.length>=500||!r||typeof r!=="object")return;
  if(typeof r.dp==="string"&&r.dp.length>120)return; // a cut-down depot name could never match a real one
  var ch=dmName(r.ch,60)||DM_ALL,dp=dmName(r.dp,120),to=dmName(r.to,80);if(!dp||!to||dp===to||[ch,dp,to].some(function(x){return DM_BAD.test(x);}))return;
  var k=ch+DM_SEP+dp;if(seen[k])return;seen[k]=1;out.push({ch:ch,dp:dp,to:to});});return out;}
/* v1.15 kept {depot: route} with the data — read as rules for all channels */
function dmFromLegacy(o){if(!o||typeof o!=="object"||Array.isArray(o))return [];return dmCleanRules(Object.keys(o).map(function(k){return {ch:DM_ALL,dp:k,to:o[k]};}));}
function dmClean(o){var out={};dmFromLegacy(o).forEach(function(r){out[r.dp]=r.to;});return out;} // kept for the older restore check
function dmRules(){var s=S.settings&&S.settings.depotRules;return Array.isArray(s)?s:(S._dmData||[]);}
function dmLookup(){var M=Object.create(null);dmRules().forEach(function(r){M[r.ch+DM_SEP+r.dp]=r.to;});return M;}
function dmApply(rows){var M=dmLookup(),n=0,any=dmRules().length;(rows||[]).forEach(function(r){var base=r.odp||r.dp,to=any?(M[(r.ch||"")+DM_SEP+base]||M[DM_ALL+DM_SEP+base]):"";
  if(to){r.odp=base;r.dp=to;n++;}else if(r.odp){r.dp=r.odp;delete r.odp;}});return n;}
var _rebuildIndexDM=rebuildIndex;rebuildIndex=function(){dmApply(S.rows);return _rebuildIndexDM.apply(this,arguments);};
var _applyLoadedDM=applyLoaded;applyLoaded=function(obj){S._dmData=obj&&Array.isArray(obj.depotRules)?dmCleanRules(obj.depotRules):dmFromLegacy(obj&&obj.depotMerge);return _applyLoadedDM(obj);};
var _dataPayloadDM=dataPayload;dataPayload=function(){var o=_dataPayloadDM(),R=dmRules();if(R.length)o.depotRules=R;return o;};
// the settings are opened after the data — read the rules again once they are in
var _readyDM=ready;ready=function(){if(S.settings&&S.settings.depotRules!==undefined)S.settings.depotRules=dmCleanRules(S.settings.depotRules);dmApply(S.rows);_cache={};return _readyDM.apply(this,arguments);};
function dmSaveRules(R){S.settings.depotRules=dmCleanRules(R);S._dmData=S.settings.depotRules;}
/* the channels in the data, largest first; Retail is where most merges live */
function dmChannels(){var kg={};S.rows.forEach(function(r){if(r.ch&&r.ch.charAt(0)!=="(")kg[r.ch]=(kg[r.ch]||0)+r.v;});return Object.keys(kg).sort(function(a,b){return kg[b]-kg[a];});}
function dmDefCh(){var c=dmChannels();return c.indexOf("Retail")>=0?"Retail":DM_ALL;}
function dmCh(){var c=lsGet("of_dm_ch",null);return c===DM_ALL||dmChannels().indexOf(c)>=0?c:dmDefCh();}
/* each original depot in the channel: KG by measure, its route, and whether it is complete */
function dmStats(ch){ch=ch||DM_ALL;var by=Object.create(null),M=dmLookup(); /* v3.0.0 review: a depot named "constructor" or "toString" is a depot like any other */ S.rows.forEach(function(r){if(ch!==DM_ALL&&r.ch!==ch)return;var b=r.odp||r.dp;if(!b||b==="(blank)")return;var x=by[b]||(by[b]={dp:b,m:0,cdp:0,f:0,a:0,rows:0});x[r.k]+=r.v;x.rows++;});
  return Object.keys(by).map(function(k){var x=by[k],own=M[ch+DM_SEP+k],all=M[DM_ALL+DM_SEP+k];x.route=own||all||"";x.from=own?ch:all?DM_ALL:"";x.plan=x.m+x.cdp>0.5;x.disp=x.a>0.5;
    x.state=x.plan&&!x.disp?"plan":!x.plan&&x.disp?"disp":"ok";return x;}).sort(function(a,b){return (a.route||a.dp).localeCompare(b.route||b.dp)||a.dp.localeCompare(b.dp);});}
/* suggestions: depots dispatching with no CDP / Monthly FC, joined to the forecast-holding depot that shares the most name words */
var DM_STOP=/^(depot|depo|branch|store|stores|cold|warehouse|wh|ksa|the|and|main|city|new|old|route|dc|hub|sales|retail|frozen|fresh)$/i;
function dmWords(s){return String(s).toLowerCase().split(/[^a-z0-9؀-ۿ]+/).filter(function(w){return w.length>=4&&!DM_STOP.test(w);});}
function dmSuggest(st){var routeOf=function(x){return x.route||x.dp;},plan=st.filter(function(x){return x.plan&&!x.route;}),disp=st.filter(function(x){return x.state==="disp"&&!x.route;}),take={},out=[];
  disp.forEach(function(d){var dw=dmWords(d.dp),best=null,bn=0;plan.forEach(function(p){var n=dmWords(routeOf(p)).filter(function(x){return dw.indexOf(x)>=0;}).length;if(n>bn){bn=n;best=p;}});if(best)(take[best.dp]=take[best.dp]||[]).push(d.dp);});
  plan.forEach(function(p){if(take[p.dp])out.push({route:routeOf(p),depots:[p.dp].concat(take[p.dp])});});return out.slice(0,12);}
function dmSet(depots,route,ch){ch=ch||DM_ALL;route=dmName(route);if(!route||DM_BAD.test(route))return 0;var R=dmRules().slice(),n=0;
  depots.forEach(function(d){if(DM_BAD.test(d))return;R=R.filter(function(r){return !(r.ch===ch&&r.dp===d);});if(d!==route){R.push({ch:ch,dp:d,to:route});n++;}});
  R.forEach(function(r){var nx=R.filter(function(q){return q.ch===r.ch&&q.dp===r.to;})[0];if(nx)r.to=nx.to;}); // a route merged into another follows it
  dmSaveRules(R);return n;}
function dmUnmerge(route,ch){ch=ch||DM_ALL;dmSaveRules(dmRules().filter(function(r){return !(r.ch===ch&&r.to===route);}));}
function dmDone(msg){rebuildIndex();if(S.f&&S.f.dp)S.f.dp=[];Promise.all([saveSettings(),saveData()]).then(function(){toast(msg);}).catch(function(){toast("Saving in this browser failed.",true);});audit("Depot cleaner",msg);afterDataChange();}
function dmChName(c){return c===DM_ALL?"All channels":c;}
function dmPanel(grid){if(!S.rows.length)return;var ch=dmCh(),st=dmStats(ch),R=dmRules(),ed=can("import")&&!S.scope,lockMsg=!ed&&S.rows.length?(S.scope?"Your access is limited to part of the data, so the depot setup is read-only here.":typeof editLocked==="function"&&editLocked()?"Read-only lock is on — only an Admin can change the depot setup (Access page).":"You can view the depot setup; changing it needs Editor or Admin rights."):"",sug=ed?dmSuggest(st):[];
  var routes={};R.filter(function(r){return r.ch===ch;}).forEach(function(r){(routes[r.to]=routes[r.to]||[]).push(r.dp);});var rk=Object.keys(routes).sort();
  var byCh={};R.forEach(function(r){var x=byCh[r.ch]||(byCh[r.ch]={routes:{},n:0});x.routes[r.to]=1;x.n++;});
  var saved=Object.keys(byCh).length?Object.keys(byCh).sort().map(function(c){return '<b>'+esc(dmChName(c))+'</b>: '+Object.keys(byCh[c].routes).length+' route'+(Object.keys(byCh[c].routes).length===1?'':'s')+' ('+byCh[c].n+' depot'+(byCh[c].n===1?'':'s')+')';}).join(" · "):"none yet";
  var nPlan=st.filter(function(x){return x.state==="plan"&&!x.route;}).length,nDisp=st.filter(function(x){return x.state==="disp"&&!x.route;}).length;
  var inUse=uniq(R.map(function(r){return r.to;})).sort(),fcDp=st.filter(function(x){return x.plan;}).map(function(x){return x.dp;}),other=st.filter(function(x){return !x.plan;}).map(function(x){return x.dp;});
  var dmAsSel=function(x){var cur=x.from===ch?x.route:"",o=function(v){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(v)+'</option>';},grp=function(lab,L){L=L.filter(function(v){return v!==x.dp;});return L.length?'<optgroup label="'+lab+'">'+L.map(o).join("")+'</optgroup>':"";};
    return '<select class="su-in dm-as" data-dmas="'+esc(x.dp)+'" data-cur="'+esc(cur)+'" aria-label="'+esc(x.dp)+' reads as"><option value=""'+(cur?'':' selected')+'>itself</option>'+grp("Routes in use",inUse)+grp("Depots with a CDP / Monthly FC",fcDp.filter(function(v){return inUse.indexOf(v)<0;}))+grp("Other depots",other.filter(function(v){return inUse.indexOf(v)<0;}))+
      (cur&&inUse.indexOf(cur)<0&&fcDp.indexOf(cur)<0&&other.indexOf(cur)<0?o(cur):'')+'<option value="__custom">+ Custom name…</option></select>';};
  var flag=function(x){return x.state==="plan"?'<span class="dm-flag dm-plan">Forecast, no dispatch</span>':x.state==="disp"?'<span class="dm-flag dm-disp">Dispatch, no CDP / Monthly FC</span>':'<span class="dm-flag dm-ok">Complete</span>';};
  var chSeg=anSeg("dmch",dmChannels().map(function(c){return [c,c];}).concat([[DM_ALL,"All channels"]]),ch);
  var h='<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin-bottom:6px"><span class="dk-small">Channel</span>'+chSeg+'</div>'+
    (lockMsg?'<div class="dm-lock">'+esc(lockMsg)+'</div>':'')+'<div class="dm-saved" id="dmSaved">Saved setup — '+saved+'. <span class="dk-small">Applies to every file loaded from now on (also after Replace ALL or Clear all data), and is in every backup and the saved dashboard file.</span></div>'+
    '<div class="vnote" style="margin-top:4px">'+esc(dmChName(ch))+': '+st.length+' depots · <b>'+nPlan+'</b> with a forecast and no dispatch · <b>'+nDisp+'</b> dispatching with no CDP / Monthly FC'+(rk.length?' · '+rk.length+' merged route'+(rk.length===1?'':'s'):'')+'.</div>'+
    (rk.length?'<div class="dm-routes">'+rk.map(function(r){var D=routes[r],T=st.filter(function(x){return (x.route===r&&x.from===ch)||x.dp===r;}),cdp=sum(T,function(x){return x.cdp;}),a=sum(T,function(x){return x.a;}),f=sum(T,function(x){return x.f;});
      return '<div class="dm-route"><b>'+esc(r)+'</b><span>'+D.map(esc).join(" + ")+'</span><span class="dk-small">'+esc(dmChName(ch))+' · CDP '+fmtShort(cdp)+' · Daily FC '+fmtShort(f)+' · Dispatch '+fmtShort(a)+' KG</span>'+(ed?'<button type="button" class="btn ghost" data-dmun="'+esc(r)+'">Unmerge</button>':'')+'</div>';}).join("")+'</div>':'')+
    (sug.length?'<div class="dm-sug"><b>Suggested for '+esc(dmChName(ch))+'</b> — depots dispatching with no CDP / Monthly FC, joined to the depot that holds the forecast and shares their name:'+sug.map(function(s,i){return '<div><span>'+s.depots.map(esc).join(" + ")+' → <b>'+esc(s.route)+'</b></span><button type="button" class="btn" data-dmsug="'+i+'">Merge</button></div>';}).join("")+'</div>':'')+
    '<div class="tblwrap" style="max-height:420px"><table class="mx dm-tbl"><thead><tr>'+(ed?'<th></th>':'')+'<th style="text-align:left">Depot (as loaded)</th><th style="text-align:left">Reads as</th><th>Monthly FC KG</th><th>CDP KG</th><th>Daily FC KG</th><th>Dispatch KG</th><th style="text-align:left">Status</th></tr></thead><tbody>'+
    st.map(function(x){return '<tr>'+(ed?'<td><input type="checkbox" data-dmsel="'+esc(x.dp)+'" aria-label="Select '+esc(x.dp)+'"></td>':'')+'<td style="text-align:left">'+esc(x.dp)+'</td><td style="text-align:left">'+(ed?dmAsSel(x)+(x.from===DM_ALL&&ch!==DM_ALL?' <span class="dk-small">all channels: '+esc(x.route)+'</span>':'')
      :(x.route?'<b>'+esc(x.route)+'</b>'+(x.from===DM_ALL&&ch!==DM_ALL?' <span class="dk-small">(all channels)</span>':''):'<span class="dk-small">itself</span>'))+'</td><td>'+fmtKg(x.m)+'</td><td>'+fmtKg(x.cdp)+'</td><td>'+fmtKg(x.f)+'</td><td>'+fmtKg(x.a)+'</td><td style="text-align:left">'+flag(x)+'</td></tr>';}).join("")+'</tbody></table></div>'+
    (ed?'<div class="frow" style="margin-top:10px;align-items:flex-end"><div class="fld" style="min-width:260px"><label>Merge the ticked depots ('+esc(dmChName(ch))+') into one route named</label><input id="dmName" type="text" maxlength="80" placeholder="e.g. Westport route (or the depot that holds the CDP)"></div><button type="button" class="btn pri" id="dmMerge">Merge into one route</button></div>':'')+
    '<div class="frow" data-html2canvas-ignore="true" style="margin-top:8px"><button type="button" class="btn" id="dmDl"'+(R.length?'':' disabled')+'>Download depot setup</button>'+(ed?'<button type="button" class="btn" id="dmUp">Load depot setup…</button><input type="file" id="dmFile" accept=".json,application/json" hidden>':'')+'</div>';
  var sec=document.createElement("div");sec.innerHTML=visual(12,"Depot cleaner — merge depots that run as one route","",h,note("Pick the channel (Retail first), then choose what each depot reads as in the Reads as column — a route, another depot, or + Custom name… — or tick several depots and merge: in that channel they read as one depot route in every figure — Depot page, slicers, Fulfillment 360°, exports and data limits. The setup is kept as a setting, so new uploads read the same way; the original depot stays on every row; Unmerge removes a route."));
  grid.appendChild(sec.firstChild);
  grid.querySelectorAll("[data-anseg=dmch]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_dm_ch",b.getAttribute("data-v"));renderPage(true);});});
  var dl=grid.querySelector("#dmDl");if(dl)dl.addEventListener("click",function(){saveBlob("Depot_setup_"+new Date().toISOString().slice(0,10)+".json",new Blob([JSON.stringify({kind:"of-depot-setup",v:1,savedAt:new Date().toISOString(),rules:dmRules()},null,1)],{type:"application/json"}));audit("Depot cleaner","setup downloaded");});
  if(!ed)return;
  var up=grid.querySelector("#dmUp"),fi=grid.querySelector("#dmFile");up.addEventListener("click",function(){fi.click();});
  fi.addEventListener("change",function(){var f=fi.files&&fi.files[0];if(!f)return;if(f.size>1048576){toast("That file is too large for a depot setup.",true);return;}var rd=new FileReader();
    rd.onload=function(){var o=null;try{o=JSON.parse(rd.result);}catch(e){}var Rn=o&&o.kind==="of-depot-setup"?dmCleanRules(o.rules):null;if(!Rn){toast("That is not a depot setup file.",true);return;}
      if(!confirm("Replace the depot setup with the "+Rn.length+" rule"+(Rn.length===1?"":"s")+" in this file?"))return;dmSaveRules(Rn);dmDone("Depot setup loaded ("+Rn.length+" rules).");};rd.readAsText(f);});
  var nm=grid.querySelector("#dmName");grid.querySelectorAll("[data-dmsel]").forEach(function(c){c.addEventListener("change",function(){if(c.checked&&nm&&!nm.value){var x=st.filter(function(y){return y.dp===c.getAttribute("data-dmsel");})[0];if(x&&x.plan)nm.value=x.route||x.dp;}});});
  grid.querySelector("#dmMerge").addEventListener("click",function(){var sel=[].map.call(grid.querySelectorAll("[data-dmsel]:checked"),function(c){return c.getAttribute("data-dmsel");}),name=nm.value.trim();
    if(sel.length<2&&!(sel.length===1&&name&&name!==sel[0])){toast("Tick two or more depots (or one, with a new route name).",true);return;}if(!name){toast("Type the route name.",true);return;}
    var n=dmSet(sel,name,ch);dmDone(n+" depot"+(n===1?"":"s")+" merged into “"+name+"” ("+dmChName(ch)+").");});
  grid.querySelectorAll("[data-dmsug]").forEach(function(b){b.addEventListener("click",function(){var s=sug[+b.getAttribute("data-dmsug")];var n=dmSet(s.depots,s.route,ch);dmDone(n+" depot"+(n===1?"":"s")+" merged into “"+s.route+"” ("+dmChName(ch)+").");});});
  var dmReads=function(dp,v){v=dmName(v);if(!v||v===dp){dmSaveRules(dmRules().filter(function(r){return !(r.ch===ch&&r.dp===dp);}));dmDone("“"+dp+"” reads as itself ("+dmChName(ch)+").");return;}
    dmSet([dp],v,ch);dmDone("“"+dp+"” reads as “"+v+"” ("+dmChName(ch)+").");};
  grid.querySelectorAll("[data-dmas]").forEach(function(sel){sel.addEventListener("change",function(){var dp=sel.getAttribute("data-dmas"),cur=sel.getAttribute("data-cur");
    if(sel.value!=="__custom"){if(sel.value!==cur)dmReads(dp,sel.value);return;}
    sel.value=cur; // back to what it was until the name is typed
    modal("Custom route name",'<div class="fld"><label>“'+esc(dp)+'” ('+esc(dmChName(ch))+') reads as</label><input id="dmCustom" type="text" maxlength="80" placeholder="e.g. Central Retail route" value="'+esc(cur)+'"></div><div class="vnote">The name becomes a route and is offered for the other depots. Put the depot that holds the CDP / Monthly FC in the same route, or the route will show CDP 0.</div>',
      [{label:"Cancel"},{label:"Apply",pri:true,onClick:function(back){var v=back.querySelector("#dmCustom").value;if(!dmName(v)){toast("Type the route name.",true);return false;}dmReads(dp,v);}}],true);
    setTimeout(function(){var f=document.getElementById("dmCustom");if(f){f.focus();f.select();f.addEventListener("keydown",function(e){if(e.key==="Enter"){var b=[].filter.call(document.querySelectorAll("#modalRoot .mfoot .btn"),function(x){return /Apply/.test(x.textContent);})[0];if(b)b.click();}});}},30);});});
  grid.querySelectorAll("[data-dmun]").forEach(function(b){b.addEventListener("click",function(){var r=b.getAttribute("data-dmun");dmUnmerge(r,ch);dmDone("“"+r+"” unmerged ("+dmChName(ch)+").");});});}
var _pgDataDM=pgData;pgData=function(el){_pgDataDM(el);var grid=el.querySelector(".grid");if(grid){try{dmPanel(grid);}catch(e){console.error(e);}}};
