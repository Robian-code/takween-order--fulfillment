/* ================= v4.3.0 · Size × Channel — the 360° page's view after Dispatch Data =================
   You asked for the table of your sheet (layout read locally only; it held labels, no figures, and nothing from it is
   here but its headings) next to "Scorecard — day by day" and "Dispatch Data": three blocks — TAKWEEN Orvex, Imported
   Orvex, Lumora — each with one row per size and, for each of six channels (Retail, DNG, B2B, PRFS, Bidhall, Ecomm),
   three columns: Forecast, CDP, Actual Dispatched. Your answers: Forecast = Daily FC; the page's dates; Export and
   Unassigned left out of the columns, their KG named under each block.
   - Dates and slicers: the page's own (slice()), as every other table. Quantity: the Volume slicer's KG (v4.2.0) — HO/WR
     (HOSO KG for Orvex, WR KG for Lumora) or FP weight (FP KG). Nothing here enters a KPI.
   - TAKWEEN or Imported: each line's own item in the item master's Source column (r.xs, 41_source.js): TAKWEEN, or
     Trade/Imports. A Orvex line whose item has no Source, or is not in the item master, goes to "Orvex — Source not
     set", so the blocks add up to every Orvex KG. Without a Source column, one "Orvex" block and a note naming the column,
     the page to load it on and what then appears. This only shows where the KG came from; no fulfillment is split by it.
   - Sizes: your sheet's rows and labels (">100" shows as "more than 100", "600g-800g" as "600/800"); a size the data has
     beyond them (35/45, 3000g+, Mixed for Lumora, a blank size) gets a row of its own after them, never dropped.
   - Channels: the dashboard's Retail, Dining FS, B2B, Processor FS, Bidhalls and Ecommerce, labelled as your sheet does.
   - It takes the 360° page in the outermost wrapper (this file loads last), so no Analysis panel runs on this view.     */
var SX_CH=[["Retail","Retail"],["Dining FS","DNG"],["B2B","B2B"],["Processor FS","PRFS"],["Bidhalls","Bidhall"],["Ecommerce","Ecomm"]];
var SX_M=[["f","Forecast"],["cdp","CDP"],["a","Actual Dispatched"]];
var SX_SZ={Orvex:[["10/20","10/20"],["20/30","20/30"],["30/40","30/40"],["40/50","40/50"],["50/60","50/60"],["60/70","60/70"],["70/80","70/80"],["80/100","80/100"],[">100","more than 100"],["Mixed","Mixed"]],
  Lumora:[["Below 600g","Below 600"],["600g-800g","600/800"],["800g-1000g","800/1000"],["1000g-1400g","1000/1400"],["1400g-1800g","1400/1800"],["1800g-2300g","1800/2300"],["2300g-3000g","2300/3000"]]};
function sxUnit(p){return typeof volBasis==="function"&&volBasis()==="fp"?"FP KG":p==="Lumora"?"WR KG":"HOSO KG";}
function sxSizeLbl(p,s){var L=SX_SZ[p]||[],x=L.filter(function(z){return z[0]===s;})[0];return x?x[1]:s;}
/* the blocks, the rows and the cells in one pass over the page's rows */
function sxData(sl){var src=typeof srcAttr==="function"&&!!srcAttr(),B={},order=[],chs=Object.create(null);SX_CH.forEach(function(c){chs[c[0]]=c[1];});
  function blk(k,name,p){return B[k]||(order.push(k),B[k]={k:k,name:name,p:p,cell:Object.create(null),tot:Object.create(null),out:Object.create(null),sizes:Object.create(null),n:0});}
  function z(){return {f:0,cdp:0,a:0};}
  (sl.rows||[]).forEach(function(r){if(r.k!=="f"&&r.k!=="cdp"&&r.k!=="a")return;var q=r[r.k]||0;if(!q)return;var b;
    if(r.p==="Orvex"){if(!src)b=blk("sh","Orvex","Orvex");else if(r.xs==="TAKWEEN")b=blk("nq","TAKWEEN Orvex","Orvex");else if(r.xs==="Trade/Imports")b=blk("im","Imported Orvex","Orvex");else b=blk("ns","Orvex — Source not set","Orvex");}
    else b=blk("p:"+r.p,r.p,r.p);
    b.n++;var s=r.s||"(blank)",ch=chs[r.ch]?r.ch:null;
    if(!ch){var ok=r.ch||"(blank)",o=b.out[ok]||(b.out[ok]=z());o[r.k]+=q;return;}
    b.sizes[s]=1;var ck=s+"\u0001"+ch,c=b.cell[ck]||(b.cell[ck]=z());c[r.k]+=q;var t=b.tot[ch]||(b.tot[ch]=z());t[r.k]+=q;});
  /* the fixed blocks of the sheet first (with no Source column: Orvex, Lumora), each shown even when empty, then any other */
  var fixed=src?["nq","im","ns","p:Lumora"]:["sh","p:Lumora"],keep=fixed.filter(function(k){return k!=="ns"||B[k];}).map(function(k){return B[k]||blk(k,k==="nq"?"TAKWEEN Orvex":k==="im"?"Imported Orvex":k==="sh"?"Orvex":"Lumora",k==="p:Lumora"?"Lumora":"Orvex");});
  order.forEach(function(k){if(keep.indexOf(B[k])<0)keep.push(B[k]);});
  var so=orderFor("s");
  keep.forEach(function(b){var L=(SX_SZ[b.p]||[]).map(function(x){return x[0];}),extra=Object.keys(b.sizes).filter(function(s){return L.indexOf(s)<0;}).sort(function(a,c){return so(a)-so(c)||(a<c?-1:1);});b.rows=L.concat(extra);b.extra=extra;});
  return {blocks:keep,src:src,from:sl.from,to:sl.to,unitFP:typeof volBasis==="function"&&volBasis()==="fp"};}
function sxFmt(v,tot){return v?fmtKg(v):tot?"0":"";}
function sxOutText(b){var ks=Object.keys(b.out);if(!ks.length)return "";
  return "Not in this table (not one of the six channels): "+ks.sort().map(function(k){var o=b.out[k];return k+" — "+SX_M.filter(function(m){return Math.round(o[m[0]]||0);}).map(function(m){return fmtKg(o[m[0]])+" KG "+(m[0]==="f"?"Daily FC":m[1]);}).join(", ");}).join("; ")+".";}
function sxTableHtml(Z,b){var u=sxUnit(b.p);
  var h='<thead><tr><th class="sxc-l" scope="col"><span class="sr">'+esc(b.name)+'</span></th>'+SX_CH.map(function(c){return '<th class="sxc-g" colspan="3" scope="colgroup">'+esc(c[1])+'</th>';}).join("")+'</tr>'+
    '<tr><th class="sxc-l" scope="col">'+esc(u)+'</th>'+SX_CH.map(function(c){return SX_M.map(function(m,i){return '<th scope="col" class="'+(i===0?"sxc-s":"")+'"><span class="sr">'+esc(c[1])+' · </span>'+esc(m[1])+'</th>';}).join("");}).join("")+'</tr></thead><tbody>';
  b.rows.forEach(function(s){h+='<tr'+(b.extra.indexOf(s)>=0?' class="sxc-x"':'')+'><th class="sxc-l" scope="row">'+esc(sxSizeLbl(b.p,s))+'</th>'+SX_CH.map(function(c){var x=b.cell[s+"\u0001"+c[0]]||{};return SX_M.map(function(m,i){return '<td'+(i===0?' class="sxc-s"':'')+'>'+sxFmt(x[m[0]])+'</td>';}).join("");}).join("")+'</tr>';});
  h+='<tr class="tot"><th class="sxc-l" scope="row">Total</th>'+SX_CH.map(function(c){var x=b.tot[c[0]]||{};return SX_M.map(function(m,i){return '<td'+(i===0?' class="sxc-s"':'')+'>'+sxFmt(x[m[0]],true)+'</td>';}).join("");}).join("")+'</tr>';
  return '<div class="tblwrap sxc-wrap"><table class="mx sxc-t" data-sxc="'+esc(b.k)+'">'+h+'</tbody></table></div>';}
/* the sheet: the blocks one under another, as your sheet lays them out (block name, channel row, measure row, sizes, Total) */
function sxSheet(Z){var out=[],merges=[];out.push(["Size × Channel — "+dLabel(Z.from)+" – "+dLabel(Z.to)+" · Forecast = Daily FC · "+(Z.unitFP?"FP weight KG":"HO/WR KG")+" · the page’s slicers applied"]);out.push([]);
  Z.blocks.forEach(function(b){var r0=out.length;out.push([b.name]);var top=[""],sub=[sxUnit(b.p)];SX_CH.forEach(function(c,j){top.push(c[1],"","");sub.push.apply(sub,SX_M.map(function(m){return m[1];}));merges.push({s:{r:r0+1,c:1+j*3},e:{r:r0+1,c:3+j*3}});});out.push(top,sub);
    b.rows.forEach(function(s){out.push([sxSizeLbl(b.p,s)].concat([].concat.apply([],SX_CH.map(function(c){var x=b.cell[s+"\u0001"+c[0]]||{};return SX_M.map(function(m){return x[m[0]]?Math.round(x[m[0]]):null;});}))));});
    out.push(["Total"].concat([].concat.apply([],SX_CH.map(function(c){var x=b.tot[c[0]]||{};return SX_M.map(function(m){return Math.round(x[m[0]]||0);});}))));
    var nt=sxOutText(b);if(nt)out.push([nt]);out.push([]);});
  return {aoa:out,merges:merges};}
function sxXlsx(Z){if(!can("export")){toast("Your role can't export.",true);return;}var X=sxSheet(Z),ws=XLSX.utils.aoa_to_sheet(X.aoa);ws["!merges"]=X.merges;ws["!cols"]=[{wch:18}].concat(SX_CH.map(function(){return [{wch:11},{wch:11},{wch:13}];}).reduce(function(a,b){return a.concat(b);},[]));
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Size x Channel");
  saveBlob("Size_x_Channel_"+String(Z.from||"").slice(0,10)+"_to_"+String(Z.to||"").slice(0,10)+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export","Size × Channel (.xlsx)");toast("Size × Channel downloaded.");}
function pgSizeCh(el,sl){var Z=sxData(sl),sw=rcViewSwitch("sxc"),any=Z.blocks.some(function(b){return b.n>0;});
  var qs=can("export")?'<div class="frow sxc-ctl" data-html2canvas-ignore="true"><button type="button" class="btn" id="sxcXl">Excel</button></div>':'';
  var hint=Z.src?'':'<div class="note-box sxc-hint">TAKWEEN and Imported Orvex come from the item master’s <b>Source</b> column (TAKWEEN or Trade/Imports). Load an item master with a Source column on the Data page: Orvex then shows as TAKWEEN Orvex and Imported Orvex.</div>';
  var nt=note("Forecast = Daily FC. "+dLabel(Z.from)+" – "+dLabel(Z.to)+", the page’s dates and slicers. "+(Z.unitFP?"FP weight KG (the Volume slicer): the workbook’s Weight, or Volume × the item’s yield where a line has none.":"HO/WR KG: HOSO KG for Orvex, WR KG for Lumora (the workbook’s Volume; the Volume slicer can show FP weight).")+(Z.src?" TAKWEEN or Imported follows each line’s item in the item master’s Source column; Orvex lines whose item has no Source are in “Orvex — Source not set”.":"")+" Export and lines with no channel are not in the columns; each block names their KG. A view of the figures: no KPI changes.");
  var head=pageHead("Fulfillment 360°",sl,"Size × Channel · "+dLabel(Z.from)+" – "+dLabel(Z.to),esc("Size × Channel: Forecast, CDP and Actual Dispatched"));
  if(!any){el.innerHTML=head+sw+hint+emptyBox("No Daily FC, CDP or dispatch in the selected dates and slicers.");rcWireSwitch(el);return;}
  el.innerHTML=head+sw+qs+hint+'<div class="grid">'+Z.blocks.map(function(b,i){var o=sxOutText(b);return visual(12,b.name,dLabel(Z.from)+" – "+dLabel(Z.to),sxTableHtml(Z,b),(o?'<div class="vnote sxc-out">'+esc(o)+'</div>':'')+(i===Z.blocks.length-1?nt:""));}).join("")+'</div>';
  /* the measure row sticks right under the channel row: its offset is the channel row's own height, read once the table is drawn */
  if(!document.documentElement.classList.contains("shot-full"))el.querySelectorAll(".sxc-t").forEach(function(t){var h=t.tHead.rows[0].getBoundingClientRect().height;Array.prototype.forEach.call(t.tHead.rows[1].cells,function(c){c.style.top=h+"px";});});
  rcWireSwitch(el);var xb=el.querySelector("#sxcXl");if(xb)xb.addEventListener("click",function(){sxXlsx(Z);});}
var _pgRcaSX=pgRca;pgRca=function(el){if(lsGet("of_rc_view","lines")==="sxc"&&S.rows.length){if(typeof DK!=="undefined"&&DK.fs)dkExitFs(el);pgSizeCh(el,slice());return;}_pgRcaSX(el);};EXTRA_PAGES.rca=pgRca;
/* the full Excel report carries the same sheet, after the ones it had */
var _extraSheetsSX=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsSX(wb,sl,byDims,add);try{var Z=sxData(sl);if(Z.blocks.some(function(b){return b.n>0;})){var X=sxSheet(Z);add("Size x Channel",X.aoa);var ws=wb.Sheets["Size x Channel"];if(ws)ws["!merges"]=X.merges;}}catch(e){console.error(e);}};
if(window.__TEST__)window.__SXC={data:function(){var Z=sxData(slice());return {src:Z.src,unitFP:Z.unitFP,blocks:Z.blocks.map(function(b){return {k:b.k,name:b.name,p:b.p,rows:b.rows,extra:b.extra,cell:b.cell,tot:b.tot,out:b.out,n:b.n};})};},sheet:function(){return sxSheet(sxData(slice())).aoa;}};
