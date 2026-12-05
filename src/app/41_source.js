/* ================= Source — TAKWEEN own products vs Trade/Imports (v1.31) =================
   The item master's "Source" column says where an item comes from: TAKWEEN (own farms) or Trade/Imports. Orvex orders
   are filled from both, so Source never splits a product's fulfillment: it is a product-level group.
   · A product's group comes from the item master itself — the Sources of its items (Product column): TAKWEEN,
     Trade/Imports, or "TAKWEEN + Trade/Imports" (Orvex — one product, merged). It is the same for every period, slicer and
     limited user. A product the item master's Product column doesn't name falls back to the Sources of its rows' items
     (Daily FC, Dispatch, Monthly FC or CDP above 0.5 KG). Blank Sources never decide; with none at all it is "(not set)".
   · Every row of a product carries the product's group (r.srcg — "ps" is taken: product × size in Ask), so the Source
     slicer selects whole products and fulfillment is computed exactly as without it (product × HO/WR Size).
   · Each row also keeps its own item's Source (r.xs, tagged in imAnnotate's lookup) — only to show a product's mix
     (e.g. Orvex dispatch 55 % TAKWEEN, 29 % Trade/Imports), never to split a measure.
   The Source column is therefore not an ordinary item-master attribute: never a split-by slicer or a "By Source"
   attribute sheet, which would have cut Orvex in two.                                                                 */
var SRC_NOT="(not set)",SRC_BOTH="TAKWEEN + Trade/Imports",SRC_ORD=["TAKWEEN",SRC_BOTH,"Trade/Imports"];
/* v2.1: the header as a hand-made column is headed — "Source", "Item Source", "Product Source", with a note in brackets, any case and spacing; never "Data Source", "Resource" or "Source Code" */
function srcIsCol(label){var s=String(label==null?"":label).replace(/\s+/g," ").trim();return /^(item |product |sku )?source( ?\(.*\))?$/i.test(s);}
function srcFix(m){if(m&&m.attrs)m.attrs.forEach(function(a){if(srcIsCol(a.label)){a.use=false;a.slicer=false;a.src=true;}});return m;}
function srcAttr(){return S.im&&S.im.attrs?S.im.attrs.filter(function(a){return a.src;})[0]||null:null;}
/* v2.1: the values as a hand-filled column really holds them — any case, spacing and wording; an unknown value stays as written (its own group, reported on the Data page), never folded into TAKWEEN or Trade/Imports */
function srcNorm(v){var s=String(v==null?"":v).replace(/\s+/g," ").trim();if(!s)return "";var k=s.toLowerCase();
  if(/\b(non|not|no|ex|never|without)[- ]/.test(k))return s; /* a negation ("Non-TAKWEEN", "Not imported") is not a source: kept as written */
  var nq=/\btakween\b|\bin[- ]?house\b|^own( farms?| production| farmed)?$/.test(k),tr=/\b(trade|traded|trading|imports?|imported|importer)\b/.test(k); /* whole words only: "Important", "Fairtrade", "Own brand" stay as written */
  if(nq&&tr)return SRC_BOTH;if(nq)return "TAKWEEN";if(tr)return "Trade/Imports";return s;}
function srcPut(o,v){if(v===SRC_BOTH){o.TAKWEEN=1;o["Trade/Imports"]=1;}else o[v]=1;} /* a "both" value counts as both sources of the product */
function srcRank(x){var i=SRC_ORD.indexOf(x);return i>=0?i:x===SRC_NOT?90:50;}
function srcCmp(a,b){return srcRank(a)-srcRank(b)||(a<b?-1:1);}
var PS_GRP={},PS_MIX=null; // product → group; PS_MIX keeps how each group was found (test hook)
function srcAnnotate(){var A=srcAttr();PS_GRP={};PS_MIX=null;
  if(!A){S.rows.forEach(function(r){delete r.srcg;delete r.xs;});S.sales.forEach(function(r){delete r.srcg;});return;}
  var PA=S.im.attrs.filter(function(a){return /^product$/i.test(String(a.label).trim());})[0],byIm={},byRows={},M={};
  if(PA)S.im.items.forEach(function(it){var p=normProd(it[2][PA.i]),v=srcNorm(it[2][A.i]);if(p&&v)srcPut(byIm[p]||(byIm[p]={}),v);});
  S.rows.forEach(function(r){var v=r.xs;if(v&&v!==IM_NONE&&v!==SRC_NOT&&((r.f||0)+(r.a||0)+(r.m||0)+(r.cdp||0))>0.5)srcPut(byRows[r.p]||(byRows[r.p]={}),v);M[r.p]=1;});
  Object.keys(M).forEach(function(p){var o=byIm[p]||byRows[p],L=o?Object.keys(o).sort(srcCmp):[];PS_GRP[p]=L.length?L.join(" + "):SRC_NOT;});
  S.rows.forEach(function(r){r.srcg=PS_GRP[r.p];});srcTagSales();
  PS_MIX={};Object.keys(PS_GRP).forEach(function(p){PS_MIX[p]={grp:PS_GRP[p],via:byIm[p]?"item master":byRows[p]?"rows":"none"};});_cache={};}
function srcTagSales(){S.sales.forEach(function(r){r.srcg=PS_GRP[r.p]||SRC_NOT;});} // a sales import adds rows without a rebuild: tagged again before the next render
function srcGroups(rows){var G={};(rows||S.rows).forEach(function(r){if(r.srcg)(G[r.srcg]||(G[r.srcg]=[])).push(r);});return Object.keys(G).sort(srcCmp).map(function(k){return {grp:k,rows:G[k]};});}
/* a product's mix of item Sources in the given rows, as shares of its Daily FC and of its Dispatch */
function srcMix(rows){var f={},a={},tf=0,ta=0;rows.forEach(function(r){var k=r.xs||SRC_NOT;f[k]=(f[k]||0)+(r.f||0);a[k]=(a[k]||0)+(r.a||0);tf+=r.f||0;ta+=r.a||0;});
  var keys=uniq(Object.keys(f).concat(Object.keys(a))).sort(srcCmp);return {keys:keys,f:f,a:a,tf:tf,ta:ta};}
function srcMixText(rows,which){var x=srcMix(rows),t=which==="f"?x.tf:x.ta,o=which==="f"?x.f:x.a;if(!(t>0))return "";
  return x.keys.filter(function(k){return o[k]>0.5;}).map(function(k){return k+" "+fmtPct(o[k]/t,0);}).join(" · ");}

/* register "Source" as a dimension right after Product, with its own slicer, whenever the item master has the column */
function srcRegister(){var on=!!srcAttr(),bar=document.getElementById("slicebar"),old=bar&&bar.querySelector(".sl.pssl"),oldx=bar&&bar.querySelector(".sl.xssl");
  if(!on){delete DIMS.srcg;var i=DIM_ORDER.indexOf("srcg");if(i>=0)DIM_ORDER.splice(i,1);i=SALES_GLOBAL.indexOf("srcg");if(i>=0)SALES_GLOBAL.splice(i,1);delete S.f.srcg;if(old)old.remove();
    delete DIMS.xs;i=DIM_ORDER.indexOf("xs");if(i>=0)DIM_ORDER.splice(i,1);delete S.f.xs;if(oldx)oldx.remove();return;}
  DIMS.srcg="Source";if(DIM_ORDER.indexOf("srcg")<0)DIM_ORDER.splice(DIM_ORDER.indexOf("p")+1,0,"srcg");if(SALES_GLOBAL.indexOf("srcg")<0)SALES_GLOBAL.push("srcg");if(!S.f.srcg)S.f.srcg=[];
  if(bar&&!old){var pd=bar.querySelector('.dd[data-dim="p"]'),host=pd&&pd.closest(".sl"),d=document.createElement("div");d.className="sl pssl";d.title="From the item master's Source column — whole products: Orvex, filled from both sources, is one product";
    d.innerHTML='<label>Source</label><div class="dd" data-dim="srcg"></div>';if(host&&host.nextSibling)bar.insertBefore(d,host.nextSibling);else bar.insertBefore(d,document.getElementById("chips"));}
  /* v2.4: "Item source" — each row's own item Source (r.xs), right after Source. It splits a product by the Source of its items
     (Orvex: TAKWEEN items, Trade/Imports items); not a Sales filter (sales rows are tagged only on a rebuild) and not read by Ask. */
  DIMS.xs="Item source";if(DIM_ORDER.indexOf("xs")<0)DIM_ORDER.splice(DIM_ORDER.indexOf("srcg")+1,0,"xs");if(!S.f.xs)S.f.xs=[];
  if(bar&&!oldx){var ps=bar.querySelector(".sl.pssl"),dx=document.createElement("div");dx.className="sl xssl";dx.title="Each item's own Source from the item master — with Orvex, its TAKWEEN items and its Trade/Imports items";
    dx.innerHTML='<label>Item source</label><div class="dd" data-dim="xs"></div>';if(ps&&ps.nextSibling)bar.insertBefore(dx,ps.nextSibling);else bar.insertBefore(dx,document.getElementById("chips"));}}
var _imBuildSRC=imBuild;imBuild=function(g,prev){return srcFix(_imBuildSRC(g,prev));};
var _imMergeSRC=imMerge;imMerge=function(c,n){return srcFix(_imMergeSRC(c,n));};
var _imPrepareSRC=imPrepare;imPrepare=function(){srcFix(S.im);_imPrepareSRC();srcRegister();};
var _rebuildIndexSRC=rebuildIndex;rebuildIndex=function(){_rebuildIndexSRC();srcAnnotate();};
var _renderPageSRC=renderPage;renderPage=function(k){if(srcAttr()&&S.sales.length&&S.sales[S.sales.length-1].srcg===undefined)srcTagSales();_renderPageSRC(k);};
var _blankFiltersSRC=blankFilters;blankFilters=function(){var f=_blankFiltersSRC();if(srcAttr()){f.srcg=[];f.xs=[];}return f;};
/* v2.4: Item source describes dispatched items; sales rows are not split by it. The dispatch that Sales compares with runs
   without it (as with Channel and Customer), and the Sales page lists it among the filters that don't apply. */
var _dispatchForSalesXS=dispatchForSales;dispatchForSales=function(from,to){var k=S.f.xs;if(!k||!k.length)return _dispatchForSalesXS(from,to);S.f.xs=[];try{return _dispatchForSalesXS(from,to);}finally{S.f.xs=k;}};
var _salesViewXS=salesView;salesView=function(fx,f0){var V=_salesViewXS(fx,f0),fx0=f0||S.f;if(V&&DIMS.xs&&fx0.xs&&fx0.xs.length){ /* v3.0.16: passes the filters on (the "all loaded rows" Excel) */if(V.naS.indexOf(DIMS.xs)<0)V.naS.push(DIMS.xs);if(V.naB.indexOf(DIMS.xs)<0)V.naB.push(DIMS.xs);}return V;};
var _orderForSRC=orderFor;orderFor=function(dim){return dim==="srcg"||dim==="xs"?srcRank:_orderForSRC(dim);};

/* ---------- the full report: a "By Source" fulfillment sheet, and Source columns in the row-level data ---------- */
function srcSheet(rows){var n=function(v){return Math.round(v||0)||0;},p=function(v){return v==null||!isFinite(v)?"":v;},line=function(a,b,R){var m=agg(R);return [a,b,n(m.f),n(m.a),p(m.attain),p(m.fulfil),p(m.fcacc),n(-m.short),n(m.over),srcMixText(R,"f"),srcMixText(R,"a")];};
  var out=[["Source","Product","Daily FC KG","Dispatch KG","Attainment","Fulfillment","FC accuracy","Shortfall KG","Oversupply KG","Daily FC by item source","Dispatch by item source"]];
  srcGroups(rows).forEach(function(G){var P=prodsIn(G.rows);out.push(line(G.grp,P.length>1?"All "+P.length+" products":P[0]||"",G.rows));if(P.length>1)P.forEach(function(pr){out.push(line(G.grp,pr,G.rows.filter(function(r){return r.p===pr;})));});});
  out.push(line("Total","All products",rows));return out;}
/* v2.4: product × item Source — what each product's items of each Source forecast, dispatch and fulfil */
function srcItemSheet(rows){var n=function(v){return Math.round(v||0)||0;},p=function(v){return v==null||!isFinite(v)?"":v;};
  var out=[["Product","Item source","Daily FC KG","Dispatch KG","Share of the product's Daily FC","Share of the product's Dispatch","Fulfillment","Shortfall KG","Oversupply KG"]];
  var sel=S.f.xs&&S.f.xs.length?S.f.xs:null,part=!!sel&&rows.every(function(r){return sel.indexOf(r.xs)>=0;}),allLbl=part?"All selected item sources":"All item sources";
  prodsIn(rows).forEach(function(pr){var R=rows.filter(function(r){return r.p===pr;}),T=agg(R),by={};R.forEach(function(r){var k=r.xs||SRC_NOT;(by[k]||(by[k]=[])).push(r);});
    Object.keys(by).sort(srcCmp).forEach(function(k){var m=agg(by[k]);if((m.f||0)+(m.a||0)<=0.5)return;out.push([pr,k,n(m.f),n(m.a),T.f>0?(m.f||0)/T.f:"",T.a>0?(m.a||0)/T.a:"",p(m.fulfil),n(-m.short),n(m.over)]);});
    out.push([pr,allLbl,n(T.f),n(T.a),T.f>0?1:"",T.a>0?1:"",p(T.fulfil),n(-T.short),n(T.over)]);});
  return out;}
var _extraSheetsSRC=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsSRC(wb,sl,byDims,add);if(srcAttr()&&sl&&sl.rows.length){add("By Source",srcSheet(sl.rows),[4,5,6]);add("By item source",srcItemSheet(sl.rows),[4,5,6]);}};
var _imRawHeadsSRC=imRawHeads;imRawHeads=function(){var h=_imRawHeadsSRC();return srcAttr()?h.concat(["Source","Item source"]):h;};
var _imRawValsSRC=imRawVals;imRawVals=function(r){var v=_imRawValsSRC(r);return srcAttr()?v.concat([r.srcg||"",r.xs||""]):v;};

/* ---------- v2.1: the result of every Source lookup — on the Data page, and a workbook of the gaps to fill ---------- */
function srcReport(){var A=srcAttr();if(!S.im||!A)return null;
  var items={n:S.im.items.length,TAKWEEN:0,"Trade/Imports":0,both:0,blank:0,other:{}},folded={},othKey={},toFill=[],PA=S.im.attrs.filter(function(a){return /^product$/i.test(String(a.label).trim());})[0];
  var shown=function(it){return {code:String(it[0][0]||""),desc:String(it[1][0]||"")};}; /* the master keeps only its lookup keys: the code as stored ("~" marks one the file holds in scientific notation), the description lower-cased */
  S.im.items.forEach(function(it){var raw=String(it[2][A.i]==null?"":it[2][A.i]).replace(/\s+/g," ").trim(),v=srcNorm(raw);
    if(!v)items.blank++;else if(v==="TAKWEEN"||v==="Trade/Imports"||v===SRC_BOTH){if(v===SRC_BOTH)items.both++;else items[v]++;if(raw!==v){var f=folded[v]||(folded[v]={});f[raw]=(f[raw]||0)+1;}} /* a folded spelling is recorded, so a fold is never silent */
    else{var k=raw.toLowerCase(),key=othKey[k]||(othKey[k]=raw);items.other[key]=(items.other[key]||0)+1;} /* "Local" and "local" are one unknown value, first spelling kept */
    if(!v||!(v==="TAKWEEN"||v==="Trade/Imports"||v===SRC_BOTH)){var sh=shown(it);toFill.push({code:sh.code,desc:sh.desc,p:PA?String(it[2][PA.i]||""):"",raw:raw});}});
  var rows={n:0,kg:0,ok:{n:0,kg:0},blank:{n:0,kg:0},other:{n:0,kg:0},none:{n:0,kg:0},unk:{n:0,kg:0}},sk={};
  S.rows.forEach(function(r){var kg=(r.f||0)+(r.a||0),x=r.xs,b=x===undefined?"unk":x===IM_NONE?"none":x===SRC_NOT?"blank":(x==="TAKWEEN"||x==="Trade/Imports"||x===SRC_BOTH)?"ok":"other";rows.n++;rows.kg+=kg;rows[b].n++;rows[b].kg+=kg;
    if(b!=="ok"&&b!=="unk"&&kg>0.5&&r.sku&&r.sku!=="(none)"){var m=sk[r.sku];if(!m){var hit=imLookup(r);m=sk[r.sku]={sku:r.sku,desc:r.desc||S.skuDesc[r.sku]||"",p:r.p,why:b,raw:"",imCode:hit?shown(hit.it).code:"",via:hit?hit.via:"",rows:0,f:0,a:0};}m.rows++;m.f+=r.f||0;m.a+=r.a||0;if(b==="other")m.raw=x;}});
  var gaps=Object.keys(sk).map(function(k){return sk[k];}).sort(function(a,b){return (b.f+b.a)-(a.f+a.a);});
  var byP={};S.rows.forEach(function(r){(byP[r.p]||(byP[r.p]=[])).push(r);});
  var prods=Object.keys(PS_GRP).sort().map(function(p){var m=agg(byP[p]||[]);return {p:p,grp:PS_GRP[p],via:PS_MIX&&PS_MIX[p]?PS_MIX[p].via:"",f:m.f||0,a:m.a||0};});
  return {items:items,rows:rows,gaps:gaps,prods:prods,hasProduct:!!PA,col:A.label,folded:folded,toFill:toFill};}
var SRC_WHY={blank:"In the item master, Source blank",none:"Not in the item master",other:"Source value not recognised"};
function srcGapsRows(rep){rep=rep||srcReport();if(!rep)return [];return rep.gaps.map(function(g){return [String(g.sku),g.desc,g.p,g.why==="none"?"no":"yes",g.imCode,g.via==="code"?"item code":g.via==="desc"?"description":"",g.why==="other"?g.raw:"",SRC_WHY[g.why],g.rows,Math.round(g.f),Math.round(g.a),g.why==="none"?"Add the item to the item master with its Source":g.why==="blank"?"Fill Source: TAKWEEN or Trade/Imports":"Write TAKWEEN or Trade/Imports instead"];});}
function srcFoldText(rep){return Object.keys(rep.folded).map(function(v){var f=rep.folded[v];return v+" ← "+Object.keys(f).map(function(r){return "“"+r+"” "+fmtKg(f[r]);}).join(", ");}).join(" · ");}
function srcGapsXlsx(){if(!can("import"))return false;var rep=srcReport();if(!rep)return false;var wb=XLSX.utils.book_new();
  var sum=[["Source lookup — "+S.im.name,""],["Item master column",rep.col],["Items",rep.items.n],["Items TAKWEEN",rep.items.TAKWEEN],["Items Trade/Imports",rep.items["Trade/Imports"]],["Items with both words",rep.items.both],["Items with blank Source",rep.items.blank]]
    .concat(Object.keys(rep.items.other).map(function(k){return ["Items with unrecognised value “"+k+"”",rep.items.other[k]];}))
    .concat(Object.keys(rep.folded).map(function(v){var f=rep.folded[v];return Object.keys(f).map(function(r){return ["Spelling “"+r+"” read as "+v,f[r]];});}).reduce(function(a,b){return a.concat(b);},[]))
    .concat([["Rows found with a Source",rep.rows.ok.n],["Rows found, Source blank",rep.rows.blank.n],["Rows with an unrecognised Source",rep.rows.other.n],["Rows not in the item master",rep.rows.none.n],["",""],["Product","Source group","Found via","Daily FC KG","Dispatch KG"]])
    .concat(rep.prods.map(function(x){return [x.p,x.grp,x.via,Math.round(x.f),Math.round(x.a)];}));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(sum),"Source lookup");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["SKU","Description","Product","In item master","Item code in master","Matched by","Source value in master","Why it is a gap","Rows","Daily FC KG","Dispatch KG","What to do"]].concat(srcGapsRows(rep))),"Source gaps");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["Item code","Description","Product","Source as written"]].concat(rep.toFill.map(function(x){return [x.code,x.desc,x.p,x.raw];}))),"Master items to fill");
  saveBlob("Source_gaps.xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));return true;}
function srcRepHtml(){if(!S.im)return "";var A=srcAttr();
  if(!A)return '<div class="note-box src-rep src-rep-none"><b>Source column — not in this item master.</b> '+esc(pvA()?"Add one column headed “Source” with TAKWEEN or Trade/Imports per item (a Orvex item from either source keeps its own), and load the file again: every row is then looked up by its item code and carries its Source, every product its group, and the Overview, the Forecast page and the Excel report show the figures by Source.":"The lookups need one column headed “Source” with TAKWEEN or Trade/Imports per item; with it, every row carries its Source by item code, every product its group, and the Overview, the Forecast page and the Excel report show the figures by Source.")+'</div>';
  var rep=srcReport(),I=rep.items,Rw=rep.rows,pc=function(n){return Rw.n?fmtPct(n/Rw.n,1):"—";},others=Object.keys(I.other);
  var fold=srcFoldText(rep);
  var h='<div class="src-rep"><div class="vnote" style="margin-top:0">Column “'+esc(rep.col)+'” · '+fmtKg(I.n)+' items — TAKWEEN '+fmtKg(I.TAKWEEN)+' · Trade/Imports '+fmtKg(I["Trade/Imports"])+(I.both?' · both words '+fmtKg(I.both):'')+' · blank '+fmtKg(I.blank)+(others.length?' · not recognised: '+others.map(function(k){return "“"+esc(k)+"” "+fmtKg(I.other[k]);}).join(", ")+' (kept as written, as their own group)':'')+(fold?' · spellings read as a Source: '+esc(fold):'')+(rep.hasProduct?'':' · the item master has no Product column: product groups come from the rows’ items')+'</div>'+
    '<div class="watch"><div class="w b"><span class="dot"></span><span><b>Rows found with a Source</b> — '+fmtKg(Rw.ok.n)+' rows ('+pc(Rw.ok.n)+'), '+fmtShort(Rw.ok.kg)+' KG (Daily FC + Dispatch)</span></div>'+
    (Rw.blank.n?'<div class="w a"><span class="dot"></span><span><b>Found, Source blank</b> — '+fmtKg(Rw.blank.n)+' rows ('+pc(Rw.blank.n)+'), '+fmtShort(Rw.blank.kg)+' KG: their products count as “(not set)” unless another item of the product has a Source</span></div>':'')+
    (Rw.other.n?'<div class="w a"><span class="dot"></span><span><b>Source value not recognised</b> — '+fmtKg(Rw.other.n)+' rows ('+pc(Rw.other.n)+'), '+fmtShort(Rw.other.kg)+' KG</span></div>':'')+
    (Rw.none.n?'<div class="w r"><span class="dot"></span><span><b>Not in the item master</b> — '+fmtKg(Rw.none.n)+' rows ('+pc(Rw.none.n)+'), '+fmtShort(Rw.none.kg)+' KG</span></div>':'')+
    (Rw.unk.n?'<div class="w r"><span class="dot"></span><span><b>Not looked up yet</b> — '+fmtKg(Rw.unk.n)+' rows: the data changed after the last lookup</span></div>':'')+'</div>'+
    '<div class="tblwrap"><table class="mx src-prods"><thead><tr><th style="text-align:left">Product</th><th style="text-align:left">Source group</th><th style="text-align:left">Found via</th><th>Daily FC KG</th><th>Dispatch KG</th></tr></thead><tbody>'+
    rep.prods.map(function(x){return '<tr><td style="text-align:left">'+esc(x.p)+'</td><td style="text-align:left">'+esc(x.grp)+'</td><td style="text-align:left">'+esc(x.via==="item master"?"item master (Product column)":x.via==="rows"?"the rows’ items":"nothing — no Source anywhere")+'</td><td>'+fmtKg(x.f)+'</td><td>'+fmtKg(x.a)+'</td></tr>';}).join("")+'</tbody></table></div>'+
    (rep.gaps.length?'<p class="vnote"><b>'+(pvA()?"Gaps to fill:":"SKUs without a recognised Source:")+'</b> '+fmtKg(rep.gaps.length)+' SKUs with volume have no recognised Source ('+fmtShort(rep.gaps.reduce(function(a,g){return a+g.f+g.a;},0))+' KG Daily FC + Dispatch). The '+Math.min(10,rep.gaps.length)+' largest:</p>'+
      '<div class="tblwrap"><table class="mx src-gaps"><thead><tr><th style="text-align:left">SKU</th><th style="text-align:left">Description</th><th style="text-align:left">Product</th><th style="text-align:left">Why</th><th>Daily FC KG</th><th>Dispatch KG</th></tr></thead><tbody>'+
      rep.gaps.slice(0,10).map(function(g){return '<tr><td style="text-align:left">'+esc(String(g.sku))+'</td><td style="text-align:left">'+esc(g.desc)+'</td><td style="text-align:left">'+esc(g.p)+'</td><td style="text-align:left">'+esc(SRC_WHY[g.why]+(g.why==="other"?" (“"+g.raw+"”)":""))+'</td><td>'+fmtKg(g.f)+'</td><td>'+fmtKg(g.a)+'</td></tr>';}).join("")+'</tbody></table></div>':'<p class="vnote">No gaps: every SKU with volume has a recognised Source.</p>')+
    (can("import")&&rep.gaps.length?'<div class="frow" style="margin-top:8px"><button class="btn" id="srcGaps" type="button">Download Source gaps (Excel)</button></div>':'')+'</div>';
  return h;}
var _pgDataSRC=pgData;pgData=function(el){_pgDataSRC(el);try{if(!S.im)return;var grid=el.querySelector(".grid");if(!grid)return;var anchor=null;Array.prototype.forEach.call(grid.children,function(c){if(!anchor&&/Item master \(attribute lookup\)/.test(c.textContent||""))anchor=c;});
  var w=document.createElement("div");w.innerHTML=visual(12,"Source lookup — TAKWEEN own products and Trade/Imports",S.im?"from the item master":"",srcRepHtml(),note("Every row is looked up by its item code (then by description) in the item master and carries its item’s Source; a product’s group is the Source of its items (Orvex, from both, is one product). Nothing here changes a measure."));
  var node=w.firstChild;if(anchor&&anchor.nextSibling)grid.insertBefore(node,anchor.nextSibling);else if(anchor)grid.appendChild(node);else grid.insertBefore(node,grid.children[3]||null);
  var b=document.getElementById("srcGaps");if(b)b.addEventListener("click",function(){srcGapsXlsx();});}catch(e){console.error(e);}};
