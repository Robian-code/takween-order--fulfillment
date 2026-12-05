/* ================= v3.0.0 · Trend Explorer page (Performance group, beside Trend) =================
   The UI on the engine in 46_trend.js. In order: the executive strip (fulfillment, attainment, dispatch, gaps, the
   reporting date of each source and the largest exception, each with a button to its detail), the controls (dates,
   Day / Week (Sat–Fri) / Month, a grouping and an optional second one, the measure, top N), a chart of the top N groups
   plus "Other", and a searchable, sortable, paged table of every group.
   One model: trxModel(sl) is built once per filter and control state, from the rows the dashboard's own slicers select
   (slice()), and the strip, the chart, the table and the export all read it. The dates are the dashboard's date filter
   (S.f.from / S.f.to), so the slicer bar, the chips and every other page show the same range. "Other" is recomputed from
   its own rows, never summed from groups; a measure the grouping cannot carry (CDP-based ones by customer) says why
   instead of showing a value. Nothing is sent anywhere. */
var TRX_MET=[{k:"fulfil",l:"Fulfillment",u:"pct",base:"f",cf:1},{k:"attain",l:"Attainment",u:"pct",base:"f",cf:1},{k:"a",l:"Dispatch",u:"kg",base:"a"},{k:"f",l:"Daily FC",u:"kg",base:"f"},
  {k:"short",l:"Shortfall",u:"kg",base:"short",na:1},{k:"over",l:"Oversupply",u:"kg",base:"over",na:1},{k:"cdp",l:"CDP",u:"kg",base:"cdp"},{k:"m",l:"Monthly FC",u:"kg",base:"m",mfc:1},
  {k:"fcacc",l:"FC accuracy",u:"pct",base:"cdp",cf:1},{k:"cov",l:"Monthly Fulfillment (Dispatch ÷ CDP)",u:"pct",base:"cdp"},{k:"bias",l:"Bias (Daily FC vs CDP)",u:"sgn",base:"cdp"},
  /* other sources, each through its own measure (46_trend.js): one grouping level; offered only when that data is loaded */
  {k:"sq",l:"Actual sales",u:"kg",base:"sq",src:"sales"},{k:"bach",l:"Budget achievement (sales ÷ budget)",u:"pct",base:"sq",src:"bud",cf:1},{k:"bq",l:"Budget",u:"kg",base:"bq",src:"bud",hide:1},
  {k:"mkg",l:"Meridian direct sales (Trade/Imports)",u:"kg",base:"mkg",src:"mt"}];
var TRX_GRAIN=[["day","Day"],["week","Week (Sat–Fri)"],["month","Month"]],TRX_NOUN={day:["day","days"],week:["week","weeks"],month:["month","months"]};
var TRX_DIM_ORDER=["p","c","xs","sku","s","g","bp","ch","rg","dp"],TRX_NS=[3,5,8],TRX_PAGE=25;
/* the table's fixed columns: the range's own measures for each group, then the selected measure by bucket */
var TRX_COLS=[["f","Daily FC KG"],["a","Dispatch KG"],["fulfil","Fulfillment"],["attain","Attainment"],["short","Shortfall KG"],["over","Oversupply KG"]];
var TRX={grain:"week",g1:"p",g2:"",met:"fulfil",n:5,cmp:"prev",q:"",sk:"f",sd:-1,pg:0,hl:""};
var TRX_M={k:"",v:null},TRX_EP=0; /* TRX_EP rises with every data change and every saved setting (review finding 1) */
/* v3.0.0 phase 5: the explorer's view (period, groupings, measure, top N) is kept in this browser like the other view
   preferences (of_*), so the page reopens on the same view; trxState() checks every stored value against its list */
var TRX_KEEP=["grain","g1","g2","met","n","cmp"];
(function(){var v=lsGet("of_trx",null);if(v&&typeof v==="object"&&!Array.isArray(v))TRX_KEEP.forEach(function(k){var x=v[k];if(k==="n"?typeof x==="number":typeof x==="string")TRX[k]=x;});})();
function trxSave(){var o={};TRX_KEEP.forEach(function(k){o[k]=TRX[k];});lsSet("of_trx",o);}
function trxMet(k){return TRX_MET.filter(function(m){return m.k===k;})[0]||TRX_MET[0];}
function trxHas(src){if(src==="sales")return !!(S.sales&&S.sales.length);if(src==="bud")return !!(S.sales&&S.sales.length&&S.budget&&S.budget.length&&useBudget());
  if(src==="mt")return !!(S.mt&&S.mt.rows&&S.mt.rows.length&&mtRows().some(function(r){return r.ok;}));return true;}
function trxMets(){return TRX_MET.filter(function(m){return !m.hide&&(!m.mfc||useMfc())&&trxHas(m.src);});}
function trxDims(){return TRX_DIM_ORDER.filter(function(d){return d!=="xs"||!!srcAttr();});}
function trxDimName(d){return d==="xs"?"Item source":(DIMS[d]||TR_DIMS[d]||d);}
function trxState(){var st=TRX,ds=trxDims();if(st.g1&&ds.indexOf(st.g1)<0)st.g1="p";if(st.g2&&(ds.indexOf(st.g2)<0||st.g2===st.g1||!st.g1))st.g2="";
  if(!trxMets().some(function(m){return m.k===st.met;}))st.met="fulfil";if(st.cmp!==""&&st.cmp!=="prev"&&st.cmp!=="md")st.cmp="prev";if(TRX_NS.indexOf(st.n)<0)st.n=5;if(!TRX_GRAIN.some(function(g){return g[0]===st.grain;}))st.grain="week";return st;}
function trxFmt(m,x){if(x==null||!isFinite(x))return "—";return m.u==="pct"?fmtPct(x,1):m.u==="sgn"?fmtSigned(x,1):fmtKg(x);}
function trxCellHtml(m,x){return m.cf?cfCell(x):esc(trxFmt(m,x));}
function trxVal(m,M){if(!M)return null;var x=M[m.k];return x==null||!isFinite(x)?null:x;}
function trxGName(M,g,sep){return g.label.map(function(v,i){return M.dims[i]==="bp"?custLabel(v):v;}).join(sep||" · ");}
/* short period labels for the axis and the table, in the engine's own form ("Sat 5 Sep", "5 Sep", "Sep 2026") */
function trxBShort(b,grain){var d=+b.start.slice(8,10),mo=TR_MON[+b.start.slice(5,7)-1];return grain==="day"?d+" "+mo:grain==="week"?"Sat "+d+" "+mo:mo+" "+b.start.slice(0,4);}
function trxCol(i){return css("--tre-s"+(i%8+1))||"#2a78d6";}
/* ---------- the one model ---------- */
function trxModel(sl){var st=trxState(),met=trxMet(st.met),src=met.src||"ops",unit=lsGet("of_sales_unit","ho");
  var k=JSON.stringify([S.f,S.fx||null,st.grain,st.g1,st.g2,st.met,st.n,st.cmp,S.rows.length,S.sales.length,S.budget.length,S.mt&&S.mt.rows?S.mt.rows.length+"|"+(S.mt.v||0):0,S.settings.grain||"p_s",S.settings.formulas||{},useMfc(),useBudget(),unit,sl.from,sl.to,S.undo?1:0,S.settings.budgetUnit||"ho",S.settings.salesUnit||"product",TRX_EP,FAST_EP]);
  /* the slice object is rebuilt on every data change (rebuildIndex), even one that keeps the row count (an item master, merged depots).
     Sales and budget imports replace their table without rebuildIndex, and a corrected file often has the same number of
     rows, so the tables themselves are part of what the model belongs to (review finding 1). */
  if(TRX_M.k===k&&TRX_M.v&&TRX_M.sl===sl&&TRX_M.sa===S.sales&&TRX_M.bu===S.budget&&TRX_M.mt===S.mt)return TRX_M.v;
  var C0=trCells(sl.rows,{from:sl.from,to:sl.to,grain:st.grain,g1:src==="ops"?st.g1:"",g2:src==="ops"?st.g2:""}),C,av,dims,other=null,cols,notes=[],rest=[],top=[];
  if(src==="ops"){C=C0;dims=[st.g1,st.g2].filter(Boolean);av=trAvail(met.k,dims);cols=TRX_COLS.slice();}
  else{var X=trxSrcModel(sl,st,met,unit);C=X.C;dims=st.g1?[st.g1]:[];av=X.av;cols=X.cols;notes=X.notes;}
  if(!cols.some(function(c){return c[0]===met.k;}))cols.push([met.k,met.l+(met.u==="kg"?" KG":"")]);
  var base=function(g){return g.tot?(g.tot[met.base]||0):0;},ranked=C.groups.slice().sort(function(a,b){return (base(b)-base(a))||(a.key<b.key?-1:1);});
  top=st.g1?ranked.slice(0,st.n):[];rest=st.g1?ranked.slice(st.n):[];
  if(rest.length&&av.ok){var keep=Object.create(null);top.forEach(function(g){keep[g.key]=1;});
    other=src==="ops"?trCells(sl.rows.filter(function(r){return !keep[trGroupKey(r,st.g1,st.g2)];}),{from:sl.from,to:sl.to,grain:st.grain}):X.other(keep);}
  var v={st:{grain:st.grain,g1:st.g1,g2:src==="ops"?st.g2:"",g2off:src!=="ops",met:st.met,n:st.n,cmp:st.cmp},sl:sl,src:src,unit:unit,dims:dims,C:C,met:met,av:av,cols:cols,notes:notes,top:top,rest:rest.length,other:other,strip:trxStrip(sl,C0)};
  v.bk=Object.create(null);C.buckets.forEach(function(b){v.bk[b.key]=b;});v.snaps=src==="ops"||src==="mt"?[]:X.snaps;v.bf=trxBFlags(v);v.cover=trxCoverNotes(v);
  v.cmp=trxCompare(v);TRX_M={k:k,v:v,sl:sl,sa:S.sales,bu:S.budget,mt:S.mt};return v;}
/* ---------- what is reported, period by period (review findings 3 and 4) ----------
   The dispatch reporting date is the last date with a dispatch row in everything loaded (the user's own scope, no slicer):
   a customer with no dispatch on a reported day has a real zero, a day after the reporting date has no report yet.
   A period wholly after it shows "—" for the measures that read dispatch, never 0 %; a period it cuts keeps its value and
   says how many of its days are reported. The range totals stay the dashboard's own (every other page counts the same
   Daily FC), and the page says so. A cumulative sales snapshot puts a month-to-date total on its as-of date: a period
   that holds only part of the snapshot's days is labelled, and budget achievement is not shown for it. */
var TRX_DISP={fulfil:1,attain:1,a:1,short:1,over:1,cov:1};
var TRX_REP={rows:null,len:-1,ep:-1,v:null};
function trxRepA(){if(TRX_REP.rows!==S.rows||TRX_REP.len!==S.rows.length||TRX_REP.ep!==FAST_EP){var m="";for(var i=0;i<S.rows.length;i++){var r=S.rows[i];if(r.k==="a"&&r.d>m&&trIsDate(r.d))m=r.d;}TRX_REP={rows:S.rows,len:S.rows.length,ep:FAST_EP,v:m||null};}return TRX_REP.v;}
function trxDShort(x){return (+x.slice(8,10))+" "+TR_MON[+x.slice(5,7)-1];}
function trxBFlags(M){var F=Object.create(null),B=M.C.buckets,k=M.met.k;
  if(M.src==="ops"){if(!TRX_DISP[k])return F;var rep=M.strip.repA;
    B.forEach(function(b){if(!rep||b.from>rep)F[b.key]={na:true,t:"dispatch not reported yet",why:rep?"Dispatch is reported to "+trxDate(rep)+". This period is after it, so "+M.met.l.toLowerCase()+" is not reported yet (it is not zero).":"No dispatch rows are loaded, so "+M.met.l.toLowerCase()+" is not reported (missing rows do not mean zero)."};
      else if(b.to>rep){var n=trxDays(b.from,rep),t=trxDays(b.from,b.to);F[b.key]={na:false,t:"dispatch reported to "+trxDShort(rep)+" · "+n+" of "+t+" days",why:"Dispatch is reported to "+trxDate(rep)+": "+n+" of this period's "+t+" days. The days after it have no dispatch report yet."};}});
    return F;}
  (M.snaps||[]).forEach(function(c){B.forEach(function(b){if(b.to<c.from||b.from>c.to)return;if(b.from<=c.from&&b.to>=c.to)return; /* the whole snapshot sits inside the period: its total belongs to it */
      var t="cumulative snapshot "+trxDShort(c.from)+" – "+trxDShort(c.to)+", counted on "+trxDShort(c.to);
      F[b.key]={na:k==="bach",t:t,why:"The sales for "+trxRange(c.from,c.to)+" are one cumulative snapshot, counted on its as-of date ("+trxDate(c.to)+"). This period holds only part of those days, so "+(k==="bach"?"budget achievement is not shown for it (the month-to-date total cannot be set against one period's budget).":"its value is not the sales of these days alone.")};});});
  return F;}
function trxBF(M,b){return (b&&M.bf&&M.bf[b.key])||null;}
function trxBVal(M,o,b){var f=trxBF(M,b);return f&&f.na?null:trxVal(M.met,o);}
function trxBMark(M,b){return (b.partial?"*":"")+(trxBF(M,b)?"†":"");}
function trxBText(M,b){var f=trxBF(M,b);return (b.partial?b.partialText:"")+(f?(b.partial?"; ":"")+f.t:"");}
/* the sentences shown above the chart whatever the Compare setting: what is not reported, and what counts as zero */
function trxCoverNotes(M){var X=M.strip,sl=M.sl,out=[];
  if(M.src!=="ops"){(M.snaps||[]).forEach(function(c){var cut=c.from<sl.from&&c.to>=sl.from;
      out.push("The sales for "+trxRange(c.from,c.to)+" are a cumulative snapshot: the month-to-date total sits on "+trxDate(c.to)+", so by day or week the days inside it are not shown one by one"+(M.met.k==="bach"?", and budget achievement is shown only for a period that holds the whole snapshot":"")+"."+(cut?" The snapshot starts before the range ("+trxDate(sl.from)+"), so its total includes those earlier days, as on the Sales page.":""));});
    if(!sl.rows.length)out.push("No operational rows (dispatch, Daily FC, CDP) match these dates and slicers: the cards above are empty, and the measures here come from the "+(M.src==="mt"?"Meridian":"sales")+" file alone.");
    return out;}
  if(!sl.rows.length){out.push("No operational rows (dispatch, Daily FC, CDP) match these dates and slicers."+(trxSrcInRange(sl)?" Sales or Meridian rows exist in these dates: choose one of their measures under Measure.":" Widen the dates or clear a slicer."));return out;}
  var rep=X.repA;
  if(!rep)out.push("No dispatch rows are loaded, so dispatch, fulfillment, attainment and shortfall by period are not reported (missing rows do not mean zero dispatch).");
  else if(sl.to>rep&&X.aheadN){var a=addDays(rep,1)<sl.from?sl.from:addDays(rep,1);
    out.push("Dispatch is reported to "+trxDate(rep)+". The dates after it in this range ("+trxRange(a,sl.to)+") carry "+fmtKg(X.aheadF)+" KG of Daily FC and no dispatch yet. By period they are shown as not reported (—), never as 0%, and they are left out of the largest exception. The range totals still count that Daily FC, as on every other page.");M.coverEnd=rep;}
  if(X.gapDays)out.push(X.gapDays+(X.gapDays===1?" day":" days")+" up to the reporting date "+(X.gapDays===1?"has":"have")+" Daily FC rows and no dispatch row in this selection. "+(X.gapDays===1?"It counts":"They count")+" as zero dispatch: that can mean no activity or incomplete reporting, and the file alone cannot decide (see Reporting checks).");
  return out;}
function trxCoverHtml(M){return M.cover&&M.cover.length?'<ul class="tre-flags tre-cover" role="note" aria-label="What is reported">'+M.cover.map(function(t,i){return '<li>'+esc(t)+(!i&&M.coverEnd?' <button type="button" class="qbtn tre-end" data-tre-end="'+esc(M.coverEnd)+'">End the range on '+esc(trxDate(M.coverEnd))+'</button>':'')+'</li>';}).join("")+'</ul>':"";}
function trxSrcAny(){return !!((S.sales&&S.sales.length)||(S.mt&&S.mt.rows&&S.mt.rows.length&&mtRows().some(function(r){return r.ok;})));}
function trxSrcInRange(sl){var a=sl.from,b=sl.to;if(!a||!b)return false;
  if(S.sales&&S.sales.some(function(r){return r.d&&r.d>=a&&r.d<=b;}))return true;
  return !!(S.mt&&S.mt.rows&&S.mt.rows.length&&mtRows().some(function(r){return r.ok&&r.d&&r.d>=a&&r.d<=b;}));}
/* sales, budget achievement and Meridian: cells in the same shape as trCells (objects keyed by measure) */
function trxSrcBuild(src,rows,bud,opt,d,unit,lastSale){var mt=src==="mt",k0=mt?"mkg":"sq",sc=mt?trMeridianCells(rows,opt,d):trSalesCells(rows,opt,d,unit),B=sc.buckets,bc=null;
  if(src==="bud"){var bto=lastSale&&lastSale<opt.to?lastSale:opt.to;bc=bto>=opt.from?trBudgetCells(bud,{from:opt.from,to:bto,grain:opt.grain},d,unit):{cells:{},bucketTot:{}};}
  var cells=Object.create(null),G=Object.create(null),order=[],split=function(k){var i=k.lastIndexOf("|");return [k.slice(0,i),k.slice(i+1)];};
  var put=function(gk,bk,q,b){var c=cells[gk+"|"+bk]||(cells[gk+"|"+bk]={});if(q!=null)c[k0]=(c[k0]||0)+q;if(b!=null)c.bq=(c.bq||0)+b;if(!G[gk]){G[gk]={key:gk,vals:[gk],label:[gk],tot:{}};order.push(gk);}};
  Object.keys(sc.cells).forEach(function(k){var x=split(k);put(x[0],x[1],sc.cells[k],null);});
  if(bc)Object.keys(bc.cells).forEach(function(k){var x=split(k);put(x[0],x[1],null,bc.cells[k]);});
  /* budget achievement needs sales rows: a cell, a period or a group with a budget and no sales row has no data ("—"),
     never 0 % (review finding 4); the Actual sales column already shows "—" there */
  var fin=function(c){if(src==="bud"){c.bq=c.bq||0;c.bach=c.sq!=null&&c.bq>0?c.sq/c.bq:null;}return c;};
  Object.keys(cells).forEach(function(k){var c=fin(cells[k]),g=G[split(k)[0]].tot;if(c[k0]!=null)g[k0]=(g[k0]||0)+c[k0];if(src==="bud")g.bq=(g.bq||0)+c.bq;});
  order.forEach(function(gk){fin(G[gk].tot);});
  var bt=Object.create(null),T={},any=false;B.forEach(function(b){var q=sc.bucketTot[b.key],bb=bc?bc.bucketTot[b.key]:null;if(q==null&&bb==null){bt[b.key]=null;return;}any=true;
    var o={};if(q!=null)o[k0]=q;if(src==="bud")o.bq=bb||0;bt[b.key]=fin(o);if(q!=null)T[k0]=(T[k0]||0)+q;if(src==="bud")T.bq=(T.bq||0)+(bb||0);});
  return {buckets:B,cells:cells,groups:order.map(function(k){return G[k];}),bucketTot:bt,total:any?fin(T):null,monthOnlyOut:sc.monthOnlyOut||0};}
var TRX_MT_SL=MT_SL; /* v3.0.16: one list with mtSlice (96_meridian.js) */ /* v3.0.3: depot, size group, product group and channel region too */
function trxSrcAvail(src,d,V){var nm=d?trxDimName(d):"";
  if(src==="mt"){if(d&&!TR_MT_DIMS[d])return {ok:false,why:"Meridian sales rows carry no "+nm+", so they are not shown by it."};
    var bl=DIM_ORDER.filter(function(x){return !TRX_MT_SL[x]&&S.f[x]&&S.f[x].length;}); /* mtSlice follows product, category, channel, customer, Source and (v3.0.3) depot, size group, product group and channel region; any other active slicer (SKU, item or customer master attributes) cannot apply */
    if(bl.length)return {ok:false,why:"Meridian sales rows carry no "+bl.map(trxDimName).join(", ")+", so the slicer on "+(bl.length>1?"them":"it")+" cannot apply to them."};return {ok:true};}
  var f=d?(TR_SALES_F[d]||d):"";if(d&&!dimUsed(S.sales,f))return {ok:false,why:"The sales file carries no "+nm+", so sales are not shown by it."};
  if(src==="bud"){if(V.budNA)return {ok:false,why:V.budNA};if(d==="bp")return {ok:false,why:"Budget is set by major channel, so budget achievement is not shown by customer."};
    if(d&&d!=="ch"&&!dimUsed(S.budget,d))return {ok:false,why:"The budget file carries no "+nm+", so budget achievement is not shown by it."};}
  return {ok:true};}
function trxSrcModel(sl,st,met,unit){var src=met.src,d=st.g1,opt={from:sl.from,to:sl.to,grain:st.grain},V=src==="mt"?null:salesView(),notes=[];
  var R=src==="mt"?mtSlice(sl).filter(function(r){return r.ok;}):V.sales,bud=V?V.bud:[],key=function(r){return src==="mt"?trMtKey(r,d):trSalesKey(r,d);};
  var av=trxSrcAvail(src,d,V),C=trxSrcBuild(src,R,bud,opt,d,unit,V&&V.lastSale),U=unitLabel(unit);
  var cols=src==="mt"?[["mkg","Meridian direct sales KG"]]:src==="sales"?[["sq","Actual sales "+U]]:[["sq","Actual sales "+U],["bq","Budget "+U],["bach","Budget achievement"]];
  if(src!=="mt"){if(V.naS.length)notes.push("The sales file has no "+V.naS.join(", ")+" split, so "+(V.naS.length>1?"those slicers do":"that slicer does")+" not apply to sales.");
    if(S.f.ch.length||S.f.bp.length)notes.push("The Channel and Customer (BP) slicers describe dispatch, so they do not apply to sales; by Channel and by Customer here mean the sales file's major channel and actual customer.");
    if(src==="bud"){notes.push("Budget is prorated by the days of each period, up to the last day with sales ("+(V.lastSale?dLabel(V.lastSale):"none")+"), as on the Sales page.");if(V.naB.length)notes.push("The budget file has no "+V.naB.join(", ")+" split, so "+(V.naB.length>1?"those slicers do":"that slicer does")+" not apply to the budget.");}}
  else{notes.push("Actual Meridian sales: eligible Trade/Imports rows only, credits netted, by invoice date. The 1:1 proxy (modeled) is monthly and is never mixed in here.");if(C.monthOnlyOut)notes.push(C.monthOnlyOut+" month-only rows are left out (they count only in a whole month at the Month grain).");}
  if(src==="bud")notes.push("A period or a group with a budget and no sales row shows “—” (no data), never 0%.");
  if(st.g2)notes.push("Sales and Meridian measures are grouped at one level, so “Then by” does not apply.");
  var out=trxSrcSpan(src,sl);if(out)notes.push(out);
  return {C:C,av:av,cols:cols,notes:notes,snaps:src==="mt"?[]:trxSnaps(R),other:function(keep){var Ro=R.filter(function(r){return !keep[key(r)];}),Bo=bud.filter(function(r){return !keep[key(r)];});return trxSrcBuild(src,Ro,Bo,opt,"",unit,V&&V.lastSale);}};}
/* the cumulative snapshots among the sales rows on screen: [{from: the 1st of the month, to: the as-of date}] */
function trxSnaps(rows){var D=saDsMap(),seen={},out=[];rows.forEach(function(r){var d=D[r.ds];if(d&&d.mode==="snap"&&d.asOf&&!seen[d.id]){seen[d.id]=1;out.push({from:saMonthStart(d.asOf),to:d.asOf});}});return out;}
/* sales or Meridian rows dated outside the dates shown: "All" follows the workbook's dates, so the page says where the rest is (review finding 7) */
function trxSrcSpan(src,sl){var all=allDates(),w0=all[0]||"",w1=all[all.length-1]||"",a="",b="",n=0,L=src==="mt"?mtRows():S.sales;
  for(var i=0;i<L.length;i++){var r=L[i];if(!r.d||(src==="mt"&&!r.ok))continue;if(w0&&r.d>=w0&&r.d<=w1)continue;if(r.d>=sl.from&&r.d<=sl.to)continue;n++;if(!a||r.d<a)a=r.d;if(r.d>b)b=r.d;}
  if(!n)return "";return fmtKg(n)+" rows of the "+(src==="mt"?"Meridian":"sales")+" file are dated outside the workbook’s dates ("+trxRange(a,b)+"), so “All” does not reach them: type the dates above to include them.";}
/* each source's dates in the rows (the Report checks' rdCoverage also looks for duplicate lines, which a 5× set made the
   slowest part of a render; only the dates are needed here) */
function trxCov(rows){var D={a:Object.create(null),f:Object.create(null),cdp:Object.create(null),m:Object.create(null)};for(var i=0;i<rows.length;i++){var r=rows[i],o=D[r.k];if(o&&r.d)o[r.d]=1;}
  var out={dates:{}};Object.keys(D).forEach(function(k){out.dates[k]=Object.keys(D[k]).sort();});out.lastA=out.dates.a[out.dates.a.length-1]||null;out.lastF=out.dates.f[out.dates.f.length-1]||null;return out;}
function trxStrip(sl,C){var T=C.total,cov=trxCov(sl.rows),last=function(L){return L&&L.length?L[L.length-1]:null;};
  var rep=[["Dispatch",last(cov.dates.a)],["Daily FC",last(cov.dates.f)],["CDP",last(cov.dates.cdp)]];if(useMfc())rep.push(["Monthly FC",last(cov.dates.m)]);
  if(S.sales&&S.sales.length)rep.push(["Sales actual",salesView().lastSale]);
  if(S.mt&&S.mt.rows&&S.mt.rows.length)rep.push(["Meridian sales",last(mtSlice(sl).filter(function(r){return r.ok&&r.d;}).map(function(r){return r.d;}).sort())]);
  /* the largest exception: never a period after the dispatch reporting date (its shortfall is Daily FC with no report yet) */
  var repA=trxRepA(),ahead=Object.create(null);C.buckets.forEach(function(b){if(!repA||b.from>repA)ahead[b.key]=1;});
  var ex=null;Object.keys(C.cells).forEach(function(k){var c=C.cells[k],i=k.lastIndexOf("|");if(c&&c.short>0&&!ahead[k.slice(i+1)]&&(!ex||c.short>ex.m.short))ex={g:k.slice(0,i),b:k.slice(i+1),m:c};});
  var aheadF=0,aheadN=0;if(repA&&sl.to>repA)for(var i=0;i<sl.rows.length;i++){var r=sl.rows[i];if(r.k==="f"&&r.d>repA){aheadF+=r.f;aheadN++;}}
  var hasA=Object.create(null),gap=0;cov.dates.a.forEach(function(d){hasA[d]=1;});if(repA)cov.dates.f.forEach(function(d){if(d<=repA&&!hasA[d])gap++;});
  return {T:T,rep:rep,ex:ex,cov:cov,repA:repA,aheadF:aheadF,aheadN:aheadN,gapDays:gap};}
/* ---------- the table rows: search, sort, page (the model stays as it is) ---------- */
function trxSortVal(M,g,sk){if(sk==="l0"||sk==="l1"){var v=g.label[sk==="l0"?0:1];return v==null?"":String(M.dims[sk==="l0"?0:1]==="bp"?custLabel(v):v).toLowerCase();}
  if(sk.indexOf("b:")===0){var bk=sk.slice(2);return trxBVal(M,M.C.cells[g.key+"|"+bk],M.bk[bk]);}
  if(sk==="pv"||sk==="chg"){var C2=trxCmpOn(M)?M.cmp:null,was=C2?trxVal(M.met,C2.groupTot[g.key]):null;if(sk==="pv")return was;var now=trxVal(M.met,g.tot);return now==null||was==null?null:now-was;}
  return trxVal(trxMet(sk),g.tot);}
function trxList(M){var q=String(TRX.q||"").trim().toLowerCase(),G=M.st.g1?M.C.groups:[];
  if(q)G=G.filter(function(g){return trxGName(M,g," ").toLowerCase().indexOf(q)>=0;});
  var sk=TRX.sk,sd=TRX.sd;if(sk!=="l0"&&sk!=="l1"&&sk.indexOf("b:")!==0&&!((sk==="pv"||sk==="chg")&&trxCmpOn(M))&&!M.cols.some(function(c){return c[0]===sk;}))sk=M.cols[0][0];
  return G.slice().sort(function(a,b){var x=trxSortVal(M,a,sk),y=trxSortVal(M,b,sk);if(x===y)return a.key<b.key?-1:1;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:1)*sd;});}
/* why a column has no value in this view ("" when it has one): a CDP-based measure by customer; or a sales, budget or
   Meridian measure the grouping or an active slicer cannot carry (the sales themselves stay readable under a budget view) */
function trxColNA(M,m){var a=trAvail(m.k,M.dims);if(!a.ok)return a.why;if(M.src!=="ops"&&!M.av.ok&&m.src&&!(M.src==="bud"&&m.k==="sq"&&trxSrcAvail("sales",M.st.g1,null).ok))return M.av.why;return "";}
function trxTableHtml(M){var L=trxList(M),B=M.C.buckets,met=M.met,st=M.st,ok=M.av.ok,pages=Math.max(1,Math.ceil(L.length/TRX_PAGE)),C2=trxCmpOn(M)?M.cmp:null;
  if(TRX.hl){var hi=-1;L.forEach(function(g,i){if(g.key===TRX.hl)hi=i;});if(hi>=0)TRX.pg=Math.floor(hi/TRX_PAGE);}
  if(TRX.pg>=pages)TRX.pg=pages-1;if(TRX.pg<0)TRX.pg=0;var P=L.slice(TRX.pg*TRX_PAGE,TRX.pg*TRX_PAGE+TRX_PAGE);
  var cols=M.cols;
  var th=function(sk,html,cls){var on=TRX.sk===sk,srt=on?(TRX.sd>0?"ascending":"descending"):"none";
    return '<th scope="col" aria-sort="'+srt+'"'+(cls?' class="'+cls+'"':'')+'><button type="button" class="tre-sort" data-tre-sk="'+esc(sk)+'">'+html+'<span class="tre-arr" aria-hidden="true">'+(on?(TRX.sd>0?"▲":"▼"):"")+'</span></button></th>';};
  var h='<table class="mx tre-tbl"><caption class="sr">'+esc(met.l+" by "+(st.g1?M.dims.map(trxDimName).join(" and "):"total")+", "+TRX_NOUN[st.grain][1])+'</caption><thead><tr>';
  if(st.g1)M.dims.forEach(function(d,i){h+=th("l"+i,esc(trxDimName(d)),i?"tre-l2":"");});else h+='<th scope="col">Selection</th>';
  cols.forEach(function(c){var nm=TRX_MET.filter(function(m){return m.k===c[0];})[0];h+=th(c[0],esc(c[1])+(nm&&nm.na?'<sup class="tre-na" title="Not additive: netted within the deviation grain in each cell">ⁿ</sup>':''));});
  if(C2){h+=th("pv",esc("Before: "+met.l.replace(/ \(.*$/,"")),"tre-c");h+=th("chg","Change","tre-c");}
  if(ok)B.forEach(function(b){var bf=trxBF(M,b);h+=th("b:"+b.key,esc(trxBShort(b,st.grain))+(b.partial?'<small class="tre-part">partial · '+b.inDays+' of '+b.days+' days</small>':'')+(bf?'<small class="tre-part tre-nr">'+esc(bf.t)+'</small>':''),"tre-b");});
  h+='</tr></thead><tbody>';
  var row=function(lbl,tot,cellOf,cls,key){var r='<tr'+(cls?' class="'+cls+'"':'')+(key!=null?' data-tre-key="'+esc(key)+'"':'')+'>'+lbl;
    cols.forEach(function(c){var m=trxMet(c[0]),na=trxColNA(M,m);r+='<td'+(na?'':trxBaseTip(m,tot))+'>'+(na?'<span class="tre-nav" title="'+esc(na)+'">n/a</span>':trxCellHtml(m,trxVal(m,tot)))+'</td>';});
    if(C2){var pv=key==null?C2.total:C2.groupTot[key],now=trxVal(met,tot),was=trxVal(met,pv);r+='<td'+trxBaseTip(met,pv)+'>'+trxCellHtml(met,was)+'</td><td>'+trxChgHtml(met,now,was)+'</td>';}
    if(ok)B.forEach(function(b){var c=cellOf(b),bf=trxBF(M,b);r+=bf&&bf.na?'<td><span class="tre-nav" title="'+esc(bf.why)+'">—</span></td>':'<td'+(bf?' title="'+esc(bf.why)+'"':trxBaseTip(met,c))+'>'+trxCellHtml(met,trxVal(met,c))+'</td>';});return r+'</tr>';};
  var tl=st.g1?'<td>All selected</td>'+(M.dims.length>1?'<td></td>':''):'<td>Total</td>';
  h+=row(tl,M.C.total,function(b){return M.C.bucketTot[b.key];},"tot");
  P.forEach(function(g){var lbl=g.label.map(function(v,i){var t=M.dims[i]==="bp"?custLabel(v):v;return i?'<td class="tre-l2">'+esc(t)+'</td>':'<td><button type="button" class="tre-rec" data-tre-rec="'+esc(g.key)+'" title="Open the records behind this row">'+esc(t)+'</button></td>';}).join("");
    h+=row(lbl,g.tot,function(b){return M.C.cells[g.key+"|"+b.key];},g.key===TRX.hl?"tre-hl":"",g.key);});
  h+='</tbody></table>';
  var a=L.length?TRX.pg*TRX_PAGE+1:0,z=Math.min(L.length,TRX.pg*TRX_PAGE+TRX_PAGE);
  var pager=st.g1?'<div class="tre-pager"><span class="tre-cnt" aria-live="polite">'+(L.length?"Groups "+fmtKg(a)+"–"+fmtKg(z)+" of "+fmtKg(L.length):"No group matches the search")+(TRX.q?" (search: “"+esc(TRX.q)+"”)":"")+'</span>'+
    '<button type="button" class="qbtn" data-tre-pg="-1"'+(TRX.pg<=0?" disabled":"")+'>Previous</button><button type="button" class="qbtn" data-tre-pg="1"'+(TRX.pg>=pages-1?" disabled":"")+'>Next</button></div>':'';
  return pager+'<div class="tblwrap">'+h+'</div>'+(ok?'':note(met.l+": "+M.av.why));}
/* ---------- the page ---------- */
function trxHeadline(M){var T=M.C.total,B=M.C.buckets,n=B.length,st=M.st,met=M.met;
  return met.l+" "+(M.av.ok?trxFmt(met,trxVal(met,T)):"not available")+" over "+n+" "+TRX_NOUN[st.grain][n===1?0:1]+(st.g1?" · by "+M.dims.map(trxDimName).join(" × "):"");}
function trxStripHtml(M){var X=M.strip,T=X.T||{},card=function(k,val,sub,go,lbl){return '<div class="kpi tre-k"><div class="k">'+esc(k)+'</div><div class="val">'+val+'</div><div class="d">'+sub+'</div>'+
    (go?'<button type="button" class="tre-go" data-tre-go="'+esc(go)+'">'+esc(lbl)+'</button>':'')+'</div>';};
  var rep=X.rep.map(function(x){return '<li><span>'+esc(x[0])+'</span> <b>'+(x[1]?esc(dLabel(x[1])):"not reported")+'</b></li>';}).join("");
  var ex=X.ex,exH;if(ex){var g=M.C.groups.filter(function(x){return x.key===ex.g;})[0],b=M.C.buckets.filter(function(x){return x.key===ex.b;})[0];
    exH=card("Largest exception",fmtShort(ex.m.short)+'<small>KG short</small>',esc((M.st.g1&&g?trxGName(M,g)+" · ":"")+(b?b.label:ex.b)+" · fulfillment "+fmtPct(ex.m.fulfil,1)),"ex","Show in the table");}
  else exH=card("Largest exception","—","No shortfall in the selection","","");
  return '<div class="kpis tre-strip" role="group" aria-label="30-second view">'+
    card("Fulfillment",esc(fmtPct(T.fulfil,1)),esc("of "+fmtKg(T.f)+" KG Daily FC"),"fulfil","Fulfillment by period")+
    card("Attainment",esc(fmtPct(T.attain,1)),esc("Dispatch ÷ Daily FC"),"attain","Attainment by period")+
    card("Dispatched",esc(fmtShort(T.a))+'<small>KG</small>',esc(M.sl.actualTo?"actuals to "+dLabel(M.sl.actualTo):""),"a","Dispatch by period")+
    card("Shortfall / oversupply",'<span class="tre-bad">'+esc(fmtShort(T.short))+'</span><small> / +'+esc(fmtShort(T.over))+' KG</small>',esc("netted within "+(S.settings.grain&&S.settings.grain!=="p_s"?"the deviation grain":"product × size")),"short","Shortfall by period")+
    '<div class="kpi tre-k tre-rep"><div class="k">Reporting dates</div><ul class="tre-replist">'+rep+'</ul><button type="button" class="tre-go" data-tre-go="rep">Reporting checks</button></div>'+exH+'</div>';}
function trxControlsHtml(M){var st=M.st,ds=trxDims(),f=S.f,opt=function(v,t,on){return '<option value="'+esc(v)+'"'+(on?" selected":"")+'>'+esc(t)+'</option>';};
  var B=M.C.buckets,parts=B.filter(function(b){return b.partial;}),nn=TRX_NOUN[st.grain];
  var span=B.length?B[0].label+(B.length>1?" … "+B[B.length-1].label:""):"";
  var bk=B.length+" "+nn[B.length===1?0:1]+(st.grain==="week"?" (Saturday to Friday)":"")+": "+span+(parts.length?" · partial: "+parts.map(function(b){return trxBShort(b,st.grain)+" ("+b.inDays+" of "+b.days+" days)";}).join(", "):" · no partial "+nn[1]);
  return '<div class="tre-ctl" role="group" aria-label="Trend Explorer controls"><div class="tre-row">'+
    '<div class="tre-f"><span class="tre-lb" id="treDl">Dates</span><div class="tre-dates" role="group" aria-labelledby="treDl"><input type="date" id="treFrom" aria-label="From" value="'+esc(f.from||M.sl.from||"")+'"><span aria-hidden="true">–</span><input type="date" id="treTo" aria-label="To" value="'+esc(f.to||M.sl.to||"")+'">'+
      '<button type="button" class="qbtn" data-tre-q="mtd" title="1st of the month to the last day with dispatch or Daily FC">MTD</button><button type="button" class="qbtn" data-tre-q="7d" title="Last 7 days with actuals">7 days</button><button type="button" class="qbtn" data-tre-q="all" title="Every date loaded">All</button></div></div>'+
    '<div class="tre-f"><span class="tre-lb" id="treGl">Period</span><div class="tre-seg" role="group" aria-labelledby="treGl">'+TRX_GRAIN.map(function(g){return '<button type="button" data-tre-grain="'+g[0]+'" aria-pressed="'+(st.grain===g[0])+'">'+esc(g[1])+'</button>';}).join("")+'</div></div>'+
    '<div class="tre-f"><span class="tre-lb" id="treCl">Compare</span><div class="tre-seg" role="group" aria-labelledby="treCl">'+[["","Off"],["prev","Previous period"],["md","Same days last month"]].map(function(c){var dis=c[0]==="md"&&!(M.sl.from&&M.sl.to&&M.sl.from.slice(0,7)===M.sl.to.slice(0,7));
      return '<button type="button" data-tre-cmp="'+c[0]+'" aria-pressed="'+(st.cmp===c[0])+'"'+(dis?' disabled title="Needs dates inside one month"':'')+'>'+esc(c[1])+'</button>';}).join("")+'</div></div>'+
    '<label class="tre-f"><span class="tre-lb">Group by</span><select id="treG1">'+opt("","Total (no grouping)",!st.g1)+ds.map(function(d){return opt(d,trxDimName(d),st.g1===d);}).join("")+'</select></label>'+
    '<label class="tre-f"><span class="tre-lb">Then by</span><select id="treG2"'+(st.g1&&!st.g2off?"":" disabled")+(st.g2off?' title="Sales and Meridian measures are grouped at one level"':'')+'>'+opt("","None",!st.g2)+ds.filter(function(d){return d!==st.g1;}).map(function(d){return opt(d,trxDimName(d),st.g2===d);}).join("")+'</select></label>'+
    '<label class="tre-f"><span class="tre-lb">Measure</span><select id="treMet">'+trxMets().map(function(m){return opt(m.k,m.l,st.met===m.k);}).join("")+'</select></label>'+
    '<label class="tre-f"><span class="tre-lb">Chart</span><select id="treN"'+(st.g1?"":" disabled")+'>'+TRX_NS.map(function(n){return opt(String(n),"Top "+n+" + Other",st.n===n);}).join("")+'</select></label>'+
    '</div><p class="tre-bk" id="treBk">'+esc(bk)+'</p></div>';}
function pgTrendX(el){var sl=slice();if(!sl.rows.length&&!trxSrcAny())return noData(el,"Trend Explorer"); /* sales or Meridian rows may sit in dates the workbook does not cover: the page and its date boxes stay (review finding 7) */
  var M=trxModel(sl),st=M.st,met=M.met,by=st.g1?M.dims.map(trxDimName).join(" × "):"",rank=met.base===met.k?met.l:TRX_MET.filter(function(m){return m.k===met.base;})[0].l;
  var cT=met.l+" by "+TRX_NOUN[st.grain][0]+(by?" · "+by+(M.rest?" (top "+st.n+" and Other)":""):"");
  var cN=M.av.ok?(by?"Ranked by "+rank+" over the range"+(met.base!==met.k?" (the base of "+met.l.toLowerCase()+")":"")+". "+(M.rest?"“Other” is recomputed from the rows of the "+M.rest+" other groups, never summed. ":""):"")+
    (met.u==="kg"?"":M.src==="bud"?"Achievement is recomputed from each period's own sales and prorated budget. ":"Rates are recomputed from each period's own Dispatch, Daily FC and CDP. ")+(met.na?"Shortfall and oversupply are netted within the deviation grain in each period, so periods do not add up to the range. ":"")+
    (M.C.buckets.some(function(b){return b.partial;})?"* partial period: the selected dates cover only part of it. ":"")+
    (Object.keys(M.bf).length?(M.src==="ops"?"† dispatch is not reported yet for all or part of the period.":"† the period holds part of a cumulative sales snapshot."):""):"";
  var chartBody=M.av.ok?canvas("treChart","tall")+trxChartTable(M):emptyBox(esc(met.l+" is not available here. "+M.av.why)),srcN=M.notes.length?note(M.notes.join(" ")):"";
  el.innerHTML=pageHead("Trend Explorer",sl,sl.rows.length?undefined:"No operational rows match these dates and slicers",esc(trxHeadline(M)))+'<div class="tre-app">'+trxStripHtml(M)+trxControlsHtml(M)+trxCoverHtml(M)+'<div class="grid">'+
    visual(12,cT,metaFor(sl),chartBody,note(cN)+srcN,M.av.ok?["treChart"]:null)+trxCmpPanel(M)+
    visual(12,(by||"Total")+" × "+TRX_NOUN[st.grain][0]+" · "+met.l,metaFor(sl),('<div class="tre-tools">'+(st.g1?'<input type="search" id="treQ" placeholder="Search groups" aria-label="Search groups" value="'+esc(TRX.q)+'">':'')+(can("export")?'<button type="button" class="qbtn tre-xl" data-tre-x="1" title="Every group matching the search, in this order, with the chart series, the comparison and the filters">Excel</button>':'')+'</div>')+'<div id="treTbl">'+trxTableHtml(M)+'</div>',
      note("Every value is the dashboard's own measure for that group and period (the same filters, formulas and deviation grain). Click a column to sort; ⁿ marks a measure that does not add up across groups or periods."))+'</div></div>';
  trxChart(M);trxWire(el);}
function trxChart(M){if(!M.av.ok||!document.getElementById("treChart"))return;var t=theme(),met=M.met,B=M.C.buckets,pct=met.u!=="kg";
  var val=function(m,b){var x=trxBVal(M,m,b);return x==null?null:pct?Math.round(x*1000)/10:x;},ds=[],line=function(lbl,data,c,x){return Object.assign({label:lbl,data:data,borderColor:c,backgroundColor:c,pointBackgroundColor:c,pointRadius:3,pointHoverRadius:6,pointHitRadius:10,tension:0,spanGaps:false,borderWidth:2},x||{});};
  if(!M.st.g1)ds.push(line("All selected",B.map(function(b){return val(M.C.bucketTot[b.key],b);}),trxCol(0),{_k:"*"}));
  else{M.top.forEach(function(g,i){ds.push(line(trxGName(M,g),B.map(function(b){return val(M.C.cells[g.key+"|"+b.key],b);}),trxCol(i),{_k:g.key}));});
    if(M.other)ds.push(line("Other ("+M.rest+" groups)",B.map(function(b){return val(M.other.bucketTot[b.key],b);}),css("--faint")||t.sub,{borderDash:[6,4],_k:"~"}));
    if(pct)ds.push(line("All selected",B.map(function(b){return val(M.C.bucketTot[b.key],b);}),t.ink,{borderDash:[2,3],borderWidth:1.5,pointRadius:0,_k:"*"}));}
  var o=baseOpts({id:"treChart",pct:pct,autoSkip:B.length>16,onClick:function(lbl,el){var d=ds[el.datasetIndex],b=B[el.index];if(d&&b)trxPoint(d._k,b.key);}});o.scales.y.beginAtZero=!pct;
  o.plugins.tooltip.callbacks.title=function(items){var b=B[items[0].dataIndex],x=b?trxBText(M,b):"";return b?b.label+(x?" — "+x:""):"";};
  if(met.u==="sgn")o.plugins.tooltip.callbacks.label=function(ctx){var v=ctx.raw;return " "+ctx.dataset.label+": "+(v==null?"—":(v>0?"+":"")+(Math.round(v*10)/10)+"%");};
  var ch=mk("treChart",{type:"line",data:{labels:B.map(function(b){return trxBShort(b,M.st.grain)+trxBMark(M,b);}),datasets:ds},options:o});trxChartKeys(ch,M);}
/* ---------- interaction ---------- */
function trxRefresh(focusSel){trxSave();var id=focusSel||(document.activeElement&&document.activeElement.id?"#"+document.activeElement.id:null);renderPage();
  if(id){var n=document.querySelector(id);if(n)try{n.focus({preventScroll:true});}catch(e){}}}
function trxTable(focusSel){var box=document.getElementById("treTbl"),M=TRX_M.v;if(!box||!M)return;box.innerHTML=trxTableHtml(M);if(focusSel){var n=box.querySelector(focusSel)||document.querySelector(focusSel);if(n)try{n.focus({preventScroll:true});}catch(e){}}}
function trxShow(key){TRX.q="";TRX.hl=key;var q=document.getElementById("treQ");if(q)q.value="";trxTable();var tr=document.querySelector('#treTbl tr[data-tre-key="'+(window.CSS&&CSS.escape?CSS.escape(key):key)+'"]');
  if(tr){tr.scrollIntoView({block:"center",behavior:"smooth"});var c=tr.querySelector(".tre-rec");if(c)try{c.focus({preventScroll:true});}catch(e){}}}
function trxWire(el){var app=el.querySelector(".tre-app");if(!app||app._w)return;app._w=1;
  app.addEventListener("click",function(e){var b=e.target.closest("button");if(!b||!app.contains(b))return;
    var q=b.getAttribute("data-tre-q");if(q){var g=document.querySelector('.daterow [data-q="'+q+'"]');if(g){g.click();var n=document.querySelector('[data-tre-q="'+q+'"]');if(n)n.focus({preventScroll:true});}return;}
    if(b.hasAttribute("data-tre-cmp")){var cv=b.getAttribute("data-tre-cmp");TRX.cmp=cv;if((TRX.sk==="pv"||TRX.sk==="chg")&&!cv)TRX.sk="f";trxRefresh('[data-tre-cmp="'+cv+'"]');return;}
    if(b.hasAttribute("data-tre-x")){trxExcel();return;}
    var en=b.getAttribute("data-tre-end");if(en&&trIsDate(en)){var Me=TRX_M.v;S.f.from=S.f.from||(Me?Me.sl.from:"");S.f.to=en;if(S.f.from>en)S.f.from=en;renderSlicers();trxRefresh("#treTo");return;}
    var rk=b.getAttribute("data-tre-rec");if(rk!=null){trxPoint(rk,"");return;}
    var gr=b.getAttribute("data-tre-grain");if(gr){TRX.grain=gr;TRX.pg=0;if(TRX.sk.indexOf("b:")===0)TRX.sk="f";trxRefresh('[data-tre-grain="'+gr+'"]');return;}
    var sk=b.getAttribute("data-tre-sk");if(sk){if(TRX.sk===sk)TRX.sd=-TRX.sd;else{TRX.sk=sk;TRX.sd=sk==="l0"||sk==="l1"?1:-1;}TRX.pg=0;TRX.hl="";trxTable('[data-tre-sk="'+sk+'"]');return;}
    var pg=b.getAttribute("data-tre-pg");if(pg){TRX.pg+=+pg;TRX.hl="";trxTable('[data-tre-pg="'+pg+'"]');var nb=document.querySelector('[data-tre-pg="'+pg+'"]');if(nb&&nb.disabled){var o=document.querySelector('[data-tre-pg="'+(-pg)+'"]');if(o)o.focus({preventScroll:true});}return;}
    var go=b.getAttribute("data-tre-go");if(go){if(go==="rep"){goPage("reporting");return;}if(go==="ex"){var M=TRX_M.v;if(M&&M.strip.ex){if(!M.st.g1){var cv=document.getElementById("treChart");if(cv)cv.scrollIntoView({block:"center",behavior:"smooth"});}else trxShow(M.strip.ex.g);}return;}
      TRX.met=go;if(go==="short"){TRX.sk="short";TRX.sd=-1;}trxRefresh();var c=document.getElementById("treChart")||document.getElementById("treTbl");if(c)c.scrollIntoView({block:"center",behavior:"smooth"});var mt=document.getElementById("treMet");if(mt)mt.focus({preventScroll:true});return;}});
  app.addEventListener("change",function(e){var n=e.target,id=n.id;
    if(id==="treFrom"||id==="treTo"){if(id==="treFrom"){S.f.from=n.value;var ad=allDates(),end=S.f.to||ad[ad.length-1]||"";if(S.f.from&&end&&S.f.from>end)S.f.to=S.f.from;}else{S.f.to=n.value;if(S.f.from&&S.f.to&&S.f.to<S.f.from)S.f.from=S.f.to;}renderSlicers();trxRefresh("#"+id);return;}
    if(id==="treG1"){TRX.g1=n.value;if(TRX.g2===TRX.g1||!TRX.g1)TRX.g2="";TRX.pg=0;TRX.q="";TRX.hl="";if(TRX.sk==="l1"||TRX.sk==="l0")TRX.sk="f";trxRefresh("#treG1");return;}
    if(id==="treG2"){TRX.g2=n.value;TRX.pg=0;TRX.hl="";if(TRX.sk==="l1")TRX.sk="f";trxRefresh("#treG2");return;}
    if(id==="treMet"){TRX.met=n.value;if(TRX.sk.indexOf("b:")===0)TRX.sk="f";trxRefresh("#treMet");return;}
    if(id==="treN"){TRX.n=+n.value;trxRefresh("#treN");return;}});
  app.addEventListener("input",function(e){if(e.target.id!=="treQ")return;TRX.q=e.target.value;TRX.pg=0;TRX.hl="";trxTable();});}
EXTRA_PAGES.trendx=pgTrendX;TPL.trendx="titleonly";
/* review finding 1: every import ends in afterDataChange and every saved setting in saveSettings; the model is rebuilt after either */
var _afterDataChangeTRX=afterDataChange;afterDataChange=function(){TRX_EP++;return _afterDataChangeTRX.apply(this,arguments);};
var _saveSettingsTRX=saveSettings;saveSettings=function(){TRX_EP++;return _saveSettingsTRX.apply(this,arguments);};
/* review finding 12: signing out drops the model and the tables it was built from (the rows are dropped by lock itself) */
var _lockTRX=lock;lock=function(){var r=_lockTRX.apply(this,arguments);TRX_M={k:"",v:null};TRX_REP={rows:null,len:-1,ep:-1,v:null};S.sales=[];S.budget=[];S.mt=null;MT_MEMO={k:"",v:null};return r;};
(function(){var tabs=document.getElementById("tabs");if(!tabs||tabs.querySelector('[data-page="trendx"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","trendx");b.textContent="Trend Explorer";
  var tr=tabs.querySelector('[data-page="trend"]');if(tr&&tr.nextSibling)tabs.insertBefore(b,tr.nextSibling);else tabs.appendChild(b);})();
if(window.__TEST__)window.__TRX={state:function(){return TRX;},model:function(){return TRX_M.v;},list:function(){return TRX_M.v?trxList(TRX_M.v):[];},set:function(o){Object.assign(TRX,o||{});}};

/* ================= v3.0.0 phase 6 · compare and explain =================
   The window on screen against the previous window of the same length, or against the same days of last month (when the
   dates sit inside one month), under the same filters, through the same engine. Coverage gaps are named, every value says
   its source and denominator, the reason codes say how much was set by hand (recorded) and how much is inferred, and any
   chart point or group opens its records through the dashboard's own drill-down, under its permissions. */
var TRX_GOOD={short:"down",over:"down"};
var TRX_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
function trxCmpOn(M){return !!(M&&M.cmp&&!M.cmp.na&&M.av.ok);}
function trxDays(a,b){return Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5)+1;}
/* dates in the dashboard's own short style: "Sep 24, 2026", "Sep 1 – Sep 30, 2026" */
function trxDate(x){return x?dLabel(x)+", "+x.slice(0,4):"—";}
function trxRange(a,b){return a===b?trxDate(a):a.slice(0,4)===b.slice(0,4)?dLabel(a)+" – "+dLabel(b)+", "+b.slice(0,4):trxDate(a)+" – "+trxDate(b);}
function trxWindows(sl,mode){var from=sl.from,to=sl.to;if(!trIsDate(from)||!trIsDate(to))return null;
  if(mode==="md"){if(from.slice(0,7)!==to.slice(0,7))return {na:"Same days last month needs dates inside one month."};
    var pm=addDays(from.slice(0,8)+"01",-1).slice(0,7),dim=daysInMonth(pm+"-01"),d1=+from.slice(8,10),d2=+to.slice(8,10),pd=function(d){return pm+"-"+String(Math.min(d,dim)).padStart(2,"0");};
    if(d1>dim)return {na:TRX_MONTHS[+pm.slice(5,7)-1]+" has "+dim+" days, so day "+d1+" has no match."};
    return {from:pd(d1),to:pd(d2),clip:d2>dim?TRX_MONTHS[+pm.slice(5,7)-1]+" has "+dim+" days, so days "+(dim+1)+"–"+d2+" have no match.":"",label:"days "+d1+"–"+Math.min(d2,dim)+" of "+TRX_MONTHS[+pm.slice(5,7)-1]+" "+pm.slice(0,4)};}
  var P=hlPrevRange(from,to);return {from:P.from,to:P.to,clip:"",label:"the previous "+P.n+(P.n===1?" day":" days")};}
function trxCompare(M){var mode=M.st.cmp;if(!mode)return null;var sl=M.sl,W=trxWindows(sl,mode);if(!W)return null;if(W.na)return {mode:mode,na:W.na};
  var st=M.st,src=M.src,res={mode:mode,cur:{from:sl.from,to:sl.to},prev:{from:W.from,to:W.to},label:W.label,flags:[],groupTot:Object.create(null),total:null};if(W.clip)res.flags.push(W.clip);
  var first=allDates()[0];if(first&&W.from<first)res.flags.push("The previous window starts before the first loaded date ("+trxDate(first)+"), so part of it has no rows.");
  if(src==="ops"){var R=filterRows(Object.assign({},S.f,{from:W.from,to:W.to})),P=trCells(R,{from:W.from,to:W.to,grain:"month",g1:st.g1,g2:st.g2,lite:true});
    res.total=P.total;res.groupTot=P.groupTot;res.rows=R.length;var cc=M.strip.cov,pc=trxCov(R),curN=trxDays(sl.from,sl.to),prevN=trxDays(W.from,W.to);
    res.cov={curA:cc.dates.a.length,curN:curN,prevA:pc.dates.a.length,prevN:prevN,curF:cc.dates.f.length,prevF:pc.dates.f.length};
    if(!R.length)res.flags.push("No rows in the previous window under the same filters, so there is nothing to compare with.");
    else{if(res.cov.prevA<prevN)res.flags.push("The previous window has dispatch rows on "+res.cov.prevA+" of its "+prevN+" days.");if(res.cov.prevF<prevN)res.flags.push("The previous window has Daily FC rows on "+res.cov.prevF+" of its "+prevN+" days.");}
    if(res.cov.curA<curN)res.flags.push("This window has dispatch rows on "+res.cov.curA+" of its "+curN+" days"+(cc.lastA&&cc.lastA<sl.to?" (dispatch reported to "+trxDate(cc.lastA)+")":"")+".");}
  else{var Y=trxSrcWindow(M,W);res.total=Y.total;Y.groups.forEach(function(g){res.groupTot[g.key]=g.tot;});if(!Y.total)res.flags.push("No "+(src==="mt"?"Meridian":"sales")+" rows in the previous window under the same filters, so there is nothing to compare with.");}
  return res;}
/* the previous window for sales / budget / Meridian: the same build on that window's rows (salesView reads the date filter) */
function trxSrcWindow(M,W){var src=M.src,d=M.st.g1,opt={from:W.from,to:W.to,grain:"month"},R,bud=[],last=null;
  if(src==="mt")R=mtSlice({from:W.from,to:W.to}).filter(function(r){return r.ok;});
  else{var keep={from:S.f.from,to:S.f.to},V;S.f.from=W.from;S.f.to=W.to;try{V=salesView();}finally{S.f.from=keep.from;S.f.to=keep.to;}R=V.sales;bud=V.bud;last=V.lastSale;}
  return trxSrcBuild(src,R,bud,opt,d,M.unit,last);}
/* the change between two values: a rate shows its relative change (the percentage-point difference in the tooltip); a
   volume shows the KG difference and the relative change; bias has no better direction */
function trxChgHtml(m,now,was){if(now==null||was==null)return '<span class="ra-d ra-na">—</span>';
  if(m.u==="kg"){var v=now-was,good=TRX_GOOD[m.k]||"up",c=Math.abs(v)<0.5?"ra-zero":(v>0)===(good!=="down")?"ra-pos":"ra-neg";
    return '<span class="ra-d '+c+'" title="'+esc(relChg(now,was)+" ("+fmtKg(was)+" → "+fmtKg(now)+" KG)")+'">'+esc((v>0?"+":v<0?"−":"")+fmtKg(Math.abs(v))+" KG · "+relChg(now,was,1))+'</span>';}
  if(m.u==="sgn")return '<span class="ra-d ra-zero" title="'+esc(rateChgTip(now,was))+'">'+esc(rateChg(now,was,1))+'</span>';
  return chgPill(now,was,TRX_GOOD[m.k]||"up",true);}
/* each rate's denominator, as a tooltip on its cell */
function trxBaseTip(m,o){if(!o||m.u==="kg")return "";var t=m.k==="bach"?(o.sq==null?"No sales rows here · budget "+fmtKg(o.bq)+" KG":"Sales "+fmtKg(o.sq)+" ÷ budget "+fmtKg(o.bq)+" KG"):m.base==="f"?"Base: Daily FC "+fmtKg(o.f)+" KG":m.base==="cdp"?"Base: CDP "+fmtKg(o.cdp)+" KG":"";return t?' title="'+esc(t)+'"':"";}
var TRX_SRCTXT={fulfil:["Dispatch and Daily FC rows","f"],attain:["Dispatch and Daily FC rows","f"],a:["Dispatch rows",""],f:["Daily FC rows",""],short:["Dispatch − Daily FC, netted within the deviation grain",""],over:["Dispatch − Daily FC, netted within the deviation grain",""],
  cdp:["CDP rows",""],m:["Monthly FC rows",""],fcacc:["Daily FC and CDP rows","cdp"],cov:["Dispatch and CDP rows","cdp"],bias:["Daily FC and CDP rows","cdp"],sq:["Sales actual file",""],bq:["Sales budget file, prorated by day",""],bach:["Sales actual ÷ prorated budget","bq"],mkg:["Meridian Trade sales file, eligible rows, credits netted",""]};
function trxCmpPanel(M){var C2=M.cmp;if(!C2)return "";var title="Compare: "+trxRange(M.sl.from,M.sl.to)+" with "+(C2.na?"—":C2.label+" ("+trxRange(C2.prev.from,C2.prev.to)+")");
  if(C2.na)return visual(12,"Compare",metaFor(M.sl),emptyBox(esc(C2.na)),"");
  var ks=M.src==="ops"?["fulfil","attain","a","f","short","over","fcacc"]:M.src==="bud"?["sq","bq","bach"]:[M.met.k];if(ks.indexOf(M.met.k)<0)ks.push(M.met.k);
  var cur=M.C.total||{},was=C2.total||{},base=function(m,o){var b=TRX_SRCTXT[m.k],k=b&&b[1];if(!k||!o)return "";return (k==="f"?"Daily FC ":k==="cdp"?"CDP ":"Budget ")+fmtKg(o[k])+" KG";};
  var rows=ks.map(function(k){var m=trxMet(k),bt=TRX_SRCTXT[k]||["",""],bc=base(m,cur),bp=base(m,was);
    return '<tr><td>'+esc(m.l+(m.u==="kg"?" KG":""))+(m.na?'<sup class="tre-na" title="Not additive">ⁿ</sup>':'')+'</td><td>'+trxCellHtml(m,trxVal(m,cur))+'</td><td>'+trxCellHtml(m,trxVal(m,was))+'</td><td>'+trxChgHtml(m,trxVal(m,cur),trxVal(m,was))+'</td><td class="tre-l2">'+esc(bt[0]+(bc?" · base "+bc+" now, "+(bp||"—")+" before":""))+'</td></tr>';}).join("");
  var tb='<div class="tblwrap"><table class="mx tre-cmp"><caption class="sr">'+esc(title)+'</caption><thead><tr><th scope="col">Measure</th><th scope="col">This window</th><th scope="col">Previous window</th><th scope="col">Change</th><th scope="col" class="tre-l2">Source and denominator</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  var fl=C2.flags.length?'<ul class="tre-flags">'+C2.flags.map(function(f){return '<li>'+esc(f)+'</li>';}).join("")+'</ul>':'<p class="tre-ok">Both windows are fully covered by dispatch and Daily FC rows.</p>';
  return visual(12,title,"",fl+tb+(M.src==="ops"?trxReasons(M):""),note("Same filters, formulas and deviation grain in both windows. A change between two rates is relative (the percentage-point difference is in its tooltip); a volume shows the KG difference and the relative change."));}
/* the reason codes behind the fulfillment delta in this window, with the share set by hand (recorded) or inferred */
function trxReasons(M){var D,X,RS;try{D=fdCalc(M.sl);X=fdShown(D);RS=fdRcShown(D,X);}catch(e){return "";}if(!D||!D.rc||!D.rc.length)return "";
  var I=D.rc.map(function(x,i){return i;}).filter(function(i){return RS.kg[i]>0;}).sort(function(a,b){return RS.kg[b]-RS.kg[a];}),top=I.slice(0,6),more=I.length-top.length;
  var rows=top.map(function(i){var x=D.rc[i],h=x.side==="short"&&x.k!=="ushort"?(x.kg?x.hand/x.kg:0):null;
    return '<tr><td>'+esc(fdRcName(x)+(x.fam?" · "+suRcFamName(x.fam):""))+'</td><td>'+esc(x.side==="short"?"Shortfall":"Oversupply")+'</td><td>'+fmtKg(RS.kg[i])+'</td><td>'+esc(pctPts(RS.pt[i]))+'</td><td class="tre-l2">'+xbTag(h)+'</td></tr>';}).join("");
  var w=fdWarnText(D);
  return '<h4 class="tre-h4">Reasons behind the fulfillment delta in this window</h4><div class="tblwrap"><table class="mx tre-rsn"><caption class="sr">Reason codes in this window, recorded or inferred</caption><thead><tr><th scope="col">Reason code</th><th scope="col">Side</th><th scope="col">KG in the delta</th><th scope="col">% of Daily FC</th><th scope="col" class="tre-l2">Recorded or inferred</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    note((more?more+" smaller reason codes are not listed. ":"")+"“Set by hand” is recorded in the stand-up; “Inferred” is suggested by the 360° matching and not yet set by hand; “Rule” has no order line behind it."+(w?" "+w:""));}
/* records: a chart point (group × period) or a table row (group × the window) opens the rows behind it */
function trxPoint(key,bk){var M=TRX_M.v;if(!M||!can("view"))return;var b=bk?M.C.buckets.filter(function(x){return x.key===bk;})[0]:null,range={from:b?b.from:M.sl.from,to:b?b.to:M.sl.to};
  if(key==="~"){toast("“Other” combines "+M.rest+" groups: open a group's row in the table for its records.");return;}
  var g=key&&key!=="*"?M.C.groups.filter(function(x){return x.key===key;})[0]:null,extra={};if(g&&M.st.g1)M.dims.forEach(function(d,i){extra[d]=[g.vals[i]];});
  if(M.src==="ops"){openDrill(DR_M[M.met.k]?M.met.k:"fulfil",{extra:extra,range:range,dim:M.st.g1&&!g?M.st.g1:undefined});return;}
  trxSrcRecords(M,g,range);}
var _drSliceTRX=drSlice;drSlice=function(){if(!DR.range)return _drSliceTRX();var f=Object.assign({},S.f,{from:DR.range.from,to:DR.range.to});if(DR.extra)Object.keys(DR.extra).forEach(function(d){f[d]=DR.extra[d].slice();});return slice({f:f});};
var _drExtraTRX=drExtraText;drExtraText=function(){var t=_drExtraTRX();return DR.range?(t?t+" · ":"")+"Dates: "+trxRange(DR.range.from,DR.range.to):t;};
var _openDrillTRX=openDrill;openDrill=function(k,opts){DR.range=opts&&opts.range&&trIsDate(opts.range.from)&&trIsDate(opts.range.to)?{from:opts.range.from,to:opts.range.to}:null;
  if(DR.range&&opts&&!opts.extra)opts=Object.assign({},opts,{extra:{}});return _openDrillTRX(k,opts);};
/* sales and Meridian records: the rows behind the value, in a dialog; the CSV follows the Export permission */
function trxSrcRecords(M,g,range){var src=M.src,d=M.st.g1,key=function(r){return src==="mt"?trMtKey(r,d):trSalesKey(r,d);},R;
  if(src==="mt")R=mtSlice({from:range.from,to:range.to}).filter(function(r){return r.ok;});else{var kf={from:S.f.from,to:S.f.to},V;S.f.from=range.from;S.f.to=range.to;try{V=salesView();}finally{S.f.from=kf.from;S.f.to=kf.to;}R=V.sales;}
  R=R.filter(function(r){return r.d&&r.d>=range.from&&r.d<=range.to&&(!g||key(r)===g.key);}).sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});
  var U=src==="mt"?"KG":unitLabel(M.unit),qOf=function(r){return src==="mt"?r.kg:salesQ(r,M.unit);},H=src==="mt"?["Invoice date","Product","Customer","Channel","KG"]:["Date","Product","SKU","Customer","Major channel",U];
  var line=function(r){return src==="mt"?[r.d,r.p,r.bp||"",r.ch||"",qOf(r)]:[r.d,r.p,r.sku||"",r.cu||"",r.ach||"",qOf(r)];},tot=R.reduce(function(a,r){return a+qOf(r);},0),show=R.slice(0,500);
  var tb='<p class="tre-bk">'+esc((g?trxGName(M,g)+" · ":"")+trxRange(range.from,range.to)+" · "+fmtKg(R.length)+" rows · "+fmtKg(tot)+" "+U)+(R.length>show.length?esc(" · the first 500 are listed"):"")+'</p><div class="tblwrap"><table class="mx tre-recs"><thead><tr>'+H.map(function(h){return '<th scope="col">'+esc(h)+'</th>';}).join("")+'</tr></thead><tbody>'+
    show.map(function(r){return '<tr>'+line(r).map(function(v,i){return '<td>'+(i===H.length-1?fmtKg(v):esc(i===0?trxDate(v):v))+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  var btns=[];if(can("export"))btns.push({label:"Download CSV",onClick:function(){var aoa=[H].concat(R.map(line));saveBlob("Order_Fulfillment_"+(src==="mt"?"Meridian":"Sales")+"_records.csv",new Blob([drCsv(aoa)],{type:"text/csv;charset=utf-8"}));audit("Export records",(src==="mt"?"Meridian":"Sales")+" "+range.from+".."+range.to);toast("CSV downloaded.");return false;}});
  btns.push({label:"Close",pri:true});modal((src==="mt"?"Meridian direct sales":"Actual sales")+" — records",tb,btns);}

/* ================= v3.0.0 phase 7 · export: the view on screen, from the same model =================
   The explorer's Excel button and the header's "This page" export write the same workbook: the grouped table (every group
   matching the search, in the order on screen, with the same headers), the chart series, the comparison, the strip and an
   About sheet with the filters, period boundaries and formulas. Volumes are whole KG as on screen; rates keep their value
   and show as 0.0 %. Both paths check the Export permission and are audited. */
function trxAoaNum(m,x){return x==null||!isFinite(x)?"":m.u==="kg"?Math.round(x):x;}
/* a KG difference as the screen shows it: the difference rounded, not the difference of two rounded values (review finding 10) */
function trxRound(v){return (v<0?-1:1)*Math.round(Math.abs(v));}
function trxSheets(wb,used){var M=TRX_M.v;if(!M)return;var st=M.st,met=M.met,B=M.C.buckets,ok=M.av.ok,C2=trxCmpOn(M)?M.cmp:null,L=trxList(M),cols=M.cols,H=[],P=[];
  var push=function(h,pct){H.push(h);if(pct)P.push(H.length-1);};
  if(st.g1)M.dims.forEach(function(d){push(trxDimName(d));});else push("Selection");
  cols.forEach(function(c){var m=trxMet(c[0]);push(c[1],m.u!=="kg");});
  if(C2){push("Before: "+met.l.replace(/ \(.*$/,"")+(met.u==="kg"?" KG":""),met.u!=="kg");if(met.u==="kg")push("Change KG");push("Change (relative)",true);}
  if(ok)B.forEach(function(b){var bf=trxBF(M,b);push(trxBShort(b,st.grain)+(b.partial?" (partial, "+b.inDays+" of "+b.days+" days)":"")+(bf?" ("+bf.t+")":""),met.u!=="kg");});
  var line=function(lbl,tot,cellOf,key){var r=lbl.slice();cols.forEach(function(c){var m=trxMet(c[0]);r.push(trxColNA(M,m)?"n/a":trxAoaNum(m,trxVal(m,tot)));});
    if(C2){var pv=key==null?C2.total:C2.groupTot[key],now=trxVal(met,tot),was=trxVal(met,pv);r.push(trxAoaNum(met,was));if(met.u==="kg")r.push(now==null||was==null?"":trxRound(now-was));r.push(now==null||was==null||Math.abs(was)<1e-12?"":(now-was)/Math.abs(was));}
    if(ok)B.forEach(function(b){r.push(trxAoaNum(met,trxBVal(M,cellOf(b),b)));});return r;};
  var aoa=[H];aoa.push(line(st.g1?["All selected"].concat(M.dims.length>1?[""]:[]):["Total"],M.C.total,function(b){return M.C.bucketTot[b.key];},null));
  L.forEach(function(g){aoa.push(line(g.label.map(function(v,i){return M.dims[i]==="bp"?custLabel(v):v;}),g.tot,function(b){return M.C.cells[g.key+"|"+b.key];},g.key));});
  xlAdd(wb,used,"Trend Explorer",aoa,P);
  if(ok){var sh=[["Period","From","To","Days in the range","Partial or not reported"]],ser=[];if(!st.g1)ser.push(["All selected",function(b){return M.C.bucketTot[b.key];}]);else{M.top.forEach(function(g){ser.push([trxGName(M,g),function(b){return M.C.cells[g.key+"|"+b.key];}]);});if(M.other)ser.push(["Other ("+M.rest+" groups)",function(b){return M.other.bucketTot[b.key];}]);if(met.u!=="kg")ser.push(["All selected",function(b){return M.C.bucketTot[b.key];}]);}
    ser.forEach(function(x){sh[0].push(x[0]+" · "+met.l+(met.u==="kg"?" KG":""));});
    B.forEach(function(b){sh.push([b.label,b.from,b.to,b.inDays,trxBText(M,b)].concat(ser.map(function(x){return trxAoaNum(met,trxBVal(M,x[1](b),b));})));});
    xlAdd(wb,used,"Chart series",sh,met.u!=="kg"?ser.map(function(x,i){return 5+i;}):[]);}
  if(M.cmp&&!M.cmp.na){var ks=M.src==="ops"?["fulfil","attain","a","f","short","over","fcacc"]:M.src==="bud"?["sq","bq","bach"]:[met.k];if(ks.indexOf(met.k)<0)ks.push(met.k);var cu=M.C.total||{},wa=M.cmp.total||{},cp=[["Measure","This window","Previous window","Change","Change (relative)","Source"]],pp=[];
    ks.forEach(function(k,i){var m=trxMet(k),a=trxVal(m,cu),b=trxVal(m,wa);if(m.u!=="kg")pp.push(i+1);cp.push([m.l+(m.u==="kg"?" KG":""),trxAoaNum(m,a),trxAoaNum(m,b),a==null||b==null?"":m.u==="kg"?trxRound(a-b):"",a==null||b==null||Math.abs(b)<1e-12?"":(a-b)/Math.abs(b),(TRX_SRCTXT[k]||[""])[0]]);});
    var ws=XLSX.utils.aoa_to_sheet(cp);ws["!cols"]=cp[0].map(function(h){return {wch:Math.max(14,String(h).length+2)};});for(var r=1;r<cp.length;r++){var mm=trxMet(ks[r-1]);[1,2].forEach(function(c){var a=XLSX.utils.encode_cell({r:r,c:c});if(mm.u!=="kg"&&ws[a]&&typeof ws[a].v==="number")ws[a].z="0.0%";});var a4=XLSX.utils.encode_cell({r:r,c:4});if(ws[a4]&&typeof ws[a4].v==="number")ws[a4].z="0.00%";}
    XLSX.utils.book_append_sheet(wb,ws,xlName("Compare",used));}
  var X=M.strip,T=X.T||{};xlAdd(wb,used,"Summary strip",[["Card","Value","Note"],["Fulfillment",T.fulfil==null?"":T.fulfil,"of "+fmtKg(T.f)+" KG Daily FC"],["Attainment",T.attain==null?"":T.attain,"Dispatch ÷ Daily FC"],["Dispatched KG",Math.round(T.a||0),""],["Shortfall KG",Math.round(T.short||0),"netted within the deviation grain"],["Oversupply KG",Math.round(T.over||0),"netted within the deviation grain"]]
    .concat(X.rep.map(function(x){return ["Reporting date · "+x[0],x[1]||"not reported",""];})),[]);
  var ab=[["Trend Explorer",""],["Dates",M.sl.from+" to "+M.sl.to],["Period",(TRX_GRAIN.filter(function(g){return g[0]===st.grain;})[0]||["",""])[1]],["Periods",B.length+(B.some(function(b){return b.partial;})?" (partial: "+B.filter(function(b){return b.partial;}).map(function(b){return b.label+", "+b.inDays+" of "+b.days+" days";}).join("; ")+")":"")],
    ["Grouping",st.g1?M.dims.map(trxDimName).join(" × "):"Total"],["Measure",met.l],["Chart","Top "+st.n+(M.rest?" and Other ("+M.rest+" groups, recomputed from their rows)":"")],["Search",TRX.q||"(none)"],["Sort",TRX.sk+(TRX.sd>0?" ascending":" descending")],
    ["Compare",M.cmp?(M.cmp.na?M.cmp.na:M.cmp.label+" ("+M.cmp.prev.from+" to "+M.cmp.prev.to+")"):"Off"],["Filters",filtersText()],["Rows in the selection",M.sl.rows.length],["Fulfillment",fText("fulfil")],["Attainment",fText("attain")],["FC accuracy",fText("fcacc")],
    ["Deviation level",(FORM_GRAINS.filter(function(g){return g[0]===(S.settings.grain||"p_s");})[0]||[0,"Product × size"])[1]],["Not additive","Shortfall and oversupply are netted within the deviation level in each cell, so cells do not add up across groups or periods."]];
  if(!ok)ab.push(["Not available",M.av.why]);M.notes.forEach(function(n){ab.push(["Note",n]);});(M.cover||[]).forEach(function(f){ab.push(["Reported",f]);});if(M.cmp&&M.cmp.flags)M.cmp.flags.forEach(function(f){ab.push(["Coverage",f]);});
  ab.push(["Exported",new Date().toLocaleString()],["By",S.user||"(open access)"]);xlAdd(wb,used,"About",ab);}
function trxExcel(){if(!can("export"))return false;if(!window.XLSX){toast("Excel export isn't available.",true);return false;}var M=TRX_M.v;if(!M)return false;var wb=XLSX.utils.book_new(),used={};trxSheets(wb,used);
  saveBlob("Order_Fulfillment_Trend_Explorer_"+M.sl.from+"_to_"+M.sl.to+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  audit("Export Excel","Trend Explorer · "+M.met.l+" by "+(M.dims.map(trxDimName).join(" × ")||"total")+" · "+M.sl.from+" – "+M.sl.to);toast("Excel file downloaded ("+wb.SheetNames.length+" sheets).");return true;}
var _xlPageTablesTRX=xlPageTables;xlPageTables=function(wb,used){if(S.page==="trendx"&&TRX_M.v){trxSheets(wb,used);return;}return _xlPageTablesTRX(wb,used);};

/* ================= v3.0.0 phase 8 · the chart without a mouse =================
   The canvas takes the focus (Tab) and says what it holds; the arrow keys move along the periods (left / right) and the
   series (up / down), showing the tooltip of the point; Enter or Space opens that point's records. A visually hidden table
   carries every value of the chart for screen readers (inside a 1 px box, so it never widens the page). */
function trxChartTable(M){if(!M.av.ok)return "";var met=M.met,B=M.C.buckets,ser=[];if(!M.st.g1)ser.push(["All selected",function(b){return M.C.bucketTot[b.key];}]);
  else{M.top.forEach(function(g){ser.push([trxGName(M,g),function(b){return M.C.cells[g.key+"|"+b.key];}]);});if(M.other)ser.push(["Other ("+M.rest+" groups)",function(b){return M.other.bucketTot[b.key];}]);if(met.u!=="kg")ser.push(["All selected",function(b){return M.C.bucketTot[b.key];}]);}
  return '<div class="sr"><table class="tre-srt"><caption>'+esc("Chart data: "+met.l+" by "+TRX_NOUN[M.st.grain][0])+'</caption><thead><tr><th scope="col">Period</th>'+ser.map(function(x){return '<th scope="col">'+esc(x[0])+'</th>';}).join("")+'</tr></thead><tbody>'+
    B.map(function(b){var x=trxBText(M,b),bf=trxBF(M,b);return '<tr><th scope="row">'+esc(b.label+(x?" ("+x+")":""))+'</th>'+ser.map(function(s){return '<td>'+esc(bf&&bf.na?"not reported":trxFmt(met,trxVal(met,s[1](b))))+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';}
function trxChartKeys(ch,M){var cv=document.getElementById("treChart");if(!ch||!cv)return;var B=M.C.buckets,D=ch.data.datasets,at={d:0,i:-1};
  cv.tabIndex=0;cv.setAttribute("role","img");cv.setAttribute("aria-label","Chart of "+M.met.l+" by "+TRX_NOUN[M.st.grain][0]+": "+D.length+" series, "+B.length+" periods. Arrow keys move between points; Enter opens the records of a point. The values are also in the table below.");
  var show=function(){var v=D[at.d]&&D[at.d].data[at.i];var el=[{datasetIndex:at.d,index:at.i}];try{ch.setActiveElements(el);ch.tooltip.setActiveElements(el,{x:0,y:0});ch.update("none");}catch(e){}
    var live=document.getElementById("treLive");var bx=trxBText(M,B[at.i]),bn=trxBF(M,B[at.i]);if(live)live.textContent=D[at.d].label+", "+B[at.i].label+(bx?" ("+bx+")":"")+": "+(v==null?(bn&&bn.na?"not reported":"no value"):trxFmt(M.met,M.met.u==="kg"?v:v/100));};
  cv.addEventListener("keydown",function(e){var k=e.key;if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","Enter"," "].indexOf(k)<0)return;e.preventDefault();
    if(k==="Enter"||k===" "){if(at.i>=0&&D[at.d])trxPoint(D[at.d]._k,B[at.i].key);return;}
    if(at.i<0){at.i=0;at.d=0;}else if(k==="ArrowRight")at.i=Math.min(B.length-1,at.i+1);else if(k==="ArrowLeft")at.i=Math.max(0,at.i-1);else if(k==="Home")at.i=0;else if(k==="End")at.i=B.length-1;
    else if(k==="ArrowDown")at.d=Math.min(D.length-1,at.d+1);else if(k==="ArrowUp")at.d=Math.max(0,at.d-1);show();});
  cv.addEventListener("blur",function(){try{ch.setActiveElements([]);ch.tooltip.setActiveElements([],{x:0,y:0});ch.update("none");}catch(e){}});
  if(!document.getElementById("treLive")){var l=document.createElement("div");l.id="treLive";l.className="sr";l.setAttribute("aria-live","polite");cv.parentNode.appendChild(l);}}
if(window.__TEST__)Object.assign(window.__TRX,{sheets:function(){var wb=XLSX.utils.book_new();trxSheets(wb,{});return wb.SheetNames.map(function(n){return [n,XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true})];});},cmp:function(){return TRX_M.v&&TRX_M.v.cmp;},point:function(k,b){trxPoint(k,b);},excel:function(){return trxExcel();},reset:function(){TRX_M={k:"",v:null};},drRows:function(){return drSlice().rows.length;},drRange:function(){return DR.range;}});
