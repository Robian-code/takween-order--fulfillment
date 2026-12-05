/* ================= v3.0.8 · the masters win: every report reads the item and customer masters' values =================
   You asked that all reports and metrics read the uploaded item master and customer master, replacing the values in the
   uploaded data with the masters' (the XLOOKUP / VLOOKUP), the file's value kept only where a code is not in a master.
   - Item master, by item code (or description): Product, Category (Consumer Pack when "CP/ Types" says CP, else
     "Frzn/Frsh"), HO/WR Size ("HO Size Range", else "HO Size") and Product group ("Sub Group Prd 2").
   - Customer master, by customer code (Daily FC and Dispatch lines, and sales): Channel ("Channel - Final", else
     "Channel Major"), Region ("Channel Region") and Depot ("Depot", through the depot clean-up rules).
   - Applied to the workbook rows and to Actual Sales, before every page is drawn, so every page, slicer, KPI, email and
     Excel reads the masters' values. A blank master cell keeps the file's value.
   - The file's own values are kept beside each row and are what is saved: removing a master, or loading another,
     brings them back. Every page says how many lines took the masters' values and how many kept the file's.
   CDP and Monthly FC lines carry no customer, so their channel, region and depot stay as in the file.
   v5.0.0 (your request of 2 Dec 2026, "ensure the cleaning of customer master to be reflected to the also Actual Sales"):
   every Actual Sales line also carries the customer master's chosen columns (RSM, City, Customer Group…) through the
   cleaning — grouping fixes, learned spellings, customer code replacements — exactly as a Daily FC or Dispatch line of the
   same customer, and the depot clean-up rules (87_depots.js) now merge the sales depots too (matched on the sales channel).
   So a customer master slicer narrows the sales on every page that shows them, and a depot merged into a route reads the
   route on both sides. What is saved stays the files' own values. */
var MW_STATS=null,MW_EP=0,MW_SALES_KEY="";
var MW_ROW={p:"p",c:"c",s:"s",g:"g",ch:"ch",rg:"rg",dp:"dp"},MW_SALE={p:"p",c:"c",s:"s",g:"g",ch:"ach",rg:"rg",dp:"dp"};
function mwFind(A,res){for(var i=0;i<res.length;i++)for(var j=0;j<A.length;j++)if(res[i].test(String(A[j].label).trim()))return A[j];return null;}
function mwItemCols(){if(!S.im||!S.im.attrs)return null;var A=S.im.attrs;
  var o={p:mwFind(A,[/^product$/i]),cp:mwFind(A,[/^cp\s*\/\s*types?$/i]),fz:mwFind(A,[/^frzn\s*\/\s*frsh$/i,/^frs\s*\/\s*frz$/i,/^fresh\s*\/\s*frozen$/i]),
    s:mwFind(A,[/^ho\s*size\s*range$/i,/^ho\s*size(\s*group)?$/i]),g:mwFind(A,[/^sub\s*group\s*prd(\s*-?\s*\d+)?$/i])};
  return o.p||o.cp||o.fz||o.s||o.g?o:null;}
function mwCustCols(){if(!S.cm||!S.cm.attrs)return null;var A=S.cm.attrs;
  /* v3.0.17: Region also under "Channel Region-2", "Region", "Sales Region" or "Customer Region"; Channel under "Channel" */
  var o={ch:mwFind(A,[/^channel\s*-\s*final$/i,/^channel\s*major(\s*-?\s*\d+)?$/i,/^channel$/i]),rg:mwFind(A,[/^channel\s*region(\s*-?\s*\d+)?$/i,/^region$/i,/^sales\s*region$/i,/^customer\s*region$/i]),dp:mwFind(A,[/^depot$/i])};
  return o.ch||o.rg||o.dp?o:null;}
function mwItem(r,IC){var L=imLookup(r);if(!L)return null;var v=L.it[2],o={},x;
  if(IC.p&&(x=v[IC.p.i]))o.p=normProd(x);
  var cp=IC.cp?v[IC.cp.i]:"",fz=IC.fz?v[IC.fz.i]:"";if(cp&&isCP(cp))o.c="Consumer Pack";else if(fz)o.c=normCat(fz);
  if(IC.s&&(x=v[IC.s.i]))o.s=normSize(x,o.p||r.p);
  if(IC.g&&(x=v[IC.g.i]))o.g=cs(x);
  return o;}
function mwDepClean(ch,dp){if(typeof dmLookup!=="function"||!dmRules().length)return dp;var M=dmLookup();return M[(ch||"")+DM_SEP+dp]||M[DM_ALL+DM_SEP+dp]||dp;}
function mwCust(code,CC){var it=cmItem(code);if(!it)return null;var v=it[2],o={},x;
  if(CC.ch&&(x=v[CC.ch.i]))o.ch=normChan(x);
  if(CC.rg&&(x=v[CC.rg.i]))o.rg=normRegion(x,o.ch);
  if(CC.dp&&(x=v[CC.dp.i]))o.dp=normDep(x);
  return o;}
/* put the file's values back (before the depot clean-up reads the depot, and before every new application) */
function mwRestore(rows){for(var i=0;i<(rows||[]).length;i++){var r=rows[i];if(r._f){for(var k in r._f)r[k]=r._f[k];delete r._f;}}}
function mwSet(r,f,v,st,k){if(v==null||v===""||r[f]===v)return;if(!r._f)r._f={};if(!(f in r._f))r._f[f]=r[f];r[f]=v;st.chg[k]++;}
/* the masters' values onto a list of rows; F maps the fields (workbook rows or sales), codeOf gives the customer code */
function mwApplyTo(rows,F,codeOf,IC,CC){var st={n:0,item:0,itemMiss:0,cust:0,custMiss:0,noCust:0,chg:{p:0,c:0,s:0,g:0,ch:0,rg:0,dp:0,sku:0,cu:0,desc:0,dpr:0,ya:0},missItems:{},missCust:{}};
  var SALE=F===MW_SALE,DMR=SALE&&typeof dmRules==="function"&&dmRules().length?dmLookup():null,YA=SALE&&typeof cmUsed==="function"&&S.cm?cmUsed():[]; /* v5.0.0 */
  mwRestore(rows);var RM=typeof mcCodeMap==="function"?mcCodeMap():null,CMP=typeof mcCustMap==="function"?mcCustMap():null,CF=F===MW_SALE?"cu":"bp",DSL=typeof mcDescSel==="function"?mcDescSel():null,NSL=typeof mcNameSel==="function"?mcNameSel():null;
  rows.forEach(function(r){st.n++;
    if(RM&&r.sku&&RM[r.sku])mwSet(r,"sku",RM[r.sku],st,"sku"); /* v3.0.9: the cleaning tool's item code replacements, before the item master is read */
    /* v3.0.19: the cleaning tool's customer code replacements, before the customer master is read (a sales line also takes
       the new customer's name from the customer master, when it has one) */
    if(CMP){var cv=r[CF];if(cv&&(CF==="cu"||r.k==="f"||r.k==="a")){var nc=CMP[cmCode(cv)];if(nc){mwSet(r,CF,nc,st,"cu");if(CF==="cu"){var nn=custName(nc);if(nn)mwSet(r,"cun",nn,st,"cu");}}}}
    /* v4.1.0: the description chosen for the item code, and the name chosen (or typed) for a sales line's customer */
    if(DSL&&r.sku&&DSL[r.sku])mwSet(r,"desc",DSL[r.sku],st,"desc");
    if(NSL&&CF==="cu"&&r.cu){var n2=NSL[cmCode(r.cu)];if(n2)mwSet(r,"cun",n2,st,"cu");}
    if(IC){var o=mwItem(r,IC);if(o){st.item++;mwSet(r,F.p,o.p,st,"p");mwSet(r,F.c,o.c,st,"c");mwSet(r,F.s,o.s,st,"s");mwSet(r,F.g,o.g,st,"g");}else{st.itemMiss++;if(r.sku)st.missItems[r.sku]=(st.missItems[r.sku]||0)+1;}}
    if(CC){var code=codeOf(r);if(!code)st.noCust++;else{var c=mwCust(code,CC);
      if(c){st.cust++;mwSet(r,F.ch,c.ch,st,"ch");mwSet(r,F.rg,c.rg,st,"rg");if(c.dp)mwSet(r,F.dp,F===MW_ROW?mwDepClean(r.ch,c.dp):c.dp,st,"dp");}
      else{st.custMiss++;st.missCust[code]=(st.missCust[code]||0)+1;}}}
    if(SALE)mwSaleExtra(r,DMR,YA,st);});
  if(SALE&&!YA.length)mwDropY(rows);
  return st;}
/* v5.0.0 · a sales line: its depot through the depot clean-up rules (the sales channel, else every channel), as dmApply
   does for a workbook line; and the customer master's chosen columns, read through the cleaning (cmItem), as cmAnnotate
   writes them on a Daily FC or Dispatch line — "(no customer)", "(not in customer master)" and "(blank)" alike */
function mwSaleExtra(r,DMR,YA,st){if(DMR&&r.dp){var to=DMR[(r.ach||"")+DM_SEP+r.dp]||DMR[DM_ALL+DM_SEP+r.dp];if(to&&to!==r.dp)mwSet(r,"dp",to,st,"dpr");}
  if(YA.length){var code=mwSaleCode(r),it=code?cmItem(code):null;for(var j=0;j<YA.length;j++){var a=YA[j];r[a.key]=!code?CM_NOCUST:(it?(it[2][a.i]||"(blank)"):CM_NONE);}if(code&&it)st.chg.ya++;}}
function mwDropY(rows){(rows||[]).forEach(function(r){for(var k in r)if(k.indexOf("y_")===0)delete r[k];});}
function mwRowCode(r){return r.bp&&r.bp!=="(none)"&&(r.k==="f"||r.k==="a")?r.bp:"";}
function mwSaleCode(r){return r.cu&&r.cu!=="(unknown)"?r.cu:"";}
function mwApply(){var IC=mwItemCols(),CC=mwCustCols();MW_EP++;
  if(!IC&&!CC&&!(typeof mcCodeMap==="function"&&mcCodeMap())&&!(typeof mcAnyRow==="function"&&mcAnyRow())&&!mwDepRuled()&&!mwYUsed()){mwRestore(S.rows);mwRestore(S.sales);mwDropY(S.sales);MW_STATS=null;MW_SALES_KEY="";return;}
  MW_STATS={IC:IC,CC:CC,rows:mwApplyTo(S.rows,MW_ROW,mwRowCode,IC,CC),sales:mwApplyTo(S.sales||[],MW_SALE,mwSaleCode,IC,CC)};MW_SALES_KEY=mwSalesKey();}
function mwSalesKey(){return (S.sales||[]).length+"|"+(S.im?S.im.loadedAt:"")+"|"+(S.cm?S.cm.loadedAt:"")+"|"+(typeof MC_EP==="number"?MC_EP:0)+"|"+MW_EP+"|"+mwDepSig()+"|"+(typeof cmUsed==="function"?cmUsed().map(function(a){return a.key+":"+a.i;}).join(","):"");}
/* v5.0.0: the depot rules and the customer master's chosen columns are part of what the sales lines read */
function mwDepRuled(){return typeof dmRules==="function"&&dmRules().length>0;}
function mwYUsed(){return !!S.cm&&typeof cmUsed==="function"&&cmUsed().length>0;}
function mwDepSig(){return mwDepRuled()?dmRules().map(function(r){return r.ch+">"+r.dp+">"+r.to;}).join(";"):"";}
/* hooks: the file's values are back before the depot clean-up; the masters' go on before the indexes are built */
/* the depot clean-up also runs on its own at start-up (87_depots.js, ready): the masters go back on straight after it,
   every time, and the rebuild that follows it does not do the work twice */
var MW_FRESH=false;
var _dmApplyMW=dmApply;dmApply=function(rows){mwRestore(rows);var n=_dmApplyMW.apply(this,arguments);if(rows===S.rows){mwApply();MW_FRESH=true;}return n;};
var _rebuildIndexMW=rebuildIndex;rebuildIndex=function(){if(MW_FRESH)MW_FRESH=false;else mwApply();return _rebuildIndexMW.apply(this,arguments);};
/* sales loaded without a rebuild of the workbook's index still get the masters' values before they are read */
var _salesViewMW=salesView;salesView=function(){var RMs=(typeof mcAnyRow==="function"&&mcAnyRow())||mwDepRuled()||mwYUsed();if((MW_STATS||mwItemCols()||mwCustCols()||RMs)&&mwSalesKey()!==MW_SALES_KEY){var IC=mwItemCols(),CC=mwCustCols();
    if(IC||CC||RMs){if(!MW_STATS)MW_STATS={IC:IC,CC:CC,rows:null,sales:null};MW_STATS.sales=mwApplyTo(S.sales||[],MW_SALE,mwSaleCode,IC,CC);}else mwRestore(S.sales);MW_SALES_KEY=mwSalesKey();}
  return _salesViewMW.apply(this,arguments);};
/* what is saved is always the file's own values */
var _packRowsMW=packRows;packRows=function(rows){return _packRowsMW((rows||[]).some(function(r){return r._f;})?rows.map(function(r){return r._f?Object.assign({},r,r._f,{_f:undefined}):r;}):rows);};
var _packTMW=packT;packT=function(rows,F){return _packTMW((rows||[]).some(function(r){return r._f;})?rows.map(function(r){return r._f?Object.assign({},r,r._f,{_f:undefined}):r;}):rows,F);};
/* every page says it */
function mwPct(a,b){return b?Math.round(a/b*1000)/10+"%":"—";}
function mwNoteText(){var M=MW_STATS;if(!M)return "";var R=M.rows,out=[];
  if(M.IC&&R)out.push("item master on "+mwPct(R.item,R.n)+" of the lines ("+fmtKg(R.itemMiss)+" kept the file's values)");
  if(M.CC&&R){var cu=R.cust+R.custMiss;out.push("customer master on "+mwPct(R.cust,cu)+" of the Daily FC and Dispatch lines ("+fmtKg(R.custMiss)+" kept the file's)");}
  if(M.sales&&M.sales.n&&(M.IC||M.CC))out.push("sales: "+mwPct(M.sales.item,M.sales.n)+" item, "+mwPct(M.sales.cust,M.sales.cust+M.sales.custMiss)+" customer");
  var nsku=(R?R.chg.sku:0)+(M.sales?M.sales.chg.sku:0);if(nsku)out.push("item codes replaced on "+fmtKg(nsku)+" lines (cleaning tool)");
  if(M.sales&&M.sales.n&&M.sales.chg.dpr)out.push("depot rules on "+fmtKg(M.sales.chg.dpr)+" sales lines");
  return out.length?"Master data: "+out.join(" · ")+"."+mwMoveNote(true):"";}
/* v3.0.16 (independent audit): the customer master moves Daily FC and Dispatch lines (they carry a customer) to the
   master's channel, region or depot; CDP and Monthly FC carry no customer and stay where the file has them, so a ratio of
   the two by channel, region or depot can move when the master differs from the file. Said where the figures are read. */
function mwMoveNote(short){var R=MW_STATS&&MW_STATS.rows;if(!R||!(R.chg.ch||R.chg.rg||R.chg.dp))return "";
  if(short)return " CDP and Monthly FC keep the file's channel, region and depot.";
  return " The customer master moved "+fmtKg(R.chg.ch+R.chg.rg+R.chg.dp)+" Daily FC and Dispatch line values to its channel, region or depot; CDP and Monthly FC have no customer and keep the file's, so by channel, region or depot Dispatch ÷ CDP and Monthly FC ÷ CDP compare lines placed by two different sources.";}
var _pageHeadMW=pageHead;pageHead=function(){var h=_pageHeadMW.apply(this,arguments),t=S.rows.length?mwNoteText():"";return t?h+'<div class="vnote mw-note" data-html2canvas-ignore="true">'+esc(t)+'</div>':h;};
/* the Data page: what the masters replaced */
function mwCardHtml(){var M=MW_STATS;if(!M)return '<div class="note-box">Load an <b>item master</b> and a <b>customer master</b>: their Product, Category, HO/WR Size, Product group, Channel, Region and Depot then replace the uploaded files\' values in every report. A code that is not in a master keeps the file\'s value.</div>';
  var R=M.rows,L=[],cols=function(C,names){return names.filter(function(n){return C&&C[n[0]];}).map(function(n){return n[1]+' ← “'+esc(C[n[0]].label)+'”';}).join(" · ");};
  if(M.IC)L.push('<b>Item master</b>: '+cols(M.IC,[["p","Product"],["cp","Consumer Pack"],["fz","Category"],["s","HO/WR Size"],["g","Product group"]]));
  if(M.CC)L.push('<b>Customer master</b>: '+cols(M.CC,[["ch","Channel"],["rg","Region"],["dp","Depot"]]));
  var chg=function(st){return st?["p","c","s","g","ch","rg","dp"].map(function(k){return {p:"product",c:"category",s:"size",g:"product group",ch:"channel",rg:"region",dp:"depot"}[k]+" "+fmtKg(st.chg[k]);}).join(", "):"";};
  var top=function(o){return Object.keys(o).sort(function(a,b){return o[b]-o[a];}).slice(0,8).map(function(k){return esc(k)+" ("+fmtKg(o[k])+")";}).join(", ");};
  return '<div class="vnote">'+L.join("<br>")+'</div><div class="vnote">'+esc(mwNoteText().replace(mwMoveNote(true),mwMoveNote()))+'</div>'+
    (R?'<div class="vnote">Workbook lines changed — '+chg(R)+'.'+(R.itemMiss?' Items not in the item master: '+top(R.missItems)+'.':'')+(R.custMiss?' Customers not in the customer master: '+top(R.missCust)+'.':'')+'</div>':'')+
    (M.sales&&M.sales.n?'<div class="vnote">Sales lines changed — '+chg(M.sales)+(M.sales.chg.dpr?', depot by the depot rules '+fmtKg(M.sales.chg.dpr):'')+'.'+(M.sales.chg.ya?' '+fmtKg(M.sales.chg.ya)+' sales lines carry the customer master\'s columns ('+esc(cmUsed().map(function(a){return a.label;}).join(", "))+'), read through your cleaning, as the Daily FC and Dispatch lines of the same customer.':'')+'</div>':'')+
    '<div class="vnote">The files\' own values are kept and saved; remove a master on this page to see them again.</div>';}
var _pgDataMW=pgData;pgData=function(el){_pgDataMW(el);var grid=el.querySelector(".grid");if(!grid||!S.rows.length)return;var d=document.createElement("div");
  d.innerHTML=visual(12,"Master data — what replaced the files' values","",'<div id="mwCard">'+mwCardHtml()+'</div>',"");grid.appendChild(d.firstChild);};
if(window.__TEST__)window.__MW={stats:function(){return MW_STATS?JSON.parse(JSON.stringify({rows:MW_STATS.rows,sales:MW_STATS.sales})):null;},note:mwNoteText,ep:function(){return MW_EP;}};
