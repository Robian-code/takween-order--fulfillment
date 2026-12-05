/* ================= Excel export options =================
   The Excel button opens a dialog instead of downloading straight away. Choose:
     · What — the full report (every standard sheet), the tables on this page as shown, or a hand-picked set of sheets
     · Breakdowns — any dimensions (product, region, channel, size, customer, SKU, week, day, item-master and
       customer-master attributes…) combined into one pivot sheet, and/or one sheet per dimension
     · Measures — which columns go on every breakdown sheet (the 12 workbook measures plus rows, weight, shares, gap)
     · Data — the current slicers, or every loaded row with the slicers ignored
     · Row-level data — every row with every column (and the raw-data-only shortcut)
   Choices are remembered. Everything is built here in the browser from the loaded rows (Export permission).     */
var XL_DEF={what:"full",sheets:null,dims:[],each:false,meas:null,all:false,raw:true};
var XL_MEAS=[["m","Monthly FC","kg",function(m){return m.m;}],["cdp","CDP","kg",function(m){return m.cdp;}],["f","Daily FC","kg",function(m){return m.f;}],["a","Dispatch","kg",function(m){return m.a;}],
  ["attain","Attainment","pct",function(m){return m.attain;}],["fulfil","Fulfillment","pct",function(m){return m.fulfil;}],["fcacc","FC accuracy","pct",function(m){return m.fcacc;}],["cov","Dispatch ÷ CDP","pct",function(m){return m.cov;}],
  ["udp","Monthly FC ÷ CDP","x",function(m){return m.udp;}],["bias","Bias","pct",function(m){return m.bias;}],["short","Shortfall","kg",function(m){return m.short;}],["over","Oversupply","kg",function(m){return m.over;}],
  ["n","Rows","n",function(m){return m.n;}],["w","Weight KG","kg",function(m){return m.w;}],["sha","Share of dispatch","pct",function(m,t){return t.a?m.a/t.a:null;}],["shf","Share of Daily FC","pct",function(m,t){return t.f?m.f/t.f:null;}],["gap","Dispatch − Daily FC","kg",function(m){return m.a-m.f;}]];
var XL_STD=[["Filters","Filters: dates, slicers, who and when"],["KPIs","KPIs by product + total"],["By Region","By region"],["By Category","By category"],["By Channel","By channel"],["By Depot","By depot"],["By Size","By size"],["Customers","Customers (BP)"],["SKUs","SKUs"],["Daily","Daily"],["Weekly","Weekly (ISO week)"],["Monthly","Monthly (the month as counted, midnight rule included)"],
  ["Row-level data","Row-level data (every row, every column)"],["Sales row-level data","Actual Sales lines, with their month"],["Data quality","Data quality"],["Definitions","Definitions (formulas in use)"],["Extras","Item master, customer master, harvest sheets"],["Sales","Sales vs budget, by customer, sold vs dispatched"],["Board log","Weekly Board log (saved by an earlier version)"]];
function xlPrefs(){var o=Object.assign({},XL_DEF,lsGet("of_xl",{}));if(!o.meas)o.meas=XL_MEAS.slice(0,12).map(function(x){return x[0];});if(!o.sheets)o.sheets=XL_STD.map(function(x){return x[0];});
  if(!o.mo510){["Monthly","Sales row-level data"].forEach(function(k){if(o.sheets.indexOf(k)<0)o.sheets.push(k);});o.mo510=1;} /* v5.1.0 */return o;}
function xlDims(){var d=[["p","Product"],["rg","Region"],["c","Category"],["ch","Channel"],["dp","Depot"],["s","HO/WR Size"],["g","Product group"],["bp","Customer (BP)"],["sku","SKU"],["wk","Week"],["mo","Month"],["d","Day"]];
  if(typeof imUsed==="function")imUsed().forEach(function(a){d.push([a.key,a.label+" (item master)"]);});
  if(typeof cmUsed==="function")cmUsed().forEach(function(a){d.push(["cm:"+a.key,a.label+" (customer master)"]);});return d;}
function xlVal(r,dim){if(dim==="wk")return isoWeek(r.d);if(dim==="mo")return r.d?String(r.d).slice(0,7):"(blank)";if(dim.indexOf("cm:")===0){var a=dim.slice(3);return typeof cmAttr==="function"?(cmAttr(r.bp,a)||"(none)"):"";}return r[dim]||"(blank)";}
function xlSort(dim){return dim==="wk"||dim==="mo"||dim==="d"?function(a,b){return a<b?-1:a>b?1:0;}:function(a,b){var o=orderFor(dim.indexOf("cm:")===0?"bp":dim);var c=o(a)-o(b);return c||String(a).localeCompare(String(b));};}
function xlName(n,used){n=String(n).replace(/\//g,"-").replace(/[\\\?\*\[\]:]/g," ").trim().slice(0,31)||"Sheet";var b=n,i=2;while(used[n])n=b.slice(0,28)+" "+(i++);used[n]=1;return n;}
function xlSlice(o){if(!o.all)return slice();var f={from:"",to:""};DIM_ORDER.forEach(function(d){f[d]=[];});var sl=slice({f:f});sl._f=f;return sl;} /* v3.0.16: _f tells the extra sheets (Plan vs Sales, CP fulfilment) which filters this export uses */
function xlMeasCols(o){return XL_MEAS.filter(function(x){return o.meas.indexOf(x[0])>=0;});}
/* one breakdown sheet: group the rows by the dims, one column per measure */
function xlPivot(wb,used,name,sl,dims,labels,o,withTotal){var M=xlMeasCols(o),tot=agg(sl.rows),aoa=[labels.concat(M.map(function(x){return x[1];}))];
  var G=groupBy(sl.rows.map(function(r){var c=Object.assign({},r);dims.forEach(function(d){c["__"+d]=xlVal(r,d);});return c;}),dims.map(function(d){return "__"+d;}));
  G.sort(function(x,y){for(var i=0;i<dims.length;i++){var c=xlSort(dims[i])(x["__"+dims[i]],y["__"+dims[i]]);if(c)return c;}return 0;});
  function row(l,m){return l.concat(M.map(function(x){var v=x[3](m,tot);return v==null||!isFinite(v)?"":x[2]==="kg"||x[2]==="n"?Math.round(v):x[2]==="x"?Math.round(v*100)/100:v;}));}
  G.forEach(function(g){aoa.push(row(dims.map(function(d){return g["__"+d];}),g.m));});if(withTotal)aoa.push(row(["Total"].concat(dims.slice(1).map(function(){return "";})),tot));
  var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=aoa[0].map(function(h){return {wch:Math.max(12,String(h).length+2)};});
  for(var r=1;r<aoa.length;r++)M.forEach(function(x,j){if(x[2]!=="pct")return;var ad=XLSX.utils.encode_cell({r:r,c:labels.length+j});if(ws[ad]&&typeof ws[ad].v==="number")ws[ad].z="0.0%";});
  XLSX.utils.book_append_sheet(wb,ws,xlName(name,used));}
function xlAdd(wb,used,name,aoa,pcols){var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=(aoa[0]||[]).map(function(h){return {wch:Math.max(12,String(h).length+2)};});
  for(var r=1;r<aoa.length;r++)(pcols||[]).forEach(function(c){var a=XLSX.utils.encode_cell({r:r,c:c});if(ws[a]&&typeof ws[a].v==="number")ws[a].z="0.0%";});XLSX.utils.book_append_sheet(wb,ws,xlName(name,used));}
function xlRaw(wb,used,sl){var heads=["Date","Month","Loaded on","Loading time","Midnight rule","Measure","Volume KG","Weight KG","Product","Category","Channel","Region","Depot","HO/WR Size","Product group","Customer (BP)","Customer name","SKU","Description"].concat(imRawHeads()).concat(typeof cmUsed==="function"?cmUsed().map(function(a){return a.label+" (customer master)";}):[]);
  var aoa=[heads];sl.rows.forEach(function(r){aoa.push([r.d,r.d?String(r.d).slice(0,7):"",r.od||r.d,typeof nightHM==="function"?nightHM(r.t):"",r.dl?"Counted for the day before":"",MEAS_LABEL[r.k],r.v,r.w==null?"":r.w,r.p,r.c,r.ch,r.rg,r.dp,r.s,r.g,r.bp,typeof custName==="function"?(custName(r.bp)||""):"",r.sku,r.desc].concat(imRawVals(r)).concat(typeof cmUsed==="function"?cmUsed().map(function(a){return cmAttr(r.bp,a.key)||"";}):[]));});
  xlAdd(wb,used,"Row-level data",aoa,[]);}
/* v5.1.0: the Actual Sales lines, each with its invoice month (sales carry no loading time: the midnight rule is Dispatch's) */
function xlSalesRaw(wb,used,all){if(!S.sales||!S.sales.length)return;var L=all?S.sales:salesView().sales,ya=typeof cmUsed==="function"&&S.cm?cmUsed():[];if(!L.length)return;
  var aoa=[["Invoice date","Month","Item code","Description","Product","Category","HO/WR Size","Product group","Channel","Region","Depot","Customer code","Customer name","Salesperson","Invoice","Quantity KG","HO KG","Value"].concat(ya.map(function(a){return a.label+" (customer master)";}))];
  var nz=function(v){return v==null?"":v;};
  L.forEach(function(r){aoa.push([r.d,r.d?String(r.d).slice(0,7):"",nz(r.sku),nz(r.desc),nz(r.p),nz(r.c),nz(r.s),nz(r.g),nz(r.ach),nz(r.rg),nz(r.dp),nz(r.cu),nz(r.cun),nz(r.sp),nz(r.inv),nz(r.q),nz(r.qh),nz(r.val)].concat(ya.map(function(a){return nz(r[a.key]);})));});
  xlAdd(wb,used,"Sales row-level data",aoa,[]);}
/* the tables on the current page, as shown (numbers parsed back from the text) */
function xlPageTables(wb,used){var page=document.getElementById("page"),n=0;
  page.querySelectorAll(".kpis").forEach(function(k){var aoa=[["Card","Value","Note"]];k.querySelectorAll(".kpi").forEach(function(c){aoa.push([(c.querySelector(".k")||{}).textContent||"",(c.querySelector(".val")||{}).textContent||"",(c.querySelector(".d")||{}).textContent||""]);});if(aoa.length>1){xlAdd(wb,used,"KPI cards",aoa);n++;}});
  page.querySelectorAll("table").forEach(function(t){if(t.closest("[data-html2canvas-ignore]")||t.rows.length<2)return;var host=t.closest("section.v,.cc-card,.sumwrap,#page"),h=host&&host.querySelector(".vt h3,.cc-head h3,.sumside thead th:last-child");
    var title=h?h.textContent:("Table "+(n+1));if(t.classList.contains("sumside"))title="Side panel "+title;if(t.classList.contains("sumt"))title="Summary "+(host.querySelector(".sumside thead th:last-child")||{}).textContent;
    var ws=XLSX.utils.table_to_sheet(t,{raw:true}),range=XLSX.utils.decode_range(ws["!ref"]||"A1");
    for(var R=range.s.r;R<=range.e.r;R++)for(var C=range.s.c;C<=range.e.c;C++){var ad=XLSX.utils.encode_cell({r:R,c:C}),cell=ws[ad];if(!cell||typeof cell.v!=="string")continue;var s=cell.v.trim(),neg=/^\(.*\)$/.test(s),m=/^\(?([−-]?[\d,]+(?:\.\d+)?)\s*(%|×|KG|K|M)?\)?$/.exec(s);
      if(m&&R>range.s.r){var v=parseFloat(m[1].replace(/,/g,"").replace("−","-"));if(m[2]==="K")v*=1e3;if(m[2]==="M")v*=1e6;if(neg)v=-Math.abs(v);if(m[2]==="%"){cell.v=v/100;cell.t="n";cell.z="0.0%";}else{cell.v=v;cell.t="n";}delete cell.w;}}
    XLSX.utils.book_append_sheet(wb,ws,xlName(title,used));n++;});
  return n;}
function xlBoard(wb,used){var b=typeof bdState==="function"?bdState():null;if(!b||!b.log.length)return;var a=[["Meeting","Week from","Week to","Start","Stop","Why","Check next Monday","Did it work?","Questions and answers","Logged by","Logged at"]];
  b.log.slice().sort(function(x,y){return x.d<y.d?1:-1;}).forEach(function(e){a.push([e.d,e.wf,e.wt,e.start,e.stop,e.why,e.check?bdCheckLabel(e.check):"",{yes:"Worked",part:"Partly",no:"Didn't work"}[e.outcome]||"",(e.qs||[]).map(function(x){return x.q+" — "+x.a;}).join(" | "),e.by||"",e.at||""]);});xlAdd(wb,used,"Board log",a);}
function xlBuild(o){var wb=XLSX.utils.book_new(),used={},sl=xlSlice(o),on=function(k){return o.what==="full"||o.sheets.indexOf(k)>=0;},pv=function(name,dims,labels,tot){xlPivot(wb,used,name,sl,dims,labels,o,tot);};
  if(o.what!=="page"){
    if(on("Filters")){var fl=[["Filter","Value"],["Date range",sl.from+" to "+sl.to],["Data",o.all?"All loaded rows (slicers ignored)":"Current slicers"]];DIM_ORDER.forEach(function(d){fl.push([DIMS[d],!o.all&&S.f[d].length?S.f[d].join(", "):"All"]);});fl.push(["Rows",sl.rows.length],["Exported",new Date().toLocaleString()],["By",S.user||"(open access)"]);xlAdd(wb,used,"Filters",fl);}
    if(on("KPIs"))pv("KPIs",["p"],["Product"],true);if(on("By Region"))pv("By Region",["p","rg"],["Product","Region"]);if(on("By Category"))pv("By Category",["p","c"],["Product","Category"]);if(on("By Channel"))pv("By Channel",["p","ch"],["Product","Channel"]);
    if(on("By Depot"))pv("By Depot",["p","dp"],["Product","Depot"]);if(on("By Size"))pv("By Size",["p","s"],["Product","HO/WR Size"]);if(on("Customers"))pv("Customers",["bp"],["Customer (BP)"]);if(on("SKUs"))pv("SKUs",["sku","p","s"],["SKU","Product","HO/WR Size"]);
    if(on("Daily"))pv("Daily",["d"],["Date"]);if(on("Weekly"))pv("Weekly",["wk"],["ISO week"]);if(on("Monthly"))pv("Monthly",["mo"],["Month"]);
    var L=xlDims(),lab=function(d){return (L.filter(function(x){return x[0]===d;})[0]||[d,d])[1];};
    if(o.dims.length)pv("Custom "+o.dims.map(lab).join(" x "),o.dims,o.dims.map(lab),true);
    if(o.each)o.dims.forEach(function(d){if(["p","rg","c","ch","dp","s","bp","sku","d","wk","mo"].indexOf(d)>=0&&o.what==="full")return;pv("By "+lab(d),[d],[lab(d)]);});
    if(on("Row-level data")&&o.raw)xlRaw(wb,used,sl);if(on("Sales row-level data")&&o.raw)xlSalesRaw(wb,used,!!o.all);
    if(on("Data quality")){var dq=[["Check","Value"]];S.datasets.forEach(function(d){var x=d.dq||{};dq.push(["File",d.name],["Lumora labels without trailing space (rows)",x.lumo_label_rows||0],["Dispatch with no depot (KG)",x.blank_depot_dispatch||0],["Depot typed in Channel (rows)",x.unassigned_rows||0],["CHECK in Channel / Depot (rows)",x.check_rows||0],["#REF! product groups (rows)",x.ref_groups||0]);});xlAdd(wb,used,"Data quality",dq);}
    if(on("Definitions"))xlAdd(wb,used,"Definitions",[["Measure","Formula in use"],["Attainment",fText("attain")],["Fulfillment",fText("fulfil")],["FC accuracy",fText("fcacc")],["Dispatch ÷ CDP",fText("cov")],["Monthly FC ÷ CDP",fText("udp")],["Bias",fText("bias")],["Deviation level",(FORM_GRAINS.filter(function(g){return g[0]===(S.settings.grain||"p_s");})[0]||[0,"Product × size"])[1]],["Shortfall / Oversupply","Σ negative / positive (Dispatch − Daily FC) at the deviation level"],["Colour bands","green ≥ "+Math.round(bands().good*100)+"%, amber ≥ "+Math.round(bands().warn*100)+"%"]]);if(on("Definitions"))xlAdd(wb,used,"KPI dictionary",kdSheet(sl,!!o.all));
    if(on("Extras"))extraSheets(wb,sl,function(name,dims,labels){pv(name,dims,labels);},function(name,aoa,pcols){xlAdd(wb,used,name,aoa,pcols);});
    if(on("Sales"))salesSheets(wb);if(on("Board log"))xlBoard(wb,used);}
  else{xlPageTables(wb,used);if(o.dims.length)xlPivot(wb,used,"Custom "+o.dims.join(" x "),sl,o.dims,o.dims.map(function(d){return (xlDims().filter(function(x){return x[0]===d;})[0]||[d,d])[1];}),o,true);if(o.raw)xlRaw(wb,used,sl);}
  if(!wb.SheetNames.length)xlAdd(wb,used,"Empty",[["Nothing selected"]]);return wb;}
function xlDownload(o){if(!can("export"))return;if(!window.XLSX){toast("Excel export isn't available.",true);return;}var sl=xlSlice(o),wb=xlBuild(o),pg=(document.querySelector("#tabs button.on")||{}).textContent||S.page;
  var name="Order_Fulfillment_"+(o.what==="page"?String(pg).replace(/[^A-Za-z0-9]+/g,"_")+"_":"")+(o.all?"all_data":sl.from+"_to_"+sl.to)+".xlsx";
  saveBlob(name,new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  audit("Export Excel",(o.what==="page"?"page "+pg:o.what==="pick"?o.sheets.length+" sheets":"full report")+(o.dims.length?" + "+o.dims.join("×"):"")+(o.all?" · all data":" · "+sl.from+" – "+sl.to));toast("Excel file downloaded ("+wb.SheetNames.length+" sheet"+(wb.SheetNames.length===1?"":"s")+").");}
function openExcelDialog(){if(!can("export"))return;if(!S.rows.length&&!S.sales.length){toast("Load data first.",true);return;}var o=xlPrefs(),pg=(document.querySelector("#tabs button.on")||{}).textContent||S.page,L=xlDims();
  var rd=function(v,l,sub){return '<label class="chk xlw"><input type="radio" name="xlWhat" value="'+v+'"'+(o.what===v?' checked':'')+'> <span><b>'+l+'</b>'+(sub?'<br><span class="vnote" style="margin:0">'+sub+'</span>':'')+'</span></label>';};
  var body='<div class="xl"><div class="fld"><label>What to export</label><div class="xlwhat">'+rd("full","Full report","Every standard sheet (as before)")+rd("page","This page — "+esc(pg),"Every table and KPI card on the page, as shown")+rd("pick","Choose sheets…","Tick the sheets you want")+'</div>'+
    '<div id="xlSheets" class="xlgrid" style="display:'+(o.what==="pick"?"grid":"none")+'">'+XL_STD.filter(function(x){return x[0]!=="Board log"||bdHasLog();}).map(function(x){return '<label class="chk"><input type="checkbox" data-xls="'+esc(x[0])+'"'+(o.sheets.indexOf(x[0])>=0?' checked':'')+'> '+esc(x[1])+'</label>';}).join("")+'</div></div>'+
    '<div class="fld"><label>Add a breakdown <span class="vnote" style="margin:0 0 0 6px">tick the dimensions to combine (in this order) into one pivot sheet</span></label><div class="xlgrid">'+L.map(function(x){return '<label class="chk"><input type="checkbox" data-xld="'+esc(x[0])+'"'+(o.dims.indexOf(x[0])>=0?' checked':'')+'> '+esc(x[1])+'</label>';}).join("")+'</div>'+
    '<label class="chk" style="margin-top:6px"><input type="checkbox" id="xlEach"'+(o.each?' checked':'')+'> Also one sheet per ticked dimension on its own</label><div class="vnote" id="xlDimNote"></div></div>'+
    '<div class="fld"><label>Measures on the breakdown sheets <button type="button" class="btn" id="xlMAll" style="height:22px;margin-left:8px">All</button> <button type="button" class="btn" id="xlMStd" style="height:22px">Workbook 12</button></label><div class="xlgrid">'+XL_MEAS.map(function(x){return '<label class="chk"><input type="checkbox" data-xlm="'+x[0]+'"'+(o.meas.indexOf(x[0])>=0?' checked':'')+'> '+esc(x[1])+'</label>';}).join("")+'</div></div>'+
    '<div class="fld"><label>Data</label><div style="display:flex;gap:16px;flex-wrap:wrap"><label class="chk"><input type="radio" name="xlAll" value="0"'+(!o.all?' checked':'')+'> Current slicers ('+esc(filtersText())+')</label><label class="chk"><input type="radio" name="xlAll" value="1"'+(o.all?' checked':'')+'> All loaded data — slicers ignored ('+fmtKg(S.rows.length)+' rows)</label></div>'+
    '<label class="chk" style="margin-top:6px"><input type="checkbox" id="xlRaw"'+(o.raw?' checked':'')+'> Include Row-level data (every row, every column — item-master and customer-master attributes too)</label></div>'+
    '<div class="vnote">Built on this computer from the loaded data; nothing is uploaded. Your choices are remembered.</div></div>';
  var m=modal("Excel export",body,[{label:"Full raw data only",onClick:function(){setTimeout(function(){xlDownload({what:"pick",sheets:["Filters","Row-level data","Sales row-level data"],dims:[],each:false,meas:o.meas,all:true,raw:true});},30);}},{label:"Cancel"},{label:"Download",pri:true,onClick:function(back){
    var n={what:(back.querySelector('input[name="xlWhat"]:checked')||{}).value||"full",sheets:Array.prototype.filter.call(back.querySelectorAll("[data-xls]"),function(c){return c.checked;}).map(function(c){return c.getAttribute("data-xls");}),
      dims:Array.prototype.filter.call(back.querySelectorAll("[data-xld]"),function(c){return c.checked;}).map(function(c){return c.getAttribute("data-xld");}),each:back.querySelector("#xlEach").checked,
      meas:Array.prototype.filter.call(back.querySelectorAll("[data-xlm]"),function(c){return c.checked;}).map(function(c){return c.getAttribute("data-xlm");}),all:(back.querySelector('input[name="xlAll"]:checked')||{}).value==="1",raw:back.querySelector("#xlRaw").checked,mo510:1};
    if(!n.meas.length){toast("Tick at least one measure.",true);return false;}if(n.what==="pick"&&!n.sheets.length&&!n.dims.length){toast("Tick at least one sheet or a breakdown.",true);return false;}
    lsSet("of_xl",n);setTimeout(function(){xlDownload(n);},30);}}]);
  var el=m.el;el.querySelector(".modal").classList.add("xlmodal");function sync(){var w=(el.querySelector('input[name="xlWhat"]:checked')||{}).value;el.querySelector("#xlSheets").style.display=w==="pick"?"grid":"none";var ds=Array.prototype.filter.call(el.querySelectorAll("[data-xld]"),function(c){return c.checked;}).map(function(c){return (L.filter(function(x){return x[0]===c.getAttribute("data-xld");})[0]||["",""])[1];});
    el.querySelector("#xlDimNote").textContent=ds.length?"Pivot sheet: "+ds.join(" × "):"No extra breakdown.";}
  el.querySelectorAll('input[name="xlWhat"],[data-xld]').forEach(function(c){c.addEventListener("change",sync);});sync();
  el.querySelector("#xlMAll").addEventListener("click",function(){el.querySelectorAll("[data-xlm]").forEach(function(c){c.checked=true;});});
  el.querySelector("#xlMStd").addEventListener("click",function(){el.querySelectorAll("[data-xlm]").forEach(function(c){c.checked=XL_MEAS.slice(0,12).some(function(x){return x[0]===c.getAttribute("data-xlm");});});});}
/* the Excel button opens the dialog; the old one-click export stays available as exportExcel() (and Shift+click) */
(function(){var b=document.getElementById("btnExcel");if(!b)return;b.removeEventListener("click",exportExcel);b.addEventListener("click",function(e){if(e.shiftKey)exportExcel();else openExcelDialog();});})();
