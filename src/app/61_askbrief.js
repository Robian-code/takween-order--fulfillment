/* ================= Ask data — narrative answers in bullet points =================
   "Highlights for the last 3 days", "last week — 3 major points", "how are we doing this month", "summary", "takeaways"…
   get a short written brief: a headline line and N bullet points (N from the question, 5 by default), each a full
   sentence with the numbers behind it and a link that filters the dashboard to it. A question with a measure and a
   split ("fulfillment by channel in bullets") keeps its table and adds the rows as bullets. More time phrases:
   last N weeks, last month, this/last quarter, year to date, a month name (with or without the year).
   Everything is rule-based, on this computer, from the loaded rows — no AI and no network.                       */
var ASKB_RE=/\b(highlights?|summar(y|ise|ize|ies)|key points?|major points?|main points?|take-?aways?|bullets?|bullet points?|brief(ing)?|what happened|how (are|did) we (do|doing|perform)|status|recap|update me|tell me|points?)\b/;
var ASKB_MONTHS=["january","february","march","april","may","june","july","august","september","october","november","december"];
function askbMonthRange(y,m){var first=y+"-"+String(m+1).padStart(2,"0")+"-01";return [first,first.slice(0,8)+String(daysInMonth(first)).padStart(2,"0")];}
var _askParseB=askParse;askParse=function(text){var r=_askParseB(text),q=" "+text.toLowerCase().replace(/\s+/g," ")+" ",last=anLastActual()||"",m;
  if(last&&r.from===undefined){var y=+last.slice(0,4),mo=+last.slice(5,7)-1;
    if((m=/last (\d+) weeks?/.exec(q))){r.from=addDays(last,-7*+m[1]+1);r.to=last;}
    else if(/last month|previous month/.test(q)){var pr=askbMonthRange(mo?y:y-1,mo?mo-1:11);r.from=pr[0];r.to=pr[1];}
    else if(/this quarter|quarter to date|\bqtd\b/.test(q)){r.from=y+"-"+String(Math.floor(mo/3)*3+1).padStart(2,"0")+"-01";r.to=last;}
    else if(/last quarter|previous quarter/.test(q)){var qs=Math.floor(mo/3)*3-3,qy=y;if(qs<0){qs+=12;qy--;}r.from=qy+"-"+String(qs+1).padStart(2,"0")+"-01";r.to=askbMonthRange(qy,qs+2)[1];}
    else if(/this year|year to date|\bytd\b/.test(q)){r.from=y+"-01-01";r.to=last;}
    else if((m=new RegExp("\\b("+ASKB_MONTHS.join("|")+"|"+ASKB_MONTHS.map(function(x){return x.slice(0,3);}).join("|")+")\\b(?: (20\\d\\d))?").exec(q))){
      var mi=ASKB_MONTHS.map(function(x){return x.slice(0,3);}).indexOf(m[1].slice(0,3)),yy=m[2]?+m[2]:null;
      if(!yy){var yrs=uniq(allDates().filter(function(d){return +d.slice(5,7)-1===mi;}).map(function(d){return +d.slice(0,4);})).sort();yy=yrs.length?yrs[yrs.length-1]:y;}
      var mr=askbMonthRange(yy,mi);r.from=mr[0];r.to=mr[1]<last?mr[1]:last;if(r.to<r.from)r.to=mr[1];}}
  var mn=/\b(\d+|three|five|ten)\s*(major|key|main|top|bullet|points?|highlights?|take-?aways?|things|lines?)/.exec(q),cnt=mn?({three:3,five:5,ten:10}[mn[1]]||+mn[1]):null;
  var wantsBullets=/\bbullets?\b|bullet points?|in points/.test(q);
  if(!r.intent&&(ASKB_RE.test(q)&&!r.ms.length||(!r.ms.length&&!r.by&&!Object.keys(r.f).length)))r.intent="brief";
  if(r.intent==="brief")r.nb=Math.max(1,Math.min(10,cnt||(/\bthree\b|\b3\b/.test(q)?3:5)));
  else if(wantsBullets||cnt)r.bullets=true;
  return r;};
/* the candidate points for a period, ranked by KG impact; each has html, a filter and the page it belongs to */
function askBrief(sl,n){var rows=sl.rows,t=agg(rows),B=bands(),out=[],from=sl.from,to=sl.to,days=sl.dates.filter(function(d){return rows.some(function(r){return r.d===d&&(r.a>0||r.f>0);});});
  function add(imp,html,f,page){out.push({imp:imp||0,html:html,f:f||{},page:page||"overview"});}
  // 1 volume vs the previous period of the same length
  var len=Math.max(1,dayDiff(from,to)+1),pf=Object.assign({},S.f,{from:addDays(from,-len),to:addDays(from,-1)}),prev=agg(filterRows(pf)),chg=prev.a?(t.a-prev.a)/prev.a:null;
  add(prev.a?Math.abs(t.a-prev.a):t.a*0.3,"Dispatched <b>"+fmtKg(t.a)+" KG</b> against a Daily FC of "+fmtKg(t.f)+" KG — attainment <b>"+fmtPct(t.attain,1)+"</b>"+(chg!=null?", "+(chg>=0?"up ":"down ")+fmtPct(Math.abs(chg),1)+" on the previous "+len+" day"+(len>1?"s":"")+" ("+fmtKg(prev.a)+" KG)":"")+".",{},"trend");
  // 2 fulfillment vs target, shortage and where it sits
  var sh=-t.short,ch=groupBy(rows,["ch"]).filter(function(g){return g.m.short<0;}).sort(function(a,b){return a.m.short-b.m.short;})[0],sz=groupBy(rows,["p","s"]).filter(function(g){return g.m.short<0;}).sort(function(a,b){return a.m.short-b.m.short;})[0];
  add(sh+1,"Fulfillment <b>"+fmtPct(t.fulfil,1)+"</b> "+(t.fulfil==null?"":t.fulfil>=B.good?"— on target (≥ "+fmtPct(B.good,0)+")":t.fulfil>=B.warn?"— below the "+fmtPct(B.good,0)+" target":"— well below the "+fmtPct(B.good,0)+" target")+(sh>0?"; shortfall <b>("+fmtKg(sh)+") KG</b>, "+fmtPct(t.f?sh/t.f:null,1)+" of Daily FC"+(ch?", most of it in "+esc(ch.ch)+" ("+fmtKg(-ch.m.short)+" KG)":"")+(sz?" and in "+esc(sz.p+" "+sz.s)+" ("+fmtKg(-sz.m.short)+" KG)":""):"; no shortfall against Daily FC")+".",ch?{ch:[ch.ch]}:{},"channel");
  // 3 customers short
  var cust=groupBy(rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&(r.k==="a"||r.k==="f");}),["bp"]).map(function(g){return {k:g.bp,gap:g.m.f-g.m.a,m:g.m};}).filter(function(x){return x.gap>0;}).sort(function(a,b){return b.gap-a.gap;});
  if(cust.length){var cn=function(k){return typeof custName==="function"&&custName(k)?custName(k):k;},c0=cust[0];
    add(c0.gap*0.9,"<b>"+cust.length+" customer"+(cust.length>1?"s were":" was")+" short</b>; the largest gap is "+esc(cn(c0.k))+" at ("+fmtKg(c0.gap)+") KG, fulfillment "+fmtPct(c0.m.fulfil,1)+(cust[1]?", then "+esc(cn(cust[1].k))+" ("+fmtKg(cust[1].gap)+") KG":"")+".",{bp:[c0.k]},"customers");}
  // 4 forecast quality
  if(t.fcacc!=null&&t.cdp>0)add((t.fcacc<B.warn?1.2:0.4)*Math.abs(t.f-t.cdp),"FC accuracy <b>"+fmtPct(t.fcacc,1)+"</b> — Daily FC "+fmtKg(t.f)+" KG vs CDP "+fmtKg(t.cdp)+" KG (bias "+fmtSigned(t.bias)+")"+(t.fcacc<B.warn?"; the daily forecast is far from the constraint plan":"")+".",{},"forecast");
  // 5 oversupply
  if(t.over>0&&t.f&&t.over/t.f>0.03){var oc=groupBy(rows,["ch"]).sort(function(a,b){return b.m.over-a.m.over;})[0];add(t.over,"Oversupply <b>"+fmtKg(t.over)+" KG</b> ("+fmtPct(t.over/t.f,1)+" of Daily FC)"+(oc&&oc.m.over>0?", mostly "+esc(oc.ch)+" ("+fmtKg(oc.m.over)+" KG)":"")+" — dispatch above the forecast.",oc?{ch:[oc.ch]}:{},"channel");}
  // 6 movement inside the period: first half vs second half
  if(days.length>=4){var h=Math.floor(days.length/2),A=agg(rows.filter(function(r){return r.d<=days[h-1];})),Bm=agg(rows.filter(function(r){return r.d>=days[h];}));
    if(A.fulfil!=null&&Bm.fulfil!=null&&Math.abs(Bm.fulfil-A.fulfil)>=0.03)add(Math.abs(Bm.fulfil-A.fulfil)*t.f,"Fulfillment "+(Bm.fulfil>A.fulfil?"improved":"slipped")+" within the period: <b>"+fmtPct(A.fulfil,1)+"</b> over "+dLabel(days[0])+" – "+dLabel(days[h-1])+" → <b>"+fmtPct(Bm.fulfil,1)+"</b> over "+dLabel(days[h])+" – "+dLabel(days[days.length-1])+".",{from:days[h],to:days[days.length-1]},"trend");}
  // 7 best and worst day
  if(days.length>=3){var dm=days.map(function(d){return {d:d,m:agg(rows.filter(function(r){return r.d===d;}))};}).filter(function(x){return x.m.fulfil!=null;}).sort(function(a,b){return a.m.fulfil-b.m.fulfil;});
    if(dm.length>=2){var lo=dm[0],hi=dm[dm.length-1];add((hi.m.fulfil-lo.m.fulfil)*lo.m.f*0.8,"Weakest day <b>"+esc(dLabel(lo.d,true))+"</b> at "+fmtPct(lo.m.fulfil,1)+" fulfillment ("+fmtKg(lo.m.a)+" of "+fmtKg(lo.m.f)+" KG); best "+esc(dLabel(hi.d,true))+" at "+fmtPct(hi.m.fulfil,1)+".",{from:lo.d,to:lo.d},"trend");}}
  // 8 best performing channel (a positive point)
  var good=groupBy(rows,["ch"]).filter(function(g){return g.m.fulfil!=null&&g.m.f>t.f*0.05;}).sort(function(a,b){return b.m.fulfil-a.m.fulfil;})[0];
  if(good)add(good.m.f*0.05,esc(good.ch)+" is the strongest channel at <b>"+fmtPct(good.m.fulfil,1)+"</b> fulfillment on "+fmtKg(good.m.f)+" KG of Daily FC.",{ch:[good.ch]},"channel");
  // 9 the rule-based insights (sizes causing 80 %, data gaps, outliers…) — already ranked by KG
  insights(sl).forEach(function(x){add(x.imp*0.25,x.html,x.f,x.page);});
  // 10 sales, when loaded for the period
  if(S.sales.length){var keep=[S.f.from,S.f.to];S.f.from=from;S.f.to=to;try{var V=salesView(),unit=lsGet("of_sales_unit","ho"),sg=sagg(V.sales,unit);if(sg.q)add(sg.q*0.2,"Sales <b>"+fmtKg(sg.q)+" "+esc(unitLabel(unit))+"</b>"+(sg.hasV?", "+fmtKg(sg.v)+" "+esc(S.settings.currency||"SAR"):"")+" to "+sg.nc+" customers over "+sg.nd+" selling day"+(sg.nd===1?"":"s")+".",{},"sales");}finally{S.f.from=keep[0];S.f.to=keep[1];}}
  // volume and fulfillment always lead; the rest ranked by KG at stake (the generic insights weighted down so they don't crowd the brief)
  var lead=out.slice(0,2),rest=out.slice(2).sort(function(a,b){return b.imp-a.imp;}),seen={},res=[];
  lead.concat(rest).forEach(function(x){var k=x.html.replace(/<[^>]+>/g,"").slice(0,40);if(seen[k])return;seen[k]=1;res.push(x);});
  return res.slice(0,n);}
var _askRunB=askRun;askRun=function(text){var r=askParse(text);if(r.intent!=="brief"){var a0=_askRunB(text);if(r.bullets)a0.asBullets=true;return a0;}
  var ans={id:Date.now()+Math.random(),q:text,applied:[],notes:[],brief:true,ms:["a","f","attain","fulfil","fcacc","short","over"],rows:[]};
  Object.keys(r.f).forEach(function(d){S.f[d]=r.f[d].slice();ans.applied.push((DIMS[d]||d)+" = "+r.f[d].join(", "));});
  if(r.from!==undefined){S.f.from=r.from;S.f.to=r.to;ans.applied.push(r.from?"dates "+dLabel(r.from)+" – "+dLabel(r.to):"all dates");}
  var sl=slice();if(!sl.rows.length){ans.summary="No data for this selection.";ans.bullets=[];return ans;}
  var t=agg(sl.rows),pts=askBrief(sl,r.nb||5);
  ans.summary="<b>"+esc(dLabel(sl.from,true)+" – "+dLabel(sl.to,true))+(sl.actualTo&&sl.actualTo<sl.to?" (actuals to "+dLabel(sl.actualTo)+")":"")+":</b> "+esc(storyHeadline("overview",sl))+".";
  ans.bullets=pts;ans.rows=[{l:"Total",m:t}].concat(groupBy(sl.rows,["p"]).sort(function(a,b){var op=orderFor("p");return op(a.p)-op(b.p)||(a.p<b.p?-1:1);}).map(function(g){return {l:g.p,m:g.m};}));ans.by="Product";
  var ds=dailySeries(sl);if(ds.act.length>=3)ans.chart={type:"line",labels:ds.act.map(function(d){return dLabel(d);}),vals:ds.act.map(function(d){var m=agg(sl.rows.filter(function(x){return x.d===d;}));return pctv(m.fulfil);}),unit:"%",label:"Daily fulfillment"};
  return ans;};
function askbText(a){return a.q+"\n"+a.summary.replace(/<[^>]+>/g,"")+"\n"+a.bullets.map(function(b){return "• "+b.html.replace(/<[^>]+>/g,"");}).join("\n");}
var _askCardB=askCard;askCard=function(a,i){if(!a.brief&&!a.asBullets)return _askCardB(a,i);
  var items=a.brief?a.bullets.map(function(b,j){return '<li>'+b.html+(Object.keys(b.f||{}).length||b.page?' <a href="#" class="askgo" data-askgo="'+esc(b.page||"overview")+'" data-askf="'+esc(JSON.stringify(b.f||{}))+'">open →</a>':'')+'</li>';}):
    a.rows.slice(0,a.rows.length>12?10:a.rows.length).map(function(x){var k=a.ms[0];return '<li><b>'+esc(x.l)+'</b> — '+(ASK_PCT[k]?fmtPct(x.m[k],1):fmtKg(x.m[k])+" KG")+' '+ASK_ML[k].toLowerCase()+'</li>';});
  var table='<div class="tblwrap" style="max-height:260px"><table class="mx"><thead><tr><th>'+esc(a.by||"")+'</th>'+a.ms.map(function(k){return '<th>'+ASK_ML[k]+'</th>';}).join("")+'</tr></thead><tbody>'+
    a.rows.map(function(x){return '<tr><td style="text-align:left">'+esc(x.l)+'</td>'+a.ms.map(function(k){var v=x.m[k];return '<td>'+(ASK_PCT[k]?cfCell(v):k==="short"&&v?'<span style="color:var(--bad)">'+fmtKg(v)+'</span>':fmtKg(v))+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  return visual(12,"“"+a.q+"”","",'<div class="vnote" style="margin-top:0">'+(a.applied.length?"Slicers set: "+esc(a.applied.join(" · ")):"Current slicers kept")+(a.notes.length?" · "+esc(a.notes.join("; ")):"")+(a.brief?' · <button type="button" class="btn askcopy" data-askcopy="'+i+'" style="height:22px;margin-left:6px">Copy as text</button>':'')+'</div>'+
    (a.summary?'<p class="asksum">'+a.summary+'</p>':'')+'<ul class="askb">'+items.join("")+'</ul>'+(a.chart?canvas("askc"+i,"short"):"")+(a.brief?'<details class="gsec" style="margin-top:8px"><summary>Figures behind the brief</summary>'+table+'</details>':table),
    a.brief?note("Written on this computer from the loaded rows for the period above — ranked by KG at stake, "+a.bullets.length+" point"+(a.bullets.length===1?"":"s")+". Click open → to filter the dashboard to a point."):"",a.chart?["askc"+i]:null);};
var _anAskB=anAsk;anAsk=function(body){_anAskB(body);
  body.querySelectorAll("[data-askgo]").forEach(function(el){el.addEventListener("click",function(e){e.preventDefault();var f={};try{f=JSON.parse(el.getAttribute("data-askf")||"{}");}catch(x){}applyFilters(f,el.getAttribute("data-askgo"));});});
  body.querySelectorAll("[data-askcopy]").forEach(function(b){b.addEventListener("click",function(){var a=S.an.ask[+b.getAttribute("data-askcopy")];if(!a)return;var txt=askbText(a);
    (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(txt):Promise.reject()).then(function(){toast("Copied.");},function(){var ta=document.createElement("textarea");ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");toast("Copied.");}catch(e){toast("Couldn't copy.",true);}ta.remove();});});});};
