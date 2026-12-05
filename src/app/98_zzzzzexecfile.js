/* ================= v4.4.0 · Executive file — a small page for management, made from what you choose to share =================
   You asked for an Executive HTML built with your "Executive HTML Dashboard" skill: compressed, not carrying the big data,
   showing the data and graphs you choose, where you decide what is shared and whether the reader may take Excel tables out
   of it, opened by a hidden click under the Admin button, behind a password you create and give whenever it is asked.
   - The way in is hidden: a click just under the header's "Admin" button (Analysis: Admin · Management), or Alt+Shift+E.
     Nothing on the page shows it, and a signed-in Viewer has no such button. It needs the export permission.
   - The password: created the first time (in a protected file by an Admin), then asked every time the panel opens. It is
     kept with the dashboard's settings as a sealed check (PBKDF2-SHA-256, 210,000 rounds, AES-GCM), never as text, and
     travels with a saved copy. Five wrong tries pause the panel for 30 seconds.
   - The panel: what the file covers (the page as it is now, or everything loaded; by day, week or month), the fields to
     share (a field left out is not in the file at all), the KPI cards, the four charts, the Top 5 table, the matrix, the
     key insights, the Analysis tab, the drill-down pop-up, both volume readings, and Excel for the reader: not allowed
     (no button), or inside the page's round settings button — behind a password you create once and give to the people
     who need it (your answer of 29 Nov 2026), or without one. That password is kept as a sealed check (settings.execXl).
   - The file: the page in src/exec/executive_template.html (built into this dashboard as a data block) with the data
     summarised to the fields you ticked, gzip-compressed by the browser. It holds no order lines, makes no request and
     loads nothing from outside. Its figures come from the same sums and the same formulas as this dashboard: the
     deviation level's fields (product and size by default) always travel, so Fulfillment is worked out the same way.
   v4.4.1: a Screenshot button beside Print / PDF, with the dashboard's own options (Full page…, Charts & tables…, Page only
   (no slicers), Select an area…, and "Hide slicers & filter chips in every screenshot"). The page draws the picture of
   itself with the browser's own engine (its markup and styles as an SVG onto a canvas): no library travels in the file.
   v4.8.0 (your request of 1 Dec 2026): an "Executive file" button in the header (users who may export; it asks for the
   password as before — the hidden click and Alt+Shift+E still work); "Pages in the file": Overview, Analysis, Dispatch vs
   Actual Sales (the reader can switch Dispatch or Actual Sales off) and Consumer Packs (built like your CP 360
   Dashboard's 360 Overview — Robian-code/Consumer-Packs — from this dashboard's data: net, gross and returned, returned %,
   channels, SKU mix, return hot-spots, depots, with dispatched and arrived; visits, supervisors and chillers are in that
   dashboard's own files, not here), and the page the file "Opens on"; a "Range (low – high)" chart type — the visual of the
   Power BI repository you named (khursheedali38/Custom-Visuals---Microsoft-Power-BI), drawn here in the page's own SVG: that
   repository's code fetches its data from the internet, so none of it is used — and "Let the reader change each chart's type".
   v4.9.0 (your request of 2 Dec 2026: "delete the Power BI clone, just take the custom visuals so user has the privilege to
   change the custom visual", with your list of 25 visuals and the ones to add): each chart's type is one of 46 visuals in nine
   groups — KPIs & summary cards, Financial & variance, Trends, distributions & correlations, Part-to-whole & hierarchy, Flows &
   funnels, Comparisons & matrices, Tables & records, Layout, navigation & notes — drawn in the file's own SVG (no outside code,
   nothing fetched), with a Second field, a Compare with measure and, for Text & icon, a note and an icon. The reader's list
   (when allowed) offers what can draw that chart. Maps, Gantt, process mining, a P&L and HTML content are not offered: the
   data has no places, tasks, events or money, and HTML content would run outside code inside the file.
   Every export goes through can("export"). Nothing is sent anywhere. */
var XF_MARK="/*__EXEC_DATA__*/null",XF_WORD="takween-executive-file",XF_BAD=0,XF_WAIT=0,XF_PASS=false;
var XF_MEAS=[["a","Dispatch KG"],["f","Daily FC KG"],["cdp","CDP KG"],["m","Monthly FC KG"],["fulfil","Fulfillment"],["attain","Attainment"],["fcacc","FC accuracy"],["cov","Dispatch ÷ CDP"],["bias","Bias"],["short","Shortfall KG"],["over","Oversupply KG"]];
var XF_CM=[["a+f","Dispatch and Daily FC"],["a","Dispatch"],["f","Daily FC"],["cdp","CDP"],["m","Monthly FC"],["short","Shortfall"],["over","Oversupply"],["fulfil","Fulfillment"],["attain","Attainment"],["fcacc","FC accuracy"],["cov","Dispatch ÷ CDP"]];
var XF_CTG=[["Basic",[["auto","Automatic"],["col","Columns"],["bar","Bars"],["line","Line"]]],
  ["KPIs & summary cards",[["kpi","KPI card"],["detail","Detail card"],["mkpi","Multi-KPI card (sparklines)"],["bullet","Bullet chart (target vs actual)"],["gauge","Gauge"]]],
  ["Financial & variance",[["bridge","Variance bridge (waterfall)"],["pareto","Pareto (80/20)"],["ibcs","Variance chart (IBCS style)"]]],
  ["Trends, distributions & correlations",[["trend","Trend chart"],["scatter","Scatter plot"],["bubble","Bubble chart"],["range","Range (low – high)"],["box","Box and whisker"],["hist","Histogram"],["slope","Slope chart"],["multi","Small multiples"]]],
  ["Part-to-whole & hierarchy",[["donut","Doughnut"],["treemap","Treemap"],["sunburst","Sunburst"],["mekko","Marimekko"],["decomp","Decomposition tree"]]],
  ["Flows & funnels",[["funnel","Stage funnel"],["sankey","Volume flow (Sankey)"],["chord","Chord diagram"],["kanban","Status board (Kanban)"]]],
  ["Comparisons & matrices",[["cmp","Comparison chart"],["lanes","Comparison lanes (dumbbell)"],["heat","Heatmap"],["cal","Calendar heatmap"],["parallel","Segment fingerprints"],["radar","Radar"],["lollipop","Lollipop"],["tornado","Tornado"]]],
  ["Tables & records",[["ptable","Performance table"],["register","Register"],["pmatrix","Matrix by period"]]],
  ["Layout, navigation & notes",[["legendc","Category legend"],["model","Model diagram"],["text","Text & icon"],["chiclet","Chiclet slicer"],["timeline","Timeline slicer"],["scroller","Scroller"],["play","Play axis"]]]];
var XF_CT=[];XF_CTG.forEach(function(g){g[1].forEach(function(x){XF_CT.push(x);});});
var XF_BASIC={auto:1,col:1,bar:1,line:1,donut:1,range:1},XF_IC=[["info","ⓘ Information"],["check","✓ Good news"],["alert","⚠ Attention"],["up","↗ Trend"],["star","★ Highlight"],["flag","⚑ Milestone"]];
var XF_PAGES=["ov","an","ds","cp","tp","yc"],XF_PN={ov:"Overview",an:"Analysis",ds:"Dispatch vs Actual Sales",cp:"Consumer Packs",tp:"Trade products",yc:"Yield check"};
/* v5.1.0: Trade products needs eligible Meridian lines; Yield check needs Dispatch and Actual Sales */
function xfHasTp(){return typeof mtRows==="function"&&!!(S.mt&&S.mt.rows&&S.mt.rows.length)&&mtRows().some(function(r){return r.ok;});}
function xfHasYc(){return !!(S.rows.length&&S.sales&&S.sales.length&&typeof ycData==="function");}
/* the unit of Consumer Packs: trays (as your CP 360 Dashboard) when a tray weight is known, else KG */
function xfCpu(o){if(o&&(o.cpu==="tray"||o.cpu==="kg"))return o.cpu;return (typeof trAnySet==="function"&&trAnySet())||(typeof trPackAttr==="function"&&trPackAttr())?"tray":"kg";}
function xfDefaults(){return {title:"Order Fulfillment — Executive view",scope:"page",pg:"day",dims:{rg:1,p:1,c:1,ch:1,dp:1,s:1,g:0,bp:0,sku:0},both:0,
  kpis:["a","f","fulfil","attain","fcacc"],charts:[{by:"@p",m:"a+f",t:"auto"},{by:"ch",m:"fulfil",t:"auto"},{by:"p",m:"a",t:"donut"},{by:"rg",m:"a",t:"auto"}].map(function(c){c.by2="auto";c.m2="auto";c.tx="";c.ic="info";return c;}),
  top:{by:"s",m:"short"},matrix:{r:"ch",c:"rg",m:"fulfil"},sec:{ins:1,an:1,drill:1,top:1,mx:1,shot:1,ct:0},excel:"off",
  pages:{ov:1,an:1,ds:0,cp:0,tp:0,yc:0},home:"ov",ds:{a:1,sa:1},cpu:"auto"};}
/* the saved choices, read back through a cleaner: only known keys and values come in */
function xfOpts(){var d=xfDefaults(),s=lsGet("of_exec_opts",null);if(!s||typeof s!=="object")return d;
  var has=function(list,v){return list.some(function(x){return x[0]===v;});},dimOK=function(k){return k==="@p"||DIM_ORDER.indexOf(k)>=0;};
  if(typeof s.title==="string"&&s.title.trim())d.title=s.title.slice(0,90);if(s.scope==="all")d.scope="all";if(s.pg==="week"||s.pg==="month")d.pg=s.pg;d.both=s.both?1:0;
  if(s.dims&&typeof s.dims==="object")DIM_ORDER.forEach(function(k){if(Object.prototype.hasOwnProperty.call(s.dims,k))d.dims[k]=s.dims[k]?1:0;});
  if(Array.isArray(s.kpis)){var k=s.kpis.filter(function(x){return has(XF_MEAS,x);}).slice(0,5);if(k.length)d.kpis=k;}
  if(Array.isArray(s.charts))d.charts=d.charts.map(function(c,i){var x=s.charts[i];return x&&dimOK(x.by)&&has(XF_CM,x.m)&&has(XF_CT,x.t)?{by:x.by,m:x.m,t:x.t,by2:x.by2==="auto"||!dimOK(x.by2)?"auto":x.by2,m2:has(XF_MEAS,x.m2)?x.m2:"auto",tx:typeof x.tx==="string"?x.tx.slice(0,280):"",ic:has(XF_IC,x.ic)?x.ic:"info"}:c;});
  if(s.top&&DIM_ORDER.indexOf(s.top.by)>=0&&has(XF_MEAS,s.top.m))d.top={by:s.top.by,m:s.top.m};
  if(s.matrix&&DIM_ORDER.indexOf(s.matrix.r)>=0&&DIM_ORDER.indexOf(s.matrix.c)>=0&&has(XF_MEAS,s.matrix.m))d.matrix={r:s.matrix.r,c:s.matrix.c,m:s.matrix.m};
  if(s.sec&&typeof s.sec==="object")Object.keys(d.sec).forEach(function(k){if(Object.prototype.hasOwnProperty.call(s.sec,k))d.sec[k]=s.sec[k]?1:0;});
  if(s.excel==="on"||s.excel==="lock")d.excel=s.excel;
  var own=function(x,k){return Object.prototype.hasOwnProperty.call(x,k);}; /* v4.8.0: the pages (an older choice of the Analysis tab carries over) */
  if(s.pages&&typeof s.pages==="object")XF_PAGES.forEach(function(k){if(own(s.pages,k))d.pages[k]=s.pages[k]?1:0;});else d.pages.an=d.sec.an;
  if(XF_PAGES.indexOf(s.home)>=0)d.home=s.home;if(s.ds&&typeof s.ds==="object"){d.ds={a:s.ds.a?1:0,sa:s.ds.sa?1:0};if(!d.ds.a&&!d.ds.sa)d.ds={a:1,sa:1};}
  if(s.cpu==="tray"||s.cpu==="kg")d.cpu=s.cpu;d.sec.an=d.pages.an;return d;}
function xfTemplate(){var el=document.getElementById("exec-template");if(!el)return null;try{var t=JSON.parse(el.textContent);return t&&typeof t.html==="string"&&t.html.split(XF_MARK).length===2?t.html:null;}catch(e){return null;}}
/* the fields the deviation level needs: they always travel, or Fulfillment could not be worked out the same way */
function xfNeed(){var g=S.settings.grain||"p_s";return g==="p_s"?["p","s"]:g==="p_s_ch"?["p","s","ch"]:g==="p_s_c"?["p","s","c"]:g==="p"?["p"]:[];}
var XF_WK=Object.create(null);
function xfWeek(iso){var v=XF_WK[iso];if(v===undefined){var d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);v=XF_WK[iso]=d.toISOString().slice(0,10);}return v;}
function xfRows(o){return o.scope==="all"?filterRows(blankFilters()):slice().rows;}
/* the summary: one line per period × the ticked fields, with the four KG (and the other volume reading when asked) */
function xfCube(o){var rows=xfRows(o),need=xfNeed(),dk=DIM_ORDER.filter(function(k){return o.dims[k]||need.indexOf(k)>=0;}),nd=dk.length,mfc=useMfc(),fp=volBasis()==="fp",both=!!o.both;
  /* v4.8.0 · the extra pages' figures, only when their page is ticked. Consumer Packs (built like your CP 360 Dashboard's
     360 Overview, from this dashboard's data): Dispatched and Arrived (dispatch on its date + the depot's transit days, the 360
     Consumer Pack page's Setups) on the dispatch lines; the sales (Actual Sales for Dispatch vs Actual Sales; gross sales and
     returns for Consumer Packs) in a second, separate set of lines: the sales have their own fields. A field the sales file
     does not have is marked -1 there and the page's slicers leave the sales alone on it, as the dashboard does (salesView). */
  /* v5.1.0 · Trade products: the eligible Meridian Trade lines (the Overall Summary's rule) in a third set of lines, net, gross
     and credits; a field a Meridian row does not carry (SKU, an item or customer master column) is -1 there, and the page leaves
     the Trade lines out under a slicer on it (mtBlocked). Yield check: Dispatch's Weight and Volume (lines with both) and the
     sales' two quantities, as 97_yieldcheck.js reads them, per item code — so the item code always travels with it. */
  var pg=o.pages||{},wantSa=!!(pg.ds&&o.ds&&o.ds.sa),wantCp=!!pg.cp,wantTp=!!pg.tp&&xfHasTp(),wantYc=!!pg.yc&&xfHasYc()&&dk.indexOf("sku")>=0,NM=wantYc?8:wantCp?6:4,SNM=wantYc?8:3,NA={},tray=wantCp&&o.cpu==="tray";
  var pm=new Map(),pl=[],vm=dk.map(function(){return new Map();}),vl=dk.map(function(){return [];}),cells=new Map(),list=[],SC=new Map(),SL=[],MI={m:0,cdp:1,f:2,a:3},asOf="",from="",to="",saAsOf="";
  function per(d){var pk=o.pg==="month"?d.slice(0,7):o.pg==="week"?xfWeek(d):d,pi=pm.get(pk);if(pi===undefined){pi=pl.length;pm.set(pk,pi);pl.push(pk);}return pi;}
  function at(C,L,pi,get,nm){var key=String(pi),ids=new Array(nd);
    for(var j=0;j<nd;j++){var v=get(dk[j]),id;if(v===NA)id=-1;else{if(v==null||v==="")v="(blank)";v=String(v);id=vm[j].get(v);if(id===undefined){id=vl[j].length;vm[j].set(v,id);vl[j].push(v);}}ids[j]=id;key+="|"+id;}
    var c=C.get(key);if(!c){c={p:pi,ids:ids,a:new Array(nm).fill(0),b:both?new Array(nm).fill(0):null};C.set(key,c);L.push(c);}return c;}
  for(var i=0;i<rows.length;i++){var r=rows[i];if(r.k==="m"&&!mfc)continue;var d=r.d;if(!d)continue;if(!from||d<from)from=d;if(!to||d>to)to=d;if(r.k==="a"&&r.a&&d>asOf)asOf=d;
    var c=at(cells,list,per(d),function(k){return r[k];},NM);
    c.a[0]+=r.m||0;c.a[1]+=r.cdp||0;c.a[2]+=r.f||0;c.a[3]+=r.a||0;
    if(wantYc&&r.k==="a"&&typeof r.w==="number"&&isFinite(r.w)&&r.w>0&&r.v>0){c.a[6]+=r.w;c.a[7]+=r.v;}
    if(both&&MI[r.k]!==undefined)c.b[MI[r.k]]+=fp?(r.v||0):vbFP(r);}
  var sl=o.scope==="all"?slice({f:blankFilters()}):slice(),inR=function(d){return (!sl.from||d>=sl.from)&&(!sl.to||d<=sl.to);},C=wantCp?cpfCfg():null,cpn={disp:0,sale:0,noPack:0,noPackSale:0};
  /* trays: finished-product KG ÷ the tray weight (your grams per tray first, then the item master's Packing), as the 360 Consumer Pack page */
  var PA=tray&&typeof trPackAttr==="function"?trPackAttr():null,PK=Object.create(null);
  function pack(r){var k=r.sku||"(none)";if(k in PK)return PK[k];return (PK[k]=typeof trPack==="function"?trPack(r,PA).kg:null);}
  function fpOf(r){var w=(typeof r.w==="number"&&isFinite(r.w))?r.w:null;return w==null?(r.v||0)*yieldFor(r):w;}
  if(wantCp){var maxT=C.def;Object.keys(C.transit).forEach(function(k){maxT=Math.max(maxT,cpfDays(C,k));});
    var wide=o.scope==="all"?rows:slice({f:Object.assign({},S.f,{from:sl.from?addDays(sl.from,-maxT):"",to:sl.to||""})}).rows;
    /* the quantities as the 360 Consumer Pack page reads them: HO/WR = the workbook's Volume, FP weight = its Weight (Volume × yield where a line has none) */
    wide.forEach(function(r){if(r.k!=="a"||!r.d||!r.v||!cpfIn(C,r))return;var q,q2;cpn.disp++;
      if(tray){var pk=pack(r);if(!pk){cpn.noPack++;return;}q=q2=fpOf(r)/pk;}else{q=fp?fpOf(r):(r.v||0);q2=both?(fp?(r.v||0):fpOf(r)):0;}if(!q&&!q2)return;
      var g=function(k){return r[k];},arr=addDays(r.d,cpfDays(C,r.dp||"(blank)"));
      if(inR(r.d)){var x=at(cells,list,per(r.d),g,NM);x.a[4]+=q;if(both)x.b[4]+=q2;}
      if(inR(arr)){var y=at(cells,list,per(arr),g,NM);y.a[5]+=q;if(both)y.b[5]+=q2;}});}
  var saNa=[];
  if((wantSa||wantCp||wantYc)&&S.sales&&S.sales.length){var f0=o.scope==="all"?blankFilters():null,V=salesView({ch:[],cu:[]},f0),su=vbSU(),so=su==="ho"?"product":"ho",bpm=Object.create(null),SK={ch:"ach",bp:"cu"};
    if(dk.indexOf("bp")>=0)rows.forEach(function(r){if(r.bp&&r.bp!=="(none)"){var k=cmCode(r.bp);if(!(k in bpm))bpm[k]=r.bp;}});
    saNa=dk.filter(function(k){return !dimUsed(S.sales,SK[k]||k);});
    var sv=function(r,k,dp){if(saNa.indexOf(k)>=0)return NA;if(k==="ch")return r.ach;if(k==="dp")return dp;if(k==="bp"){var code=r.cu&&r.cu!=="(unknown)"?cmCode(r.cu):"";return code?(bpm[code]||code):"(none)";}return r[k];};
    pvSales(V.sales,f0).forEach(function(r){if(!r.d||!inR(r.d))return;var q=salesQ(r,su)||0,q2=both?(salesQ(r,so)||0):0;
      if(wantYc&&r.sku&&r.sku!=="(none)"){var yq=r.q,yh=r.qh,yx=at(SC,SL,per(r.d),function(k){return sv(r,k,r.dp);},SNM); /* v5.1.0: as ycData */
        if(yq!=null&&yh!=null&&yq!==0&&yh!==0&&(yq>0)===(yh>0)){yx.a[3]+=Math.abs(yq);yx.a[4]+=Math.abs(yh);yx.a[5]++;}else if(yq||yh){yx.a[6]++;yx.a[7]+=Math.abs(salesQ(r,"ho")||0);}
        if(r.d>saAsOf)saAsOf=r.d;}
      if(wantSa&&(q||q2)){var x=at(SC,SL,per(r.d),function(k){return sv(r,k,r.dp);},SNM);x.a[0]+=q;if(both)x.b[0]+=q2;if(r.d>saAsOf)saAsOf=r.d;}
      if(wantCp&&cpfIn(C,r)&&(salesQ(r,"ho")||0)){var t=q,t2=q2;cpn.sale++;
        if(tray){var w=salesQ(r,"product")||0,pk=pack(r);if(!pk){if(w)cpn.noPackSale++;return;}t=t2=w/pk;}if(!t&&!t2)return;
        var dp=C.pair[r.dp]||r.dp||"(blank)",y=at(SC,SL,per(r.d),function(k){return sv(r,k,dp);},SNM);
        y.a[1]+=t>0?t:0;y.a[2]+=t<0?-t:0;if(both){y.b[1]+=t2>0?t2:0;y.b[2]+=t2<0?-t2:0;}if(r.d>saAsOf)saAsOf=r.d;}});}
  var TC=new Map(),TL=[],tNa=[],tAsOf="",tEx={n:0,kg:0},tSrc={};
  if(wantTp){var tb=Object.create(null),TR=o.scope==="all"?mtRows():mtSlice(o.scope==="all"?null:slice());
    if(dk.indexOf("bp")>=0)rows.forEach(function(r){if(r.bp&&r.bp!=="(none)"){var k=cmCode(r.bp);if(!(k in tb))tb[k]=r.bp;}});
    tNa=dk.filter(function(k){return !MT_SL[k];});
    var tv=function(r,k){if(!MT_SL[k])return NA;if(k==="srcg"||k==="xs")return "Trade/Imports";if(k==="bp"){var code=r.bp?cmCode(r.bp):"";return code?(tb[code]||(r.cust&&r.cust!==r.bp?r.bp+" · "+r.cust:r.bp)):"(none)";}return r[k];}; /* a Trade customer the workbook does not carry: its code and the Meridian file's name */
    TR.forEach(function(r){if(!r.ok){tEx.n++;tEx.kg+=r.kg||0;return;}if(!r.d||!r.kg)return;var x=at(TC,TL,per(r.d),function(k){return tv(r,k);},3);x.a[0]+=r.kg;if(r.kg>0)x.a[1]+=r.kg;else x.a[2]-=r.kg;
      if(r.d>tAsOf)tAsOf=r.d;if(!(r.p in tSrc))tSrc[r.p]=mtProdSrc(r.p);});}
  /* periods and values in reading order; the lines sorted the same way (long runs compress well) */
  var po=pl.map(function(k,i){return i;}).sort(function(a,b){return pl[a]<pl[b]?-1:pl[a]>pl[b]?1:0;}),pr=[];po.forEach(function(old,nw){pr[old]=nw;});
  var vr=vl.map(function(L){var ord=L.map(function(v,i){return i;}).sort(function(a,b){return L[a].localeCompare(L[b],"en",{numeric:true});}),rk=[];ord.forEach(function(old,nw){rk[old]=nw;});return {ord:ord,rk:rk};});
  var live=function(c){for(var q=0;q<c.a.length;q++){if(c.a[q]||(c.b&&c.b[q]))return true;}return false;},
    remap=function(c){c.p=pr[c.p];for(var j=0;j<nd;j++)if(c.ids[j]>=0)c.ids[j]=vr[j].rk[c.ids[j]];},
    cmp=function(x,y){if(x.p!==y.p)return x.p-y.p;for(var j=0;j<nd;j++){if(x.ids[j]!==y.ids[j])return x.ids[j]-y.ids[j];}return 0;};
  list=list.filter(live);SL=SL.filter(live);TL=TL.filter(live);list.forEach(remap);SL.forEach(remap);TL.forEach(remap);list.sort(cmp);SL.sort(cmp);TL.sort(cmp);
  var rnd=function(v){return +v.toFixed(6);};
  function enc(L,keys){var n=L.length,P=new Array(n),X={},sparse=function(get){var I=[],V=[],at=0;for(var l=0;l<n;l++){var v=get(L[l]);if(v){I.push(l-at);at=l;V.push(rnd(v));}}return {i:I,v:V};}; /* places as steps from the one before: far smaller once compressed */
    dk.forEach(function(k,j){var a=new Array(n);for(var l=0;l<n;l++)a[l]=L[l].ids[j];X[k]=a;});for(var l=0;l<n;l++)P[l]=L[l].p-(l?L[l-1].p:0);
    var mk=function(src){var M={};keys.forEach(function(kk){M[kk[0]]=sparse(function(c){return c[src][kk[1]];});});return M;};
    return {n:n,P:P,X:X,M:mk("a"),M2:both?mk("b"):null};}
  var main=enc(list,[["cdp",1],["f",2],["a",3]].concat(mfc?[["m",0]]:[]).concat(wantCp?[["cpd",4],["car",5]]:[]).concat(wantYc?[["dw",6],["dv",7]]:[])),
    sales=SL.length?enc(SL,(wantSa?[["sa",0]]:[]).concat(wantCp?[["cg",1],["cr",2]]:[]).concat(wantYc?[["sq",3],["sh",4],["sn",5],["cn",6],["ck",7]]:[])):null,
    trade=wantTp?enc(TL,[["tn",0],["tg",1],["tc",2]]):null;
  if(trade){trade.M2=null;trade.na=tNa;trade.asOf=tAsOf;trade.ex=tEx;trade.src=tSrc;trade.note=MT_NOTE;}
  if(sales){sales.na=saNa;sales.asOf=saAsOf;}
  var periods=po.map(function(i){return pl[i];}),asOfP=null,saP=null,pOf=function(dd){var k=o.pg==="month"?dd.slice(0,7):o.pg==="week"?xfWeek(dd):dd,ix=periods.indexOf(k);return ix<0?null:ix;};
  if(asOf)asOfP=pOf(asOf);if(saAsOf)saP=pOf(saAsOf);if(sales)sales.asOfP=saP;if(trade)trade.asOfP=tAsOf?pOf(tAsOf):null;
  var yc=null;if(wantYc){var IMC=ycImCol(),meta={},mt=function(r){var k=String(r.sku);if(!r.sku||k==="(none)")return;var x=meta[k]||(meta[k]={d:"",p:r.p||"",s:r.s||"",y:null});if(!x.d&&r.desc)x.d=String(r.desc);};
    rows.forEach(function(r){if(r.k==="a")mt(r);});if(S.sales)S.sales.forEach(mt);
    if(IMC&&typeof imLookup==="function")Object.keys(meta).forEach(function(k){var L=imLookup({sku:k,desc:meta[k].d});if(L&&L.it)meta[k].y=ycNum(L.it[2][IMC.i]);});
    yc={tol:ycTol(),imCol:IMC?String(IMC.label):"",meta:meta,saNa:saNa.indexOf("sku")>=0};}
  return {n:main.n,rows:rows.length,periods:periods,P:main.P,X:main.X,M:main.M,M2:main.M2,asOf:asOf||to,asOfP:asOfP,from:from,to:to,sales:sales,cpn:wantCp?cpn:null,trade:trade,yc:yc,
    dims:dk.map(function(k,j){return {k:k,n:DIMS[k],v:vr[j].ord.map(function(i){return vl[j][i];}),show:o.dims[k]?1:0};})};}
function xfDevText(){var g=S.settings.grain||"p_s";return g==="p_s"?"size by size":g==="p_s_ch"?"by size and channel":g==="p_s_c"?"by size and category":g==="p"?"product by product":"on the whole selection";}
function xfFText(){var lv=xfDevText(),sh={attain:"Dispatch ÷ Daily FC",fulfil:"How closely dispatch matched the Daily FC, "+lv,fcacc:"How close the Daily FC was to CDP, "+lv,cov:"Dispatch ÷ CDP",bias:"Daily FC above (+) or below (−) CDP"},f=S.settings.formulas||{},o={};
  Object.keys(sh).forEach(function(k){o[k]=f[k]&&normF(f[k])!==normF(FORM_DEFAULT[k])?fText(k):sh[k];});return o;}
/* everything the page needs, in one object */
function xfPayload(o,lock){o=Object.assign({},o,{cpu:xfCpu(o)});if(o.pages&&o.pages.yc)o.dims=Object.assign({},o.dims,{sku:1}); /* v5.1.0 */var c=xfCube(o),b=volBasis(),shown=function(k){return k==="@p"||!!o.dims[k];},g=S.settings.grain||"p_s",logo=document.querySelector(".appbar .brandmark");
  var gt=(FORM_GRAINS.filter(function(x){return x[0]===g;})[0]||[g,g])[1],B=bands(),form={};FORM_KEYS.forEach(function(k){form[k]=(S.settings.formulas&&S.settings.formulas[k])||FORM_DEFAULT[k];});
  var name=fileSafe("TAKWEEN - Order Fulfillment - Executive - "+(c.asOf||new Date().toISOString().slice(0,10))+".html");
  return {v:1,app:APP_BUILD,company:"180 Takween Solutions",title:String(o.title||"").trim().slice(0,90)||"Order Fulfillment — Executive view",fileName:name,
    asOf:c.asOf,asOfP:c.asOfP,built:new Date().toISOString().slice(0,10),from:c.from,to:c.to,pg:o.pg,periods:c.periods,
    basis:vbName(b)+" KG",basis2:c.M2?vbName(b==="fp"?"ho":"fp")+" KG":null,unitNote:b==="fp"?"finished-product weight":"Orvex in HOSO KG, Lumora in WR KG",
    dims:c.dims,n:c.n,P:c.P,X:c.X,M:c.M,M2:c.M2,grain:g,grainText:gt,formulas:form,fText:xfFText(),devText:xfDevText(),bands:{good:B.good,warn:B.warn},mfc:useMfc(),
    kpis:o.kpis.filter(function(k){return k!=="m"||useMfc();}),charts:o.charts.filter(function(x){return shown(x.by);}).map(function(x){return {by:x.by,m:x.m,t:x.t,by2:x.by2&&x.by2!=="auto"&&(x.by2==="@p"||shown(x.by2))?x.by2:"auto",m2:x.m2||"auto",tx:x.t==="text"?String(x.tx||"").slice(0,280):"",ic:x.ic||"info"};}),
    top:o.sec.top&&shown(o.top.by)?o.top:null,matrix:o.sec.mx&&shown(o.matrix.r)&&shown(o.matrix.c)&&o.matrix.r!==o.matrix.c?o.matrix:null,
    slicers:DIM_ORDER.filter(function(k){return o.dims[k];}),sec:{ins:o.sec.ins?1:0,an:o.pages&&o.pages.an?1:0,drill:o.sec.drill?1:0,top:o.sec.top?1:0,mx:o.sec.mx?1:0,shot:o.sec.shot?1:0,ct:o.sec.ct?1:0},
    pages:xfPg(o),home:xfPg(o).indexOf(o.home)>=0?o.home:xfPg(o)[0],ds:o.pages&&o.pages.ds?{a:o.ds.a?1:0,sa:o.ds.sa&&c.sales&&c.sales.M.sa?1:0,asked:o.ds.sa?1:0}:null,sales:c.sales,
    cp:o.pages&&o.pages.cp?xfCpInfo(o,c):null,tp:c.trade,yc:c.yc,
    left:DIM_ORDER.filter(function(k){return !o.dims[k];}).map(function(k){return DIMS[k];}),excel:o.excel==="on"?"on":o.excel==="lock"&&lock?"lock":"off",lock:o.excel==="lock"&&lock?lock:null,
    logo:logo&&/^data:image\//.test(logo.getAttribute("src")||"")?logo.getAttribute("src"):""};}
/* v4.8.0: the pages ticked, in order (Overview alone when none is); what Consumer Packs says about its setups */
function xfPg(o){var p=o.pages||{ov:1,an:o.sec&&o.sec.an?1:0};var L=XF_PAGES.filter(function(k){return p[k];});return L.length?L:["ov"];}
function xfCpInfo(o,c){var C=cpfCfg(),own=null;if(o.dims.dp){own={};Object.keys(C.transit).forEach(function(k){own[k]=cpfDays(C,k);});}
  return {scope:C.scope,def:C.def,ret:C.ret,unit:o.cpu,own:own,hasSales:!!(S.sales&&S.sales.length),n:c.cpn};}
/* a sealed check of a password: the word below encrypted under a key made from the password; opening it proves the password */
function xfSeal(pw){var salt=rnd(16),iv=rnd(12);return deriveKEK(pw,salt).then(function(k){return crypto.subtle.encrypt({name:"AES-GCM",iv:iv},k,TE.encode(XF_WORD));}).then(function(ct){return {salt:b64FromBuf(salt),iv:b64FromBuf(iv),ct:b64FromBuf(ct),it:210000};});}
function xfCheck(rec,pw){if(!rec||!rec.salt)return Promise.resolve(false);return deriveKEK(pw,new Uint8Array(bufFromB64(rec.salt))).then(function(k){return crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(bufFromB64(rec.iv))},k,bufFromB64(rec.ct));}).then(function(b){return TD.decode(b)===XF_WORD;},function(){return false;});}
/* the settings password of the files (the one readers are given): kept as a sealed check, so it is typed once and used in every file */
function xfXlKept(){var k=S.settings.execXl;return k&&k.salt&&k.iv&&k.ct&&k.it?k:null;}
/* the text of the data block: no "<" and no character outside ASCII (the page stays ASCII, as the skill asks) */
function xfBlock(rec){return JSON.stringify(rec).replace(/</g,"\\u003c").replace(/[\u007f-\uffff]/g,function(c){return "\\u"+("0000"+c.charCodeAt(0).toString(16)).slice(-4);});}
function xfBuild(o,xl){if(!can("export"))return Promise.reject(new Error("Your account can’t export."));var tpl=xfTemplate();if(!tpl)return Promise.reject(new Error("The Executive page is missing from this dashboard file."));
  var lk=o.excel!=="lock"?Promise.resolve(null):typeof xl==="string"&&xl?xfSeal(xl):Promise.resolve(xl&&xl.salt?xl:xfXlKept());
  return lk.then(function(lock){if(o.excel==="lock"&&!lock)throw new Error("Create the settings password first.");var pl=xfPayload(o,lock?{salt:lock.salt,iv:lock.iv,ct:lock.ct,it:lock.it}:null);if(!pl.n)throw new Error("Nothing to share: no Monthly FC, CDP, Daily FC or Dispatch in what the file would cover.");var json=JSON.stringify(pl),plain=function(){return pl;};
    var rec=zOK()?zGzip(json).then(function(gz){return zGunzip(gz).then(function(back){return back===json?{z:"gzip",n:json.length,ct:b64FromBuf(gz)}:pl;});}).catch(plain):Promise.resolve(pl);
    return rec.then(function(r){var parts=tpl.split(XF_MARK),html=parts[0]+xfBlock(r)+parts[1];
      return {html:html,name:pl.fileName,lines:pl.n,rows:xfRows(o).length,bytes:html.length,packed:r.z==="gzip",raw:json.length,left:pl.left,fields:pl.dims.filter(function(d){return d.show;}).map(function(d){return d.n;}),excel:pl.excel};});});}

/* ---------- the panel ---------- */
function xfSelG(id,groups,v,lab){return '<select id="'+id+'" aria-label="'+esc(lab)+'">'+groups.map(function(g){return '<optgroup label="'+esc(g[0])+'">'+g[1].map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===v?" selected":"")+'>'+esc(x[1])+'</option>';}).join("")+'</optgroup>';}).join("")+'</select>';}
function xfVisSync(back){back.querySelectorAll("[data-xfv]").forEach(function(r){var i=r.getAttribute("data-xfv"),t=(back.querySelector("#xfCt"+i)||{}).value;r.hidden=!!XF_BASIC[t];var x=back.querySelector('[data-xft="'+i+'"]');if(x)x.hidden=t!=="text";});}
function xfSel(id,list,v,lab){return '<select id="'+id+'" aria-label="'+esc(lab)+'">'+list.map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===v?" selected":"")+'>'+esc(x[1])+'</option>';}).join("")+'</select>';}
function xfPanelHtml(o){var need=xfNeed(),rows=S.rows,cnt={},xk=xfXlKept();DIM_ORDER.forEach(function(k){cnt[k]=dimVals(k).filter(Boolean).length;});
  var byAll=[["@p","Date"]].concat(DIM_ORDER.map(function(k){return [k,DIMS[k]];})),byDim=DIM_ORDER.map(function(k){return [k,DIMS[k]];}),ft=filtersText();
  var meas=XF_MEAS.filter(function(x){return x[0]!=="m"||useMfc();});
  return '<div class="xf">'+
    '<div class="note-box">A small page for management, made from this dashboard: it opens with a double-click, needs no internet and carries only the summary you choose below — no order lines. Share it only with people allowed to see what it shows.</div>'+
    '<div class="xf-grid">'+xfPagesHtml(o)+
    '<section class="xf-sec"><h4>What it covers</h4>'+
      '<label class="chk"><input type="radio" name="xfScope" value="page"'+(o.scope==="page"?" checked":"")+'> The page as it is now</label><div class="vnote" id="xfNow">'+esc(ft||"All dates, no slicer")+'</div>'+
      '<label class="chk"><input type="radio" name="xfScope" value="all"'+(o.scope==="all"?" checked":"")+'> Everything loaded</label>'+
      '<div class="frow" style="margin-top:8px"><div class="fld"><label for="xfPg">Date detail</label>'+xfSel("xfPg",[["day","By day"],["week","By week"],["month","By month"]],o.pg,"Date detail")+'</div>'+
      '<div class="fld" style="flex:1"><label for="xfTitle">Title on the page</label><input id="xfTitle" type="text" maxlength="90" value="'+esc(o.title)+'"></div></div>'+
      '<label class="chk" style="margin-top:8px"><input type="checkbox" id="xfBoth"'+(o.both?" checked":"")+'> <span>Both volume readings (HO/WR and FP weight), with a switch on the page</span></label><div class="vnote">Now: '+esc(vbName())+' KG'+(useMfc()?"":" · Monthly FC is left out (Use Monthly FC is off)")+'.</div></section>'+
    '<section class="xf-sec"><h4>Fields to share</h4><div class="xf-chk">'+DIM_ORDER.map(function(k){var lock=need.indexOf(k)>=0;return '<label class="chk"'+(lock?' title="Always in the file: Fulfillment is measured at this level"':"")+'><input type="checkbox" data-xfd="'+k+'"'+(o.dims[k]||lock?" checked":"")+(lock?" disabled":"")+'> '+esc(DIMS[k])+' <span class="xf-n">'+fmtKg(cnt[k])+'</span></label>';}).join("")+'</div>'+
      '<div class="vnote">A field left out is not in the file at all: its names cannot be read from it. '+(need.length?esc(need.map(function(k){return DIMS[k];}).join(" and "))+' always travel, because Fulfillment is measured at that level.':"")+' The number beside each field is how many values it has.</div></section>'+
    '<section class="xf-sec"><h4>KPI cards <span class="xf-n" id="xfKn"></span></h4><div class="xf-chk">'+meas.map(function(x){return '<label class="chk"><input type="checkbox" data-xfk="'+x[0]+'"'+(o.kpis.indexOf(x[0])>=0?" checked":"")+'> '+esc(x[1])+'</label>';}).join("")+'</div><div class="vnote">Up to five, in this order.</div></section>'+
    '<section class="xf-sec"><h4>Charts</h4>'+o.charts.map(function(c,i){return '<div class="xf-row"><span class="xf-n">'+(i+1)+'</span>'+xfSel("xfCm"+i,XF_CM.filter(function(x){return useMfc()||x[0]!=="m";}),c.m,"Chart "+(i+1)+" measure")+'<span class="xf-n">by</span>'+xfSel("xfCb"+i,byAll,c.by,"Chart "+(i+1)+" by")+xfSelG("xfCt"+i,XF_CTG,c.t,"Chart "+(i+1)+" type")+'</div>'+
      '<div class="xf-vis" data-xfv="'+i+'"'+(XF_BASIC[c.t]?" hidden":"")+'><span class="xf-n">Second field</span>'+xfSel("xfC2b"+i,[["auto","Automatic"]].concat(byAll),c.by2||"auto","Chart "+(i+1)+" second field")+'<span class="xf-n">Compare with</span>'+xfSel("xfC2m"+i,[["auto","Automatic"]].concat(meas),c.m2||"auto","Chart "+(i+1)+" compare with")+'</div>'+
      '<div class="xf-vis xf-txt" data-xft="'+i+'"'+(c.t==="text"?"":" hidden")+'>'+xfSel("xfCi"+i,XF_IC,c.ic||"info","Chart "+(i+1)+" icon")+'<textarea id="xfCx'+i+'" maxlength="280" rows="2" placeholder="Your note (first line = its title when there are two or more lines)" aria-label="Chart '+(i+1)+' text">'+esc(c.tx||"")+'</textarea></div>';}).join("")+
      '<label class="chk"><input type="checkbox" data-xfs="ct"'+(o.sec.ct?" checked":"")+'> <span>Let the reader change each chart’s type on the page</span></label>'+
      '<div class="vnote">A chart by a field that is not shared is left out. 46 types in nine groups, drawn in the file itself. <b>Second field</b>: for the visuals across two fields (sunburst, Marimekko, volume flow, chord, heatmap, decomposition tree) and, on a chart by date, the values of the time visuals. <b>Compare with</b>: the target or the second measure (KPI card, bullet, gauge, variance bridge and chart, comparison, lanes, tornado, scatter, bubbles, performance table). Automatic picks the natural pair (Dispatch with Daily FC). A visual that cannot show a measure (a doughnut needs KG) says so on the page and shows the automatic chart.</div></section>'+
    '<section class="xf-sec"><h4>Tables and sections</h4>'+
      '<div class="xf-row2"><label class="chk"><input type="checkbox" data-xfs="top"'+(o.sec.top?" checked":"")+'> Top 5 table</label>'+xfSel("xfTm",meas,o.top.m,"Top 5 measure")+'<span class="xf-n">by</span>'+xfSel("xfTb",byDim,o.top.by,"Top 5 by")+'</div>'+
      '<div class="xf-row2"><label class="chk"><input type="checkbox" data-xfs="mx"'+(o.sec.mx?" checked":"")+'> Matrix</label>'+xfSel("xfMm",meas,o.matrix.m,"Matrix measure")+xfSel("xfMr",byDim,o.matrix.r,"Matrix rows")+'<span class="xf-n">×</span>'+xfSel("xfMc",byDim,o.matrix.c,"Matrix columns")+'</div>'+
      '<div class="xf-chk" style="margin-top:6px"><label class="chk"><input type="checkbox" data-xfs="ins"'+(o.sec.ins?" checked":"")+'> Key insights</label><label class="chk"><input type="checkbox" data-xfs="drill"'+(o.sec.drill?" checked":"")+'> Drill-down pop-up</label><label class="chk"><input type="checkbox" data-xfs="shot"'+(o.sec.shot?" checked":"")+'> Screenshot button</label></div></section>'+
    '<section class="xf-sec"><h4>Excel for the reader</h4>'+
      '<label class="chk"><input type="radio" name="xfXl" value="off"'+(o.excel==="off"?" checked":"")+'> Not allowed — no settings button on the page</label>'+
      '<label class="chk"><input type="radio" name="xfXl" value="lock"'+(o.excel==="lock"?" checked":"")+'> <span>Behind a password — a round settings button asks for it, then offers the Excel export</span></label>'+
      '<label class="chk"><input type="radio" name="xfXl" value="on"'+(o.excel==="on"?" checked":"")+'> <span>Without a password — the settings button opens the Excel export directly</span></label>'+
      '<div id="xfXpw"'+(o.excel==="lock"?"":" hidden")+'>'+(xk?'<div class="vnote" id="xfXkept">The settings password created on '+esc(dLabel(String(xk.at||"").slice(0,10),true))+' is used: the same one opens every file you make. <button type="button" class="linkbtn" id="xfXchg">Change it</button></div>':"")+
      '<div class="frow" id="xfXnew" style="margin-top:6px"'+(xk?" hidden":"")+'><div class="fld"><label for="xfX1">Settings password for readers (8+ characters)</label><input id="xfX1" type="password" autocomplete="new-password"></div><div class="fld"><label for="xfX2">Again</label><input id="xfX2" type="password" autocomplete="new-password"></div></div>'+
      '<div class="vnote">Give it only to the people who may take the tables out. It is kept as a sealed check, never as text, and it must differ from this panel’s password.</div></div>'+
      '<div class="vnote">This decides the button only. What the page shows is in the file by nature: a reader can always copy the figures they can see.</div></section>'+
    '</div><div class="xf-foot"><span id="xfSize" role="status">Working out the size…</span><span class="errline" id="xfErr" role="alert"></span></div></div>';}
function xfRead(back,o){var q=function(s){return back.querySelector(s);},v=function(id){var e=q("#"+id);return e?e.value:"";};
  o.scope=(q('input[name="xfScope"]:checked')||{}).value==="all"?"all":"page";o.pg=v("xfPg")||"day";o.title=v("xfTitle");o.both=q("#xfBoth").checked?1:0;
  back.querySelectorAll("[data-xfd]").forEach(function(c){o.dims[c.getAttribute("data-xfd")]=c.checked&&!c.disabled?1:0;});xfNeed().forEach(function(k){o.dims[k]=1;});
  var ks=[];back.querySelectorAll("[data-xfk]").forEach(function(c){if(c.checked)ks.push(c.getAttribute("data-xfk"));});o.kpis=ks.slice(0,5);
  o.charts=o.charts.map(function(c,i){return {m:v("xfCm"+i)||c.m,by:v("xfCb"+i)||c.by,t:v("xfCt"+i)||c.t,by2:v("xfC2b"+i)||c.by2||"auto",m2:v("xfC2m"+i)||c.m2||"auto",ic:v("xfCi"+i)||c.ic||"info",tx:(q("#xfCx"+i)?q("#xfCx"+i).value:c.tx||"").slice(0,280)};});o.top={m:v("xfTm")||o.top.m,by:v("xfTb")||o.top.by};o.matrix={m:v("xfMm")||o.matrix.m,r:v("xfMr")||o.matrix.r,c:v("xfMc")||o.matrix.c};
  back.querySelectorAll("[data-xfs]").forEach(function(c){o.sec[c.getAttribute("data-xfs")]=c.checked?1:0;});o.excel=(q('input[name="xfXl"]:checked')||{}).value||"off";
  o.pages=o.pages||{};back.querySelectorAll("[data-xfp]").forEach(function(c){o.pages[c.getAttribute("data-xfp")]=c.checked&&!c.disabled?1:0;});o.sec.an=o.pages.an?1:0;
  var da=q('[data-xfds="a"]'),ds=q('[data-xfds="sa"]');if(da&&ds)o.ds={a:da.checked?1:0,sa:ds.checked?1:0};o.home=v("xfHome")||o.home;o.cpu=v("xfCpu")||o.cpu;if(o.pages.yc)o.dims.sku=1;return o;}
/* v4.8.0: the pages of the file, the page it opens on, the two series of Dispatch vs Actual Sales and the unit of Consumer Packs */
function xfPagesHtml(o){var hasSa=!!(S.sales&&S.sales.length),hasTp=xfHasTp(),hasYc=xfHasYc(),C=cpfCfg(),PG=[["ov","KPI cards, the four charts, Top 5, matrix and key insights (chosen below)"],["an","Dispatch, Daily FC and CDP by date; fulfillment and attainment; the largest shortfalls; splits"],
    ["ds","the dispatch against the uploaded Actual Sales (net sales), by date, product, channel, region and depot"],["cp","built like your CP 360 Dashboard’s 360 Overview: net, gross and returned, returned %, channels, SKU mix, return hot-spots and depots, with dispatched and arrived"],
    ["tp","the Meridian Trade direct sales (supplier-direct Trade/Imports: Celtra, Varnia…): net, gross and credits by month, product, channel, region, depot and customer"],
    ["yc","per item code, the Dispatch yield (Weight ÷ Volume) against the Actual Sales yield and the item master’s, flagged from a tolerance, with the KG it moves"]];
  return '<section class="xf-sec xf-pages"><h4>Pages in the file</h4>'+PG.map(function(x){var k=x[0],dis=k==="ds"&&!hasSa;
      if(k==="tp")dis=!hasTp;if(k==="yc")dis=!hasYc;
      return '<label class="chk"><input type="checkbox" data-xfp="'+k+'"'+(o.pages[k]&&!dis?" checked":"")+(dis?" disabled":"")+'> <span><b>'+esc(XF_PN[k])+'</b> — '+esc(x[1])+'</span></label>'+
        (k==="tp"?'<div class="vnote xf-subn">'+(hasTp?'Only the counted Meridian lines travel (the Overall Summary’s rule), with their product, category, channel, region, depot and customer where you share those fields. They are never part of Dispatch or any KPI in the file.':'Load the Meridian Trade sales file first (Data page, Meridian box).')+'</div>':"")+
        (k==="yc"?'<div class="vnote xf-subn">'+(hasYc?'Item code (SKU) always travels with this page. Tolerance '+fmtPts(ycTol())+' (Plan vs Sales’ setting); the reader can try another in the file, which is not saved.':'Load the dispatch workbook and an Actual Sales file first.')+'</div>':"")+
        (k==="ds"?'<div class="xf-sub"><span class="xf-n">Show</span><label class="chk"><input type="checkbox" data-xfds="a"'+(o.ds.a?" checked":"")+'> Dispatch</label><label class="chk"><input type="checkbox" data-xfds="sa"'+(o.ds.sa?" checked":"")+'> Actual Sales</label></div>'+
          '<div class="vnote xf-subn">'+(hasSa?'The reader can switch either off on the page. Actual Sales: the net sales of the uploaded file, in the same KG as Dispatch (as on Plan vs Sales).':'Load an Actual Sales file first (Data page).')+'</div>':"")+
        (k==="cp"?'<div class="xf-sub"><span class="xf-n">In</span>'+xfSel("xfCpu",[["tray","Trays (as your CP 360 Dashboard)"],["kg","KG (as the Volume slicer)"]],xfCpu(o),"Consumer Packs unit")+'</div>'+
          '<div class="vnote xf-subn">The 360 Consumer Pack page’s Setups apply: '+esc(C.scope==="all"?"all products":"Consumer Pack only")+', '+C.def+' transit day'+(C.def===1?"":"s")+' by default, returns flagged from '+fmtPct(C.ret)+' of gross.'+(hasSa?"":" Without Actual Sales it shows dispatched and arrived only.")+' Visits, supervisors and chillers stay in your CP 360 Dashboard (its own files).</div>':"");}).join("")+
    '<div class="frow" style="margin-top:6px"><div class="fld"><label for="xfHome">Opens on</label>'+xfSel("xfHome",XF_PAGES.map(function(k){return [k,XF_PN[k]];}),o.home,"Opens on")+'</div></div>'+
    '<div class="vnote">The page the file shows first; the reader moves between the pages with the tabs at its top.</div></section>';}
/* the page list drives the rest: a page left out cannot be the first page, its options rest */
function xfPagesSync(back){var on={};back.querySelectorAll("[data-xfp]").forEach(function(c){on[c.getAttribute("data-xfp")]=c.checked&&!c.disabled;});
  var h=back.querySelector("#xfHome");if(h){Array.prototype.forEach.call(h.options,function(op){op.disabled=!on[op.value];});if(!on[h.value]){var f=XF_PAGES.filter(function(k){return on[k];})[0];if(f)h.value=f;}}
  back.querySelectorAll("[data-xfds]").forEach(function(c){c.disabled=!on.ds;});var u=back.querySelector("#xfCpu");if(u)u.disabled=!on.cp;
  /* v5.1.0: the Yield check reads item codes, so it keeps Item code (SKU) in the file while it is ticked */
  var sk=back.querySelector('[data-xfd="sku"]');if(sk&&xfNeed().indexOf("sku")<0){var lab=sk.closest("label");
    if(on.yc&&!sk.hasAttribute("data-ycl")){sk.setAttribute("data-ycl",sk.checked?"1":"0");sk.checked=true;sk.disabled=true;if(lab)lab.title="Always in the file while the Yield check page is ticked: it reads item codes";}
    else if(!on.yc&&sk.hasAttribute("data-ycl")){sk.checked=sk.getAttribute("data-ycl")==="1";sk.removeAttribute("data-ycl");sk.disabled=false;if(lab)lab.removeAttribute("title");}}}
function xfKb(n){return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024)).toLocaleString("en-US")+" KB";}
function xfPanel(){var o=xfOpts(),tok=0,timer=null;
  var m=modal("Executive file",xfPanelHtml(o),[{label:"Change panel password…",onClick:function(){setTimeout(function(){xfSetPw(true);},0);}},{label:"Cancel"},{label:"Create Executive file",pri:true,onClick:function(back){create(back);return false;}}],false,function(){clearTimeout(timer);tok=-1;});
  var back=m.el,err=back.querySelector("#xfErr"),size=back.querySelector("#xfSize"),btn=back.querySelector(".mfoot .btn.pri");
  function kLimit(){var on=back.querySelectorAll("[data-xfk]:checked").length;back.querySelectorAll("[data-xfk]").forEach(function(c){c.disabled=!c.checked&&on>=5;});back.querySelector("#xfKn").textContent=on+" of 5";}
  function estimate(){clearTimeout(timer);var my=++tok;size.textContent="Working out the size…";timer=setTimeout(function(){if(my!==tok)return;xfRead(back,o);
      xfBuild(Object.assign({},o,{excel:o.excel==="lock"?"on":o.excel}),"").then(function(r){if(my!==tok)return;size.textContent=fmtKg(r.lines)+" summarised lines from "+fmtKg(r.rows)+" rows · the file will be about "+xfKb(r.bytes)+(r.packed?" (compressed)":"")+(r.lines>250000?" — large: choose By week or By month, or share fewer fields":"");btn.disabled=false;},
        function(e){if(my!==tok)return;size.textContent=e.message;btn.disabled=true;});},260);}
  function create(b){xfRead(b,o);err.textContent="";var x1=b.querySelector("#xfX1").value,x2=b.querySelector("#xfX2").value,kept=xfXlKept(),fresh=o.excel==="lock"&&(!kept||!b.querySelector("#xfXnew").hidden);
    if(!xfPg(o).some(function(k){return o.pages[k];})){err.textContent="Tick at least one page.";return;}
    if(o.pages.ov&&!o.kpis.length){err.textContent="Tick at least one KPI card.";return;}
    if(o.pages.ds&&!o.ds.a&&!o.ds.sa){err.textContent="Dispatch vs Actual Sales: tick Dispatch, Actual Sales or both.";return;}
    if(fresh){if(!pwOK(x1)){err.textContent=pwWhy(x1,"The settings password");return;}if(x1!==x2){err.textContent="The two settings passwords don’t match.";return;}}
    btn.disabled=true;size.textContent="Making the file…";tok++;
    var lock=!fresh?Promise.resolve(o.excel==="lock"?kept:null):xfCheck(S.settings.execLock,x1).then(function(same){if(same)throw new Error("The settings password for readers must differ from this panel’s password.");return xfSeal(x1);})
      .then(function(rec){rec.at=new Date().toISOString();S.settings.execXl=rec;return saveSettings().then(function(){audit("Executive file",kept?"settings password for readers changed":"settings password for readers created");return rec;});});
    lock.then(function(rec){return xfBuild(o,rec);}).then(function(r){var keep=JSON.parse(JSON.stringify(o));lsSet("of_exec_opts",keep);saveBlob(r.name,new Blob([r.html],{type:"text/html"}));
        audit("Executive file",fmtKg(r.lines)+" summarised lines, "+xfKb(r.bytes)+" · pages: "+xfPg(o).map(function(k){return XF_PN[k];}).join(", ")+" · shared: "+(r.fields.join(", ")||"no field")+" · Excel: "+(r.excel==="on"?"in Settings, no password":r.excel==="lock"?"in Settings, behind a password":"not allowed"));
        toast("Executive file made: "+r.name+" ("+xfKb(r.bytes)+").");m.close();},
      function(e){btn.disabled=false;size.textContent="";err.textContent=e&&e.message?e.message:"The file could not be made.";});}
  back.addEventListener("click",function(e){if(e.target.id==="xfXchg"){back.querySelector("#xfXnew").hidden=false;back.querySelector("#xfXkept").hidden=true;back.querySelector("#xfX1").focus();}});
  back.addEventListener("change",function(e){var t=e.target;if(t.hasAttribute("data-xfp"))xfPagesSync(back);if(/^xfCt\d$/.test(t.id))xfVisSync(back);if(t.name==="xfXl")back.querySelector("#xfXpw").hidden=t.value!=="lock";if(t.getAttribute("data-xfk"))kLimit();if(t.id==="xfX1"||t.id==="xfX2")return;estimate();});
  back.querySelector("#xfTitle").addEventListener("input",function(){err.textContent="";});
  xfPagesSync(back);xfVisSync(back);kLimit();estimate();var first=back.querySelector('input[name="xfScope"]:checked');if(first)first.focus();return m;}
/* ---------- the password of the panel ---------- */
function xfSetPw(change){var has=!!S.settings.execLock;
  if(S.protected&&!hasRole("admin")&&!(change&&XF_PASS)){toast("An Admin creates the Executive file password first.",true);return;}
  modal(has?"Executive file — new password":"Executive file — create its password",
    '<div class="note-box">This password opens the Executive file panel. It is asked every time, so keep it where you can find it: it cannot be shown again or recovered'+(S.protected?" (an Admin can replace it)":"")+'.</div>'+
    '<div class="fld"><label for="xfP1">Password (8+ characters)</label><input id="xfP1" type="password" autocomplete="new-password"></div><div class="fld"><label for="xfP2">Again</label><input id="xfP2" type="password" autocomplete="new-password"></div><div class="errline" id="xfPE" role="alert"></div>',
    [{label:"Cancel"},{label:has?"Replace password":"Create password",pri:true,onClick:function(back,close){var a=back.querySelector("#xfP1").value,b=back.querySelector("#xfP2").value,er=back.querySelector("#xfPE");
      if(!pwOK(a)){er.textContent=pwWhy(a);return false;}if(a!==b){er.textContent="The two passwords don’t match.";return false;}er.textContent="Saving…";
      xfSeal(a).then(function(rec){rec.at=new Date().toISOString();S.settings.execLock=rec;return saveSettings();}).then(function(){audit("Executive file password",has?"replaced":"created");XF_BAD=0;XF_PASS=true;close();toast(has?"Executive file password replaced.":"Executive file password created.");xfPanel();},
        function(){er.textContent="The password could not be saved here.";});return false;}}],true);
  var f=document.getElementById("xfP1");if(f)f.focus();}
function xfAsk(){var left=Math.ceil((XF_WAIT-Date.now())/1000);
  var m=modal("Executive file",'<div class="fld"><label for="xfPw">Password</label><input id="xfPw" type="password" autocomplete="off"></div><div class="errline" id="xfPE" role="alert">'+(left>0?"Too many wrong tries. Wait "+left+" s.":"")+'</div>'+
      '<div class="vnote">'+(S.protected&&hasRole("admin")?'<button type="button" class="linkbtn" id="xfForgot">Replace a forgotten password</button>':"A forgotten password cannot be recovered"+(S.protected?": an Admin can replace it.":". With sign-in turned on (Access page), an Admin can replace it."))+'</div>',
    [{label:"Cancel"},{label:"Open",pri:true,onClick:function(back,close){go(back,close);return false;}}],true);
  var inp=m.el.querySelector("#xfPw");
  function go(back,close){var er=back.querySelector("#xfPE"),pw=inp.value;if(Date.now()<XF_WAIT){er.textContent="Too many wrong tries. Wait "+Math.ceil((XF_WAIT-Date.now())/1000)+" s.";return;}if(!pw)return;er.textContent="Checking…";
    xfCheck(S.settings.execLock,pw).then(function(ok){if(ok){XF_BAD=0;XF_PASS=true;close();xfPanel();return;}XF_BAD++;if(XF_BAD>=5){XF_WAIT=Date.now()+30000;XF_BAD=0;audit("Executive file","5 wrong passwords: paused 30 s");}
      er.textContent=Date.now()<XF_WAIT?"Too many wrong tries. Wait 30 s.":"That is not the Executive file password.";inp.select();});}
  inp.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();go(m.el,m.close);}});
  var fg=m.el.querySelector("#xfForgot");if(fg)fg.addEventListener("click",function(){m.close();xfSetPw(false);});inp.focus();}
/* the way in */
function xfEnter(){if(!S.ready||(S.protected&&!S.user))return;if(document.querySelector("#modalRoot .modal")||document.querySelector("#loginRoot .login"))return;XF_PASS=false;
  if(!can("export")){toast("Your account can’t export, so the Executive file isn’t available.",true);return;}
  if(!S.rows.length){toast("Load data first: the Executive file is made from the loaded data.",true);return;}
  if(!xfTemplate()){toast("The Executive page is missing from this dashboard file.",true);return;}
  if(S.settings.execLock)xfAsk();else xfSetPw(false);}
/* v4.8.0: the header's "Executive file" button (shown to users who may export); before it, only a click in the strip just under
   the header's Admin button (no element marks it), or Alt+Shift+E — both still work */
(function(){var eb=document.getElementById("btnExec");if(eb)eb.addEventListener("click",function(){xfEnter();});
  document.addEventListener("click",function(e){var b=document.querySelector('.hpv [data-pv="admin"]');if(!b||!b.offsetParent)return;var hp=b.closest(".hpv");if(!hp||hp.hidden)return;
    if(e.target.closest&&e.target.closest("button,a,input,select,textarea,label,.dd,.menu,.modal,[role=dialog]"))return;var r=b.getBoundingClientRect();
    if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>r.bottom&&e.clientY<=r.bottom+10)xfEnter();});
  document.addEventListener("keydown",function(e){if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&(e.code==="KeyE"||e.key==="E"||e.key==="e")){var hp=document.querySelector(".hpv");if(!hp||hp.hidden)return;e.preventDefault();xfEnter();}});
})();
if(window.__TEST__)window.__XF={opts:xfOpts,defaults:xfDefaults,cube:function(o){return xfCube(o);},payload:function(o){return xfPayload(o,null);},build:function(o,pw){return xfBuild(o,pw);},enter:xfEnter,need:xfNeed,check:function(pw){return xfCheck(S.settings.execLock,pw);}};
