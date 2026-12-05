/* ================= Fulfillment 360° — the council (five advisors, peer review, chairman's verdict) =================
   The method of the LLM Council (Karpathy; the Claude skill by Ole Lehmann — aiwithremy/claude-skills-llm-council),
   rebuilt as rules over this page's own numbers. Nothing is sent to any AI service: the five "advisors" are five ways
   of reading the same 360° data, each leaning fully into its angle:
     Contrarian         — what is wrong, hidden or flattering the figure
     First principles   — what problem we are actually solving (supply, specification or timing)
     Expansionist       — the upside: how much fulfillment the biggest fixes would win back
     Outsider           — the plain-words picture, and what someone new would not understand
     Executor           — what to do this morning, and who owns it
   Peer review: the five answers are anonymised (A–E, shuffled by the date) and each reviewer scores them by its own
   test — evidence (KG behind the points), focus on the largest failure, actionability, breadth, originality — naming
   the strongest answer and the biggest blind spot; what every answer missed is the largest topic none of them raised.
   The chairman then gives: where the council agrees, where it clashes, the blind spots caught, the recommendation,
   and the one thing to do first.                                                                                   */
var CN_ADV=[["con","The Contrarian","What is wrong, hidden or flattering the figure"],["fp","The First Principles Thinker","What problem are we actually solving?"],["exp","The Expansionist","The upside nobody is counting"],["out","The Outsider","Fresh eyes, plain words"],["exe","The Executor","What we do this morning"]];
var CN_TOPIC={supply:"stock not there (backlog — short or nothing dispatched)",spec:"wrong specification sent (quality, size, category)",timing:"timing (late loads, after-midnight loads)",alloc:"allocation (floor balance / off-forecast sold while orders were short)",cust:"customer concentration",trend:"the trend against the previous period",data:"the quality of the reasons and data",owner:"ownership of the actions"};
var CN_FOCUS=[["","Overall"],["fs","Fresh orvex"],["fo","Fresh lumora"],["fz","Frozen"],["cp","Consumer Pack"]];
function cnFam(x){return x.c==="Fresh"?(x.p==="Orvex"?"fs":"fo"):x.c==="Consumer Pack"?"cp":"fz";}
/* the fact base the advisors read — the dates on the page, narrowed to the focus family */
function cnFacts(sl,focus){var R=rcSlice(sl),keep=function(x){return !focus||cnFam(x)===focus;},L=R.lines.filter(keep),O=R.overLines.filter(keep),B=bands();
  var st=typeof suStore==="function"?suStore():{notes:{},manual:[]},notes=st.notes||{},orders=suOrders(L),man=suManualRows(st,sl.from,sl.to).filter(keep),all=orders.concat(man);
  var f=sum(L,function(x){return x.f;}),by={};RC_C.forEach(function(c){by[c[0]]=0;});L.forEach(function(x){x.al.forEach(function(a){by[a.cause]+=a.kg;});});
  var ok=by.exact+by.pack,fail=Math.max(0,f-ok),supply=by.short+by.none,spec=by.quality+by.size+by.cat,late=by.late;
  var rc=suRcSum(all,notes,f+sum(man,function(o){return o.ord;})),sug=all.filter(function(o){return suRc(o,notes).sug;}).length;
  var cust={};all.forEach(function(o){var k=o.cust||o.bp||"(none)";cust[k]=(cust[k]||0)+o.miss;});var custL=Object.keys(cust).map(function(k){return {k:k,kg:cust[k]};}).sort(function(a,b){return b.kg-a.kg;});
  var days={};L.forEach(function(x){var d=days[x.d]||(days[x.d]={d:x.d,f:0,ok:0});d.f+=x.f;x.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")d.ok+=a.kg;});});
  var dayL=Object.keys(days).sort().map(function(k){var d=days[k];d.otif=d.f?d.ok/d.f:null;return d;}),badDays=dayL.filter(function(d){return d.otif!=null&&d.otif<B.warn;});
  var best=dayL.slice().sort(function(a,b){return b.otif-a.otif;})[0],worst=dayL.slice().sort(function(a,b){return a.otif-b.otif;})[0];
  var custDays=Object.create(null);L.forEach(function(x){var miss=x.al.filter(function(a){return a.cause!=="exact"&&a.cause!=="pack";}).length;if(miss){var s=custDays[x.bp]||(custDays[x.bp]=Object.create(null));s[x.d]=1;}});
  var repeat=Object.keys(custDays).filter(function(k){return Object.keys(custDays[k]).length>=3;}).map(function(k){return {bp:k,n:Object.keys(custDays[k]).length};}).sort(function(a,b){return b.n-a.n;});
  var dl=0;L.forEach(function(x){x.al.forEach(function(a){if(a.dl&&(a.cause==="exact"||a.cause==="pack"))dl+=a.dl;});});
  var over=sum(O,function(x){return x.left;}),prev=null;
  if(sl.from&&sl.to&&typeof hlPrevRange==="function"){var pr=hlPrevRange(sl.from,sl.to),P=rcSlice({from:pr.from,to:pr.to}),PL=P.lines.filter(keep),pf=sum(PL,function(x){return x.f;}),pok=0;PL.forEach(function(x){x.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")pok+=a.kg;});});prev={from:pr.from,to:pr.to,otif:pf?pok/pf:null,f:pf};}
  var lastD=dayL.length?dayL[dayL.length-1].d:"",dayAll=all.filter(function(o){return o.d===lastD;}),top10=suTop(all,"kg","").slice(0,10),topDay=suTop(dayAll.length?dayAll:all,"kg","").slice(0,10),noOwner=top10.filter(function(o){var n=notes[o.key]||{};return !n.owner;}).length;
  var lateDays=0,lateKg=0;L.forEach(function(x){x.al.forEach(function(a){if(a.cause==="late"){lateDays+=a.days*a.kg;lateKg+=a.kg;}});});
  return {sl:sl,focus:focus,f:f,ok:ok,otif:f?ok/f:null,fail:fail,by:by,supply:supply,spec:spec,late:late,rc:rc,sug:sug,nOrders:all.length,cust:custL,dayL:dayL,badDays:badDays,best:best,worst:worst,
    repeat:repeat,lastD:lastD,topDay:topDay,dl:dl,over:over,prev:prev,top10:top10,noOwner:noOwner,lateAvg:lateKg?lateDays/lateKg:0,notes:notes,nLines:L.length,B:B};}
function cnPP(now,was){return relChg(now,was);} // a change of on time in full, relative — the text names both rates (v1.32)
function cnPt(text,kg,topics){return {t:text,kg:kg||0,tp:topics||[]};}
function cnFocusName(F){return F.focus?(CN_FOCUS.filter(function(x){return x[0]===F.focus;})[0]||["",""])[1].toLowerCase():"all products";}
/* ---------- the five advisors ---------- */
function cnAdvise(F){var P=function(x){return fmtPct(x,1);},K=function(x){return fmtKg(x)+" KG";},out={},root=[["supply",F.supply],["spec",F.spec],["timing",F.late]].sort(function(a,b){return b[1]-a[1];});
  var rc0=F.rc[0],rc1=F.rc[1],cust0=F.cust[0];
  // the Contrarian
  var c=[];
  if(F.prev&&F.prev.otif!=null&&F.otif!=null){var dlt=F.otif-F.prev.otif;c.push(cnPt(dlt<0?"It is getting worse: on time in full is "+P(F.otif)+" against "+P(F.prev.otif)+" for "+dLabel(F.prev.from)+" – "+dLabel(F.prev.to)+" ("+cnPP(F.otif,F.prev.otif)+"). Whatever we did last period is not holding.":"The move from "+P(F.prev.otif)+" to "+P(F.otif)+" ("+cnPP(F.otif,F.prev.otif)+") against the previous period looks like progress, but "+P(1-F.otif)+" of the Daily FC still misses — "+K(F.fail)+".",Math.abs(dlt)*F.f,["trend"]));}
  if(F.badDays.length)c.push(cnPt("The average hides the bad days: "+F.badDays.length+" of "+F.dayL.length+" days were below "+P(F.B.warn)+", the worst "+dLabel(F.worst.d)+" at "+P(F.worst.otif)+". A customer remembers that day, not the average.",sum(F.badDays,function(d){return d.f-d.ok;}),["trend"]));
  if(F.over>0.5&&F.supply>0.5)c.push(cnPt(K(F.over)+" left as floor balance / off-forecast — dispatched but on no Daily FC — while "+K(F.supply)+" of ordered KG was in backlog (short or nothing dispatched). Some of that stock went to the wrong orders.",Math.min(F.over,F.supply),["alloc","supply"]));
  if(F.dl>0.5)c.push(cnPt(K(F.dl)+" counts as fulfilled only because of the midnight rule; without it on time in full would be "+P(F.f?(F.ok-F.dl)/F.f:null)+". Those loads were still late for the truck.",F.dl,["timing"]));
  if(F.spec>0.5)c.push(cnPt(K(F.spec)+" went out, but not as ordered (quality "+K(F.by.quality)+", size "+K(F.by.size)+", category "+K(F.by.cat)+") — the customer took something else; that is a complaint waiting to happen.",F.spec,["spec"]));
  out.con={h:F.otif!=null&&F.otif<F.B.good?"The figure is weaker than it looks":"Do not relax — look under the average",p:c.slice(0,3)};
  // First principles
  var fp=[],share=function(x){return F.fail?x/F.fail:0;},rootName={supply:"stock was not there to send",spec:"the stock was there, but not the specification ordered",timing:"the stock was there and right, but it left late"};
  if(F.fail>0.5){fp.push(cnPt("Strip it back: "+P(share(root[0][1]))+" of the failure is because "+rootName[root[0][0]]+" ("+K(root[0][1])+"). That is a "+(root[0][0]==="supply"?"planning and production":root[0][0]==="spec"?"grading and allocation":"loading and transport")+" problem, not a reporting one.",root[0][1],[root[0][0]]));
    var acc=0,n80=0;for(var i=0;i<F.rc.length&&acc<0.8*F.fail;i++){acc+=F.rc[i].kg;n80++;}if(F.rc.length)fp.push(cnPt(n80+" of "+F.rc.length+" reason codes explain 80% of the delta — "+F.rc.slice(0,n80).map(function(x){return suRcName(x.k).toLowerCase()+" on "+suRcFamName(x.fam).toLowerCase();}).join(", ")+". The rest is noise until those are fixed.",acc,["data"]));
    if(root[1][1]>0.5)fp.push(cnPt("The second cause, "+CN_TOPIC[root[1][0]==="timing"?"timing":root[1][0]]+", is "+K(root[1][1])+" ("+P(share(root[1][1]))+"). Ask whether it is the same root — a forecast that does not match what the farm grades — before treating it apart.",root[1][1],[root[1][0]]));}
  else fp.push(cnPt("Nothing failed in these dates — the question is whether the Daily FC itself asked for enough, not whether we delivered it.",0,["data"]));
  out.fp={h:F.fail>0.5?"The real problem is "+(root[0][0]==="supply"?"supply":root[0][0]==="spec"?"specification":"timing"):"The question is the forecast",p:fp.slice(0,3)};
  // the Expansionist
  var e=[];
  if(rc0)e.push(cnPt("Fix "+suRcName(rc0.k).toLowerCase()+" on "+suRcFamName(rc0.fam).toLowerCase()+" alone and on time in full goes from "+P(F.otif)+" to "+P(F.f?(F.ok+rc0.kg)/F.f:null)+" ("+cnPP(F.f?(F.ok+rc0.kg)/F.f:null,F.otif)+")"+(rc1?"; add "+suRcName(rc1.k).toLowerCase()+" and it reaches "+P(F.f?(F.ok+rc0.kg+rc1.kg)/F.f:null):"")+".",rc0.kg+(rc1?rc1.kg:0),["supply","spec","timing"].filter(function(t){return t===root[0][0];}).concat(["data"])));
  if(cust0&&F.cust.length>2){var t3=sum(F.cust.slice(0,3),function(x){return x.kg;});e.push(cnPt("Three customers hold "+P(F.fail?t3/F.fail:0)+" of the failed KG ("+K(t3)+"). Win them back and you win "+P(F.f?t3/F.f:0)+" of the Daily FC on time in full — a small list with a big lever.",t3,["cust"]));}
  if(F.best&&F.best.otif!=null&&F.otif!=null&&F.best.otif>F.otif)e.push(cnPt("On "+dLabel(F.best.d)+" you hit "+P(F.best.otif)+". The capability exists — repeat that day every day and on time in full goes from "+P(F.otif)+" to "+P(F.best.otif)+" ("+cnPP(F.best.otif,F.otif)+").",(F.best.otif-F.otif)*F.f,["trend"]));
  if(F.over>0.5)e.push(cnPt(K(F.over)+" of floor balance / off-forecast found buyers outside the Daily FC — that is demand the forecast is not capturing; put those customers on the plan.",F.over,["alloc"]));
  out.exp={h:rc0?"Two fixes win back "+P(F.f?(rc0.kg+(rc1?rc1.kg:0))/F.f:0)+" of the Daily FC":"Lock in the gains",p:e.slice(0,3)};
  // the Outsider
  var o=[],per=function(x){return F.f?Math.round(x/F.f*100):0;};
  o.push(cnPt("In plain words: of every 100 KG ordered, "+per(F.ok)+" left as ordered on the day, "+per(F.spec)+" left changed, "+per(F.late)+" left late and "+per(F.supply)+" never left.",F.fail,["supply","spec","timing"].filter(function(t,i){return [F.supply,F.spec,F.late][i]>0.5;})));
  if(F.sug)o.push(cnPt(fmtKg(F.sug)+" of "+fmtKg(F.nOrders)+" failed orders still carry a suggested reason code — nobody has confirmed why they failed. From outside, the reasons are a guess.",F.sug/(F.nOrders||1)*F.fail,["data"]));
  if(F.dl>0.5||F.over>0.5)o.push(cnPt("“Floor Balance / Off-Forecast Order” and “delay loaded” are terms only this team uses. A customer just sees: it came the next morning, or it went to someone else.",F.dl+F.over,["timing","alloc"]));
  out.out={h:"What a newcomer would see",p:o.slice(0,3)};
  // the Executor
  var x=[],t1=F.topDay[0];
  if(t1)x.push(cnPt("First load this morning: "+t1.cust+" — "+t1.p+" "+t1.c.toLowerCase()+" "+t1.s+", "+K(t1.miss)+" not fulfilled on "+dLabel(t1.d)+" ("+(t1.d===F.lastD?"the last day loaded; ":"")+suRcName(suRc(t1,F.notes).k).toLowerCase()+").",t1.miss,["cust"]));
  if(F.top10.length)x.push(cnPt(F.noOwner?F.noOwner+" of the top "+F.top10.length+" failed orders have no owner. Name one per order before the meeting ends.":"Every order in the top "+F.top10.length+" has an owner — chase the open statuses by noon.",F.noOwner/(F.top10.length||1)*sum(F.top10,function(o){return o.miss;}),["owner"]));
  if(F.late>0.5)x.push(cnPt(K(F.late)+" went out late, "+F.lateAvg.toFixed(1)+" days on average. Book the trucks for those lanes a day earlier this week.",F.late,["timing"]));
  else if(F.repeat.length)x.push(cnPt(rcCustName(F.repeat[0].bp)+" missed on "+F.repeat[0].n+" days. Call them today, before they call you.",0,["cust"]));
  out.exe={h:t1?"Start with "+dkCut(t1.cust,28):"Keep the schedule",p:x.slice(0,3)};
  return out;}
/* ---------- the anonymous peer review ---------- */
var CN_TESTS=[["Evidence","the KG behind its points"],["Focus","how much it says about the largest failure"],["Actionability","whether it names a customer, an owner or a step"],["Breadth","how many of the topics it covers"],["Originality","the topics only it raised"]];
function cnSeed(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;}
function cnReview(F,A){var keys=CN_ADV.map(function(a){return a[0];}),order=keys.slice(),h=cnSeed((F.sl.from||"")+(F.sl.to||"")+(F.focus||""));
  for(var i=order.length-1;i>0;i--){h=(h*1103515245+12345)>>>0;var j=h%(i+1),t=order[i];order[i]=order[j];order[j]=t;}
  var letter={};order.forEach(function(k,i){letter[k]="ABCDE"[i];});
  var tops=function(k){var s={};A[k].p.forEach(function(p){p.tp.forEach(function(t){s[t]=1;});});return Object.keys(s);};
  var root=[["supply",F.supply],["spec",F.spec],["timing",F.late]].sort(function(a,b){return b[1]-a[1];})[0][0];
  var cnt={};keys.forEach(function(k){tops(k).forEach(function(t){cnt[t]=(cnt[t]||0)+1;});});
  var score=[function(k){return sum(A[k].p,function(p){return p.kg;});},function(k){return sum(A[k].p.filter(function(p){return p.tp.indexOf(root)>=0;}),function(p){return p.kg;})+(tops(k).indexOf(root)>=0?1:0);},
    function(k){return A[k].p.filter(function(p){return /load|call|name|book|chase|fix|put|first/i.test(p.t);}).length;},function(k){return tops(k).length;},function(k){return tops(k).filter(function(t){return cnt[t]===1;}).length;}];
  var reviews=CN_TESTS.map(function(T,i){var s=keys.map(function(k){return {k:k,v:score[i](k)};}).sort(function(a,b){return b.v-a.v;}),best=s[0],worst=s[s.length-1];
    var miss=Object.keys(CN_TOPIC).filter(function(t){return tops(worst.k).indexOf(t)<0&&cnt[t];}).slice(0,2);
    return {test:T[0],why:T[1],best:best.k,worst:worst.k,miss:miss};});
  var votes={};reviews.forEach(function(r){votes[r.best]=(votes[r.best]||0)+1;});
  // what every answer missed: the topics in the data none of them raised
  var facts={supply:F.supply,spec:F.spec,timing:F.late+F.dl,alloc:Math.min(F.over,F.supply),cust:F.cust.length?F.cust[0].kg:0,trend:F.prev&&F.prev.otif!=null&&F.otif!=null?Math.abs(F.otif-F.prev.otif)*F.f:0,data:F.sug?F.fail*F.sug/(F.nOrders||1):0,owner:F.noOwner?1:0};
  var missedAll=Object.keys(facts).filter(function(t){return !cnt[t]&&facts[t]>0.5;}).sort(function(a,b){return facts[b]-facts[a];});
  return {letter:letter,order:order,reviews:reviews,votes:votes,cnt:cnt,missedAll:missedAll,root:root};}
/* ---------- the chairman ---------- */
function cnVerdict(F,A,Rv){var P=function(x){return fmtPct(x,1);},K=function(x){return fmtKg(x)+" KG";},name=function(k){return CN_ADV.filter(function(a){return a[0]===k;})[0][1];};
  var who=function(t){return CN_ADV.filter(function(a){return A[a[0]].p.some(function(p){return p.tp.indexOf(t)>=0;});}).map(function(a){return a[1].replace(/^The /,"");});};
  var amt={supply:F.supply,spec:F.spec,timing:F.late+F.dl,alloc:Math.min(F.over,F.supply),cust:F.cust.length>2?sum(F.cust.slice(0,3),function(x){return x.kg;}):0,trend:0,data:0,owner:0};
  var agree=Object.keys(Rv.cnt).filter(function(t){return Rv.cnt[t]>=2;}).sort(function(a,b){return Rv.cnt[b]-Rv.cnt[a]||(amt[b]||0)-(amt[a]||0);}).slice(0,3).map(function(t){return CN_TOPIC[t].charAt(0).toUpperCase()+CN_TOPIC[t].slice(1)+(amt[t]>0.5?" — "+K(amt[t])+", "+P(F.f?amt[t]/F.f:null)+" of the Daily FC":t==="data"&&F.sug?" — "+fmtKg(F.sug)+" of "+fmtKg(F.nOrders)+" failed orders not confirmed":"")+"; raised independently by "+who(t).join(", ")+".";});
  if(!agree.length)agree=[pv("No two advisors landed on the same point — treat every finding below as a single signal.","No two advisors landed on the same point; each finding below stands on its own.")];
  var one=function(t){var m=t.match(/^.*?[.!?](?=\s+[A-Z“]|$)/);return m?m[0]:t;},clash=[];
  if(A.con.p.length&&A.exp.p.length)clash.push("Downside against upside: the Contrarian says “"+one(A.con.p[0].t)+"” — the Expansionist answers “"+one(A.exp.p[0].t)+"” Both are true; the Contrarian is about how much is at risk, the Expansionist about how quickly it can be won back.");
  if(A.fp.p.length&&A.exe.p.length)clash.push("Rethink against act: the First Principles Thinker wants the root fixed (“"+one(A.fp.p[0].t)+"”); the Executor wants today’s orders out (“"+one(A.exe.p[0].t)+"”). Do the Executor’s step today and give the root a named owner and a date.");
  var blind=Rv.missedAll.map(function(t){return "Nobody raised "+CN_TOPIC[t]+", yet the data shows it"+(t==="cust"&&F.cust[0]?" — "+F.cust[0].k+" alone is "+K(F.cust[0].kg)+" of the failure":t==="alloc"?" — "+K(Math.min(F.over,F.supply))+" could have gone to short orders":t==="trend"&&F.prev?" — "+P(F.prev.otif)+" before against "+P(F.otif)+" now":"")+".";});
  var weak={};Rv.reviews.forEach(function(r){weak[r.worst]=(weak[r.worst]||0)+1;});var wk=Object.keys(weak).sort(function(a,b){return weak[b]-weak[a];})[0];
  if(wk){var mr=Rv.reviews.filter(function(r){return r.worst===wk;})[0];blind.push("The reviewers flagged "+name(wk)+" (Response "+Rv.letter[wk]+") as the biggest blind spot"+(mr.miss.length?": it says nothing on "+mr.miss.map(function(t){return CN_TOPIC[t];}).join(" or "):"")+".");}
  var rc0=F.rc[0],root=Rv.root,rec;
  if(!F.fail||F.fail<0.5)rec="Hold the line: every order in these dates was on time and in full. Check the Daily FC asked for enough — floor balance / off-forecast of "+K(F.over)+" says demand is outside the plan.";
  else{var lift=rc0&&F.f?rc0.kg/F.f:0;
    rec=(root==="supply"?"Treat this as a supply problem, not a dispatch one: match the Daily FC to what is graded and produced"+(rc0?", starting with "+suRcName(rc0.k).toLowerCase()+" on "+suRcFamName(rc0.fam).toLowerCase():"")+", and stop selling floor balance / off-forecast while orders are short.":
      root==="spec"?"Lock the grade, size and category before loading: allocate against the order line, not against what is on the floor"+(rc0?" — "+suRcName(rc0.k).toLowerCase()+" on "+suRcFamName(rc0.fam).toLowerCase()+" first":"")+".":
      "Re-plan the loading slots: book transport a day ahead for the lanes that run late and load the delayed orders first"+(F.dl>0.5?"; after-midnight loads ("+K(F.dl)+") are a symptom of the same slot problem":"")+".")+
      (rc0?" Done well, that alone takes on time in full from "+P(F.otif)+" to "+P(F.otif+lift)+" ("+cnPP(F.otif+lift,F.otif)+").":"");}
  var first=A.exe.p[0]?A.exe.p[0].t:"Confirm the reason code of the largest failed order with its owner before the meeting ends.";
  return {agree:agree,clash:pvA()?clash:clash.map(cnFact),blind:blind.length?blind:["The peer review found no topic left out."],rec:rec,first:first};}
function cnFact(x){return x.split(" Both are true")[0].split(" Do the Executor")[0];} // a clash without its "do this" — the management angle, and the deck
function cnText(F,A,Rv,V){var L=["Council verdict — fulfillment, "+cnFocusName(F)+", "+dLabel(F.sl.from)+" – "+dLabel(F.sl.to),"","Where the council agrees:"].concat(V.agree.map(function(x){return "• "+x;}),["","Where the council clashes:"],V.clash.map(function(x){return "• "+x;}),["","Blind spots the council caught:"],V.blind.map(function(x){return "• "+x;}),pvA()?["","The recommendation:",V.rec,"","The one thing to do first:",V.first]:[]);if(!pvA())L[0]="Council readings — fulfillment, "+cnFocusName(F)+", "+dLabel(F.sl.from)+" – "+dLabel(F.sl.to);return L.join("\n");}
/* ---------- the panel ---------- */
function cnPanel(el){var grid=el.querySelector(".grid");if(!grid)return;var sl=slice(),focus=lsGet("of_cn_focus",""),F=cnFacts(sl,focus);if(!F.f)return;
  var A=cnAdvise(F),Rv=cnReview(F,A),V=cnVerdict(F,A,Rv),ul=function(L){return '<ul class="cn-ul">'+L.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>';};
  var q='<div class="cn-q"><b>The question</b> '+pv('What should we fix first to lift on-time-in-full fulfillment for '+esc(cnFocusName(F))+'?','What is holding on-time-in-full fulfillment back for '+esc(cnFocusName(F))+'?')+' <span>'+esc(fmtKg(F.f))+' KG ordered on the Daily FC, '+esc(fmtPct(F.otif,1))+' on time in full, '+esc(fmtKg(F.fail))+' KG OTIF gap across '+fmtKg(F.nOrders)+' orders'+(F.prev&&F.prev.otif!=null?', '+esc(fmtPct(F.prev.otif,1))+' in the previous '+(F.dayL.length||"")+' days':'')+'.</span></div>';
  var adv='<div class="cn-adv">'+CN_ADV.map(function(a){var x=A[a[0]];return '<div class="cn-card" data-cn="'+a[0]+'"><div class="cn-who"><span class="cn-l">'+Rv.letter[a[0]]+'</span><b>'+esc(a[1])+'</b><i>'+esc(a[2])+'</i></div><div class="cn-h">'+esc(x.h)+'</div>'+ul(x.p.map(function(p){return p.t;}))+(Rv.votes[a[0]]?'<div class="cn-v">'+Rv.votes[a[0]]+' of 5 reviewers: strongest</div>':'')+'</div>';}).join("")+'</div>';
  var rev='<div class="tblwrap"><table class="mx cn-rev"><thead><tr><th style="text-align:left">Reviewer’s test</th><th style="text-align:left">Strongest</th><th style="text-align:left">Biggest blind spot</th><th style="text-align:left">What it misses</th></tr></thead><tbody>'+
    Rv.reviews.map(function(r){return '<tr><td style="text-align:left"><b>'+esc(r.test)+'</b> <span class="dk-small">— '+esc(r.why)+'</span></td><td style="text-align:left">Response '+Rv.letter[r.best]+'</td><td style="text-align:left">Response '+Rv.letter[r.worst]+'</td><td style="text-align:left" class="dk-small">'+esc(r.miss.length?r.miss.map(function(t){return CN_TOPIC[t];}).join("; "):"—")+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">What every response missed</td><td style="text-align:left" colspan="3">'+esc(Rv.missedAll.length?Rv.missedAll.map(function(t){return CN_TOPIC[t];}).join("; "):"nothing the data shows")+'</td></tr></tbody></table></div>';
  var ver='<div class="cn-ver"><div><h4>Where the council agrees</h4>'+ul(V.agree)+'</div><div><h4>Where the council clashes</h4>'+ul(V.clash)+'</div><div><h4>Blind spots the council caught</h4>'+ul(V.blind)+'</div>'+
    (pvA()?'<div class="cn-rec"><h4>The recommendation</h4><p>'+esc(V.rec)+'</p></div><div class="cn-first"><h4>The one thing to do first</h4><p>'+esc(V.first)+'</p></div>':'')+'</div>';
  var html='<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin-bottom:8px">'+anSeg("cnfocus",CN_FOCUS,focus)+'<button type="button" class="btn" id="cnCopy">'+pv("Copy the verdict","Copy the readings")+'</button></div>'+q+ver+
    (pvA()?'<details class="cn-more"'+(lsGet("of_cn_open",false)?' open':'')+'><summary>The five advisors and the anonymous peer review</summary>'+adv+rev+'</details>':'');
  var w=document.createElement("div");
  w.innerHTML=visual(12,pv("The council — five advisors, one verdict: "+V.rec.split(/[:.]/)[0],"The council — five readings of "+cnFocusName(F)),"",html,note("The LLM Council method, run as rules on this page’s numbers — nothing leaves the browser. Five advisors read the same data from opposite angles, review each other anonymously (A–E), and the chairman writes the verdict. Follows the dates, the filters and the focus."));
  while(w.lastChild)grid.insertBefore(w.lastChild,grid.firstChild);
  el.querySelectorAll("[data-anseg=cnfocus]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_cn_focus",b.getAttribute("data-v"));renderPage(true);});});
  var more=el.querySelector(".cn-more");if(more)more.addEventListener("toggle",function(){lsSet("of_cn_open",more.open);});
  el.querySelector("#cnCopy").addEventListener("click",function(){copyText(cnText(F,A,Rv,V));audit("Copy","Council verdict "+(sl.from||"")+"–"+(sl.to||""));});}
var _pgRcaCN=pgRca;pgRca=function(el){_pgRcaCN(el);if(lsGet("of_rc_view","lines")!=="deck"&&S.rows.length){try{cnPanel(el);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;
/* ---------- the council slide in the deck (optional) ---------- */
function dkSlideCouncil(X){var sl={from:X.ms,to:X.asOf},F=cnFacts(sl,""),A=F.f?cnAdvise(F):null,Rv=A?cnReview(F,A):null,V=A?cnVerdict(F,A,Rv):null;
  var ul=function(L){return '<ul class="cn-ul">'+L.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>';};
  return {key:"council",label:pv("The council — five advisors, one verdict","The council — five readings"),def:false,title:V?pv("The council: "+V.rec.split(/[:.]/)[0],"The council: five readings of the month to date"):"The council",
    html:function(){if(!V)return emptyBox("No Daily FC in the month to date.");return '<div class="cn-ver cn-deck"><div><h4>Where the council agrees</h4>'+ul(V.agree)+'</div><div><h4>Where the council clashes</h4>'+ul(V.clash.map(cnFact))+'</div><div><h4>Blind spots the council caught</h4>'+ul(V.blind)+'</div>'+
      (pvA()?'<div class="cn-rec"><h4>The recommendation</h4><p>'+esc(V.rec)+'</p></div><div class="cn-first"><h4>The one thing to do first</h4><p>'+esc(V.first)+'</p></div>':'')+'</div>';},
    data:function(){if(!V)return [];return [{name:"The council — "+dLabel(sl.from)+" – "+dLabel(sl.to),head:["Part","Point"],rows:[].concat(V.agree.map(function(x){return ["Where the council agrees",x];}),V.clash.map(function(x){return ["Where the council clashes",x];}),V.blind.map(function(x){return ["Blind spots the council caught",x];}),pvA()?[["The recommendation",V.rec],["The one thing to do first",V.first]]:[])},
      {name:"The five advisors",head:["Advisor","Response","Headline","Point"],rows:[].concat.apply([],CN_ADV.map(function(a){return A[a[0]].p.map(function(p){return [a[1],Rv.letter[a[0]],A[a[0]].h,p.t];});}))}].slice(0,pvA()?2:1);}};}
var _dkSlidesCN=dkSlides;dkSlides=function(X){var L=_dkSlidesCN(X);try{L.push(dkSlideCouncil(X));}catch(e){console.error(e);}L.sort(function(a,b){return DK_ORDER.indexOf(a.key)-DK_ORDER.indexOf(b.key);});return L;};
// after the title; 69_rcstand.js loads later and puts the stand-up between them
DK_ORDER.splice(DK_ORDER.indexOf("title")+1,0,"council");
