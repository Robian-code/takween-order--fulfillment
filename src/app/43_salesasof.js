/* ================= Sales reporting date — transactions vs cumulative snapshots, the as-of date (v2.5.0) =================
   Two options in the sales column-matching dialog (users who may load data):
   · "This file holds": Transactions (each sale once — the default, as before) or a Cumulative snapshot (month-to-date
     totals as of one date). A snapshot's rows all sit on its as-of date and cover the 1st of that month to that date.
     Loading it replaces the sales held for those dates — earlier snapshots and transactions — so nothing is counted twice.
     A snapshot older than the one held for its month is not loaded: the latest cumulative figure is kept. A later
     transaction file leaves out its rows that a held snapshot already covers, and says how many.
   · "Reporting as-of date": for a file with no usable date column (every row gets that date), or to date a snapshot by
     hand. It is kept on the file's dataset entry and labelled "entered by hand at import" wherever it is shown.
   saReport() is what the Executive Brief reads: Actual Sales under the slicers (salesView, as the Sales page), cut to the
   operational period and an as-of date, with the reporting date taken from the transactions — never today's date and
   never a file's load date — and every gap disclosed: days with no sales rows (not read as zero), sales that stop before
   the operational actuals, sales beyond the period, snapshots that cannot be cut at an earlier date. The Meridian Trade
   file (the modeled 1:1 proxy) is never part of Actual Sales.                                                         */
function saMonthStart(d){return d.slice(0,8)+"01";}
function saMonthName(d){return new Date(saMonthStart(d)+"T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"});}
function saDsMap(){var m={};(S.datasets||[]).forEach(function(d){m[d.id]=d;});return m;}
function saSnaps(){return (S.datasets||[]).filter(function(d){return d.type==="sales"&&d.mode==="snap"&&d.asOf;});}
function saCover(d){return {from:saMonthStart(d.asOf),to:d.asOf};}
/* the dialog's two fields (sales only) */
function saOptsHtml(){return '<div class="frow sa-opt" style="margin-top:10px"><div class="fld"><label>This file holds</label><select id="gMode"><option value="tx">Transactions — each sale once</option><option value="snap">Cumulative snapshot — month-to-date totals as of one date</option></select></div>'+
  '<div class="fld"><label>Reporting as-of date (only if the file has no date column, or to date a snapshot)</label><input type="date" id="gAsOf"></div></div>'+
  '<div class="vnote">Transactions are added as they are. A cumulative snapshot replaces the sales held from the 1st of its month to its date, so a total is never added to itself. An as-of date you enter is labelled “entered by hand at import”.</div>';}
function saReadOpts(back){var m=back.querySelector("#gMode"),a=back.querySelector("#gAsOf"),v=a&&/^\d{4}-\d{2}-\d{2}$/.test(a.value)?a.value:null;return {mode:m&&m.value==="snap"?"snap":"tx",asOf:v};}
/* what the review does with the rows: called by reviewGeneric (sales only) before it counts them */
/* a d/m/y column where no day goes above 12 reads either way (the base then takes month/day) */
function saAmbig(g,idx){if(!g||idx==null)return false;var any=false;for(var i=0;i<g.rows.length&&i<3000;i++){var v=g.rows[i][idx];if(typeof v!=="string")continue;var m=v.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);if(!m)continue;if(+m[1]>12||+m[2]>12)return false;if(+m[1]!==+m[2])any=true;}return any;}
function saPlan(b,map,opt,g){var st=b.stats,P={mode:opt.mode==="snap"?"snap":"tx",hand:false,asOf:null,lines:[],full:b.rows.slice(),drop:0};
  if(map.date==null&&opt.asOf){P.hand=true;P.asOf=opt.asOf;P.lines.push('<span class="vnote">No date column: every row is dated '+esc(dLabel(opt.asOf,true))+', the reporting as-of date entered by hand. The brief and the Data page label it so.</span>');}
  if(P.mode==="snap"){var asOf=opt.asOf||st.to;if(!asOf)return P;if(opt.asOf&&map.date!=null){P.hand=true;P.lines.push('<span class="vnote">The snapshot is dated '+esc(dLabel(asOf,true))+', the as-of date entered by hand (the file’s own dates run '+esc(dLabel(st.from,true))+' – '+esc(dLabel(st.to,true))+').</span>');}
    var span=st.from&&st.from<saMonthStart(asOf);P.asOf=asOf;P.from=saMonthStart(asOf);P.to=asOf;
    if(!opt.asOf&&saAmbig(g,map.date))P.lines.push('<span class="warnline">The file’s date reads either way (day/month or month/day): it was read as '+esc(dLabel(asOf,true))+'. If that is not the snapshot’s date, enter the as-of date by hand.</span>');
    b.rows.forEach(function(r){r.d=asOf;});st.from=P.from;st.to=asOf;
    var held=saSnaps().filter(function(d){return d.asOf.slice(0,7)===asOf.slice(0,7);}).sort(function(x,y){return x.asOf<y.asOf?1:-1;})[0];
    if(held&&held.asOf>asOf){P.block='A newer cumulative snapshot of '+saMonthName(asOf)+' is already loaded (as of '+dLabel(held.asOf,true)+', “'+held.name+'”). This one is as of '+dLabel(asOf,true)+', so it is not loaded: the latest cumulative figure is kept.';return P;}
    var n=S.sales.filter(function(r){return r.d>=P.from&&r.d<=P.to;}).length;
    P.lines.push('<span class="vnote"><b>Cumulative snapshot as of '+esc(dLabel(asOf,true))+'</b>: it covers 1 – '+esc(dLabel(asOf,true))+'. Its rows all sit on that date, so daily charts and selling days don’t show the days inside it.</span>');
    if(n)P.lines.push('<span class="warnline">Loading it replaces the '+fmtKg(n)+' sales rows held for 1 – '+esc(dLabel(asOf,true))+(held?' (including the snapshot as of '+esc(dLabel(held.asOf,true))+')':'')+': the snapshot already counts them.</span>');
    if(span)P.lines.push('<span class="warnline">The file’s dates start before '+esc(dLabel(P.from,true))+'. A snapshot covers its own month only, so those rows are dated '+esc(dLabel(asOf,true))+' too.</span>');
    P.acts=[["replaceSnap","Replace sales dated 1 – "+dLabel(asOf,true)+" with this snapshot"],["replaceAll","Replace ALL sales data"],["skip","Skip this file"]];P.def="replaceSnap";return P;}
  var C=saSnaps().map(saCover);if(!C.length)return P;
  var keep=b.rows.filter(function(r){return !C.some(function(c){return r.d>=c.from&&r.d<=c.to;});});P.drop=b.rows.length-keep.length;
  if(P.drop){var q=0,v=0;b.rows.forEach(function(r){if(keep.indexOf(r)<0){q+=(r.q!=null?r.q:r.qh)||0;v+=r.val||0;}});st.kept-=P.drop;st.qty-=q;st.value-=v;b.rows=keep;
    P.lines.push('<span class="warnline">'+fmtKg(P.drop)+' rows are dated inside a cumulative snapshot already loaded ('+C.map(function(c){return dLabel(c.from)+" – "+dLabel(c.to,true);}).join(", ")+') and are not loaded: the snapshot already counts them. To use this file’s rows instead, remove the snapshot on the Data page first, or choose “Replace ALL sales data”.</span>');
    if(!keep.length){P.acts=[["skip","Skip this file (the snapshot already counts its rows)"],["replaceAll","Replace ALL sales data with this file"]];P.def="skip";}}
  return P;}
/* the dataset entry keeps how the file was read */
function saDsInfo(d){if(!d||d.type!=="sales")return "";return (d.mode==="snap"?"Cumulative snapshot as of "+dLabel(d.asOf,true):"")+(d.asOfHand?(d.mode==="snap"?" — ":"")+"as-of date "+(d.mode==="snap"?"":dLabel(d.asOf,true)+" ")+"entered by hand at import":"");}

/* ---------- what the brief reads ---------- */
var SA_ASOF=null; /* the brief's as-of date (null = the latest reported) */
function saReportDates(){return uniq(S.sales.map(function(r){return r.d;})).sort();}
function saReport(sl,asOf){sl=sl||slice();var o={has:S.sales.length>0,unit:lsGet("of_sales_unit","ho"),cur:S.settings.currency||"SAR",notes:[],warn:[]};
  if(!o.has){o.reported=null;return o;}
  var all=saReportDates(),M=saDsMap(),V=salesView({ch:[],cu:[]}),pf=sl.from||all[0],pt=sl.to||all[all.length-1];
  o.latestAll=all[all.length-1];o.dates=all.filter(function(d){return d>=pf&&d<=pt;});
  o.asOf=asOf&&/^\d{4}-\d{2}-\d{2}$/.test(asOf)&&asOf>=pf&&asOf<=pt?asOf:null;var to=o.asOf||pt;o.from=pf;o.to=to;o.periodTo=pt;o.actualTo=sl.actualTo||pt;
  var R=V.sales.filter(function(r){return r.d>=pf&&r.d<=to;});o.rows=R.length;
  o.reported=R.length?R.reduce(function(a,r){return r.d>a?r.d:a;},R[0].d):null;
  var t=sagg(R,o.unit);o.q=t.q;o.v=t.hasV?t.v:null;o.hasV=t.hasV;
  /* the budget as the Sales page reads it: spread over its days up to the last reported date */
  o.hasB=V.bud.length>0&&!V.budNA&&useBudget();if(o.hasB&&V.naB.length){o.hasB=false;o.notes.push("The budget has no "+V.naB.join(", ")+" split, so no achievement for this selection");}if(o.hasB&&o.reported){var bT=budSum(V.bud,pf,o.reported,o.unit);o.bq=bT.q;o.bv=bT.v;o.ach=bT.q>0?t.q/bT.q:null;o.achV=t.hasV&&bT.v>0?t.v/bT.v:null;}
  if(V.budNA)o.notes.push(V.budNA);
  /* the volume's unit, as the Sales page states it: rows without that unit in the file are converted with item yields */
  var su=S.settings.salesUnit||"product",conv=R.filter(function(r){var ho=r.qh!=null||(r.qh==null&&su==="ho");return o.unit==="ho"?!ho:(r.q==null);}).length;o.conv=conv;
  if(conv)o.notes.push("Volume converted to "+unitLabel(o.unit)+" with item yields: "+fmtKg(conv)+" of "+fmtKg(R.length)+" rows");
  if(o.hasB&&(S.settings.budgetUnit||"ho")!==o.unit)o.notes.push("The budget is converted to "+unitLabel(o.unit)+" with average yields");
  if(S.fx&&((S.fx.ch||[]).length||(S.fx.cu||[]).length))o.notes.push("The Sales page’s Major channel and Actual customer filters don’t apply here");
  /* where the dates come from: transactions, hand-entered as-of dates, snapshots; the load date is shown apart */
  var ids=uniq(R.map(function(r){return r.ds;})),D=ids.map(function(i){return M[i];}).filter(Boolean);
  o.hand=D.filter(function(d){return d.asOfHand;}).map(function(d){return {name:d.name,asOf:d.asOf,by:d.by||""};});
  o.snaps=D.filter(function(d){return d.mode==="snap";}).map(function(d){return {name:d.name,asOf:d.asOf,from:saMonthStart(d.asOf)};});
  var sd=(S.datasets||[]).filter(function(d){return d.type==="sales"&&d.loadedAt;}).map(function(d){return d.loadedAt;}).sort();o.loadedAt=sd.length?sd[sd.length-1].slice(0,10):null;
  var snapIds={};saSnaps().forEach(function(d){snapIds[d.id]=1;});o.txFrom=R.length?R.reduce(function(a,r){var d=snapIds[r.ds]?saMonthStart(r.d):r.d;return d<a?d:a;},snapIds[R[0].ds]?saMonthStart(R[0].d):R[0].d):null;if(o.txFrom&&o.txFrom<pf)o.txFrom=pf;
  /* days with no sales rows at all (any product, any channel) between the period start and the reported date: not zero, missing */
  if(o.reported){var have={},cov=saSnaps().map(saCover);S.sales.forEach(function(r){have[r.d]=1;});var miss=[];
    for(var d=pf;d<=o.reported;d=addDays(d,1)){if(!have[d]&&!cov.some(function(c){return d>=c.from&&d<=c.to;}))miss.push(d);}o.missing=miss;}else o.missing=[];
  /* snapshots outside the cut: one dated after the as-of date can't be read at an earlier date; one that starts before the period */
  saSnaps().forEach(function(d){if(d.asOf>to&&saMonthStart(d.asOf)<=to&&d.asOf>=pf)o.warn.push("The "+saMonthName(d.asOf)+" figures are a cumulative snapshot as of "+dLabel(d.asOf,true)+": a month-to-date total can't be read at an earlier date, so it is not in these figures.");
    else if(ids.indexOf(d.id)>=0&&saMonthStart(d.asOf)<pf)o.warn.push("The cumulative snapshot as of "+dLabel(d.asOf,true)+" covers 1 – "+dLabel(d.asOf,true)+", which starts before the period ("+dLabel(pf,true)+"): its total includes those days, as on the Sales page.");});
  if(o.reported&&o.actualTo&&o.reported<o.actualTo)o.stale=dayDiff(o.reported,o.actualTo);
  if(!o.asOf&&o.latestAll>pt)o.notes.push("Sales are reported up to "+dLabel(o.latestAll,true)+"; these figures stop at "+dLabel(pt,true)+", the end of the period.");
  if(V.naS.length)o.notes.push("Sales have no "+V.naS.join(", ")+" split, so "+(V.naS.length>1?"those filters don’t":"that filter doesn’t")+" apply to them.");
  if(S.f.ch.length||S.f.bp.length)o.notes.push("The Channel and Customer (BP) slicers describe dispatch and don’t apply to sales.");
  var yOn=typeof cmUsed==="function"?cmUsed().filter(function(a){return S.f[a.key]&&S.f[a.key].length;}).map(function(a){return a.label;}):[];if(yOn.length)o.notes.push("The customer master slicers ("+yOn.join(", ")+") apply to the sales too, through your cleaning of the customer master.");
  o.meridian=!!(S.mt&&S.mt.rows&&S.mt.rows.length);
  return o;}
/* the Sales page says when a snapshot is in its figures */
var _pgSalesSA=pgSales;pgSales=function(el){_pgSalesSA(el);try{var V=salesView(),M=saDsMap(),seen={},sn=[];V.sales.forEach(function(r){var d=M[r.ds];if(d&&d.mode==="snap"&&!seen[d.id]){seen[d.id]=1;sn.push(d);}});
  if(!sn.length)return;var h=el.querySelector(".pagehead");if(!h)return;var n=document.createElement("div");n.className="note-box sa-snapnote";
  n.textContent="Includes "+(sn.length>1?sn.length+" cumulative snapshots":"a cumulative snapshot")+" ("+sn.map(function(d){return "1 – "+dLabel(d.asOf,true);}).join(", ")+"): its totals sit on its as-of date, so the daily charts and selling days don’t show the days inside it.";
  h.parentNode.insertBefore(n,h.nextSibling);}catch(e){console.error(e);}};
