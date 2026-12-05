/* ================= Dispatch Data — the 360° page's view after the Scorecard (v3.0.5) =================
   The user's dispatch sheet (layout read locally only; nothing from it is here): one column per day of the 360° page's
   as-of month and a Grand Total, in three tables —
   · Table 1, by product and category: each product's dispatch, then its categories (Consumer Pack, Fresh, Frozen);
   · Table 2, Fresh and Frozen: Consumer Pack is counted in Fresh, as the sheet's formulas do (Fresh = Consumer Pack +
     Fresh); any other category keeps its own row, so the totals never lose a KG;
   · Table 3, Table 2 in metric tons (÷ 1,000). (The sheet labels Table 2 "by MT" and Table 3 "by KG", but its Table 3
     is Table 2 ÷ 1,000 and its Table 1 values are KG, so the labels here say KG and MT.)
   The quantity is a choice, remembered in this browser:
   · "weight": the workbook's Weight column — the finished product as dispatched;
   · "volume": the workbook's Volume column — HO/WR-equivalent by the workbook's yield, the dashboard's own Dispatch;
   · "imyield": Weight ÷ the item master's yield for the line's item code (the item master's own workings), with the
     yield column chosen from the item master's yield columns. A line whose item has no usable yield, or that has no
     Weight, falls back to the workbook's Volume and is counted in the note, never dropped.
   Dispatch lines only (Data = Dispatch), the page's slicers apply, the days after the as-of day are blank, and a day
   with no dispatch is empty, as in the sheet. Nothing here enters a KPI.                                              */
var DD_Q=[["weight","Weight — finished product"],["volume","Volume — HO/WR (workbook)"],["imyield","Volume — HO/WR (item master yield)"]];
function ddQ(){var q=lsGet("of_dd_q","weight");return DD_Q.some(function(x){return x[0]===q;})?q:"weight";}
/* the item master's yield columns ("Yield %-Y 2026", "Corrected Yeild" …): the corrected one first, then the latest year */
function ddYieldCols(){if(!S.im||!S.im.attrs)return [];var L=S.im.attrs.filter(function(a){return /y(ie|ei)ld/i.test(String(a.label));});
  var yr=function(a){var m=String(a.label).match(/20\d\d/);return m?+m[0]:0;};
  return L.slice().sort(function(a,b){return (/correct/i.test(b.label)?1:0)-(/correct/i.test(a.label)?1:0)||yr(b)-yr(a)||(a.i-b.i);});}
function ddYieldCol(){var L=ddYieldCols(),k=lsGet("of_dd_ycol","");return L.filter(function(a){return a.label===k;})[0]||L[0]||null;}
/* a yield as the item master writes it: 0.55, "55%", "100.00%", 100 → a fraction from 0.05 to 1.2, else none */
function ddYieldVal(v){if(v==null||v==="")return null;var pc=false,n;if(typeof v==="number")n=v;else{var s=String(v).replace(/,/g,"").trim();pc=/%$/.test(s);n=parseFloat(s);}
  if(!isFinite(n))return null;if(pc||n>1.5)n=n/100;return n>=0.05&&n<=1.2?n:null;}
/* one dispatch line's quantity under the chosen source, and why it fell back if it did */
function ddQty(r,q,A){var v=r.v!=null?r.v:(r.a||0);
  if(q==="volume")return {kg:v};
  if(q==="weight"){if(typeof r.w==="number"&&isFinite(r.w))return {kg:r.w};return {kg:v*yieldFor(r),fb:"now"};} /* no Weight: the Volume × the item's dispatch yield */
  if(!(typeof r.w==="number"&&isFinite(r.w)))return {kg:v,fb:"now"};
  var L=A?imLookup(r):null,y=L?ddYieldVal(L.it[2][A.i]):null;if(!y)return {kg:v,fb:L?"noy":"noim"};return {kg:r.w/y};}
function ddData(sl){var asOf=dkAsOf(sl);if(!asOf)return null;var ms=asOf.slice(0,8)+"01",nd=daysInMonth(ms),days=[],q=ddQ(),A=q==="imyield"?ddYieldCol():null;
  for(var i=1;i<=nd;i++)days.push(ms.slice(0,8)+(i<10?"0":"")+i);
  var rows=filterRows(Object.assign({},S.f,{from:ms,to:asOf})).filter(function(r){return r.k==="a";}),T={},fb={now:0,noy:0,noim:0,kg:0},n=0;
  var put=function(k,d,x){var o=T[k]||(T[k]={});o[d]=(o[d]||0)+x;o.tot=(o.tot||0)+x;};
  rows.forEach(function(r){var x=ddQty(r,q,A);if(!x.kg)return;n++;if(x.fb){fb[x.fb]++;fb.kg+=x.kg;}
    var c=r.c||"(blank)",c2=c==="Consumer Pack"?"Fresh":c;put("1|"+r.p,r.d,x.kg);put("1|"+r.p+"|"+c,r.d,x.kg);put("2|"+r.p+"|"+c2,r.d,x.kg);put("*",r.d,x.kg);});
  var srt=function(a,b){return a==="(blank)"?1:b==="(blank)"?-1:a<b?-1:a>b?1:0;};
  var P=uniq(rows.map(function(r){return r.p;})).filter(function(p){return T["1|"+p];}).sort(srt),
    C=function(p){return uniq(rows.filter(function(r){return r.p===p;}).map(function(r){return r.c||"(blank)";})).filter(function(c){return T["1|"+p+"|"+c];}).sort(srt);},
    C2=function(p){var o=uniq(C(p).map(function(c){return c==="Consumer Pack"?"Fresh":c;}));return ["Fresh","Frozen"].filter(function(c){return o.indexOf(c)>=0;}).concat(o.filter(function(c){return c!=="Fresh"&&c!=="Frozen";}).sort(srt));};
  return {ms:ms,asOf:asOf,days:days,q:q,A:A,P:P,C:C,C2:C2,T:T,fb:fb,n:n,lines:rows.length,mon:ebMon(ms),month:new Date(ms+"T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"})};}
function ddQName(Z){return Z.q==="weight"?"Weight (finished product, the workbook’s Weight column)":Z.q==="volume"?"Volume (HO/WR, the workbook’s Volume column)":"Volume (HO/WR) = Weight ÷ the item master’s “"+(Z.A?Z.A.label:"yield")+"”";}
/* the three tables, as rows: [label, kind ("p" product, "c" category, "t" Grand Total), cell values by day, total] */
function ddTables(Z){var g=function(k){return Z.T[k]||{};},t1=[],t2=[];
  Z.P.forEach(function(p){t1.push([p,"p",g("1|"+p)]);Z.C(p).forEach(function(c){t1.push([c,"c",g("1|"+p+"|"+c)]);});
    t2.push([p,"p",g("1|"+p)]);Z.C2(p).forEach(function(c){t2.push([c,"c",g("2|"+p+"|"+c)]);});});
  t1.push(["Grand Total","t",g("*")]);t2.push(["Grand Total","t",g("*")]);
  return [{n:"Table 1 — by product and category (KG)",s:"Table 1 · KG",rows:t1,div:1,dec:0},{n:"Table 2 — Fresh and Frozen (KG; Consumer Pack counted in Fresh)",s:"Table 2 · KG",rows:t2,div:1,dec:0},{n:"Table 3 — Fresh and Frozen (MT = Table 2 ÷ 1,000)",s:"Table 3 · MT",rows:t2,div:1000,dec:2}];}
function ddFmt(v,div,dec){if(v==null||!v)return "";var x=v/div;return dec?x.toLocaleString("en-US",{minimumFractionDigits:dec,maximumFractionDigits:dec}):fmtKg(x);}
function ddTableHtml(Z,t){var h='<thead><tr><th class="dd-l" scope="col">'+esc(t.s)+'</th>'+Z.days.map(function(d){return '<th scope="col">'+scDayLbl(d)+'</th>';}).join("")+'<th class="dd-gt" scope="col">Grand Total</th></tr></thead><tbody>';
  t.rows.forEach(function(r){var cls=r[1]==="p"?"dd-p":r[1]==="t"?"tot":"dd-c";
    h+='<tr class="'+cls+'"><th class="dd-l" scope="row">'+esc(r[0])+'</th>'+Z.days.map(function(d){return d>Z.asOf?'<td class="dd-fut"></td>':'<td>'+ddFmt(r[2][d],t.div,t.dec)+'</td>';}).join("")+'<td class="dd-gt">'+ddFmt(r[2].tot,t.div,t.dec)+'</td></tr>';});
  return '<div class="tblwrap dd-wrap"><table class="mx dd-tbl" data-dd-table="'+esc(t.n.slice(0,7))+'">'+h+'</tbody></table></div>';}
/* the sheet for Excel: the three tables one under another, day columns as real dates, as the user's sheet */
function ddSheet(Z){var out=[],ser=function(d){return Math.round(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5)+25569;};
  out.push(["Dispatch Data — "+Z.month+" · "+ddQName(Z)+" · as of "+dLabel(Z.asOf)]);out.push([]);
  ddTables(Z).forEach(function(t,ti){out.push([t.n].concat(Z.days.map(function(d){return {t:"n",v:ser(d),z:"d-mmm"};}),["Grand Total"]));
    t.rows.forEach(function(r){out.push([(r[1]==="c"?"   ":"")+r[0]].concat(Z.days.map(function(d){var v=d>Z.asOf?null:r[2][d];return v?Math.round(v/t.div*100)/100:null;}),[r[2].tot?Math.round(r[2].tot/t.div*100)/100:null]));});
    if(ti<2)out.push([]);});
  return out;}
function ddXlsx(Z){if(!can("export")){toast("Your role can't export.",true);return;}var ws=XLSX.utils.aoa_to_sheet(ddSheet(Z));ws["!cols"]=[{wch:56}].concat(Z.days.map(function(){return {wch:9};}),[{wch:12}]);
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Dispatch Data");
  saveBlob("Dispatch_Data_"+Z.ms.slice(0,7)+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export","Dispatch Data (.xlsx)");toast("Dispatch Data downloaded.");}
function pgDispData(el,sl){var Z=ddData(sl),sw=rcViewSwitch("dd");
  if(!Z){el.innerHTML=pageHead("Fulfillment 360°",sl,null,"No dispatch up to the end of the selected dates")+sw+emptyBox("No dispatch lines.");rcWireSwitch(el);return;}
  var YC=ddYieldCols(),tot=Z.T["*"]||{},qs='<div class="frow dd-ctl" data-html2canvas-ignore="true"><div class="fld"><label>Quantity</label>'+anSeg("ddq",DD_Q,Z.q)+'</div>'+
    (Z.q==="imyield"?'<div class="fld"><label for="ddYcol">Item master yield column</label>'+(YC.length?'<select id="ddYcol">'+YC.map(function(a){return '<option value="'+esc(a.label)+'"'+(Z.A&&Z.A.i===a.i?' selected':'')+'>'+esc(a.label)+'</option>';}).join("")+'</select>':'<div class="mt-note">No item master with a yield column is loaded: every line uses the workbook’s Volume.</div>')+'</div>':'')+
    (can("export")?'<div class="fld"><label>&nbsp;</label><button type="button" class="btn" id="ddXl">Excel</button></div>':'')+'</div>';
  var fbn=Z.fb.now+Z.fb.noy+Z.fb.noim,fbt=fbn?' '+fmtKg(fbn)+' of '+fmtKg(Z.n)+' dispatch lines ('+fmtKg(Z.fb.kg)+' KG) '+(Z.q==="weight"?'have no Weight: their Volume × the item’s dispatch yield is used.':'could not use the item master’s yield — '+[Z.fb.noim?Z.fb.noim+' not in the item master':'',Z.fb.noy?Z.fb.noy+' with no usable yield in “'+(Z.A?Z.A.label:"")+'”':'',Z.fb.now?Z.fb.now+' with no Weight':''].filter(Boolean).join(", ")+': the workbook’s Volume is used for them.'):'';
  var nt=note("Dispatch lines (Data = Dispatch) of "+dLabel(Z.ms)+" – "+dLabel(Z.asOf)+", the page’s slicers applied; days after "+dLabel(Z.asOf)+" are blank and a day with no dispatch is empty. Quantity: "+ddQName(Z)+"."+fbt+" Table 2 counts Consumer Pack in Fresh, as your sheet does; Table 3 is Table 2 in metric tons. These tables are a view of the dispatch: no KPI changes.");
  var T=ddTables(Z);
  el.innerHTML=pageHead("Fulfillment 360°",sl,"Dispatch Data · "+Z.month+" · as of "+dLabel(Z.asOf),esc("Dispatch Data — "+Z.month+": "+fmtKg(tot.tot||0)+" KG ("+ddFmt(tot.tot||0,1000,2)+" MT) to "+dLabel(Z.asOf)+", by "+(Z.q==="weight"?"finished-product Weight":"HO/WR Volume")))+sw+qs+
    '<div class="grid">'+T.map(function(t,i){return visual(12,t.n,dLabel(Z.ms)+" – "+dLabel(Z.asOf),ddTableHtml(Z,t),i===2?nt:"");}).join("")+'</div>';
  rcWireSwitch(el);
  el.querySelectorAll("[data-anseg=ddq]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_dd_q",b.getAttribute("data-v"));renderPage(true);});});
  var yc=el.querySelector("#ddYcol");if(yc)yc.addEventListener("change",function(){lsSet("of_dd_ycol",yc.value);renderPage(true);});
  var xb=el.querySelector("#ddXl");if(xb)xb.addEventListener("click",function(){ddXlsx(Z);});}
var _pgRcaDD=pgRca;pgRca=function(el){if(lsGet("of_rc_view","lines")==="dd"&&S.rows.length){if(DK.fs)dkExitFs(el);pgDispData(el,slice());return;}_pgRcaDD(el);};EXTRA_PAGES.rca=pgRca;
/* the full Excel report carries the same sheet */
var _extraSheetsDD=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsDD(wb,sl,byDims,add);try{var Z=ddData(sl);if(Z&&Z.n)add("Dispatch Data",ddSheet(Z));}catch(e){console.error(e);}};
if(window.__TEST__&&window.__T2)Object.assign(window.__T2,{ddData:function(sl){return ddData(sl||slice());},ddTables:function(Z){return ddTables(Z);},ddSheet:function(Z){return ddSheet(Z);},ddYieldVal:function(v){return ddYieldVal(v);},ddYieldCols:function(){return ddYieldCols().map(function(a){return a.label;});}});
