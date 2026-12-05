/* ================= Fulfillment 360° — every order line, and why it failed =================
   Each Daily FC line (customer × day × product × category × size × quality × SKU) is matched with what was dispatched,
   in passes, so every ordered KG ends up with one outcome:
     On time, in full        same day, same SKU (or same size, quality and category)
     SKU / pack change       same day, same size and quality, another SKU or pack — counted as fulfilled
     Quality change          same day, same size, another quality (e.g. fresh orvex ordered A, sent B or C)
     Size variation          same day, same quality, another size (e.g. fresh fish ordered WR 800/1000, sent 1000/1400)
     Category change         same day, same size, fresh sent as frozen or the other way
     Dispatch delay          same size and quality dispatched 1–N days later (e.g. frozen in the FC on day 3, shipped day 5)
     Short quantity          the customer got part of the day's order and nothing explains the rest
     Nothing dispatched      nothing at all went to that customer for that product on the day (with short quantity:
                             the backlog / not dispatched)
   A dispatch is never matched to a Daily FC that comes after it: dispatched before the FC day means it was not on the
   Daily FC. The Daily FC of the N days before the selected dates is matched too (and not reported), so a delayed order
   from before the range claims its own late dispatch instead of a later order taking it. Dispatch left over inside the
   dates that was not on the Daily FC is “Floor Balance / Off-Forecast Order” (late dispatch of an order stays
   “Dispatch delay”, a failure of its own), with the next
   Daily FC for the same item, if one followed within N days. Quality is looked up (VLOOKUP / XLOOKUP) in the item master by item
   code, falling back to the description (“Frs-A-VN-HO20/30…” → A); customer names come from the customer master.
   The Excel export writes the lines with live XLOOKUP formulas against lookup sheets and SUMIFS summaries.         */
var RC_C=[["exact","On time, in full","ok"],["pack","SKU / pack change","ok"],["quality","Quality change","chg"],["size","Size variation","chg"],["cat","Category change","chg"],["late","Dispatch delay","time"],["short","Short quantity","miss"],["none","Nothing dispatched","miss"]];
var RC_LBL={};RC_C.forEach(function(c){RC_LBL[c[0]]=c[1];});RC_LBL.over="Floor Balance / Off-Forecast Order";
var RC_ACT={quality:"Check grading and quality allocation before loading — the right size was there in another grade.",size:"Align harvest and grading with the sizes ordered; agree substitutions with the customer before dispatch.",
  cat:"Confirm fresh / frozen with the customer when stock is short; keep the forecast category right.",late:"Release frozen stock and book trucks for the forecast day; review cut-off times with dispatch.",
  over:"Dispatched but not on the Daily FC: floor balance cleared to customers, or an off-forecast order — a spot sale from stock, a backlog order released after production and QC, or a VAP / special B2B order. Put an off-forecast order on the Daily FC when it is known (or record it the same day), so the plan carries it and it is not read as oversupply.",short:"Partial picks: check stock against the order before confirming, and send the balance the same day.",
  none:"Stock-out or missed order: check availability against the Daily FC the evening before.",pack:"Same product sent in another SKU or pack — agree pack substitutions with the customer."};
/* what each outcome means, for the management angle (94_persp.js): the same cause, described — no action, no owner */
var RC_MEAN={quality:"The size ordered was there but went out in another grade on the day.",size:"Another size went out on the day, in the quality ordered.",
  cat:"Fresh went out as frozen, or frozen as fresh, on the day.",late:"The order went out after its Daily FC day, within the delay window.",
  over:"Dispatched with no Daily FC behind it: floor balance cleared to customers, or an off-forecast order — a spot sale from stock, a backlog order released after production and QC, or a VAP / special B2B order. It does not count as fulfilment.",short:"Part of the order went out on the day; the rest did not.",
  none:"Nothing went to the customer for that product on the day.",pack:"The same product went out in another SKU or pack — counted as fulfilled."};
function rcCfg(){var c=S.settings.rca||{};return {win:isFinite(+c.win)&&+c.win>0?Math.min(14,+c.win):7};}
/* quality: item master attribute (Quality / Grade) by item code, else the grade letter in the description */
var RC_QC={};
function rcQualAttr(){if(!S.im||!S.im.attrs)return null;return S.im.attrs.filter(function(a){return /quality|grade/i.test(a.label||a.key||"");})[0]||null;}
function rcNormQ(v){var s=String(v==null?"":v).trim();if(!s||/^\(|not in item master/i.test(s))return "";var m=/^(?:grade\s*[-:]?\s*)?([A-D]\+?)(?:\s*grade)?$/i.exec(s);return m?m[1].toUpperCase():s;}
function rcDescQ(d){var t=String(d||"").split(/[-\s]+/).slice(0,3);for(var i=0;i<t.length;i++){if(/^[A-D]\+?$/i.test(t[i]))return t[i].toUpperCase();}return "";}
function rcQual(r){rcImFresh();var k=(r.sku||"")+"|"+(r.desc||"");if(RC_QC[k]!==undefined)return RC_QC[k];var a=rcQualAttr(),q="";
  if(a&&typeof imLookup==="function"){var hit=imLookup(r);if(hit)q=rcNormQ(hit.it[2][a.i]);}if(!q)q=rcDescQ(r.desc||S.skuDesc&&S.skuDesc[r.sku]);return (RC_QC[k]=q);}
/* FP size (finished product size): looked up in the item master by item code (VLOOKUP / XLOOKUP); “” when there is none */
var RC_FPC={},RC_IMV=null;
function rcImFresh(){var v=S.im?(S.im.loadedAt||"")+"|"+(S.im.items||[]).length:"";if(v!==RC_IMV){RC_IMV=v;RC_QC={};RC_FPC={};}}
function rcFpAttr(){if(!S.im||!S.im.attrs)return null;return S.im.attrs.filter(function(a){return /^\s*fp\s*size|finish(ed)?\s*(product)?\s*size/i.test(a.label||a.key||"");})[0]||null;}
function rcFp(r){rcImFresh();var k=(r.sku||"")+"|"+(r.desc||"");if(RC_FPC[k]!==undefined)return RC_FPC[k];var a=rcFpAttr(),v="";
  if(a&&typeof imLookup==="function"){var hit=imLookup(r);if(hit){v=String(hit.it[2][a.i]==null?"":hit.it[2][a.i]).trim();if(/^\(|not in item master/i.test(v))v="";}}return (RC_FPC[k]=v);}
var _applyLoadedRC=applyLoaded;applyLoaded=function(o){RC_QC={};RC_FPC={};RC_IMV=null;return _applyLoadedRC(o);};
/* the matching — day numbers parsed once per date; dispatch indexed by customer · product · day, so each Daily FC line
   only looks at that day's (or the next W days') dispatch for its customer, not the whole month's */
var RC_DN=Object.create(null);function rcDn(iso){var v=RC_DN[iso];if(v===undefined)v=RC_DN[iso]=Math.round(Date.parse(iso+"T00:00:00Z")/864e5);return v;}
/* the source rows of a matched line and, for a Daily FC line, the dispatch line behind each allocation (srcs[i] for al[i]) —
   kept off JSON and key loops, one hidden property per line (the audit trail, v1.33) */
function rcSrc(x,fc){Object.defineProperty(x,"rows",{value:[]});if(fc)Object.defineProperty(x,"srcs",{value:[]});return x;}
function rcRun(fcRows,dsRows,opt){opt=opt||{};var W=opt.win||rcCfg().win,F={},A={},Fl=[],Al=[];
  function key(r,q){return [r.d,r.bp||"(none)",r.p,r.c,r.s,q,r.sku||"(none)"].join("|");}
  fcRows.forEach(function(r){if(!(r.f>0))return;var q=rcQual(r),k=key(r,q),x=F[k];if(!x){x=F[k]={d:r.d,bp:r.bp||"(none)",p:r.p,c:r.c,s:r.s,q:q,fp:rcFp(r),sku:r.sku||"(none)",desc:r.desc||"",ch:r.ch,dp:r.dp,n:rcDn(r.d),f:0,left:0,al:[],inR:!opt.from||(r.d>=opt.from&&r.d<=opt.to)};rcSrc(x,1);Fl.push(x);}x.f+=r.f;x.left+=r.f;x.rows.push(r);});
  dsRows.forEach(function(r){if(!(r.a>0))return;var q=rcQual(r),k=key(r,q),x=A[k];if(!x){x=A[k]={d:r.d,bp:r.bp||"(none)",p:r.p,c:r.c,s:r.s,q:q,fp:rcFp(r),sku:r.sku||"(none)",desc:r.desc||"",ch:r.ch,dp:r.dp,n:rcDn(r.d),a:0,dl:0,left:0,inR:!opt.from||(r.d>=opt.from&&r.d<=opt.to)};rcSrc(x);Object.defineProperty(x,"sg",{value:x.s+"|"+x.q+"|"+x.c+"|"+x.sku+"|"+x.d});Al.push(x);}x.a+=r.a;x.left+=r.a;if(r.dl)x.dl+=r.a;x.rows.push(r);});
  var byDay={};Al.forEach(function(x){var k=x.bp+"|"+x.p+"|"+x.n;(byDay[k]=byDay[k]||[]).push(x);});
  var dayOut={};Al.forEach(function(x){var k=x.bp+"|"+x.p+"|"+x.d;dayOut[k]=(dayOut[k]||0)+x.a;});
  Fl.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});
  function dd(a,b){return rcDn(b)-rcDn(a);}
  var qOK=function(a,b){return a===b||!a||!b;};
  var passes=[["exact",function(f,x){return x.d===f.d&&x.c===f.c&&x.s===f.s&&qOK(x.q,f.q)&&(x.sku===f.sku||f.sku==="(none)"||x.sku==="(none)");}],
    ["pack",function(f,x){return x.d===f.d&&x.c===f.c&&x.s===f.s&&qOK(x.q,f.q);}],
    ["quality",function(f,x){return x.d===f.d&&x.c===f.c&&x.s===f.s&&x.q&&f.q&&x.q!==f.q;}],
    ["size",function(f,x){return x.d===f.d&&x.c===f.c&&x.s!==f.s&&qOK(x.q,f.q);}],
    ["cat",function(f,x){return x.d===f.d&&x.c!==f.c&&x.s===f.s;}],
    ["late",function(f,x){var n=x.n-f.n;return n>0&&n<=W&&x.c===f.c&&x.s===f.s&&qOK(x.q,f.q);}]];
  passes.forEach(function(P){var late=P[0]==="late";Fl.forEach(function(f){if(f.left<=1e-9)return;var b=f.bp+"|"+f.p+"|",L;
    if(!late)L=byDay[b+f.n]||[];else{L=[];for(var j=1;j<=W;j++){var c=byDay[b+(f.n+j)];if(c)L=L.concat(c);}} // same day, or the next W days in date order
    // the dispatch lines this rule allows, in the same order as before (the audit trail, v1.33). When they are of more than one kind (size, quality, category,
    // SKU or day) and hold more KG than the line needs, the order of the dispatch rows chose which kind served it: the step's result is the same either way,
    // but which dispatch it took — and so what was left for the next order lines — could have been different. That step is "ambiguous".
    var E=[],have=0;for(var i=0;i<L.length;i++){var x=L[i];if(x.left>1e-9&&P[1](f,x)){E.push(x);have+=x.left;}}
    var alt=0;if(E.length>1&&have>f.left+1e-9){var sig={},nS=0;for(var j0=0;j0<E.length;j0++)if(!sig[E[j0].sg]){sig[E[j0].sg]=1;nS++;}alt=nS-1;} /* kinds counted only when there was a choice */
    for(var j=0;j<E.length&&f.left>1e-9;j++){var x=E[j],kg=Math.min(f.left,x.left);f.left-=kg;x.left-=kg;f.al.push({cause:P[0],kg:kg,s:x.s,q:x.q,c:x.c,ch:x.ch,dp:x.dp,sku:x.sku,d:x.d,days:x.n-f.n,dl:x.dl?kg*x.dl/x.a:0,alt:alt});f.srcs.push(x);}});});
  Fl.forEach(function(f){if(f.left>1e-9){var got=dayOut[f.bp+"|"+f.p+"|"+f.d]||0;f.al.push({cause:got>0?"short":"none",kg:f.left});f.srcs.push(null);f.left=0;}});
  var allF=Fl;Fl=Fl.filter(function(f){return f.inR;});
  var by={},lines={},cust={};RC_C.forEach(function(c){by[c[0]]=0;lines[c[0]]=0;cust[c[0]]={};});
  Fl.forEach(function(f){var seen={};f.al.forEach(function(a){by[a.cause]+=a.kg;if(!seen[a.cause]){lines[a.cause]++;seen[a.cause]=1;}cust[a.cause][f.bp]=1;});});
  var byFC={};allF.forEach(function(f){var k=f.bp+"|"+f.p+"|"+f.c+"|"+f.s;(byFC[k]=byFC[k]||[]).push(f);}); // allF is in date order
  var over=0,overL=[];Al.forEach(function(x){if(x.left>1e-9&&x.inR){over+=x.left;overL.push(x);var C=byFC[x.bp+"|"+x.p+"|"+x.c+"|"+x.s]||[],nx=null;
    for(var i=0;i<C.length;i++){var n=C[i].n-x.n;if(n>W)break;if(n>0){nx=C[i];break;}}x.next=nx?nx.d:"";x.nextDays=nx?nx.n-x.n:0;}});
  overL.sort(function(a,b){return b.left-a.left;});
  var tot=sum(Fl,function(f){return f.f;});
  return {lines:Fl,pre:allF.filter(function(f){return !f.inR;}),by:by,nlines:lines,cust:Object.keys(cust).reduce(function(o,k){o[k]=Object.keys(cust[k]).length;return o;},{}),over:over,overLines:overL,f:tot,
    otif:tot?(by.exact+by.pack)/tot:null,changed:tot?(by.quality+by.size+by.cat)/tot:null,timing:tot?by.late/tot:null,missed:tot?(by.short+by.none)/tot:null,win:W};}
function rcSlice(sl){var W0=rcCfg().win;rcImFresh();var ck="rc|"+sl.from+"|"+sl.to+"|"+W0+"|"+RC_IMV+"|"+JSON.stringify(DIM_ORDER.map(function(d){return S.f[d]||[];}));
  if(_cache[ck])return _cache[ck];return (_cache[ck]=rcSliceRun(sl));}
function rcSliceRun(sl){var W=rcCfg().win,base=filterRows(Object.assign({},S.f,{from:"",to:""})),from=sl.from,to=sl.to,lo=addDays(from,-W),hi=addDays(to,W);
  return rcRun(base.filter(function(r){return r.k==="f"&&r.d>=lo&&r.d<=to;}),base.filter(function(r){return r.k==="a"&&r.d>=lo&&r.d<=hi;}),{win:W,from:from,to:to});}
function rcWhat(f,a){var c=a.cause;if(c==="exact")return "as ordered";if(c==="pack")return "sent as SKU "+a.sku;if(c==="quality")return "ordered "+(f.q||"?")+" quality, sent "+a.q;
  if(c==="size")return "ordered "+f.s+", sent "+a.s;if(c==="cat")return "ordered "+f.c+", sent "+a.c;if(c==="late")return "dispatched "+a.days+" day"+(a.days===1?"":"s")+" later ("+dLabel(a.d)+")";
  if(c==="short")return "part of the order not dispatched";return "nothing dispatched to this customer that day";}
function rcOverWhat(x){return x.next?"floor balance / off-forecast order — a Daily FC for it followed "+x.nextDays+" day"+(x.nextDays===1?"":"s")+" later ("+dLabel(x.next)+")":"floor balance / off-forecast order";}
function rcCls(c){var k=(RC_C.filter(function(x){return x[0]===c;})[0]||[0,0,"miss"])[2];return k==="ok"?"good":k==="chg"||k==="time"?"warn":"bad";}
function rcCustName(bp){var n=typeof custName==="function"?custName(bp):"";return n?n+" ("+bp+")":bp;}
/* ---------- the page ---------- */
function pgRca(el){var sl=slice();if(!S.rows.length)return noData(el,"Fulfillment 360°");var R=rcSlice(sl),t=theme(),cfg=rcCfg(),qa=rcQualAttr();
  if(!R.f){el.innerHTML=pageHead("Fulfillment 360°",sl,null,"No Daily FC in the selected dates — nothing to follow up")+'<div class="grid">'+visual(12,"Fulfillment 360°","",emptyBox("No Daily FC lines in these dates."),"")+'</div>';return;}
  var fails=RC_C.filter(function(c){return c[2]!=="ok";}).map(function(c){return c[0];}).filter(function(k){return R.by[k]>0.5;}).sort(function(a,b){return R.by[b]-R.by[a];}),top=fails[0];
  var head=pageHead("Fulfillment 360°",sl,null,"On time and in full "+fmtPct(R.otif,1)+" of "+fmtKg(R.f)+" KG ordered"+(top?"; the largest failure is "+RC_LBL[top].toLowerCase()+" ("+fmtKg(R.by[top])+" KG, "+fmtPct(R.by[top]/R.f,1)+")":""));
  var kp='<div class="kpis">'+kpiCard("Ordered (Daily FC)",fmtKg(R.f)+" KG",R.lines.length+" order lines","")+kpiCard("On time, in full",'<span class="cf '+(R.otif>=bands().good?"g":R.otif>=bands().warn?"a":"r")+'">'+fmtPct(R.otif,1)+'</span>',fmtKg(R.by.exact+R.by.pack)+" KG as ordered on the day","")+
    kpiCard("Sent, but changed",fmtPct(R.changed,1),"quality "+fmtKg(R.by.quality)+" · size "+fmtKg(R.by.size)+" · category "+fmtKg(R.by.cat)+" KG","")+kpiCard("Dispatched late",fmtPct(R.timing,1),fmtKg(R.by.late)+" KG sent 1–"+cfg.win+" days after the Daily FC day","")+
    kpiCard("Backlog / Not dispatched",fmtPct(R.missed,1),"short "+fmtKg(R.by.short)+" · nothing dispatched "+fmtKg(R.by.none)+" KG","")+kpiCard("Floor Balance / Off-Forecast Order",fmtKg(R.over)+" KG",R.overLines.length+" dispatch lines not on the Daily FC","")+'</div>';
  // each category read as its own metrics — fresh, frozen and consumer pack never pooled
  kp+='<div class="kpis rc-cat">'+CATEGORIES.map(function(c){var L=R.lines.filter(function(f){return f.c===c;}),O=R.overLines.filter(function(x){return x.c===c;}),f=sum(L,function(x){return x.f;});if(!f&&!O.length)return "";
    var b={};L.forEach(function(x){x.al.forEach(function(a){b[a.cause]=(b[a.cause]||0)+a.kg;});});var ok=(b.exact||0)+(b.pack||0),ch=(b.quality||0)+(b.size||0)+(b.cat||0),lt=b.late||0,ms=(b.short||0)+(b.none||0),o=f?ok/f:null,B=bands();
    return kpiCard(c,'<span class="cf '+(o>=B.good?"g":o>=B.warn?"a":"r")+'">'+fmtPct(o,1)+'</span>',fmtKg(f)+" KG ordered · changed "+fmtPct(f?ch/f:null,1)+" · late "+fmtPct(f?lt/f:null,1)+" · backlog "+fmtPct(f?ms/f:null,1)+" · floor balance / off-forecast "+fmtKg(sum(O,function(x){return x.left;}))+" KG","On time in full for "+c+" alone");}).join("")+'</div>';
  var ctl='<div class="frow" data-html2canvas-ignore="true" style="align-items:flex-end;gap:14px"><div class="fld"><label>Dispatch delay window</label><select id="rcWin">'+[1,2,3,4,5,6,7,10,14].map(function(n){return '<option value="'+n+'"'+(n===cfg.win?' selected':'')+'>'+n+' day'+(n===1?"":"s")+'</option>';}).join("")+'</select></div>'+
    '<span class="vnote" style="margin:0">Quality from '+(qa?'the item master (“'+esc(qa.label)+'”, looked up by item code)':'the description (grade letter, e.g. Frs-<b>A</b>-VN-HO20/30)'+pv(' — load an item master with a Quality column to use it',' — no item master with a Quality column is loaded'))+'. Customer names from the customer master'+(S.cm?"":" (not loaded)")+'.</span></div>';
  var tb='<div class="tblwrap"><table class="mx"><thead><tr><th style="text-align:left">Outcome</th><th>KG</th><th>% of Daily FC</th><th>Order lines</th><th>Customers</th></tr></thead><tbody>'+
    RC_C.map(function(c){var kg=R.by[c[0]];return '<tr class="click" data-rcc="'+c[0]+'"><td style="text-align:left"><span class="rc-dot '+rcCls(c[0])+'"></span>'+esc(c[1])+'</td><td>'+fmtKg(kg)+'</td><td>'+fmtPct(kg/R.f,1)+'</td><td>'+R.nlines[c[0]]+'</td><td>'+R.cust[c[0]]+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">Total ordered</td><td>'+fmtKg(R.f)+'</td><td>100.0%</td><td>'+R.lines.length+'</td><td></td></tr><tr><td style="text-align:left"><span class="rc-dot warn"></span>'+esc(RC_LBL.over)+'</td><td>'+fmtKg(R.over)+'</td><td>'+fmtPct(R.over/R.f,1)+'</td><td>'+R.overLines.length+'</td><td></td></tr></tbody></table></div>';
  // product × category
  var groups={};R.lines.forEach(function(f){var k=f.p+"|"+f.c,g=groups[k]||(groups[k]={p:f.p,c:f.c,f:0,by:{}});g.f+=f.f;f.al.forEach(function(a){g.by[a.cause]=(g.by[a.cause]||0)+a.kg;});});
  var G=Object.keys(groups).map(function(k){return groups[k];}).sort(function(a,b){return a.p<b.p?-1:a.p>b.p?1:a.c<b.c?-1:1;});
  var mx='<div class="tblwrap"><table class="mx"><thead><tr><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>Daily FC KG</th>'+RC_C.map(function(c){return '<th>'+esc(c[1])+'</th>';}).join("")+'</tr></thead><tbody>'+
    G.map(function(g){return '<tr><td style="text-align:left">'+esc(g.p)+'</td><td style="text-align:left">'+esc(g.c)+'</td><td>'+fmtKg(g.f)+'</td>'+RC_C.map(function(c){var v=(g.by[c[0]]||0)/g.f;return '<td>'+(v>0.0005?'<span class="cf '+(c[2]==="ok"?(v>=bands().good?"g":v>=bands().warn?"a":"r"):(v>0.1?"r":v>0.03?"a":"n"))+'">'+fmtPct(v,1)+'</span>':'')+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  // failed lines
  var det=[];R.lines.forEach(function(f){f.al.forEach(function(a){if(a.cause!=="exact"&&a.cause!=="pack")det.push({f:f,a:a});});});det.sort(function(x,y){return y.a.kg-x.a.kg;});var cut=det.slice(0,300);
  var dl='<div class="tblwrap" style="max-height:520px"><table class="mx rc-lines"><thead><tr><th>Date</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>HO/WR Size ordered</th><th>FP size</th><th>Quality</th><th style="text-align:left">SKU</th><th>Ordered KG</th><th style="text-align:left">Root cause</th><th style="text-align:left">What happened</th><th>KG</th></tr></thead><tbody>'+
    cut.map(function(x){var f=x.f,a=x.a;return '<tr class="click" data-rcbp="'+esc(f.bp)+'" data-rcd="'+f.d+'"><td>'+esc(dLabel(f.d))+'</td><td style="text-align:left">'+esc(rcCustName(f.bp))+'</td><td style="text-align:left">'+esc(f.p)+'</td><td style="text-align:left">'+esc(f.c)+'</td><td>'+esc(f.s)+'</td><td>'+esc(f.fp||"—")+'</td><td>'+esc(f.q||"—")+'</td><td style="text-align:left">'+esc(f.sku)+'</td><td>'+fmtKg(f.f)+'</td><td style="text-align:left" class="rc-cause"><span class="rc-dot '+rcCls(a.cause)+'"></span>'+esc(RC_LBL[a.cause])+'</td><td style="text-align:left">'+esc(rcWhat(f,a))+'</td><td>'+fmtKg(a.kg)+'</td></tr>';}).join("")+'</tbody></table></div>';
  var ov=R.overLines.slice(0,200),ovt='<div class="tblwrap" style="max-height:420px"><table class="mx rc-over"><thead><tr><th>Dispatch date</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>HO/WR Size</th><th>FP size</th><th>Quality</th><th style="text-align:left">SKU</th><th>KG</th><th style="text-align:left">Note</th></tr></thead><tbody>'+
    ov.map(function(x){return '<tr class="click" data-rcbp="'+esc(x.bp)+'" data-rcd="'+x.d+'"><td>'+esc(dLabel(x.d))+'</td><td style="text-align:left">'+esc(rcCustName(x.bp))+'</td><td style="text-align:left">'+esc(x.p)+'</td><td style="text-align:left">'+esc(x.c)+'</td><td>'+esc(x.s)+'</td><td>'+esc(x.fp||"—")+'</td><td>'+esc(x.q||"—")+'</td><td style="text-align:left">'+esc(x.sku)+'</td><td>'+fmtKg(x.left)+'</td><td style="text-align:left">'+esc(rcOverWhat(x))+'</td></tr>';}).join("")+'</tbody></table></div>';
  var h=head+kp+'<div class="grid">'+visual(12,"How each order was fulfilled",metaFor(sl),ctl,"")+
    visual(7,"Root causes of failure",metaFor(sl),canvas("rcBar","tall"),note("KG of the Daily FC that was not sent as ordered on the day, by root cause. Click a bar to list its order lines."),["rcBar"])+
    visual(5,"Outcome of every ordered KG",metaFor(sl),tb,note("Each KG of the Daily FC has exactly one outcome, so the rows add up to the total ordered. “Floor Balance / Off-Forecast Order” is dispatch inside these dates that was not on the Daily FC. Late dispatch of an order is a dispatch delay, not this."))+
    visual(12,"Outcome by product and category",metaFor(sl),mx,note("Share of each product and category’s Daily FC by outcome."))+
    visual(12,"Order lines with a failure"+(det.length>300?" — the 300 largest of "+det.length:""),metaFor(sl),dl,note("Click a line to filter the dashboard to that customer and day. Matching runs in this order: same SKU → same size and quality (pack change) → quality change → size variation → category change → dispatched later (up to "+cfg.win+" days) → short quantity / nothing dispatched (the backlog). A dispatch before the Daily FC day is never counted against that order: it counts as floor balance / off-forecast order."))+
    (R.overLines.length?visual(12,"Floor Balance / Off-Forecast Order — dispatched but not on the Daily FC"+(R.overLines.length>200?" — the 200 largest of "+R.overLines.length:""),metaFor(sl),ovt,note("Dispatch that was not on the Daily FC is floor balance / off-forecast order (late dispatch of an order counts as a dispatch delay instead). Where a Daily FC for the same customer, product, category and size followed within "+cfg.win+" days, it is named: the order went out before it was forecast.")):"")+'</div>';
  el.innerHTML=h;
  if(fails.length){var o=baseOpts({id:"rcBar",horizontal:true,legend:false});o.indexAxis="y";o.plugins.tooltip.callbacks.label=function(ctx){var k=fails[ctx.dataIndex];return " "+fmtKg(R.by[k])+" KG · "+fmtPct(R.by[k]/R.f,1)+" of Daily FC · "+R.nlines[k]+" lines";};
    o.plugins.datalabels.formatter=function(v){return fmtShort(v);};o.onClick=function(evt,els){if(!els.length)return;rcFocus(el,fails[els[0].index]);};
    mk("rcBar",{type:"bar",data:{labels:fails.map(function(k){return RC_LBL[k];}),datasets:[{label:"KG",data:fails.map(function(k){return Math.round(R.by[k]);}),backgroundColor:fails.map(function(k){var c=rcCls(k);return c==="bad"?t.bad:t.warn;}),borderRadius:4,maxBarThickness:30}]},options:o});}
  var w=el.querySelector("#rcWin");if(w)w.addEventListener("change",function(){S.settings.rca=Object.assign({},S.settings.rca||{},{win:+w.value});if(can("formulas"))saveSettings();renderPage(true);});
  el.querySelectorAll("[data-rcc]").forEach(function(tr){tr.addEventListener("click",function(){rcFocus(el,tr.getAttribute("data-rcc"));});});
  el.querySelectorAll("[data-rcbp]").forEach(function(tr){tr.addEventListener("click",function(){var bp=tr.getAttribute("data-rcbp"),d=tr.getAttribute("data-rcd");applyFilters({bp:bp==="(none)"?[]:[bp],from:d,to:d});});});
  if(isAbyss())rcDune(el,R,G,fails);}
function rcFocus(el,cause){var rows=el.querySelectorAll("table.rc-lines tbody tr");rows.forEach(function(tr){var c=tr.querySelector(".rc-cause").textContent.trim();tr.style.display=!cause||c===RC_LBL[cause]?"":"none";});
  var t=el.querySelector("table.rc-lines");if(t)t.scrollIntoView({behavior:"smooth",block:"center"});toast("Showing "+RC_LBL[cause].toLowerCase()+" lines.");}
/* ---------- Dune: flow from ordered to delivered, and a root-cause board ---------- */
function rcDune(el,R,G,fails){var grid=el.querySelector(".grid"),t=theme();if(!grid)return;
  var cats=uniq(R.lines.map(function(f){return f.c;})),rows=[["All","All"]].concat(cats.map(function(c){return [c,c];}));
  var share=function(c,k){var L=R.lines.filter(function(f){return c==="All"||f.c===c;}),tot=sum(L,function(f){return f.f;}),v=0;L.forEach(function(f){f.al.forEach(function(a){if(a.cause===k)v+=a.kg;});});return tot?v/tot*100:0;};
  var col={exact:t.good,pack:"#6FA35A",quality:"#B7791F",size:"#D9A441",cat:"#8C7F68",late:"#7A5BB0",short:t.bad,none:"#6E1F15"};
  var card=function(k){var L=[];R.lines.forEach(function(f){f.al.forEach(function(a){if(a.cause===k)L.push({f:f,a:a});});});
    var bc={},bs={};L.forEach(function(x){bc[x.f.bp]=(bc[x.f.bp]||0)+x.a.kg;bs[x.f.p+" "+x.f.s]=(bs[x.f.p+" "+x.f.s]||0)+x.a.kg;});var tc=Object.keys(bc).sort(function(a,b){return bc[b]-bc[a];})[0],ts=Object.keys(bs).sort(function(a,b){return bs[b]-bs[a];})[0];
    return '<div class="rcb '+rcCls(k)+'"><div class="rcb-h"><b>'+esc(RC_LBL[k])+'</b><span>'+fmtPct(R.by[k]/R.f,1)+'</span></div><div class="rcb-v">'+fmtKg(R.by[k])+' KG · '+R.nlines[k]+' lines · '+R.cust[k]+' customers</div>'+
      '<div class="rcb-l">Most: '+esc(tc?rcCustName(tc):"—")+(ts?' · '+esc(ts):'')+'</div><div class="rcb-a">'+esc(pv(RC_ACT[k],RC_MEAN[k])||"")+'</div></div>';};
  var wrap=document.createElement("div");
  wrap.innerHTML=visual(12,"From ordered to delivered — outcome mix by category","",canvas("rcFlow"),note("100 % = the Daily FC of each category. Green is delivered as ordered; amber was sent but changed (quality, size, category); violet was dispatched late; red is the backlog / not dispatched (short or nothing sent)."),["rcFlow"])+
    (fails.length?visual(12,"Root-cause board — the three largest failures","",'<div class="rcb-grid">'+fails.slice(0,3).map(card).join("")+'</div>',note("Each card: the KG and share of the Daily FC, how many order lines and customers, who and which size carry most of it, and "+pv("the action that usually fixes it.","what it means."))):"");
  var anchor=grid.children[1]||null;while(wrap.firstChild)grid.insertBefore(wrap.firstChild,anchor);
  var box=el.querySelector("#rcFlow");if(box&&box.parentNode)box.parentNode.style.height=Math.max(170,rows.length*46+70)+"px";
  var o=baseOpts({id:"rcFlow",horizontal:true,legend:true});o.indexAxis="y";o.scales.x.stacked=true;o.scales.y.stacked=true;o.scales.x.max=100;o.scales.x.ticks.callback=function(v){return v+"%";};
  o.plugins.tooltip.callbacks.label=function(ctx){return " "+ctx.dataset.label+": "+ctx.raw.toFixed(1)+"%";};o.plugins.datalabels.formatter=function(v){return Math.round(v)+"%";};
  mk("rcFlow",{type:"bar",data:{labels:rows.map(function(r){return r[1];}),datasets:RC_C.map(function(c){return {label:c[1],data:rows.map(function(r){return Math.round(share(r[0],c[0])*10)/10;}),backgroundColor:col[c[0]],borderWidth:0,maxBarThickness:30};}).filter(function(ds){return ds.data.some(function(v){return v>0;});})},options:o});}
EXTRA_PAGES.rca=pgRca;TPL.rca="titleonly";
(function(){var tabs=document.getElementById("tabs"),bd=tabs&&tabs.querySelector('[data-page="summary"]');if(!tabs||tabs.querySelector('[data-page="rca"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","rca");b.textContent="Fulfillment 360°";
  tabs.insertBefore(b,bd?bd.nextSibling:null);})();
/* ---------- Excel: the lines with live XLOOKUPs against lookup sheets, and a SUMIFS summary ---------- */
var _extraSheetsRC=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsRC(wb,sl,byDims,add);var R;try{R=rcSlice(sl);}catch(e){return;}if(!R||!R.f)return;
  var items={},custs={};R.lines.forEach(function(f){items[f.sku]=items[f.sku]||{desc:f.desc,q:f.q,fp:f.fp};custs[f.bp]=1;});
  var IL=XLSX.utils.aoa_to_sheet([["Item code","Description","Quality","FP size"]].concat(Object.keys(items).map(function(k){return [k,items[k].desc,items[k].q,items[k].fp||""];})));IL["!cols"]=[{wch:16},{wch:40},{wch:10},{wch:12}];
  var CL=XLSX.utils.aoa_to_sheet([["Customer code","Customer name"]].concat(Object.keys(custs).map(function(k){return [k,(typeof custName==="function"&&custName(k))||""];})));CL["!cols"]=[{wch:16},{wch:36}];
  var H=["Date","Customer code","Customer name","Product","Category","HO/WR Size ordered","FP size","Item code","Quality ordered","Ordered KG","Root cause","What happened","KG","On time, in full"],ws={},r=1;
  H.forEach(function(h,c){ws[cxCol(c)+1]={t:"s",v:h};});
  var xl=function(col,ret,R2){return 'IFERROR(_xlfn.XLOOKUP('+col+R2+",'"+ret[0]+"'!$A:$A,'"+ret[0]+"'!$"+ret[1]+":$"+ret[1]+',""),IFERROR(INDEX(\''+ret[0]+"'!$"+ret[1]+":$"+ret[1]+",MATCH("+col+R2+",'"+ret[0]+"'!$A:$A,0)),\"\"))";};
  R.lines.forEach(function(f){f.al.forEach(function(a){r++;var row=[{t:"s",v:f.d},{t:"s",v:f.bp},{t:"s",v:(typeof custName==="function"&&custName(f.bp))||"",f:xl("B",["F360 customer lookup","B"],r)},{t:"s",v:f.p},{t:"s",v:f.c},{t:"s",v:f.s},{t:"s",v:f.fp||"",f:xl("H",["F360 item lookup","D"],r)},{t:"s",v:f.sku},{t:"s",v:f.q||"",f:xl("H",["F360 item lookup","C"],r)},
      {t:"n",v:Math.round(f.f*100)/100,z:"#,##0.00"},{t:"s",v:RC_LBL[a.cause]},{t:"s",v:rcWhat(f,a)},{t:"n",v:Math.round(a.kg*100)/100,z:"#,##0.00"},{t:"n",v:a.cause==="exact"||a.cause==="pack"?1:0,f:'IF(OR(K'+r+'="'+RC_LBL.exact+'",K'+r+'="'+RC_LBL.pack+'"),1,0)'}];
    row.forEach(function(cell,c){ws[cxCol(c)+r]=cell;});});});
  ws["!ref"]="A1:"+cxCol(H.length-1)+r;ws["!cols"]=H.map(function(h){return {wch:Math.max(11,h.length+2)};});ws["!autofilter"]={ref:"A1:"+cxCol(H.length-1)+r};
  var last=r,sm={},sr=1;[["Outcome","KG","% of Daily FC","Order lines"]].forEach(function(h){h.forEach(function(x,c){sm[cxCol(c)+1]={t:"s",v:x};});});
  RC_C.forEach(function(c){sr++;sm["A"+sr]={t:"s",v:c[1]};sm["B"+sr]={t:"n",v:R.by[c[0]],f:"SUMIFS('Fulfillment 360'!$M$2:$M$"+last+",'Fulfillment 360'!$K$2:$K$"+last+",A"+sr+")",z:"#,##0"};sm["C"+sr]={t:"n",v:R.by[c[0]]/R.f,f:"IF($B$"+(RC_C.length+2)+"=0,\"\",B"+sr+"/$B$"+(RC_C.length+2)+")",z:"0.0%"};sm["D"+sr]={t:"n",v:R.nlines[c[0]]};});
  sr++;sm["A"+sr]={t:"s",v:"Total ordered"};sm["B"+sr]={t:"n",v:R.f,f:"SUM(B2:B"+(sr-1)+")",z:"#,##0"};sm["C"+sr]={t:"n",v:1,f:"IF(B"+sr+"=0,\"\",B"+sr+"/B"+sr+")",z:"0.0%"};
  sr++;sm["A"+sr]={t:"s",v:"On time, in full %"};sm["B"+sr]={t:"n",v:R.otif,f:"IF(B"+(sr-1)+"=0,\"\",(B2+B3)/B"+(sr-1)+")",z:"0.0%"};
  sr++;sm["A"+sr]={t:"s",v:RC_LBL.over};sm["B"+sr]={t:"n",v:R.over,z:"#,##0"};sm["!ref"]="A1:D"+sr;sm["!cols"]=[{wch:30},{wch:14},{wch:14},{wch:12}];
  var nm=function(n){var s=n,k=2;while(wb.SheetNames.indexOf(s)>=0)s=n.slice(0,27)+" "+(k++);return s;};
  XLSX.utils.book_append_sheet(wb,sm,nm("F360 summary"));XLSX.utils.book_append_sheet(wb,ws,nm("Fulfillment 360"));XLSX.utils.book_append_sheet(wb,IL,nm("F360 item lookup"));XLSX.utils.book_append_sheet(wb,CL,nm("F360 customer lookup"));};
