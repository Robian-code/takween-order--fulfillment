/* ================= Meridian Trade Sales Master — supplier-direct Trade/Imports sales as a labelled 1:1 reporting proxy (v2.0) =================
   Trade/Imports products sold supplier-to-customer (Celtra, Varnia, …) never pass through TAKWEEN's Dispatch, so their absence
   from the Compiled Data is not a failure. For management's monthly report, each eligible Meridian sales line becomes a derived
   1:1 proxy: Reported CDP = Reported Daily FC = Reported Dispatch = the line's net KG, so modeled coverage is 100 % for
   eligible rows. These are reporting proxies, never observed events:
   · they live in S.mt only — never in S.rows, agg, fdCalc or any KPI — so removing them restores the TAKWEEN figures exactly;
   · every table, export and note carries the basis: Source = Meridian Trade Sales, process = Supplier-direct Trade,
     basis = Actual sales quantity / 1:1 reporting proxy, evidence = Modeled, not transaction-verified;
   · a row that can't be validated stays in a visible "Unmapped / Excluded Trade" bucket with its reason, never at 100 %.
   Layout studied from the user's sample (read locally only): one invoice line per row; Invoice Date decides the month; Weight
   is KG; credits are negative lines on their own invoices and are netted into their own month; no line number, so the
   stable key is invoice + item + KG + sales order, and a re-import is caught by a hash of each whole row. Prices and amounts
   are not imported: the KG proxy does not need them, so no money data is stored.
   Source ownership: a product-month that the Compiled Data workbook already carries (Daily FC or Dispatch) is counted once,
   in the operational figures; its Meridian rows go to the overlap exceptions.
   Future-ready: each row keeps its basis; verified CDP / Daily FC / Dispatch for a product-month would supersede the proxy
   (documented precedence) — not built in v2.0, shown as "Actual source records not connected".                         */
var MT_NOTE="Trade 100% is a sales-based 1:1 reporting assumption; independent CDP, Daily FC and Dispatch are not yet supplied.";
var MT_BASIS={src:"Meridian Trade Sales",proc:"Supplier-direct Trade",basis:"Actual sales quantity / 1:1 reporting proxy",evid:"Modeled, not transaction-verified"};
var MT_FIELDS=[
 {k:"date",label:"Invoice / posting date (decides the month)",req:1,re:/^invoice\s*date$|^(posting|billing|document)\s*date$/i},
 {k:"inv",label:"Invoice number",req:1,re:/^invoice\s*(number|no\.?|#)$/i},
 {k:"so",label:"Sales order",re:/^sales\s*order$/i},
 {k:"sost",label:"Sales order status",re:/sales\s*order\s*status/i},
 {k:"sku",label:"Item code",re:/^item(\s*(code|no))?(\s*-?\s*\d+)?$|item\s*code|^sku$/i},
 {k:"desc",label:"Item description",re:/item\s*desc/i},
 {k:"product",label:"Product (“Product” or “Product-2”)",re:/^product(\s*name)?(\s*-?\s*\d+)?$|^species$/i},
 {k:"size",label:"Size",re:/^(ho\s*)?size(\s*-?\s*\d+)?$/i},
 {k:"sizegrp",label:"Size group (HO Size Range)",re:/size\s*(range|group)/i,prefer:/ho\s*size\s*(range|group)/i},
 {k:"grp",label:"Product group (Sub Group Prd)",re:/sub\s*group\s*prd/i},
 {k:"quality",label:"Quality",re:/^quality/i},
 {k:"cat",label:"Fresh / Frozen",re:/frzn|frsh|^category/i},
 {k:"qty",label:"Quantity, net (credits negative)",req:1,re:/^weight$|^(net\s*)?(qty|quantity)$|^kg$/i},
 {k:"unit",label:"Unit of the quantity (if the file has one)",re:/^(uom|unit|unit of measure)$/i},
 {k:"custcode",label:"Customer code",req:1,re:/^customer(\s*code)?$|meridian\s*code/i},
 {k:"custname",label:"Customer name",re:/^customer\s*name$/i},
 {k:"channel",label:"Channel (major)",re:/^channel\s*major|^ch\s*major/i,prefer:/channel\s*major/i},
 {k:"depot",label:"Depot (Channel Minor)",re:/^depot$|^channel\s*minor/i,prefer:/^depot$/i},
 {k:"chreg",label:"Channel region",re:/^channel\s*region/i},
 {k:"region",label:"Region / territory",re:/channel\s*minor|territor|terrotory/i}];
/* v3.0.3: the fields added for the depot, size group, product group and channel region; a matching remembered before them
   gets them from the automatic matching, and the fields it already had are left as they were */
var MT_NEWK=["sizegrp","grp","depot","chreg"];
function mtHdr(h){return h==null?"":String(h).replace(/[\u00a0\s]+/g," ").trim();} /* a header with stray or non-breaking spaces still matches */
var MT_WHY={date:"Missing or invalid invoice date",inv:"Missing invoice number",qty:"Invalid quantity",zero:"Zero quantity",unit:"Unit is not KG (no conversion known)",prod:"Product not recognised",
  cust:"Missing customer code",takween:"TAKWEEN own product — belongs to the normal Dispatch",nosrc:"No Source information for a workbook product (load an item master with a Source column)",overlap:"Product-month also in Ledgra (Daily FC, Dispatch or CDP) — counted once, in the operational figures",
  dupsale:"The same sale is in Ledgra’s Dispatch (product, day, customer code and KG) — counted once, in the operational figures"};
function mtFnv(s,seed){var h=seed>>>0;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
function mtHash(s){return mtFnv(s,2166136261)+mtFnv(s,0x9747b28c);} /* two 32-bit FNV passes: a collision needs the same 64 bits */
function mtWhyTxt(k,st){return MT_WHY[k]+(k==="unit"&&st&&st.unitTxt?": "+st.unitTxt:"");}
/* v3.0.4: the products behind an exclusion reason, by name ("Quellon 130 · Pangasius 2") */
function mtWhyProds(x){return x&&x.ps?Object.keys(x.ps).sort(function(a,b){return x.ps[b]-x.ps[a]||(a<b?-1:1);}).slice(0,6).map(function(p){return p+" "+x.ps[p];}).join(" · "):"";}
function mtHashBytes(u8){var h=2166136261;for(var i=0;i<u8.length;i++){h^=u8[i];h=Math.imul(h,16777619);}return (h>>>0).toString(16)+"-"+u8.length;}
function mtNum(v){if(v==null||v==="")return null;if(typeof v==="number")return v;var s=String(v).replace(/,/g,"").trim(),m=/^\((.*)\)$/.exec(s);if(m)s="-"+m[1];var n=+s;return isFinite(n)?n:null;}
/* one file → rows (each with its own validation result) and the import audit; nothing is stored yet */
function mtBuild(g,map,opt){var have=Object.create(null),seen=Object.create(null),dup=0,same=0,out=[],ref=[],refd=new Set();(S.mt&&S.mt.rows||[]).forEach(function(r){(have[r.h]||(have[r.h]=[])).push(r);});
  g.rows.forEach(function(r,ix){var v=function(k){return map[k]!=null?r[map[k]]:null;},js=JSON.stringify(r),h=mtHash(js);
    var q=mtNum(v("qty")),unit=cs(v("unit"))||opt.unit||"KG",prod=normProd(v("product"))||"",sku=cs(v("sku")),isKg=/^(k\.?g\.?s?\.?|kgm|kilos?|kilogram(me)?s?)$/i.test(unit.replace(/\s+/g,""));
    var row={n:ix+1,d:toISO(v("date"))||"",inv:cs(v("inv")),so:cs(v("so")),sost:cs(v("sost")),sku:sku,desc:cs(v("desc")),p:prod,s:cs(v("size")),q:cs(v("quality")),c:normCat(v("cat")),
      kg:q,bp:cs(v("custcode")),cust:cs(v("custname")),ch:v("channel")!=null&&cs(v("channel"))?normChan(v("channel")):"",rg:cs(v("region")),h:h};
    /* v3.0.3: the dashboard's own dimensions — depot, size group (as the workbook's HO/WR Size), product group, channel region */
    row.dr=cs(v("depot"));row.sg=cs(v("sizegrp"))?normSize(v("sizegrp"),prod):"";row.g=cs(v("grp"));row.crg=cs(v("chreg"))?normRegion(v("chreg"),row.ch):"";row.x3=1;
    if(have[h]){dup++;have[h].forEach(function(o){if(!o.x3&&!refd.has(o)){refd.add(o);ref.push([o,row]);}});return;} /* already imported from an earlier file; a row imported before v3.0.3 gets the new fields */
    if(seen[js])same++;seen[js]=1; /* identical lines inside one file are kept and counted, as the workbook import does */
    row.ym=row.d?row.d.slice(0,7):"";
    row.bad=!row.d?"date":!row.inv?"inv":q==null?"qty":q===0?"zero":!isKg?"unit":!row.p?"prod":!row.bp?"cust":"";if(row.bad==="unit")row.u=unit.slice(0,20);
    out.push(row);});
  return {rows:out,dup:dup,same:same,ref:ref};}
/* v3.0.3: a Meridian row's value for a dashboard dimension; null when the row cannot be checked on it (imported before v3.0.3) */
var MT_DIMS2=["dp","s","g","rg"];
function mtDim(r,k){if(k==="p")return r.p;if(k==="c")return r.c;if(k==="ch")return r.ch;if(k==="bp")return r.bp;if(!r.x3)return null;
  if(k==="dp")return r.dr?normDep(r.dr):"(blank)"; /* the file's depot, read through the workbook's depot map as Ledgra's own rows are */if(k==="s")return r.sg||(r.s?normSize(r.s,r.p):"(blank)");if(k==="g")return r.g||"(blank)";if(k==="rg")return r.crg||"(blank)";return null;}
function mtIn(L,r,k){if(!L||!L.length)return true;var v=mtDim(r,k);return v!=null&&L.indexOf(v)>=0;}
/* the Trend Explorer's Meridian measure by depot, size group, product group and channel region too (rows imported before v3.0.3: one group) */
TR_MT_DIMS.dp=1;TR_MT_DIMS.s=1;TR_MT_DIMS.g=1;TR_MT_DIMS.rg=1;
var _trMtKey3=trMtKey;trMtKey=function(r,dim){if(MT_DIMS2.indexOf(dim)>=0){var v=mtDim(r,dim);return v==null?"(not in the Meridian file)":v;}return _trMtKey3(r,dim);};
/* v3.0.3: which Meridian rows Ledgra already counts. "sale" (the default): Meridian direct sales are sold from the Meridian
   application and never pass through Ledgra's Dispatch, so only the very same sale in Ledgra's Dispatch — product, day,
   customer code and KG within 0.5 — is held back. "month" (the v2.0 rule, kept as a choice): every row of a product-month
   Ledgra carries at all (Daily FC, Dispatch or CDP) is held back. */
function mtOvMode(){return S.settings&&S.settings.mtOverlap==="month"?"month":"sale";}
/* v3.0.4: products counted as Meridian direct by choice (Data page, Meridian box), whatever the item master's Source says or
   lacks — for a product sold from the Meridian application that the Source marks TAKWEEN, or that has no Source yet. The
   row checks (date, invoice, KG, unit, customer) and the same-sale check still apply. */
function mtForceList(){var L=S.settings&&S.settings.mtForce;return Array.isArray(L)?L.filter(function(x){return typeof x==="string"&&x;}):[];}
function mtForced(p){return mtForceList().indexOf(p)>=0;}
/* eligibility depends on the workbook loaded now (source ownership), so it is worked out when read, not stored */
var MT_MEMO={k:"",v:null};
var MT_SRC={k:null,m:{}};
/* a product's Source from the item master itself (as srcAnnotate reads it), so Trade products outside the workbook have one too */
function mtSrcGrp(p){var A=srcAttr();if(!A||!S.im)return "";if(MT_SRC.k!==S.im){var PA=S.im.attrs.filter(function(a){return /^product$/i.test(String(a.label).trim());})[0],m=Object.create(null);
    if(PA)S.im.items.forEach(function(it){var q=normProd(it[2][PA.i]),v=srcNorm(it[2][A.i]);if(q&&v)(m[q]||(m[q]={}))[v]=1;});MT_SRC={k:S.im,m:m};}
  var o=MT_SRC.m[p];return o?Object.keys(o).sort(srcCmp).join(" + "):"";}
function mtRows(){if(!S.mt||!S.mt.rows||!S.mt.rows.length)return [];var mode=mtOvMode(),k=S.mt.rows.length+"|"+S.rows.length+"|"+(S.mt.v||0)+"|"+(S.im?S.im.loadedAt||1:0)+"|"+(srcAttr()?1:0)+"|"+mode+"|"+mtForceList().join("\u0001");if(MT_MEMO.k===k)return MT_MEMO.v;
  var own=Object.create(null),sale=Object.create(null),wp=Object.create(null),hasSrc=!!srcAttr();
  S.rows.forEach(function(r){wp[r.p]=1;if(mode==="month"){if((r.k==="f"&&r.f>0)||(r.k==="a"&&r.a>0)||(r.k==="cdp"&&r.cdp>0))own[r.p+"|"+r.d.slice(0,7)]=1;}
    else if(r.k==="a"&&r.a>0){var sk=r.p+"|"+r.d+"|"+r.bp;(sale[sk]||(sale[sk]=[])).push(r.a);}});
  var same=function(r){if(mode!=="sale"||!(r.kg>0))return false;var L=sale[r.p+"|"+r.d+"|"+r.bp];if(!L)return false;for(var i=0;i<L.length;i++){if(L[i]!=null&&Math.abs(L[i]-r.kg)<=0.5){L[i]=null;return true;}}return false;}; /* one Ledgra line covers one Meridian line */
  var out=S.mt.rows.map(function(r){var g=hasSrc?mtSrcGrp(r.p):"",why=r.bad||(mtForced(r.p)?"":hasSrc?(/TAKWEEN/.test(g)?"takween":""):(wp[r.p]?"nosrc":""))||(mode==="month"?(own[r.p+"|"+r.ym]?"overlap":""):(same(r)?"dupsale":""));return Object.assign({},r,{why:why,ok:!why});});
  MT_MEMO={k:k,v:out};return out;}
/* the rows under the page's slicers: dates, product, channel, customer, category and Source (fields a Meridian row has) */
/* v3.0.4: the dates a page reads Meridian rows in. With no dates chosen, whole months: the workbook's span can end before
   the Meridian file's last invoice, and those Meridian days belong to the same month */
function mtWin(sl){var f=S.f;sl=sl||slice();var from=sl.from||f.from||"",to=sl.to||f.to||"";
  if(sl.rows&&!f.from&&/^\d{4}-\d\d-\d\d$/.test(from))from=from.slice(0,8)+"01";if(sl.rows&&!f.to&&/^\d{4}-\d\d-\d\d$/.test(to))to=to.slice(0,8)+pad(daysInMonth(to));return {from:from,to:to};}
/* v3.0.16 (independent audit): Meridian sales rows carry product, category, channel, customer, Source, depot, size group,
   product group and channel region only. Under any other slicer (SKU, an item or customer master column) the page added
   all of them to a Combined total that the slicer had cut on the Ledgra side, while the email and the Trend Explorer
   refused: one rule now, default-deny, and the page says why. */
var MT_SL={p:1,c:1,ch:1,bp:1,srcg:1,xs:1,dp:1,s:1,g:1,rg:1};
function mtBlocked(){return DIM_ORDER.filter(function(x){return !MT_SL[x]&&S.f[x]&&S.f[x].length;});}
function mtSlice(sl){if(mtBlocked().length)return [];var f=S.f,R=mtRows(),inS=function(L,v){return !L||!L.length||L.indexOf(v)>=0;};sl=sl||slice();var w=mtWin(sl),from=w.from,to=w.to;
  if(f.srcg&&f.srcg.length&&f.srcg.indexOf("Trade/Imports")<0)return [];
  if(f.xs&&f.xs.length&&f.xs.indexOf("Trade/Imports")<0)return []; /* v2.4: the proxy is Trade/Imports supplier-direct, under Item source too */
  return R.filter(function(r){return (!from||(r.d&&r.d>=from))&&(!to||(r.d&&r.d<=to))&&inS(f.p,r.p)&&inS(f.ch,r.ch)&&inS(f.bp,r.bp)&&inS(f.c,r.c)&&mtIn(f.dp,r,"dp")&&mtIn(f.s,r,"s")&&mtIn(f.g,r,"g")&&mtIn(f.rg,r,"rg");});}
/* v3.0.4: the products with counted Meridian lines that a page does not show, by name, and why (its dates, or a slicer) */
function mtOutsideProds(sl){sl=sl||slice();var L=mtSlice(sl),inn=new Set(L),w=mtWin(sl),G=Object.create(null);
  mtRows().forEach(function(r){if(!r.ok||inn.has(r))return;var g=G[r.p]||(G[r.p]={p:r.p,n:0,kg:0,out:0,first:"",last:""});g.n++;g.kg+=r.kg;
    if(!r.d||(w.from&&r.d<w.from)||(w.to&&r.d>w.to))g.out++;if(r.d){if(!g.first||r.d<g.first)g.first=r.d;if(!g.last||r.d>g.last)g.last=r.d;}});
  return {w:w,list:Object.keys(G).map(function(k){return G[k];}).sort(function(a,b){return b.n-a.n||(a.p<b.p?-1:1);})};}
function mtOutsideHtml(sl){var O=mtOutsideProds(sl);if(!O.list.length)return "";var dl=function(d){return d?dLabel(d):"—";},bl=mtBlocked();
  if(bl.length)return '<p class="mt-note mt-out"><b>Meridian direct sales are not counted here:</b> their rows carry no '+esc(bl.map(function(x){return DIMS[x]||x;}).join(", "))+', so the slicer on '+(bl.length>1?"them":"it")+' cannot apply to them. Clear '+(bl.length>1?"those slicers":"that slicer")+' to see them.</p>';
  return '<p class="mt-note mt-out"><b>Counted Meridian sales not shown here:</b> '+O.list.map(function(g){return '<b>'+esc(g.p)+'</b> — '+fmtKg(g.n)+' line'+(g.n===1?"":"s")+', '+esc(fmtKg(g.kg))+' KG'+(g.first?', invoiced '+esc(dl(g.first)+(g.last!==g.first?" – "+dl(g.last):"")):"")+
    (g.out===g.n?' (outside these dates, '+esc(dl(O.w.from)+" – "+dl(O.w.to))+')':g.out?' ('+g.out+' outside these dates, the rest left out by a slicer)':' (left out by a slicer)');}).join(" · ")+'. Widen the dates or clear the slicer to see '+(O.list.length===1?"it":"them")+'.</p>';}
function mtOutside(sl){var L=mtSlice(sl),ids=Object.create(null);L.forEach(function(r){ids[r.h]=1;});return mtRows().filter(function(r){return !ids[r.h];}).length;} /* rows outside the page's dates or slicers */
function mtStats(L){L=L||mtSlice();var o={rows:L.length,ok:0,okKg:0,cr:0,crKg:0,gross:0,ex:Object.create(null),exKg:0,exN:0,months:{},prods:{},units:Object.create(null)};
  L.forEach(function(r){if(r.ok){o.ok++;o.okKg+=r.kg;if(r.kg<0){o.cr++;o.crKg+=r.kg;}else o.gross+=r.kg;o.months[r.ym]=1;o.prods[r.p]=1;}else{var x=o.ex[r.why]||(o.ex[r.why]={n:0,kg:0,ps:Object.create(null)});x.ps[r.p||"(no product)"]=(x.ps[r.p||"(no product)"]||0)+1;x.n++;x.kg+=r.kg||0;o.exN++;o.exKg+=r.kg||0;if(r.why==="unit"&&r.u)o.units[r.u]=1;}});
  o.unitTxt=Object.keys(o.units).slice(0,4).map(function(u){return "‘"+u+"’";}).join(", ");
  o.months=Object.keys(o.months).sort();o.prods=Object.keys(o.prods).sort();return o;}
/* month × product: actual net KG and the three equal proxies */
/* v2.2: one Source label per product for every Meridian table — the item master's group first (its Product column, then the
   product's group from its rows), else "(not set)" for a workbook product and "not in the item master" for a Meridian-only one;
   without a Source column, "—" for a workbook product and "supplier-direct" for a Meridian-only one */
var MT_WB={k:"",s:null};function mtInWb(p){if(MT_WB.k!==S.rows.length+"|"+(S.im?S.im.loadedAt||1:0)){var s=Object.create(null);S.rows.forEach(function(r){s[r.p]=1;});MT_WB={k:S.rows.length+"|"+(S.im?S.im.loadedAt||1:0),s:s};}return !!MT_WB.s[p];}
function mtProdSrc(p,inWb){if(mtForced(p))return "Trade/Imports (Meridian direct, set on the Data page)";if(inWb==null)inWb=mtInWb(p);if(!srcAttr())return inWb?"—":"Trade/Imports (supplier-direct)";var g=mtSrcGrp(p)||(PS_GRP[p]&&PS_GRP[p]!==SRC_NOT?PS_GRP[p]:"");return g||(inWb?SRC_NOT:"Trade/Imports (not in the item master)");}
function mtMonthly(L){L=L||mtSlice();var G=Object.create(null);L.forEach(function(r){if(!r.ok)return;var k=r.ym+"|"+r.p,g=G[k]||(G[k]={ym:r.ym,p:r.p,kg:0,cr:0,n:0,src:mtProdSrc(r.p)});g.kg+=r.kg;if(r.kg<0)g.cr+=r.kg;g.n++;});
  return Object.keys(G).map(function(k){var g=G[k];g.cdp=g.kg;g.df=g.kg;g.disp=g.kg;g.cov=g.kg>0?g.disp/g.df:null;return g;}).sort(function(a,b){return a.ym<b.ym?-1:a.ym>b.ym?1:a.p<b.p?-1:1;});}
var MT_MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function mtYm(ym){var p=String(ym).split("-");return p.length===2?MT_MON[+p[1]-1]+" "+p[0]:ym;}
/* ---------- the Overall Summary: Trade direct sales, and the combined management view ---------- */
/* v2.3: the "items" rows' texts, one place for the page and the sheet */
function mtDetName(x,q){return x.p+" · "+(q===SRC_NOT?"items with no Source":q===IM_NONE?"items not in the item master":q+" items");}
function mtDetSrc(q){return q===SRC_NOT?"No Source":q===IM_NONE?"Not in the item master":q;}
function mtDetBasis(v,tot,combined){return (tot>0?fmtPct(v/tot,1)+" of the product’s "+(combined?"combined ":"")+"Dispatch":"No Dispatch in these dates")+" · by item source — information, never a split of the fulfillment";}
function mtProxyBasis(px,tot){return (tot>0?fmtPct(px/tot,1)+" of the product’s combined Dispatch":"No Dispatch in these dates")+" · 1:1 proxy — modeled";}
function mtCombined(sl){sl=sl||slice();var m=agg(sl.rows),L=mtSlice(sl),px=mtStats(L).okKg,dAF=m.V?m.V.DEV_AF:null,F=m.f||0;
  var std=m.fulfil!=null&&dAF!=null&&Math.abs((1-m.fulfil)-Math.min(1,F?dAF/F:0))<0.0005&&!(dAF>F)&&(!(m.cdp>0)||Math.abs(m.cov-m.a/m.cdp)<1e-9); /* the workbook formulas, unclamped: only then can the proxy be added to the denominators */
  var nq={f:F,a:m.a||0,cdp:m.cdp||0,fulfil:m.fulfil,cov:m.cov},tr={f:px,a:px,cdp:px,fulfil:px>0?1:null,cov:px>0?1:null},cb={f:nq.f+px,a:nq.a+px,cdp:nq.cdp+px};
  cb.fulfil=std&&cb.f>0?Math.max(0,1-dAF/cb.f):null;cb.cov=std&&cb.cdp>0?cb.a/cb.cdp:null;
  /* v2.2: the same per product — the workbook's products, the Meridian products, and their union, each with its Source
     (the item master's group for a workbook product; a Meridian product outside the item master is labelled as such) */
  var byP=Object.create(null),pxP=Object.create(null),hasSrc=!!srcAttr(),perOk=std&&(S.settings.grain||"p_s")!=="all"; /* at the "Whole selection" level the product deviations do not add up to the total: no product percentages then */
  sl.rows.forEach(function(r){(byP[r.p]||(byP[r.p]=[])).push(r);});L.forEach(function(r){if(r.ok)pxP[r.p]=(pxP[r.p]||0)+r.kg;});
  var prods=uniq(Object.keys(byP).concat(Object.keys(pxP))).map(function(p){var Rp=byP[p],mp=Rp?agg(Rp):null,d=mp&&mp.V?mp.V.DEV_AF:0,k=pxP[p]||0,src=mtProdSrc(p,!!Rp),
      nqp=mp?{f:mp.f||0,a:mp.a||0,cdp:mp.cdp||0,fulfil:perOk?mp.fulfil:null,cov:perOk?mp.cov:null}:null,
      trp=k!==0?{f:k,a:k,cdp:k,fulfil:k>0?1:null,cov:k>0?1:null}:null, /* a net-negative proxy (credits above sales) keeps its row, with no percentage */
      cbp={f:(nqp?nqp.f:0)+k,a:(nqp?nqp.a:0)+k,cdp:(nqp?nqp.cdp:0)+k},det=null;
    if(Rp){var mx=srcMix(Rp),ks=mx.keys.filter(function(q){return (mx.f[q]||0)>0.5||(mx.a[q]||0)>0.5;}); /* v2.3: what the product's items dispatch, by item Source — information, never a split of the fulfillment */
      if(ks.length>1)det=ks.map(function(q){return {src:q,f:mx.f[q]||0,a:mx.a[q]||0,shA:mx.ta>0?(mx.a[q]||0)/mx.ta:null};});}
    cbp.fulfil=perOk&&cbp.f>0?Math.max(0,1-(d||0)/cbp.f):null;cbp.cov=perOk&&cbp.cdp>0?cbp.a/cbp.cdp:null;return {p:p,src:src,nq:nqp,tr:trp,cb:cbp,px:k,det:det};})
    .filter(function(x){return x.nq||x.tr;}).sort(function(a,b){return b.cb.f-a.cb.f||(a.p<b.p?-1:1);});
  var mixOf=function(get,tot){if(!hasSrc||!(tot>0))return "";var o={};prods.forEach(function(x){var v=get(x);if(v>0){var g=/Trade\/Imports \(/.test(x.src)?"Trade/Imports":x.src;o[g]=(o[g]||0)+v;}});
    return Object.keys(o).sort(srcCmp).map(function(g){return g+" "+fmtPct(o[g]/tot,0);}).join(" · ");};
  var mix={nq:mixOf(function(x){return x.nq?x.nq.f:0;},nq.f)||"—",tr:"Trade/Imports (supplier-direct)",cb:mixOf(function(x){return x.cb.f;},cb.f)};mix.cb=mix.cb?mix.cb+" (incl. proxy)":"—";
  return {nq:nq,tr:tr,cb:cb,std:std,dAF:dAF,prods:prods,mix:mix,perOk:perOk};}
function mtSummaryHtml(){var L=mtSlice(),st=mtStats(L),M=mtMonthly(L),view=lsGet("of_mt_view","trade");
  if(!S.mt||!S.mt.rows.length)return '<div class="note-box mt-empty"><b>Awaiting Meridian sample data/mapping.</b> Supplier-direct Trade/Imports sales (Celtra, Varnia and other Trade products) are not loaded. An admin loads the Meridian Trade sales file on the Data page, in the <b>Meridian Trade Sales Master</b> box.</div><p class="mt-note">Actual source records not connected: independent CDP, Daily FC and Dispatch for supplier-direct Trade are not supplied.</p>';
  var sw='<div class="cattog mt-sw" role="group" aria-label="Trade view"><button type="button" data-mtv="trade" class="'+(view==="trade"?"on":"")+'">Trade direct sales</button><button type="button" data-mtv="combined" class="'+(view==="combined"?"on":"")+'">Combined management view</button></div>';
  var note='<p class="mt-note"><b>'+esc(MT_NOTE)+'</b> Source: '+esc(MT_BASIS.src)+' · '+esc(MT_BASIS.proc)+' · '+esc(MT_BASIS.basis)+' · Evidence: '+esc(MT_BASIS.evid)+'. Actual source records not connected.</p>';
  var exb=st.exN?'<div class="mt-ex"><b>Unmapped / Excluded Trade</b> — '+st.exN+' rows, '+esc(fmtKg(st.exKg))+' KG, not in the proxy until resolved: '+Object.keys(st.ex).map(function(k){var ps=mtWhyProds(st.ex[k]);return esc(mtWhyTxt(k,st))+" ("+st.ex[k].n+", "+esc(fmtKg(st.ex[k].kg))+" KG"+(ps?": "+esc(ps):"")+")";}).join(" · ")+(Object.keys(st.ex).some(function(k){return k==="takween"||k==="nosrc";})?' — <b>a product sold from the Meridian application can be counted on the Data page (Meridian box → “Count as Meridian direct”).</b>':'')+(st.ok===0?' — <b>every row is excluded for one reason: the column matching is probably wrong. Remove the Meridian data on the Data page and load the file again, leaving “Unit of the quantity” at “— not in file —” with KG chosen; the preview stops a matching under which no row passes.</b>':'')+'</div>':'<div class="mt-ex">No excluded Trade rows in these dates.</div>';
  var body;
  if(view==="combined"){var C=mtCombined(),showP=lsGet("of_mt_prods","1")!=="0",pc=function(v,tag){return v==null?"—":fmtPct(v,1)+(tag||"");},
      kg=function(v){return v==null?"—":fmtKg(v);},
      row=function(nm,src,x,basis,cls,tag){return '<tr'+(cls?' class="'+cls+'"':'')+'><td style="text-align:left">'+esc(nm)+'</td><td style="text-align:left">'+esc(src)+'</td><td>'+kg(x.f)+'</td><td>'+kg(x.a)+'</td><td>'+kg(x.cdp)+'</td><td>'+pc(x.fulfil,tag)+'</td><td>'+pc(x.cov,tag)+'</td><td style="text-align:left">'+esc(basis)+'</td></tr>';},
      dets=function(x,which){if(!x.det&&!(which==="cb"&&x.tr&&x.nq))return "";var cmb=which==="cb"&&!!x.tr,tot=which==="cb"?x.cb.a:x.nq.a,h=""; /* v2.3: the product's dispatch by item Source (and its proxy in the combined block) */
        (x.det||[]).forEach(function(d){h+=row(mtDetName(x,d.src),mtDetSrc(d.src),{f:d.f,a:d.a,cdp:null,fulfil:null,cov:null},mtDetBasis(d.a,tot,cmb),"mt-det");});
        if(which==="cb"&&x.tr&&x.nq)h+=row(x.p+" · Meridian proxy (supplier-direct)","Trade/Imports (supplier-direct)",{f:x.px,a:x.px,cdp:x.px,fulfil:null,cov:null},mtProxyBasis(x.px,tot),"mt-det");return h;},
      subs=function(which){if(!showP)return "";return C.prods.filter(function(x){return which==="nq"?!!x.nq:which==="tr"?!!x.tr:true;}).map(function(x){ /* v2.2: one row per product under its population */
        return which==="nq"?row(x.p,x.src,x.nq,"Observed","mt-sub")+dets(x,"nq"):which==="tr"?row(x.p,x.src,x.tr,"1:1 proxy — modeled","mt-sub"," (modeled)"):row(x.p,x.src,x.cb,x.tr?(x.nq?"Observed + proxy":"Proxy only — modeled"):"Observed","mt-sub",x.tr?" (incl. proxy)":"")+dets(x,"cb");}).join("");};
    body='<div class="tblwrap"><table class="mx mt-cmb"><thead><tr><th style="text-align:left">Population</th><th style="text-align:left">Source</th><th>Daily FC KG</th><th>Dispatch KG</th><th>CDP KG</th><th>Daily Fulfillment</th><th>Monthly Fulfillment</th><th style="text-align:left">Basis</th></tr></thead><tbody>'+
      row("TAKWEEN operational (Ledgra)",C.mix.nq,C.nq,"Observed: Daily FC, Dispatch and CDP from Ledgra (the workbook)","mt-pop")+subs("nq")+row("Trade direct (Meridian)",C.mix.tr,C.tr,"1:1 reporting proxy — modeled, not transaction-verified","mt-pop"," (modeled)")+subs("tr")+row("Combined management (includes Trade proxy values)",C.mix.cb,C.cb,"Weighted: numerators and denominators added, never percentages averaged","tot mt-pop"," (incl. proxy)")+subs("cb")+'</tbody></table></div>'+
      '<div class="frow" style="margin-top:6px"><button type="button" class="btn" data-mtp="toggle">'+(showP?"Hide products":"Show products")+'</button></div>'+
      '<p class="mt-note">Combined Daily Fulfillment = 1 − the workbook’s deviation ÷ (workbook Daily FC + Trade proxy KG): the proxy adds no deviation. Combined Monthly Fulfillment = (Dispatch + proxy) ÷ (CDP + proxy).'+(C.std?'':' With a customised or clamped Fulfillment formula the combined percentages are not calculated.')+' The TAKWEEN operational figures above and every KPI elsewhere exclude the Trade proxy. Each product row uses the same formulas on that product alone'+(C.perOk||!C.std?'':'; with the deviation level “Whole selection” the product percentages are not shown, because the products’ deviations do not add up to the total')+'; the Source is the item master’s group (Orvex, from both sources, is one product), and the Source cell of a population row is the mix of its Daily FC. A product whose Meridian credits exceed its sales keeps a negative proxy row without a percentage. Under a product whose items carry more than one item Source — Orvex, filled from both, or a product with items the item master does not name or leaves blank — the “items” rows show what those items forecast and dispatch, by item Source, with their share of the product’s Dispatch (in the combined block, of its Dispatch including the proxy) — information only: the fulfillment is one figure per product and is never split by Source.</p>';}
  else body='<div class="tblwrap"><table class="mx mt-tbl"><thead><tr><th style="text-align:left">Month</th><th style="text-align:left">Product</th><th style="text-align:left">Source</th><th>Actual Meridian Sales KG</th><th>Reported CDP Proxy KG</th><th>Reported DF Proxy KG</th><th>Reported Dispatch Proxy KG</th><th>Modeled Monthly Coverage %</th><th style="text-align:left">Evidence Basis</th></tr></thead><tbody>'+
    (M.length?M.map(function(g){return '<tr><td style="text-align:left">'+esc(mtYm(g.ym))+'</td><td style="text-align:left">'+esc(g.p)+'</td><td style="text-align:left">'+esc(g.src)+'</td><td>'+fmtKg(g.kg)+(g.cr?'<span class="mt-cr"> incl. '+fmtKg(g.cr)+' credits</span>':'')+'</td><td>'+fmtKg(g.cdp)+'</td><td>'+fmtKg(g.df)+'</td><td>'+fmtKg(g.disp)+'</td><td>'+(g.cov==null?"—":fmtPct(g.cov,1)+" (modeled)")+'</td><td style="text-align:left">'+esc(MT_BASIS.evid)+'</td></tr>';}).join(""):'<tr><td colspan="9">No eligible Trade sales in these dates.</td></tr>')+
    '<tr class="tot"><td style="text-align:left" colspan="3">Total eligible</td><td>'+fmtKg(st.okKg)+'</td><td>'+fmtKg(st.okKg)+'</td><td>'+fmtKg(st.okKg)+'</td><td>'+fmtKg(st.okKg)+'</td><td>'+(st.okKg>0?"100.0% (modeled)":"—")+'</td><td></td></tr></tbody></table></div>';
  var out=mtOutside(),und=mtRows().filter(function(r){return !r.d;}).length;return sw+note+body+exb+(out?'<p class="mt-note">'+out+' Meridian row'+(out===1?" falls":"s fall")+' outside the selected dates or slicers'+(und?' ('+und+' without a valid date, listed on the Data page)':'')+'; widen them to see those rows.</p>':'')+mtOutsideHtml();}
function mtWireSummary(el){el.querySelectorAll("[data-mtv]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_mt_view",b.getAttribute("data-mtv"));renderPage(true);});});
  el.querySelectorAll("[data-mtp]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_mt_prods",lsGet("of_mt_prods","1")==="0"?"1":"0");renderPage(true);});});}
/* v2.2: the combined view by product as a sheet of the full report */
function mtCombinedSheet(sl){var C=mtCombined(sl),p=function(v){return v==null||!isFinite(v)?"":v;},n=function(v){return Math.round(v||0)||0;},out=[["Population","Product","Source","Daily FC KG","Dispatch KG","CDP KG","Daily Fulfillment","Monthly Fulfillment","Basis"]];
  var line=function(pop,prod,src,x,basis){out.push([pop,prod,src,n(x.f),n(x.a),n(x.cdp),p(x.fulfil),p(x.cov),basis]);};
  var dets=function(pop,x,tot,cmb){(x.det||[]).forEach(function(d){out.push([pop,mtDetName(x,d.src),mtDetSrc(d.src),n(d.f),n(d.a),"","","",mtDetBasis(d.a,tot,cmb)]);});};
  line("TAKWEEN operational (Ledgra)","All products",C.mix.nq,C.nq,"Observed");C.prods.forEach(function(x){if(x.nq){line("TAKWEEN operational",x.p,x.src,x.nq,"Observed");dets("TAKWEEN operational",x,x.nq.a,false);}});
  line("Trade direct (Meridian)","All products",C.mix.tr,C.tr,"1:1 reporting proxy — modeled, not transaction-verified");C.prods.forEach(function(x){if(x.tr)line("Trade direct (Meridian)",x.p,x.src,x.tr,"1:1 proxy — modeled");});
  line("Combined management (includes Trade proxy values)","All products",C.mix.cb,C.cb,"Weighted: numerators and denominators added, never percentages averaged");C.prods.forEach(function(x){line("Combined management",x.p,x.src,x.cb,x.tr?(x.nq?"Observed + proxy":"Proxy only — modeled"):"Observed");dets("Combined management",x,x.cb.a,!!x.tr);
    if(x.tr&&x.nq)out.push(["Combined management",x.p+" · Meridian proxy (supplier-direct)","Trade/Imports (supplier-direct)",n(x.px),n(x.px),n(x.px),"","",mtProxyBasis(x.px,x.cb.a)]);});
  return out;}
var _pgSummaryMT=pgSummary;pgSummary=function(el){_pgSummaryMT(el);try{var w=document.createElement("div");
  w.innerHTML='<div class="grid mt-grid">'+visual(12,"Trade direct sales (Meridian) — supplier-direct, 1:1 reporting proxy",metaFor(slice()),mtSummaryHtml(),note(MT_NOTE))+'</div>';
  el.appendChild(w.firstChild);mtWireSummary(el);}catch(e){console.error(e);}}; /* below the TAKWEEN tables, never mixed into them */

/* ---------- the Data page: the Meridian Trade Sales Master box ---------- */
/* v3.0.4: each product in the Meridian file — its lines, its invoice dates, what is counted and why the rest is not */
function mtProdStatus(){var G=Object.create(null);mtRows().forEach(function(r){var p=r.p||"(no product)",g=G[p]||(G[p]={p:p,n:0,ok:0,kg:0,why:Object.create(null),first:"",last:""});g.n++;
    if(r.ok){g.ok++;g.kg+=r.kg;}else g.why[r.why]=(g.why[r.why]||0)+1;if(r.d){if(!g.first||r.d<g.first)g.first=r.d;if(!g.last||r.d>g.last)g.last=r.d;}});
  return Object.keys(G).map(function(k){var g=G[k];g.forced=mtForced(g.p);g.canForce=g.forced||!!(g.why.takween||g.why.nosrc);return g;}).sort(function(a,b){return b.n-a.n||(a.p<b.p?-1:1);});}
function mtProdStatusHtml(){var P=mtProdStatus(),ed=can("settings");if(!P.length)return "";
  return '<div class="tblwrap"><table class="mx mt-prods"><caption style="text-align:left;font-weight:600;padding:6px 0">By product — what is counted, and why the rest is not</caption><thead><tr><th style="text-align:left">Product</th><th>Lines</th><th style="text-align:left">Invoice dates</th><th>Counted lines</th><th>Counted KG</th><th style="text-align:left">Not counted</th><th style="text-align:left">Count as Meridian direct</th></tr></thead><tbody>'+
    P.map(function(g){var why=Object.keys(g.why).map(function(k){return MT_WHY[k]+": "+g.why[k];}).join(" · ");
      var box=g.canForce?(ed?'<label class="lblchk"><input type="checkbox" data-mtforce="'+esc(g.p)+'"'+(g.forced?' checked':'')+'> '+(g.forced?"Counted by choice":"Count it")+'</label>':(g.forced?"Counted by choice":"—")):"—";
      return '<tr data-mtp="'+esc(g.p)+'"><td style="text-align:left"><b>'+esc(g.p)+'</b></td><td>'+fmtKg(g.n)+'</td><td style="text-align:left">'+esc(g.first?(dLabel(g.first)+(g.last!==g.first?" – "+dLabel(g.last):"")):"—")+'</td><td>'+fmtKg(g.ok)+'</td><td>'+esc(fmtKg(g.kg))+'</td><td style="text-align:left'+(why?';color:var(--bad)':'')+'">'+esc(why||"—")+'</td><td style="text-align:left">'+box+'</td></tr>';}).join("")+'</tbody></table></div>'+
    '<p class="mt-note">A product the item master’s Source marks TAKWEEN, or one with no Source yet that Ledgra also carries, is not counted, so a TAKWEEN own product is never counted twice. If it is sold from the Meridian application, tick “Count it”: its lines are counted as Meridian direct sales (the row checks and the same-sale check still apply). The choice is saved with the settings and written to the audit log. The pages read the Meridian lines inside their dates: a product counted here but missing on a page usually has its invoices outside the page’s dates.</p>';}
function mtCardHtml(){var imp=can("import"),ex=can("export"),rm=can("remove"),all=mtRows(),st=mtStats(all);
  var h='<p class="mt-note">Supplier-direct Trade/Imports sales (Celtra, Varnia and other Trade products) from the Meridian sales extract. They appear in the Overall Summary as a labelled 1:1 reporting proxy, never in the Daily FC, Dispatch, CDP or any KPI. '+esc(MT_NOTE)+'</p>';
  if(!S.mt||!S.mt.rows.length)h+='<div class="note-box mt-empty"><b>Awaiting Meridian sample data/mapping.</b> Load the Meridian Trade sales file (one invoice line per row). You match its columns once; the choice is remembered for files with the same headers.</div>';
  else{h+='<div class="tblwrap"><table class="mx mt-files"><thead><tr><th style="text-align:left">File</th><th>Rows imported</th><th>Already imported (skipped)</th><th>Identical lines kept</th><th style="text-align:left">Loaded</th></tr></thead><tbody>'+S.mt.files.map(function(f){return '<tr><td style="text-align:left">'+esc(f.name)+'</td><td>'+fmtKg(f.rows)+'</td><td>'+fmtKg(f.dup)+'</td><td>'+fmtKg(f.same||0)+'</td><td style="text-align:left">'+esc(new Date(f.at).toLocaleString())+(f.by?" · "+esc(f.by):"")+'</td></tr>';}).join("")+'</tbody></table></div>'+
    '<div class="watch"><div class="w b"><span class="dot"></span><span><b>Eligible</b> — '+fmtKg(st.ok)+' rows, '+esc(fmtKg(st.okKg))+' KG net ('+esc(fmtKg(st.crKg))+' KG of credits netted); '+esc(st.months.map(mtYm).join(", "))+'; '+esc(st.prods.join(", "))+'.</span></div>'+
    (st.exN?'<div class="w r"><span class="dot"></span><span><b>Unmapped / Excluded Trade</b> — '+st.exN+' rows, '+esc(fmtKg(st.exKg))+' KG: '+Object.keys(st.ex).map(function(k){var ps=mtWhyProds(st.ex[k]);return esc(mtWhyTxt(k,st))+" "+st.ex[k].n+(ps?" ("+esc(ps)+")":"");}).join(" · ")+'.'+(st.ok===0?' <b>Every row is excluded for one reason, so the column matching is probably wrong: remove the Meridian data and load the file again, leaving “Unit of the quantity” at “— not in file —” with KG chosen.</b>':'')+'</span></div>':'')+'</div>'+
    mtProdStatusHtml()+
    '<p class="mt-note">Actual source records not connected: when independent CDP, Daily FC and Dispatch arrive for a product-month, they will replace its proxy (documented precedence), never add to it.</p>'+
    (S.mt.rows.some(function(r){return !r.x3;})?'<p class="mt-note"><b>Some rows were imported before v3.0.3</b> and carry no depot or size group, so the depot, size and product-group slicers leave them out. Load the same Meridian file again: its rows are recognised as already imported and get those fields, with nothing added twice.</p>':'');}
  /* v3.0.3: how Meridian rows of a product Ledgra also carries are treated — shown to everyone, changed by those who change the settings */
  var ovm=mtOvMode(),ovT={sale:"Count them — only the very same sale in Ledgra’s Dispatch is held back",month:"Set them aside — counted once, in Ledgra (the v2.0 rule)"};
  h+='<div class="frow" style="margin-top:10px"><div class="fld" style="width:min(100%,640px)"><label for="mtOv">Meridian rows of a product Ledgra also carries in that month</label>'+(can("settings")?'<select id="mtOv" style="width:100%;max-width:100%">'+["sale","month"].map(function(k){return '<option value="'+k+'"'+(ovm===k?' selected':'')+'>'+esc(ovT[k])+'</option>';}).join("")+'</select>':'<div class="mt-note" id="mtOvTxt">'+esc(ovT[ovm])+'</div>')+'</div></div><p class="mt-note">Meridian direct sales are sold from the Meridian application and never pass through Ledgra’s Dispatch, so by default they count even when Ledgra carries the same product that month; a line is held back only when the same product, day, customer code and KG is in Ledgra’s Dispatch.</p>';
  h+='<div class="frow" style="margin-top:10px">'+(imp?'<button class="btn pri" id="mtLoad" type="button">Load Meridian Trade sales file</button><input type="file" id="mtFile" accept=".xlsx,.xlsm,.xls,.csv" hidden>':'')+
    (S.mt&&S.mt.rows.length&&ex?'<button class="btn" id="mtRec" type="button">Download the reconciliation (Excel)</button>':'')+(S.mt&&S.mt.rows.length&&rm?'<button class="btn danger" id="mtDel" type="button">Remove Meridian data</button>':'')+'</div>';
  return h;}
var _pgDataMT=pgData;pgData=function(el){_pgDataMT(el);try{var grid=el.querySelector(".grid");if(!grid)return;var w=document.createElement("div");w.innerHTML=visual(12,"Meridian Trade Sales Master (supplier-direct Trade sales)","",mtCardHtml(),"");
  var cm=Array.prototype.filter.call(grid.querySelectorAll("section"),function(s){return /^Customer master/.test((s.querySelector(".vt h3")||{}).textContent||"");})[0];grid.insertBefore(w.firstChild,cm?cm.nextSibling:grid.children[3]||null);
  var b=document.getElementById("mtLoad"),fi=document.getElementById("mtFile");if(b&&fi){b.addEventListener("click",function(){fi.value="";fi.click();});fi.addEventListener("change",function(){if(fi.files[0])mtRead(fi.files[0]);});}
  var rc=document.getElementById("mtRec");if(rc)rc.addEventListener("click",function(){mtXlsx();});
  el.querySelectorAll("[data-mtforce]").forEach(function(cb){cb.addEventListener("change",function(){if(!can("settings"))return;var p=cb.getAttribute("data-mtforce"),L=mtForceList().filter(function(x){return x!==p;});if(cb.checked)L.push(p);
    S.settings.mtForce=L.sort();MT_MEMO.k="";saveSettings().catch(function(){});audit("Settings","Meridian: "+p+(cb.checked?" counted as Meridian direct sales by choice":" no longer counted by choice"));
    toast(cb.checked?p+" is counted as Meridian direct sales.":p+" follows the item master’s Source again.");renderPage(true);});}); /* v3.0.4 */
  var ov=document.getElementById("mtOv");if(ov)ov.addEventListener("change",function(){if(!can("settings"))return;S.settings.mtOverlap=ov.value==="month"?"month":"sale";MT_MEMO.k="";saveSettings().catch(function(){});
    audit("Settings","Meridian rows of a product Ledgra also carries: "+(S.settings.mtOverlap==="month"?"set aside (counted once, in Ledgra)":"counted (only the same sale is held back)"));toast("Saved: Meridian rows of a product Ledgra also carries are "+(S.settings.mtOverlap==="month"?"set aside.":"counted."));renderPage(true);});
  var dl=document.getElementById("mtDel");if(dl)dl.addEventListener("click",function(){if(!confirm("Remove the Meridian Trade sales? The Trade direct sales disappear from the Overall Summary (undo is available). The TAKWEEN figures do not change."))return;snapshotForUndo("remove Meridian Trade sales");S.mt=null;MT_MEMO.k="";persist("Remove Meridian Trade sales","");renderPage();});}catch(e){console.error(e);}};
function mtRead(file){if(!can("import")){toast("Your role can't load data.",true);return;}var rd=new FileReader();rd.onload=function(){var u8=new Uint8Array(rd.result);
  (typeof bxMeridianBytes==="function"?bxMeridianBytes(file.name,u8):Promise.resolve(u8)).then(function(b){var g=parseGeneric(file.name,b);g.hash=mtHashBytes(u8);mtMapDialog(g);}) /* v3.0.6: a large file is read piece by piece first (45_bigxlsx.js) */
    .catch(function(e){syncMsg("");toast((e&&e.message)||"This file couldn't be read.",true);});};rd.readAsArrayBuffer(file);}
function mtMapKey(H){return "of_mt_map_"+mtHash(H.join("|").toLowerCase());}
function mtMapDialog(g){var saved=lsGet(mtMapKey(g.headers),null),auto=autoMap(g.headers.map(mtHdr),MT_FIELDS),m=auto,unit=saved&&saved.unit||"KG",again=S.mt&&S.mt.files.some(function(f){return f.hash===g.hash;});
  if(saved&&saved.map){var known=Array.isArray(saved.keys)?saved.keys:MT_FIELDS.map(function(f){return f.k;}).filter(function(k){return MT_NEWK.indexOf(k)<0;});m=Object.assign({},saved.map);
    MT_FIELDS.forEach(function(f){if(known.indexOf(f.k)<0&&m[f.k]==null&&auto[f.k]!=null)m[f.k]=auto[f.k];});} /* v3.0.3: a remembered matching keeps its choices and gets the new fields */
  var ex=function(i){var r=g.rows[0]||[];return i==null?"":cs(r[i]);};
  var body='<div class="note-box">'+esc(g.name)+' · sheet “'+esc(g.sheet)+'” · '+fmtKg(g.rows.length)+' rows. Match each field to a column. Prices and amounts are not imported: the KG proxy does not need them.'+(again?' <b>This file was imported before: its rows will be skipped as duplicates.</b>':'')+'</div>'+
    '<div class="tblwrap"><table class="mx mt-map"><thead><tr><th style="text-align:left">Field</th><th style="text-align:left">Column in your file</th><th style="text-align:left">Example</th></tr></thead><tbody>'+MT_FIELDS.map(function(f){return '<tr><td style="text-align:left">'+esc(f.label)+(f.req?' <b style="color:var(--bad)">*</b>':'')+'</td><td style="text-align:left"><select data-mtk="'+f.k+'"><option value="">— not in file —</option>'+
      g.headers.map(function(h,i){return h?'<option value="'+i+'"'+(m[f.k]===i?' selected':'')+'>'+esc(h)+'</option>':'';}).join("")+'</select></td><td style="text-align:left;color:var(--sub)">'+esc(ex(m[f.k]))+'</td></tr>';}).join("")+'</tbody></table></div>'+
    '<div class="frow" style="margin-top:10px"><div class="fld"><label>The quantity is in (when the file has no unit column)</label><select id="mtUnit"><option value="KG"'+(unit==="KG"?" selected":"")+'>KG</option><option value="CTN"'+(unit==="CTN"?" selected":"")+'>Cartons</option><option value="PCS"'+(unit==="PCS"?" selected":"")+'>Pieces</option></select></div></div>'+
    '<div class="vnote">Cartons or pieces have no known conversion to KG, so such rows stay in the excluded bucket. Credits (negative quantities) are netted into the month of their own invoice date.</div><div id="mtPrev" class="mt-prev"></div>';
  var read=function(back){var map={};back.querySelectorAll("[data-mtk]").forEach(function(s){if(s.value!=="")map[s.getAttribute("data-mtk")]=+s.value;});return {map:map,unit:(back.querySelector("#mtUnit")||{}).value||"KG"};};
  /* a matching under which no row can pass is a matching error, not data: say which choice to change, and never import it */
  var gWhy="";  /* why the last guard refused: "unit" when the unit field or choice excluded every row (the only refusal that repairs the remembered matching) */
  var guard=function(B,o){var bad={};gWhy="";B.rows.forEach(function(r){if(r.bad)bad[r.bad]=(bad[r.bad]||0)+1;});var n=B.rows.length;if(!n&&B.dup&&B.ref&&B.ref.length)return ""; /* v3.0.3: an earlier import gets its new fields */if(!n)return B.dup?"Nothing to import: every row of this file was already imported ("+B.dup+" rows skipped as duplicates).":"The file has no rows to import.";
    var okN=B.rows.filter(function(r){return !r.bad;}).length;if(okN>0)return "";
    if(bad.unit){gWhy="unit";var u={};B.rows.forEach(function(r){if(r.u)u[r.u]=1;});var us=Object.keys(u).slice(0,3).map(function(x){return "‘"+x+"’";}).join(", "),colHas=o.map.unit!=null&&g.rows.some(function(r){return cs(r[o.map.unit]);});
      return colHas?"No row passes: the field “Unit of the quantity” points at the column “"+g.headers[o.map.unit]+"”, whose values ("+us+") are not units. If the file has no unit column, set that field to “— not in file —” and choose the unit below."+(o.unit!=="KG"?" The unit below is also set to "+(o.unit==="CTN"?"Cartons":"Pieces")+": choose KG for a kilogram quantity.":""):"No row passes: you chose "+(o.unit==="CTN"?"Cartons":"Pieces")+" as the unit, and no conversion to KG is known. If the quantity column is kilograms, choose KG.";}
    if(bad.date)return "No row passes: the invoice date column “"+g.headers[o.map.date]+"” holds no readable dates. Point the date field at the invoice or posting date.";
    if(bad.qty||bad.zero)return "No row passes: the quantity column “"+g.headers[o.map.qty]+"” holds no usable numbers. Point it at the net KG (Weight).";
    if(bad.prod)return "No row passes: no product could be recognised. Point the Product field at the product column (or the item code at a code the item master knows).";
    if(bad.cust)return "No row passes: the customer code column is empty. Point it at the customer code.";
    return "No row passes the checks ("+Object.keys(bad).map(function(k){return MT_WHY[k]+": "+bad[k];}).join("; ")+").";};
  var md=modal("Meridian Trade sales — match the columns",body,[{label:"Cancel"},{label:"Preview",onClick:function(back){var o=read(back),miss=MT_FIELDS.filter(function(f){return f.req&&o.map[f.k]==null;});if(miss.length){toast("Please match: "+miss.map(function(f){return f.label;}).join(", "),true);return false;}
      var B=mtBuild(g,o.map,{unit:o.unit}),bad={},us={};B.rows.forEach(function(r){if(r.bad)bad[r.bad]=(bad[r.bad]||0)+1;if(r.u)us[r.u]=1;});var ok=B.rows.filter(function(r){return !r.bad;}),kg=ok.reduce(function(a,r){return a+r.kg;},0),gd=guard(B,o),ut=Object.keys(us).slice(0,3).map(function(x){return "‘"+x+"’";}).join(", ");
      var warn=!gd&&bad.unit&&bad.unit>B.rows.length/2?"Most rows fail the unit check"+(o.map.unit!=null?" (the column “"+g.headers[o.map.unit]+"” holds "+ut+")":" (the unit chosen below)")+": check that field before importing.":"";
      back.querySelector("#mtPrev").innerHTML=(gd?'<div class="watch"><div class="w r"><span class="dot"></span><span><b>Stopped.</b> '+esc(gd)+'</span></div></div>':'')+(warn?'<div class="watch"><div class="w r"><span class="dot"></span><span>'+esc(warn)+'</span></div></div>':'')+'<div class="watch"><div class="w b"><span class="dot"></span><span><b>'+fmtKg(ok.length)+'</b> rows pass the checks, '+esc(fmtKg(kg))+' KG net.</span></div>'+(Object.keys(bad).length?'<div class="w r"><span class="dot"></span><span>'+Object.keys(bad).map(function(k){return esc(MT_WHY[k])+(k==="unit"&&ut?": "+esc(ut):"")+": "+bad[k];}).join(" · ")+'</span></div>':'')+(B.dup?'<div class="w r"><span class="dot"></span><span>Rows already imported from an earlier file: '+B.dup+' (skipped)'+(B.ref&&B.ref.length?'; '+B.ref.length+' of them, imported before v3.0.3, get their depot, size group, product group and channel region from this file':'')+'.</span></div>':'')+(B.same?'<div class="w r"><span class="dot"></span><span>Identical lines inside this file: '+B.same+' (kept and counted; the file has no line number).</span></div>':'')+'</div>'+'<p class="mt-note">'+esc(mtOvMode()==="month"?"Rows from product-months Ledgra (the workbook) already carries, and TAKWEEN own products, are set aside after the import (source ownership).":"TAKWEEN own products, and a line whose very same sale is in Ledgra’s Dispatch (product, day, customer code and KG), are set aside after the import. Meridian direct sales of a product Ledgra also carries are counted: they never pass through Ledgra’s Dispatch.")+'</p>';return false;}},
    {label:"Import",pri:true,onClick:function(back){var o=read(back),miss=MT_FIELDS.filter(function(f){return f.req&&o.map[f.k]==null;});if(miss.length){toast("Please match: "+miss.map(function(f){return f.label;}).join(", "),true);return false;}
      var B=mtBuild(g,o.map,{unit:o.unit}),gd=guard(B,o);if(gd){toast(gd,true);var pvEl=back.querySelector("#mtPrev");if(pvEl)pvEl.innerHTML='<div class="watch"><div class="w r"><span class="dot"></span><span><b>Not imported.</b> '+esc(gd)+'</span></div></div>';
        if(gWhy==="unit"){var sv=lsGet(mtMapKey(g.headers),null);if(sv&&sv.map&&(sv.map.unit!=null||sv.unit!=="KG")){delete sv.map.unit;sv.unit="KG";lsSet(mtMapKey(g.headers),sv);}} /* only a unit refusal repairs the memory: a remembered wrong unit (v2.0.0) is forgotten, so the next load opens right; a duplicate refusal leaves a good matching alone */
        return false;}
      lsSet(mtMapKey(g.headers),{map:o.map,unit:o.unit,keys:MT_FIELDS.map(function(f){return f.k;})});snapshotForUndo("import Meridian Trade sales");
      if(!S.mt)S.mt={v:1,files:[],rows:[]};S.mt.files.push({name:g.name,hash:g.hash,rows:B.rows.length,dup:B.dup,same:B.same,upd:B.ref.length,at:Date.now(),by:S.user&&S.user.u?S.user.u:(typeof S.user==="string"?S.user:""),unit:o.unit});
      B.ref.forEach(function(x){var a=x[0],b=x[1];a.dr=b.dr;a.sg=b.sg;a.g=b.g;a.crg=b.crg;a.x3=1;}); /* the same rows as before, with the fields v3.0.3 adds */
      Array.prototype.push.apply(S.mt.rows,B.rows);S.mt.v=(S.mt.v||0)+1;MT_MEMO.k="";persist("Import Meridian Trade sales",g.name+" · "+B.rows.length+" rows, "+B.dup+" already imported"+(B.ref.length?" ("+B.ref.length+" given depot and size group)":"")+", "+B.same+" identical lines kept");renderPage();}}]);
  return md;}
/* ---------- the reconciliation workbook: every row, the exceptions, the overlap and the monthly proxies ---------- */
function mtSheets(){var all=mtRows(),st=mtStats(all),M=mtMonthly(all),bas=[MT_BASIS.src,MT_BASIS.proc,MT_BASIS.basis,MT_BASIS.evid];
  var sum=[["Meridian Trade Sales Master — reconciliation",""],["Note",MT_NOTE],["Source",MT_BASIS.src],["Channel / process",MT_BASIS.proc],["Measurement basis",MT_BASIS.basis],["Evidence status",MT_BASIS.evid],["Actual source records","not connected"],[],
    ["Rows imported",all.length],["Eligible rows",st.ok],["Eligible KG, net (= Reported CDP proxy = Reported DF proxy = Reported Dispatch proxy)",Math.round(st.okKg*10)/10],["of which credits (KG)",Math.round(st.crKg*10)/10],["Excluded rows",st.exN],["Excluded KG",Math.round(st.exKg*10)/10]];
  Object.keys(st.ex).forEach(function(k){sum.push(["Excluded — "+mtWhyTxt(k,st),st.ex[k].n+" rows, "+Math.round(st.ex[k].kg*10)/10+" KG"]);});
  var impKg=all.reduce(function(a,r){return a+(r.kg||0);},0);sum.push(["Check: rows imported = eligible + excluded",all.length===st.ok+st.exN?"✓ "+all.length+" = "+st.ok+" + "+st.exN:"✗"],["Check: KG imported = eligible + excluded",Math.abs(impKg-(st.okKg+st.exKg))<0.05?"✓ "+Math.round(impKg*10)/10+" = "+Math.round(st.okKg*10)/10+" + "+Math.round(st.exKg*10)/10:"✗"],["Check: eligible KG = each proxy (monthly table)",Math.abs(M.reduce(function(a,g){return a+g.kg;},0)-st.okKg)<0.05?"✓":"✗"]);
  var mon=[["Month","Product","Source","Actual Meridian Sales KG","Reported CDP Proxy KG","Reported DF Proxy KG","Reported Dispatch Proxy KG","Modeled Monthly Coverage %","Credits KG","Rows","Evidence Basis"]].concat(M.map(function(g){return [mtYm(g.ym),g.p,g.src,Math.round(g.kg*10)/10,Math.round(g.cdp*10)/10,Math.round(g.df*10)/10,Math.round(g.disp*10)/10,g.cov==null?"—":fmtPct(g.cov,1)+" (modeled)",Math.round(g.cr*10)/10,g.n,MT_BASIS.evid];}));
  var head=["File row","Invoice date","Month","Invoice","Sales order","Order status","Item","Description","Product","Size","Customer code","Customer","Channel","Region","KG","Eligible","Reason","Source","Basis","Evidence","Depot","Size group","Product group","Channel region"];
  var line=function(r){return [r.n,r.d,r.ym,r.inv,r.so,r.sost,r.sku,r.desc,r.p,r.s,r.bp,r.cust,r.ch,r.rg,r.kg,r.ok?"yes":"no",r.ok?"":MT_WHY[r.why]+(r.why==="unit"&&r.u?": "+r.u:""),bas[0],bas[2],bas[3],r.x3?mtDim(r,"dp"):"",r.x3?r.sg:"",r.x3?r.g:"",r.x3?r.crg:""];};
  var ov={};all.forEach(function(r){if(r.why==="overlap"||r.why==="dupsale"){var k=r.ym+"|"+r.p+"|"+r.why,x=ov[k]||(ov[k]={ym:r.ym,p:r.p,w:r.why,n:0,kg:0});x.n++;x.kg+=r.kg;}});
  return [["Summary",sum],["Monthly proxy",mon],["Rows",[head].concat(all.map(line))],["Exceptions",[head].concat(all.filter(function(r){return !r.ok;}).map(line))],
    ["Overlap with workbook",[["Month","Product","Meridian rows","KG","Rule"]].concat(Object.keys(ov).map(function(k){var x=ov[k];return [mtYm(x.ym),x.p,x.n,Math.round(x.kg*10)/10,x.w==="dupsale"?"The same sale is in Ledgra’s Dispatch (product, day, customer code and KG): counted once, in the operational figures":"Ledgra (the workbook) carries this product-month: counted once, in the operational figures"];}))],
    ["Files",[["File","Hash","Rows imported","Already imported (skipped)","Identical lines kept","Unit","Loaded","By"]].concat((S.mt?S.mt.files:[]).map(function(f){return [f.name,f.hash,f.rows,f.dup,f.same||0,f.unit,new Date(f.at).toISOString(),f.by||""];}))]];}
function mtXlsx(){if(!can("export"))return false;if(!window.XLSX||!S.mt){toast("Nothing to export.",true);return false;}var wb=XLSX.utils.book_new(),used={};mtSheets().forEach(function(s){xlAdd(wb,used,s[0],s[1]);});
  saveBlob("Meridian_Trade_reconciliation.xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export","Meridian Trade reconciliation (.xlsx)");toast("Reconciliation downloaded.");return true;}
/* the full Excel report gets the Trade direct sales, labelled, when they are loaded */
var _extraSheetsMT=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsMT(wb,sl,byDims,add);if(!S.mt||!S.mt.rows.length)return;var M=mtMonthly(mtSlice(sl));add("Combined by product (Meridian)",mtCombinedSheet(sl),[6,7]);
  add("Trade direct (Meridian)",[["Note: "+MT_NOTE,"","","","","","","",""],["Month","Product","Source","Actual Meridian Sales KG","Reported CDP Proxy KG","Reported DF Proxy KG","Reported Dispatch Proxy KG","Modeled Monthly Coverage %","Evidence Basis"]].concat(M.map(function(g){return [mtYm(g.ym),g.p,g.src,Math.round(g.kg),Math.round(g.cdp),Math.round(g.df),Math.round(g.disp),g.cov==null?"—":"100.0% (modeled)",MT_BASIS.evid];})));};
/* ---------- saved with the data, under the same limits, undo and backups ---------- */
/* what is loaded from a file is rebuilt field by field, as the stand-up's suClean does */
function mtClean(o){if(!o||typeof o!=="object"||!Array.isArray(o.rows)||!o.rows.length)return null;var s=function(v,n){return v==null?"":String(v).slice(0,n||120);},num=function(v){return typeof v==="number"&&isFinite(v)?v:null;},out={v:num(o.v)||1,files:[],rows:[]};
  (Array.isArray(o.files)?o.files:[]).slice(0,500).forEach(function(f){if(f&&typeof f==="object")out.files.push({name:s(f.name,200),hash:s(f.hash,64),rows:num(f.rows)||0,dup:num(f.dup)||0,same:num(f.same)||0,upd:num(f.upd)||0,at:num(f.at)||0,by:s(f.by,80),unit:s(f.unit,8)||"KG"});});
  o.rows.slice(0,500000).forEach(function(r){if(!r||typeof r!=="object")return;var d=s(r.d,10);if(d&&!/^\d{4}-\d\d-\d\d$/.test(d))d="";var kg=num(r.kg),bad=s(r.bad,12);if(bad&&!MT_WHY[bad])bad="qty";
    var row={n:num(r.n)||0,d:d,inv:s(r.inv,40),so:s(r.so,40),sost:s(r.sost,40),sku:s(r.sku,40),desc:s(r.desc,160),p:s(r.p,40),s:s(r.s,40),q:s(r.q,40),c:s(r.c,20),kg:kg,bp:s(r.bp,40),cust:s(r.cust,160),ch:s(r.ch,40),rg:s(r.rg,60),h:s(r.h,32),ym:d?d.slice(0,7):"",bad:bad};if(bad==="unit"&&r.u)row.u=s(r.u,20);
    if(r.x3===1){row.dr=s(r.dr,60);row.sg=s(r.sg,40);row.g=s(r.g,60);row.crg=s(r.crg,40);row.x3=1;}out.rows.push(row);});
  return out.rows.length?out:null;}
var _applyLoadedMT=applyLoaded;applyLoaded=function(obj){S.mt=mtClean(obj&&obj.mt);MT_MEMO.k="";_applyLoadedMT(obj);};
var _dataPayloadMT=dataPayload;dataPayload=function(){var o=_dataPayloadMT();if(S.mt&&S.mt.rows.length)o.mt=S.mt;return o;};
var _snapMT=snapshotForUndo;snapshotForUndo=function(label){_snapMT(label);S.undo.mt=S.mt?JSON.parse(JSON.stringify(S.mt)):null;};
var _undoMT=undoLast;undoLast=function(){var u=S.undo,ok=_undoMT();if(ok&&u&&("mt" in u)){S.mt=u.mt;MT_MEMO.k="";}return ok;};
/* a limited user's file carries only the Trade rows their limits allow (product, channel, customer) */
/* a limited user's file: only the Trade rows their limits allow; a limit the rows cannot be checked on (region, depot) carries none */
/* v3.0.3: product, channel, depot, size group, product group and channel region are checked row by row; a row imported
   before v3.0.3 has no depot or size group and is carried only under product and channel limits */
function mtScopeOk(sc){return function(r){for(var k in sc){var L=sc[k];if(!L||!L.length)continue;var v=k==="p"?r.p:k==="ch"?r.ch:MT_DIMS2.indexOf(k)>=0?mtDim(r,k):null;if(v==null)return false;if(L.indexOf(v)<0)return false;}return true;};}
var _scopedPayloadMT=scopedPayload;scopedPayload=function(sc){var keep=S.mt;try{if(keep){S.mt=Object.assign({},keep,{rows:keep.rows.filter(mtScopeOk(sc))});}return _scopedPayloadMT(sc);}finally{S.mt=keep;}};
/* v3.0.0 (independent review): a hosted copy applies a user's limits when the data is opened (scopeApply); the Trade rows
   follow the same rule there, so the Trend Explorer, its records and its exports never hold a row outside the limits */
var _scopeApplyMT=scopeApply;scopeApply=function(){_scopeApplyMT();var sc=S.scope;if(sc&&S.mt&&S.mt.rows){S.mt=Object.assign({},S.mt,{rows:S.mt.rows.filter(mtScopeOk(sc))});MT_MEMO.k="";}};
var _removeWhereMT=removeWhere;removeWhere=function(pred,label){var r=_removeWhereMT(pred,label);if(/all/i.test(String(label||""))&&!S.rows.length&&!S.sales.length&&!S.budget.length){S.mt=null;MT_MEMO.k="";}return r;}; /* "Clear all data" clears the Trade rows too */
var _renderPageMT=renderPage;renderPage=function(k){_renderPageMT(k);try{if(S.page==="summary"&&S.mt&&S.mt.rows&&S.mt.rows.length){var sl0=document.querySelector("#page .srcline");if(sl0)sl0.insertAdjacentHTML("beforeend"," <b>Trade direct (Meridian):</b> Meridian Trade Sales, supplier-direct, 1:1 reporting proxy (modeled, not transaction-verified).");}}catch(e){}};
