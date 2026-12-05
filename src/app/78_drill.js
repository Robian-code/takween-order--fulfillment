/* ================= Clickable metrics: the full data behind every figure =================
   Click (or Enter on) any metric — the KPI cards on every page, the Dune hero, its metric cards and progress rings,
   and each line of the Overall Summary side panel — to open that metric's full data for the current filters:
     · the value, how it is calculated and every related measure (click one to switch to it)
     · a chart and a sortable, searchable table broken down by product, channel, region, category, size, depot,
       product group, customer, SKU, day or week — click a row to filter the dashboard to it
     · the underlying rows
   CSV / Excel downloads follow the Export permission. Everything is computed here in the browser from the
   data already loaded (a limited user only ever sees their own slice).                                       */
var DR={k:"a",dim:"p",extra:null,chart:null,sales:false};
var DR_M={a:["Dispatch","kg"],f:["Daily FC","kg"],cdp:["CDP","kg"],m:["Monthly FC","kg"],attain:["Attainment","pct"],fulfil:["Fulfillment","pct"],fcacc:["FC accuracy","pct"],
  cov:["Dispatch ÷ CDP","pct"],bias:["Bias","signed"],short:["Shortfall","short"],over:["Oversupply","kg"]};
var DR_ORDER=["a","f","cdp","m","attain","fulfil","fcacc","cov","bias","short","over"];
var DR_RAW={a:["a"],f:["f"],cdp:["cdp"],m:["m"],attain:["a","f"],fulfil:["a","f"],short:["a","f"],over:["a","f"],fcacc:["f","cdp"],cov:["a","cdp"],bias:["f","cdp"]};
var DR_DIMS=[["p","Product"],["ch","Channel"],["rg","Region"],["c","Category"],["s","HO/WR Size"],["dp","Depot"],["g","Product group"],["bp","Customer (BP)"],["sku","SKU"],["d","Day"],["wk","Week"],["rows","Rows"]];
var DR_LABEL={"dispatched":"a","dispatch":"a","daily fc":"f","cdp":"cdp","monthly fc":"m","attainment":"attain","fulfillment":"fulfil","fc accuracy":"fcacc","forecast accuracy":"fcacc",
  "dispatch ÷ cdp":"cov","monthly fulfillment":"cov","shortage / oversupply":"short","shortfall / oversupply":"short","shortage":"short","shortfall":"short","shortages":"short","shortfalls":"short","oversupply":"over","bias":"bias",
  "abw dispatch":"a@s","abw daily fc":"f@s","volume dispatch vs plan":"a@s","cv dispatch":"a@s","abw actual harvest":"a@s","actual vs plan volume":"a@s"};
var DR_SM={q:["Sales","kg"],v:["Sales value","val"],price:["Average price","price"],nc:["Active customers","n"],bud:["Budget to date","kg"]};
var DR_SLABEL={"sales":"q","budget to date":"bud","achievement to date":"bud","sales value":"v","average price":"price","active customers":"nc","month-end projection":"q","sold ÷ dispatched":"q"};
var DR_SDIMS=[["ach","Major channel"],["cu","Customer"],["p","Product"],["c","Category"],["s","HO/WR Size"],["sku","SKU"],["rg","Region"],["d","Day"],["wk","Week"],["rows","Rows"]];

function drOrder(){return DR_ORDER.filter(function(x){return x!=="m"||typeof useMfc!=="function"||useMfc();});} // Use Monthly FC off → no Monthly FC
function drVal(k,m){return k==="short"?-m.short:m[k];}
function drFmt(k,v){var t=DR_M[k][1];if(v==null||!isFinite(v))return "—";return t==="pct"?fmtPct(v,1):t==="signed"?fmtSigned(v):t==="short"?(v?"("+fmtKg(v)+")":"0"):fmtKg(v);}
function drUnit(k){var t=DR_M[k][1];return t==="kg"||t==="short"?" KG":"";}
function drColor(k){var t=theme();return {a:t.disp,f:t.dfc,cdp:t.cdp,m:t.mfc,attain:t.disp,fulfil:t.good,fcacc:t.dfc,cov:t.cdp,bias:t.mfc,short:t.bad,over:t.warn}[k]||t.disp;}
function drHow(k){var D={a:"Dispatched KG (actuals) on the selected dates.",f:"Daily forecast KG on the selected dates.",cdp:"Constraint demand forecast KG.",m:"Monthly forecast KG.",
    short:"Σ (Dispatch − Daily FC) where dispatch falls below Daily FC, worked out at the deviation level in Formulas.",over:"Σ (Dispatch − Daily FC) where dispatch is above Daily FC, at the same level."};
  return FORM_KEYS.indexOf(k)>=0?DR_M[k][0]+" = "+fText(k):D[k]||"";}
function drShort(s,n){s=String(s==null?"":s);return s.length>n?s.slice(0,n-1)+"…":s;}
function drCsv(aoa){return "﻿"+aoa.map(function(r){return r.map(csvCell).join(",");}).join("\r\n");}
function drSlice(){var f=Object.assign({},S.f);if(DR.extra)Object.keys(DR.extra).forEach(function(d){f[d]=DR.extra[d].slice();});return slice({f:f});}
function drExtraText(){if(!DR.extra)return "";return Object.keys(DR.extra).map(function(d){return (DIMS[d]||d)+": "+DR.extra[d].map(function(v){return optLabel(d,v);}).join(", ");}).join(" · ");}

/* ---------- dispatch / forecast measures ---------- */
function drList(sl,k,dim){var src=sl.rows;if(dim==="wk")src=sl.rows.map(function(r){return Object.assign({wk:isoWeek(r.d)},r);});
  var G=groupBy(src,[dim]),tot=0,pct=DR_M[k][1]==="pct"||DR_M[k][1]==="signed";
  var L=G.map(function(g){var m=g.m,v=drVal(k,m),ds=g.rows.map(function(r){return r.d;}).sort();if(!pct&&v)tot+=v;else if(pct)tot+=m.f;
    return {key:g[dim],label:dim==="d"?dLabel(g[dim],true):dim==="wk"?g[dim]:optLabel(dim,g[dim]),val:v,m:m.m,cdp:m.cdp,f:m.f,a:m.a,attain:m.attain,fulfil:m.fulfil,fcacc:m.fcacc,cov:m.cov,bias:m.bias,short:-m.short,over:m.over,from:ds[0],to:ds[ds.length-1]};});
  L.forEach(function(r){r.share=tot?(pct?r.f:r.val||0)/tot:null;});
  if(dim==="d"||dim==="wk")L.sort(function(a,b){return a.key<b.key?-1:a.key>b.key?1:0;});
  else L.sort(function(a,b){return pct?b.f-a.f:(b.val||0)-(a.val||0);});
  return L;}
function drCols(k,dim){var dl=(DR_DIMS.filter(function(x){return x[0]===dim;})[0]||[0,dim])[1],pct=DR_M[k][1]==="pct"||DR_M[k][1]==="signed";
  var cols=[{key:"label",label:dl,left:true,search:true},{key:"val",label:DR_M[k][0],fmt:function(v){return '<b>'+drFmt(k,v)+'</b>';}},{key:"share",label:pct?"Share of Daily FC":"Share",fmt:function(v){return fmtPct(v,1);}}];
  drOrder().forEach(function(x){if(x===k)return;cols.push({key:x,label:DR_M[x][0],fmt:function(v){return x==="short"?(v?'<span style="color:var(--bad)">('+fmtKg(v)+')</span>':"0"):drFmt(x,v);}});});
  return cols;}
function drRows(sl,k){var keep={};DR_RAW[k].forEach(function(x){keep[x]=1;});
  return sl.rows.filter(function(r){return keep[r.k];}).map(function(r){return {d:r.d,date:dLabel(r.d,true),meas:MEAS_LABEL[r.k]||r.k,v:r[r.k], /* v4.2.0: the Volume slicer's KG (= r.v under HO/WR) */p:r.p,c:r.c,ch:r.ch,rg:r.rg,dp:r.dp,s:r.s,g:r.g,bp:optLabel("bp",r.bp),sku:r.sku,desc:r.desc||""};})
    .sort(function(a,b){return a.d<b.d?1:a.d>b.d?-1:0;});}
var DR_RCOLS=[["date","Date"],["meas","Measure"],["v","Volume KG"],["p","Product"],["c","Category"],["ch","Channel"],["rg","Region"],["dp","Depot"],["s","HO/WR Size"],["g","Product group"],["bp","Customer (BP)"],["sku","SKU"],["desc","Description"]];

/* ---------- sales measures (Sales Executive page) ---------- */
function drCust(cu,nm){var l=custLabel(cu);return l&&l!==cu?l:nm?cu+" – "+nm:cu;}
function drSales(){var V=salesView(),unit=lsGet("of_sales_unit","ho"),toDate=V.lastSale&&(!V.to||V.lastSale<V.to)?V.lastSale:V.to;return {V:V,unit:unit,toDate:toDate,U:unitLabel(unit),cur:S.settings.currency||"SAR"};}
function drSList(X,k,dim){var src=X.V.sales,keyf=dim==="wk"?function(r){return isoWeek(r.d);}:function(r){return r[dim]||"(none)";},G=sgroup(src,keyf),bb=dim==="ach"&&X.V.bud.length?sgroup(X.V.bud,function(r){return r.ach;}):null,tot=0;
  var L=Object.keys(G).map(function(key){var s=sagg(G[key],X.unit),b=bb?budSum(bb[key]||[],X.V.from,X.toDate,X.unit).q:null,lab=dim==="cu"?drCust(key,(G[key][0]||{}).cun):dim==="d"?dLabel(key,true):key;
    var v=k==="v"?s.v:k==="price"?s.price:k==="nc"?s.nc:s.q;return {key:key,label:lab,val:v,q:s.q,sv:s.hasV?s.v:null,price:s.price,nc:s.nc,nd:s.nd,bud:b,ach:b?s.q/b:null};});
  if(bb)Object.keys(bb).forEach(function(c){if(!G[c]){var b=budSum(bb[c],X.V.from,X.toDate,X.unit).q;if(b)L.push({key:c,label:c,val:0,q:0,sv:null,price:null,nc:0,nd:0,bud:b,ach:0});}});
  L.forEach(function(r){tot+=r.q||0;});L.forEach(function(r){r.share=tot?(r.q||0)/tot:null;});
  if(dim==="d"||dim==="wk")L.sort(function(a,b){return a.key<b.key?-1:1;});else L.sort(function(a,b){return k==="price"||k==="nc"?(b.q||0)-(a.q||0):(b.val||0)-(a.val||0);});return L;}
function drSCols(X,k,dim){var dl=(DR_SDIMS.filter(function(x){return x[0]===dim;})[0]||[0,dim])[1],hasB=dim==="ach"&&X.V.bud.length;
  var c=[{key:"label",label:dl,left:true,search:true},{key:"q",label:"Sales "+X.U,fmt:function(v){return k==="q"||k==="bud"?'<b>'+fmtKg(v)+'</b>':fmtKg(v);}},{key:"share",label:"Share",fmt:function(v){return fmtPct(v,1);}}];
  if(hasB)c.push({key:"bud",label:"Budget to date",fmt:function(v){return fmtKg(v);}},{key:"ach",label:"Achievement",fmt:function(v){return fmtPct(v,1);}});
  c.push({key:"sv",label:"Sales value "+X.cur,fmt:function(v){return k==="v"?'<b>'+fmtKg(v)+'</b>':fmtKg(v);}},{key:"price",label:"Avg price",fmt:function(v){return v==null?"—":(k==="price"?'<b>'+v.toFixed(2)+'</b>':v.toFixed(2));}},
    {key:"nc",label:"Customers",fmt:function(v){return k==="nc"?'<b>'+fmtKg(v)+'</b>':fmtKg(v);}},{key:"nd",label:"Selling days",fmt:function(v){return fmtKg(v);}});return c;}
function drSRows(X){return X.V.sales.map(function(r){return {d:r.d,date:dLabel(r.d,true),ach:r.ach,cu:drCust(r.cu,r.cun),p:r.p,c:r.c,s:r.s,sku:r.sku,q:Math.round(salesQ(r,X.unit)),val:r.val==null?"":Math.round(+r.val||0)};}).sort(function(a,b){return a.d<b.d?1:-1;});}

/* ---------- chart ---------- */
function drChart(host,L,k,dim,label,col,pct){if(DR.chart){try{DR.chart.destroy();}catch(e){}DR.chart=null;}var box=host.querySelector(".drchart");if(!box||DR.noChart)return;
  var time=dim==="d"||dim==="wk",S2=time?L:L.filter(function(r){return r.val!=null;}).slice(0,15);if(!S2.length||!window.Chart){box.style.display="none";return;}box.style.display="";
  box.style.height=(time?240:Math.max(150,S2.length*24+44))+"px";box.innerHTML='<canvas></canvas>';
  var o=baseOpts({id:"drill",pct:pct,horizontal:!time,legend:false});
  o.plugins.tooltip.callbacks.label=function(ctx){var v=ctx.raw;return " "+label+": "+(v==null?"—":pct?(Math.round(v*10)/10)+"%":fmtKg(v)+(DR.sales?"":" KG"));};
  DR.chart=mk(null,{type:time?"line":"bar",data:{labels:S2.map(function(r){return time?(dim==="d"?dLabel(r.key):r.key):drShort(r.label,34);}),
    datasets:[{label:label,data:S2.map(function(r){return r.val==null?null:pct?Math.round(r.val*1000)/10:Math.round(r.val*100)/100;}),backgroundColor:col,borderColor:col,borderWidth:time?2:0,borderRadius:4,
      pointRadius:time?2.5:0,pointHoverRadius:5,tension:.3,maxBarThickness:18,spanGaps:true}]},options:o},box.querySelector("canvas"));}

/* ---------- the dialog ---------- */
function drHeadHtml(big,lbl,how,period){return '<div class="dr-hero"><div class="dr-lbl">'+esc(lbl)+'</div><div class="dr-big">'+big+'</div>'+(how?'<div class="dr-how">'+esc(how)+'</div>':'')+'<div class="dr-per">'+esc(period)+'</div></div>';}
function drDimBar(dims,cur){return '<div class="dr-dims"><span class="dr-dl">Break down by</span><div class="cattog" role="tablist" aria-label="Break down by">'+dims.map(function(d){return '<button type="button" role="tab" class="'+(d[0]===cur?'on':'')+'" aria-selected="'+(d[0]===cur)+'" data-drdim="'+d[0]+'">'+esc(d[1])+'</button>';}).join("")+'</div></div>';}
function drRender(body){var k=DR.k,dim=DR.dim,mh=body.closest&&body.closest(".modal"),h3=mh&&mh.querySelector(".mhead h3");if(h3)h3.textContent=(DR.sales?DR_SM[k][0]:DR_M[k][0])+" — full data";
  if(DR.sales){var X=drSales(),tot=sagg(X.V.sales,X.unit),bT=budSum(X.V.bud,X.V.from,X.toDate,X.unit).q,sv={q:tot.q,v:tot.hasV?tot.v:null,price:tot.price,nc:tot.nc,bud:bT||null}[k];
    var lab=DR_SM[k][0],big=k==="price"?(sv==null?"—":sv.toFixed(2))+'<small>'+esc(X.cur+" per "+X.U)+'</small>':k==="v"?fmtKg(sv)+'<small>'+esc(X.cur)+'</small>':k==="nc"?fmtKg(sv):fmtKg(sv)+'<small>'+esc(X.U)+'</small>';
    var facts=[["q","Sales",fmtKg(tot.q)+" "+X.U]].concat(tot.hasV?[["v","Sales value",fmtKg(tot.v)+" "+X.cur],["price","Average price",tot.price==null?"—":tot.price.toFixed(2)]]:[]).concat([["nc","Active customers",fmtKg(tot.nc)]]).concat(X.V.bud.length?[["bud","Budget to date",fmtKg(bT)+" "+X.U+(bT?" · "+fmtPct(tot.q/bT,1)+" achieved":"")]]:[]);
    var how={q:"Sales quantity in "+X.U+" on the selected dates, under the global filters and the page's Major channel / Actual customer filters.",v:"Sales value ("+X.cur+") from the sales file.",price:"Sales value ÷ sales quantity.",nc:"Distinct customers with a sale on the selected dates.",bud:"Monthly budget spread evenly over its days, up to the last sale date. Break down by Major channel to compare."}[k];
    body.innerHTML='<div class="dr">'+'<div class="dr-top">'+drHeadHtml(big,lab+" · Sales Executive",how,dLabel(X.V.from,true)+" – "+dLabel(X.V.to,true)+(X.V.lastSale?" · sales to "+dLabel(X.V.lastSale,true):""))+
      '<div class="dr-facts">'+facts.map(function(f){return '<button type="button" class="dr-fact'+(f[0]===k?' on':'')+'" data-drk="'+f[0]+'"><span>'+esc(f[1])+'</span><b>'+esc(f[2])+'</b></button>';}).join("")+'</div></div>'+
      drDimBar(DR_SDIMS,dim)+(dim==="rows"?'':'<div class="chartbox drchart"></div>')+'<div class="dr-tbl"></div><div class="vnote dr-flt">'+esc(filtersText())+'</div></div>';
    var host=body.querySelector(".dr-tbl"),id="drs_"+k+"_"+dim;
    if(dim==="rows"){var R=drSRows(X);DR.cur={aoa:[["Date","Major channel","Customer","Product","Category","HO/WR Size","SKU","Sales "+X.U,"Sales value "+X.cur]].concat(R.map(function(r){return [r.d,r.ach,r.cu,r.p,r.c,r.s,r.sku,r.q,r.val];})),name:"rows"};
      tableComp(host,id,[["date","Date"],["ach","Major channel"],["cu","Customer"],["p","Product"],["c","Category"],["s","HO/WR Size"],["sku","SKU"],["q","Sales "+X.U],["val","Value "+X.cur]].map(function(c,i){return {key:c[0],label:c[1],left:i!==7&&i!==8,search:true,fmt:i>=7?function(v){return v===""?"—":fmtKg(v);}:null};}),R,{onRow:function(){}});}
    else{var L=drSList(X,k,dim),cols=drSCols(X,k,dim);DR.cur={aoa:[cols.map(function(c){return c.label;})].concat(L.map(function(r){return cols.map(function(c){return c.key==="label"?r.label:r[c.key]==null?"":c.key==="share"||c.key==="ach"?Math.round(r[c.key]*1000)/10+"%":Math.round(r[c.key]*100)/100;});})),name:dim};
      if(!TBL[id])TBL[id]={q:"",sort:null,dir:-1,page:0};
      tableComp(host,id,cols,L,{per:15,onRow:function(r){if(dim==="ach"){S.fx.ch=[r.key];}else if(dim==="cu"){S.fx.cu=[r.key];}else if(dim==="d"){applyFilters({from:r.key,to:r.key});}else if(dim==="wk"){return;}else{var f={};f[dim]=[r.key];applyFilters(f);}DR.close&&DR.close();renderPage(true);}});
      drChart(body,L.map(function(r){return {key:r.key,label:r.label,val:k==="bud"?r.bud:r.val};}),k,dim,lab,k==="v"?theme().mfc:k==="bud"?theme().cdp:theme().disp,false);}
  }else{var sl=drSlice(),m=agg(sl.rows),v=drVal(k,m);
    var big=(DR_M[k][1]==="short"?'<span style="color:var(--bad)">'+drFmt(k,v)+'</span>':drFmt(k,v))+(drUnit(k)?'<small>KG</small>':'');
    var ex=drExtraText();
    body.innerHTML='<div class="dr"><div class="dr-top">'+drHeadHtml(big,DR_M[k][0]+(ex?" · "+ex:""),drHow(k),dLabel(sl.from,true)+" – "+dLabel(sl.to,true)+(sl.actualTo?" · actuals to "+dLabel(sl.actualTo,true):"")+" · "+fmtKg(sl.rows.length)+" rows")+
      '<div class="dr-facts">'+drOrder().map(function(x){var xv=drVal(x,m);return '<button type="button" class="dr-fact'+(x===k?' on':'')+'" data-drk="'+x+'"><span>'+esc(DR_M[x][0])+'</span><b'+(x==="short"&&xv?' style="color:var(--bad)"':'')+'>'+drFmt(x,xv)+drUnit(x)+'</b></button>';}).join("")+'</div></div>'+
      drDimBar(DR_DIMS,dim)+(dim==="rows"?'':'<div class="chartbox drchart"></div>')+'<div class="dr-tbl"></div><div class="vnote dr-flt">'+esc(filtersText()+(ex?" · "+ex:""))+'</div></div>';
    var host=body.querySelector(".dr-tbl"),id="dr_"+k+"_"+dim;
    if(dim==="rows"){var R=drRows(sl,k);DR.cur={aoa:[DR_RCOLS.map(function(c){return c[1];})].concat(R.map(function(r){return DR_RCOLS.map(function(c){return c[0]==="date"?r.d:r[c[0]];});})),name:"rows"};
      tableComp(host,id,DR_RCOLS.map(function(c){return {key:c[0],label:c[1],left:c[0]!=="v",search:true,fmt:c[0]==="v"?function(x){return fmtKg(x);}:null};}),R,{onRow:function(){}});}
    else{var L=drList(sl,k,dim),cols=drCols(k,dim);DR.cur={aoa:[cols.map(function(c){return c.label;})].concat(L.map(function(r){return cols.map(function(c){var x=r[c.key];if(c.key==="label")return r.label;if(x==null||!isFinite(x))return "";
        return c.key==="share"||DR_M[c.key]&&(DR_M[c.key][1]==="pct"||DR_M[c.key][1]==="signed")||(c.key==="val"&&(DR_M[k][1]==="pct"||DR_M[k][1]==="signed"))?Math.round(x*1000)/10+"%":Math.round(x);});})),name:dim};
      if(!TBL[id])TBL[id]={q:"",sort:dim==="d"||dim==="wk"?null:DR_M[k][1]==="pct"||DR_M[k][1]==="signed"?"f":"val",dir:-1,page:0};
      tableComp(host,id,cols,L,{per:15,onRow:function(r){if(dim==="d")applyFilters({from:r.key,to:r.key});else if(dim==="wk")applyFilters({from:r.from,to:r.to});else{var f={};f[dim]=[r.key];applyFilters(f);}if(DR.close)DR.close();}});
      drChart(body,L,k,dim,DR_M[k][0],drColor(k),DR_M[k][1]==="pct"||DR_M[k][1]==="signed");}}
  body.querySelectorAll("[data-drdim]").forEach(function(b){b.addEventListener("click",function(){DR.dim=b.getAttribute("data-drdim");drRender(body);});});
  body.querySelectorAll("[data-drk]").forEach(function(b){b.addEventListener("click",function(){DR.k=b.getAttribute("data-drk");drRender(body);});});}
function drExcel(){if(!window.XLSX){toast("Excel export isn't available.",true);return;}var wb=XLSX.utils.book_new(),keep=[DR.k,DR.dim],nm=DR.sales?DR_SM[DR.k][0]:DR_M[DR.k][0];
  function add(name,aoa){var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=(aoa[0]||[]).map(function(h){return {wch:Math.max(11,String(h).length+2)};});XLSX.utils.book_append_sheet(wb,ws,String(name).replace(/\//g,"-").replace(/[\\\?\*\[\]:]/g," ").slice(0,31));}
  add("About",[["Metric",nm],["Filters",filtersText()+(DR.extra?" · "+drExtraText():"")],["How it is calculated",DR.sales?"":drHow(DR.k)],["Exported",new Date().toLocaleString()],["By",S.user||"(open access)"]]);
  var dims=DR.sales?DR_SDIMS:DR_DIMS,tmp=document.createElement("div");DR.noChart=true;try{dims.forEach(function(d){DR.dim=d[0];drRender(tmp);add(d[1],DR.cur.aoa);});}finally{DR.noChart=false;DR.k=keep[0];DR.dim=keep[1];}
  saveBlob("Order_Fulfillment_"+nm.replace(/[^A-Za-z0-9]+/g,"_")+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  audit("Export metric",nm);toast("Excel file downloaded.");}
function openDrill(k,opts){opts=opts||{};if(!S.rows.length&&!opts.sales)return;DR.sales=!!opts.sales;DR.k=k;DR.extra=opts.extra||null;DR.dim=opts.dim||(DR.sales?"ach":DR.extra&&DR.extra.p?"s":"p");
  var nm=DR.sales?DR_SM[k][0]:DR_M[k][0],btns=[];
  if(can("export"))btns.push({label:"Download CSV",onClick:function(){var nm2=(DR.sales?DR_SM[DR.k][0]:DR_M[DR.k][0]).replace(/[^A-Za-z0-9]+/g,"_");saveBlob("Order_Fulfillment_"+nm2+"_by_"+DR.cur.name+".csv",new Blob([drCsv(DR.cur.aoa)],{type:"text/csv;charset=utf-8"}));audit("Export metric",nm2+" by "+DR.cur.name);toast("CSV downloaded.");return false;}},
    {label:"Download Excel",onClick:function(){drExcel();drRender(md.el.querySelector(".drbody"));return false;}});
  btns.push({label:"Close",pri:true});
  var md=modal(nm+" — full data",'<div class="drbody"></div>',btns,false,function(){if(DR.chart){try{DR.chart.destroy();}catch(e){}DR.chart=null;}DR.close=null;});
  md.el.querySelector(".modal").classList.add("drmodal");DR.close=md.close;
  drRender(md.el.querySelector(".drbody"));var x=md.el.querySelector("[data-close]");if(x)x.focus();audit("Metric detail",nm);}

/* ---------- which figure opens what ---------- */
function drTarget(el){if(S.page==="analyze")return null;
  var kp=el.closest(".kpi");if(kp){var lb=(kp.querySelector(".k")||{}).textContent||"",key=lb.trim().toLowerCase();
    if(S.page==="sales"){var sk=DR_SLABEL[key];return sk?{k:sk,sales:true}:null;}
    var mk2=DR_LABEL[key];if(!mk2)return null;var w=kp.closest("[data-drillp]"),o={k:mk2.split("@")[0]};if(mk2.indexOf("@s")>0)o.dim="s";if(w)o.extra={p:[w.getAttribute("data-drillp")]};return o;}
  var ri=el.closest(".cc-ri[data-k],.cc-ring[data-k]");if(ri)return {k:ri.getAttribute("data-k")};
  var cc=el.closest(".cc-kpis .cc-card");if(cc){var l2=((cc.querySelector(".cc-lbl")||{}).textContent||"").trim().toLowerCase();return DR_LABEL[l2]?{k:DR_LABEL[l2]}:null;}
  if(el.closest(".cc-hero"))return {k:"a"};
  var tr=el.closest(".sumside tbody tr");if(tr&&!tr.classList.contains("sec")){var l3=((tr.firstElementChild||{}).textContent||"").trim().toLowerCase(),th=tr.closest(".sumside").querySelector("thead th:last-child"),pv=th?th.textContent.trim():"";
    var k3=DR_LABEL[l3];if(!k3)return null;return {k:k3,extra:pv&&S.rows.some(function(r){return r.p===pv;})?{p:[pv]}:null};}
  return null;}
var _drTargetMFC=drTarget;drTarget=function(el){var t=_drTargetMFC(el);return t&&!t.sales&&t.k==="m"&&typeof useMfc==="function"&&!useMfc()?null:t;}; /* v2.4.1: no Monthly FC drill-down while it is off */
function drMark(){var page=document.getElementById("page");if(!page||S.page==="analyze")return;
  page.querySelectorAll(".kpi,.cc-hero,.cc-kpis .cc-card,.cc-ri[data-k],.sumside tbody tr:not(.sec)").forEach(function(e){var t=drTarget(e);if(!t)return;e.classList.add("drill");if(!e.hasAttribute("tabindex"))e.setAttribute("tabindex","0");e.setAttribute("role","button");
    var lb=t.sales?DR_SM[t.k][0]:DR_M[t.k][0];e.setAttribute("aria-label",lb+" — open the full data");if(!e.getAttribute("title"))e.setAttribute("title","Click for the full data behind "+lb);else if(e.getAttribute("title").indexOf("Click for")<0)e.setAttribute("title",e.getAttribute("title")+" · Click for the full data");});}
(function(){var page=document.getElementById("page");if(!page)return;
  function go(e){if(e.target.closest("button:not(.cc-ri),a,input,select,label,[data-ccbp],[data-ccgo],.lblchk"))return;var host=e.target.closest(".drill");if(!host)return;var t=drTarget(host);if(!t)return;e.preventDefault();openDrill(t.k,t);}
  page.addEventListener("click",go);page.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("drill")){go(e);}});})();
var _renderPageD=renderPage;renderPage=function(k){_renderPageD(k);try{drMark();}catch(e){}};
var _hvSectionD=hvSection;hvSection=function(x,i,sl){var h=_hvSectionD(x,i,sl);return typeof h==="string"?h.replace('<div class="kpis">','<div class="kpis" data-drillp="'+esc(x.p)+'">'):h;};
