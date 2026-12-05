/* ================= Fulfillment 360° — delay loaded after midnight =================
   Dispatch loaded inside the window (00:00–09:00 by default since v2.6.1) is counted for the day before (the midnight rule, 02_night.js), so it
   fulfils that day's Daily FC — this panel shows it apart, so a late load is still seen: how much, for whom, at what
   time, and what it counted as. The rule's settings (on / off, the end of the window, the customers left out) are
   here too, for the users who can change the formulas.                                                            */
function ntRows(sl){var base=filterRows(Object.assign({},S.f,{from:"",to:""})),by={};
  base.forEach(function(r){if(r.k!=="a"||!r.dl||!(r.a>0)||r.d<sl.from||r.d>sl.to)return;var k=[r.d,r.bp,r.p,r.c,r.s,r.sku,r.od,r.t].join("|"),x=by[k];
    if(!x)x=by[k]={d:r.d,od:r.od,t:r.t,bp:r.bp,cust:rcCustName(r.bp),p:r.p,c:r.c,s:r.s,sku:r.sku||"",kg:0};x.kg+=r.a;});
  return Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return a.d<b.d?1:a.d>b.d?-1:b.kg-a.kg;});}
/* what the delay-loaded KG counted as, from the 360° matching */
function ntOutcome(R){var o={ok:0,changed:0,late:0,floor:0};R.lines.forEach(function(f){f.al.forEach(function(a){if(!a.dl)return;if(a.cause==="exact"||a.cause==="pack")o.ok+=a.dl;else if(a.cause==="late")o.late+=a.dl;else o.changed+=a.dl;});});
  R.overLines.forEach(function(x){if(x.dl&&x.a)o.floor+=x.left*x.dl/x.a;});return o;}
function ntPanel(el,R,sl){var grid=el.querySelector(".grid");if(!grid)return;var C=nightCfg(),L=ntRows(sl),kg=sum(L,function(x){return x.kg;}),O=ntOutcome(R),ed=can("formulas"),lab=nightLabel();
  var disp=sum(filterRows(Object.assign({},S.f,{from:sl.from,to:sl.to})).filter(function(r){return r.k==="a";}),function(r){return r.a;});
  var anyT=S.rows.some(function(r){return r.k==="a"&&r.t!=null;});
  var sheet='<div class="su-sheet"><div><b>'+fmtKg(kg)+' KG</b><span>Delay loaded '+esc(lab)+' — '+L.length+' dispatch line'+(L.length===1?"":"s")+(disp?", "+fmtPct(kg/disp,1)+" of the dispatch":"")+'</span></div>'+
    '<div><b>'+fmtKg(O.ok)+' KG</b><span>Counted as fulfilled for the day before (on time, in full)</span></div><div><b>'+fmtKg(O.changed+O.late)+' KG</b><span>Counted against the Daily FC with a change or as late</span></div><div><b>'+fmtKg(O.floor)+' KG</b><span>Not on the Daily FC — floor balance / off-forecast order</span></div></div>';
  var tbl=L.length?'<div class="tblwrap"><table class="mx nt-tbl"><thead><tr><th>Counted for</th><th>Loaded</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>HO/WR Size</th><th>SKU</th><th>KG</th><th style="text-align:left">Flag</th></tr></thead><tbody>'+
    L.slice(0,200).map(function(x){return '<tr><td>'+esc(dLabel(x.d))+'</td><td>'+esc(dLabel(x.od))+' '+esc(nightHM(x.t))+'</td><td style="text-align:left">'+esc(x.cust)+'</td><td style="text-align:left">'+esc(x.p)+'</td><td style="text-align:left">'+esc(x.c)+'</td><td>'+esc(x.s)+'</td><td>'+esc(x.sku)+'</td><td>'+fmtKg(x.kg)+'</td><td style="text-align:left"><span class="nt-flag">Delay loaded</span></td></tr>';}).join("")+'</tbody></table></div>'+(L.length>200?note("The first 200 of "+L.length+" lines."):"")
    :emptyBox(!anyT?"The dispatch files have no loading time yet — add the time to the Date cell (e.g. 24-Oct-26 01:30) or a “Loading time” column.":C.on?"Nothing was loaded "+lab+" in these dates.":"The midnight rule is switched off.");
  var cfg='<details class="nt-cfg" data-html2canvas-ignore="true"><summary>The midnight rule</summary><div class="frow" style="align-items:flex-end;gap:14px;margin-top:8px">'+
    '<label class="chk"><input type="checkbox" id="ntOn"'+(C.on?' checked':'')+(ed?'':' disabled')+'> Count dispatch loaded after 12 am for the day before</label>'+
    '<div class="fld"><label>Up to</label><select id="ntEnd"'+(ed?'':' disabled')+'>'+[120,180,240,300,360,420,480,540,600].map(function(m){return '<option value="'+m+'"'+(m===C.end?' selected':'')+'>'+nightHM(m)+'</option>';}).join("")+'</select></div>'+
    '<div class="fld" style="flex:1;min-width:220px"><label>Customers left on their own date (codes, comma separated)</label><input type="text" id="ntEx" value="'+esc(C.ex.join(", "))+'"'+(ed?'':' disabled')+'></div>'+
    (ed?'<button type="button" class="btn" id="ntSave">Apply</button>':'')+'</div></details>';
  var w=document.createElement("div");
  if(!C.on){ /* off (switched off in the panel): every dispatch on its own loading date; say how much was loaded after midnight */
    var late=filterRows(Object.assign({},S.f,{from:sl.from,to:sl.to})).filter(function(r){return r.k==="a"&&r.t!=null&&r.t<C.end&&r.a>0;}),lkg=sum(late,function(r){return r.a;});
    sheet='<div class="su-sheet"><div><b>'+fmtKg(lkg)+' KG</b><span>Loaded '+esc(lab)+' in these dates — '+late.length+' dispatch row'+(late.length===1?"":"s")+(disp?", "+fmtPct(lkg/disp,1)+" of the dispatch":"")+', each counted on its own loading date</span></div></div>';
    tbl=!anyT?emptyBox("The dispatch files have no loading time, so every dispatch counts on its date as loaded."):"";}
  w.innerHTML=visual(12,C.on?"Delay loaded after midnight — counted for the day before":"Loaded after midnight — each dispatch on its own date (the midnight rule is off)","",sheet+tbl+cfg,
    note(C.on?"A dispatch loaded "+lab+" is moved to the day before, so it fulfils that day’s Daily FC, and is flagged delay loaded. Left on their own date: "+(C.ex.join(", ")||"none")+".":
      "The midnight rule is off: every dispatch counts on its own loading date."+(ed?" It can be switched on below; the setting is saved with the dashboard and its backups.":" The setting is saved with the dashboard and its backups.")));
  while(w.lastChild)grid.insertBefore(w.lastChild,grid.firstChild);
  var sv=el.querySelector("#ntSave");if(sv)sv.addEventListener("click",function(){var raw=el.querySelector("#ntEx").value.split(/[,;\s]+/).map(function(x){return x.trim().toUpperCase();}).filter(Boolean),ex=raw.filter(nightCode).slice(0,50),bad=raw.filter(function(x){return !nightCode(x);}); /* codes only: names and fragments never reach the settings */
    S.settings.night={on:el.querySelector("#ntOn").checked,end:+el.querySelector("#ntEnd").value,ex:ex,rev:NIGHT_REV};rebuildIndex();saveSettings();audit("Settings","Midnight rule "+(S.settings.night.on?"on, up to "+nightHM(S.settings.night.end):"off"));toast("Midnight rule applied."+(bad.length?" Not customer codes, left out: "+bad.slice(0,6).join(" ")+(bad.length>6?" …":"")+".":""));renderPage(true);});}
var _pgRcaNT=pgRca;pgRca=function(el){_pgRcaNT(el);if(lsGet("of_rc_view","lines")!=="deck"&&S.rows.length){try{var sl=slice(),R=rcSlice(sl);if(R.f)ntPanel(el,R,sl);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;
