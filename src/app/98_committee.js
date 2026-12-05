/* ================= The Committee of Six — an offline, six-perspective operational performance review (v1.36) =================
   A page of its own ("Committee"), independent of the Council on the 360° page (69_rcouncil.js): it never calls the Council
   and the Council never reads it. One frozen set of facts (cmFacts) is read from the dashboard's own engines — agg (every KPI
   by the Formulas page), fdCalc / fdShown / fdRcShown (the Fulfillment delta, its root causes and reason codes), ccPrev (the
   previous period of the same length), auSlice (reconciliation checks and data quality) and ptRepeat (repeated shortfall).
   Six fixed rule sets read those facts, each with its own evidence rule, scoring and wording (round 1); they challenge each
   other with rule-based answers (round 2); a Chairman sums up and never overrides a failed reconciliation (round 3).
   Every statement is built from a template whose numbers come only from its evidence list (cmT), so nothing is invented and
   the same data always gives the same review. No AI service is used and nothing leaves the browser.
   Two deltas are never mixed: the Fulfillment delta is 100 % − Fulfillment, split by the existing MECE engine; a change
   between periods is both rates plus the relative change (percentage points on hover only).
   Corrective actions and suggested functional owners show in the Admin angle only, on the page and in every export.      */
var CM_MEM=[["pes","The Pessimist","Risk — what is getting worse, and what it costs if it goes on"],["opt","The Optimist","Opportunity — what is genuinely getting better, and what is worth keeping"],
  ["skp","The Skeptic","Reliability — is the data good enough to carry the conclusions?"],["pug","The Pugnacious One","Challenge — which conclusions are weaker than they sound"],
  ["fas","The Fastidious One","Precision — does every number reconcile?"],["bia","The Bias Checker","Fairness — is anyone blamed or praised on an unfair basis?"]];
var CM_ROLE={transport:"Logistics / transport planning",notavail:"Supply planning",qc:"Quality (QC release)",notprod:"Production planning",qualchg:"Production and sales planning",sizechg:"Production and sales planning",
  catchg:"Production and sales planning",notdisp:"Dispatch / logistics",dispdelay:"Dispatch / logistics",other:"Order desk (classify the cause first)",ushort:"Master data (item and customer codes)",
  uover:"Master data (item and customer codes)",floor:"Sales / demand planning",size_in:"Production and sales planning",cat_in:"Production and sales planning",quality_in:"Production and sales planning",
  chan_in:"Sales administration (channel booking)",earlier:"Dispatch planning"};
var CM_OPT=[["Transaction-verified order fill rate","ordered and delivered quantity per order, with a delivery confirmation"],["On-time shipment rate","a promised ship date and the actual ship date per order"],
  ["Order cycle time","the order date and the delivery date per order"],["Perfect order rate","on time, in full, damage-free and with correct documents, per order"],["Pick/pack accuracy","picking and packing records with their errors"],
  ["Backorder rate","a backorder flag per order line"],["Dock-to-stock time","the receiving date and the put-away date per receipt"],["Cost per order","order handling and logistics costs"],["Return or damage rate","returns and damage records per order"]];
var CM_NA="Not Available — Required Source Data Not Provided",CM_CACHE=typeof WeakMap==="function"?new WeakMap():null;
/* formatting: a rate (a fraction), a part already in % of the Daily FC, KG */
function cmP(v){return fmtPct(v,1);}
function cmQ(v){return pctPts(v);}
function cmK(v){return fmtKg(v)+" KG";}
function cmEv(l,t){return {l:l,t:String(t)};}
/* a statement: the template's {n} take only the evidence's texts, so every number shown is one of them */
function cmT(tpl,ev){return tpl.replace(/\{(\d)\}/g,function(_,i){return ev[+i]?ev[+i].t:"";});}
function cmFind(kind,dir,tpl,ev,tag,lim){return {kind:kind,dir:dir,text:cmT(tpl,ev||[]),ev:ev||[],tag:tag||"",lim:lim||""};}
/* a change counts only when the shown 0.1 % differs; a zero previous value has no relative change */
function cmMoved(a,b){return a!=null&&b!=null&&Math.round(a*1000)!==Math.round(b*1000);}
function cmRc(now,prev){var r=relChg(now,prev);return r==="new"?"not available (previous was zero)":r;}
function cmRef(x,f){f.ref={dim:x.key,v:x.v};return f;}
function cmCodeName(x){return x.name+(x.fam?" · "+x.fam:"");}
function cmRange(a){return a?dLabel(a.from)+" – "+dLabel(a.to):"";}
function cmDim(rows,dim){var o={};groupBy(rows,[dim]).forEach(function(g){var v=g[dim]||"(blank)",m=g.m;o[v]={v:v,f:m.f||0,a:m.a||0,fulfil:m.fulfil,sh:-(m.short||0),ov:m.over||0};});return o;}
/* ---------- the facts: read once from the dashboard's engines, then frozen ---------- */
function cmFacts(sl){var R=rcSlice(sl);if(!R.f)return null;var D=fdCalc(sl);if(!D||!(D.F>0)||D.fulfil==null)return null;if(CM_CACHE&&CM_CACHE.has(D))return CM_CACHE.get(D);
  var X=fdShown(D),RS=fdRcShown(D,X),m=agg(sl.rows),A=auSlice(sl),rg=ccRange(sl,R),P=ccPrev(sl,R),PD=null,PX=null,PRS=null,psl=null,PR=null;
  if(P){psl={from:P.from,to:P.to,rows:filterRows(Object.assign({},S.f,{from:P.from,to:P.to}))};var pd=fdCalc(psl);if(pd&&pd.F>0&&pd.fulfil!=null){PD=pd;PX=fdShown(PD);PRS=fdRcShown(PD,PX);PR=rcSlice(psl);}else psl=null;}
  var days=function(rows){var d={};rows.forEach(function(r){if(r.k==="f"&&r.f>0)d[r.d]=1;});return Object.keys(d).length;};
  var cur={F:D.F,A:m.a,fulfil:D.fulfil,delta:D.delta,sh:X.sh,ov:X.ov,tot:X.tot,shKg:X.shKg,ovKg:X.ovKg,tKg:X.tKg,shRaw:D.short,ovRaw:D.over,attain:m.attain,fcacc:m.fcacc,cov:m.cov,otif:R.otif,days:days(sl.rows),from:rg.from,to:rg.to};
  var prv=PD?{F:PD.F,A:P.m.a,fulfil:PD.fulfil,delta:PD.delta,sh:PX.sh,ov:PX.ov,tot:PX.tot,shKg:PX.shKg,ovKg:PX.ovKg,tKg:PX.tKg,shRaw:PD.short,ovRaw:PD.over,attain:P.m.attain,fcacc:P.m.fcacc,cov:P.m.cov,otif:PR?PR.otif:null,days:days(psl.rows),from:P.from,to:P.to}:null;
  var cmp=prv?{vol:prv.F?cur.F/prv.F:null}:null;if(cmp)cmp.ok=cmp.vol!=null&&cmp.vol>=2/3&&cmp.vol<=1.5&&prv.days>=0.8*cur.days&&cur.days>=0.8*prv.days;
  var CR=ccCodeRoots(D),PCR=PD?ccCodeRoots(PD):[],pI={};if(PD)PD.rc.forEach(function(x,i){pI[ccRcKey(x)]=i;});
  var codes=D.rc.map(function(x,i){var k=ccRcKey(x),pi=pI[k];return {i:i,key:k,k:x.k,name:fdRcName(x),fam:x.fam?suRcFamName(x.fam):"",side:x.side,root:ccTopRoot(CR[i]||{}),kg:RS.kg[i],raw:x.kg,pt:RS.pt[i],n:x.n||0,
      hand:x.side==="short"&&x.k!=="ushort"&&x.kg>0?(x.hand||0)/x.kg:null,prevPt:PD?(pi!=null?PRS.pt[pi]:0):null,prevKg:PD?(pi!=null?PRS.kg[pi]:0):null};});
  var gone=PD?PD.rc.map(function(x,i){return {x:x,i:i};}).filter(function(z){return PRS.kg[z.i]>0&&!D.rc.some(function(y){return ccRcKey(y)===ccRcKey(z.x);});}).map(function(z){var x=z.x;
      return {i:null,key:ccRcKey(x),k:x.k,name:fdRcName(x),fam:x.fam?suRcFamName(x.fam):"",side:x.side,root:ccTopRoot(PCR[z.i]||{}),kg:0,raw:0,pt:0,n:0,hand:null,prevPt:PRS.pt[z.i],prevKg:PRS.kg[z.i]};}):[];
  var roots=FD_ROOTS.map(function(r){var c=X.cell[r[0]];return {k:r[0],name:r[1],pt:c.pts,kg:c.kg,share:c.share,prevPt:PX?PX.cell[r[0]].pts:null};});
  var dims={};[["p","Product"],["dp","Depot"],["ch","Channel"],["bp","Customer"]].forEach(function(d){var c=cmDim(sl.rows,d[0]),p=psl?cmDim(psl.rows,d[0]):{};
    dims[d[0]]=Object.keys(c).map(function(v){var x=c[v];x.share=cur.F?x.f/cur.F:0;x.prev=p[v]&&p[v].f>0?p[v]:null;x.name=d[0]==="bp"?rcCustName(v):v;x.dim=d[1];x.key=d[0];return x;}).filter(function(x){return x.f>0;});});
  var cs=ccImpact(D,null,"bp").rows.filter(function(r){return r.raw&&r.sh>0;}),ps={};if(PD)ccImpact(PD,null,"bp").rows.forEach(function(r){if(r.raw)ps[r.raw]=r.sh;});
  var cust=cs.map(function(r){return {bp:r.raw,name:r.v,sh:r.sh,prev:PD?ps[r.raw]||0:null};}).sort(function(a,b){return b.sh-a.sh;});
  var rep=ptRepeat(D),repKg=rep.reduce(function(a,g){return a+g.kg;},0);
  var dayF=groupBy(sl.rows,["d"]).filter(function(g){return g.m.f>0&&g.m.fulfil!=null;}).map(function(g){return g.m.fulfil;}),mean=dayF.length?dayF.reduce(function(a,v){return a+v;},0)/dayF.length:null,
    sd=dayF.length>1?Math.sqrt(dayF.reduce(function(a,v){return a+(v-mean)*(v-mean);},0)/(dayF.length-1)):null;
  var neg=0;sl.rows.forEach(function(r){if(r.k==="a"&&r.a<0)neg+=r.a;});
  var F={sl:{from:sl.from,to:sl.to},D:D,X:X,RS:RS,PD:PD,PX:PX,PRS:PRS,A:A,cur:cur,prv:prv,cmp:cmp,codes:codes,gone:gone,roots:roots,dims:dims,cust:cust,
    rep:{n:rep.length,top:rep[0]||null,kg:repKg,share:D.short?repKg/D.short:null},days:{n:dayF.length,sd:sd,se:sd!=null?sd/Math.sqrt(dayF.length):null,above:prv?dayF.filter(function(v){return v>prv.fulfil;}).length:null,below:prv?dayF.filter(function(v){return v<prv.fulfil;}).length:null},
    rows:sl.rows,devAF:m.V?m.V.DEV_AF:null,hand:D.short?(D.hand||0)/D.short:null,open:(D.flags&&D.flags.open)||[],last:D.flags?D.flags.last:"",covered:D.covered||0,neg:-neg,std:!!D.std,clamp:!!D.clamp};
  F.rel=cmRel(F);Object.freeze(F.cur);if(F.prv)Object.freeze(F.prv);Object.freeze(F.codes);Object.freeze(F);if(CM_CACHE)CM_CACHE.set(D,F);return F;}
/* data reliability, scored once from the facts (the Skeptic reports it; the others cite it) */
function cmRel(F){var I=[],A=F.A,dl=F.cur.shRaw+F.cur.ovRaw;
  if(F.hand!=null&&F.hand<0.5)I.push({w:F.hand<0.1?2:1,k:"hand"});
  if(A.ambN&&A.ambKg>0.01*dl)I.push({w:1,k:"amb"});
  if(A.dupN)I.push({w:1,k:"dup"});
  if(F.prv&&!F.cmp.ok)I.push({w:2,k:"cmp"});
  if(F.open.length)I.push({w:1,k:"open"});
  if(A.dq.length)I.push({w:1,k:"dq"});
  if(F.covered>0.02*F.cur.F)I.push({w:1,k:"net"});
  if(A.rcBad.length)I.push({w:1,k:"rcbad"});
  var s=I.reduce(function(a,x){return a+x.w;},0);return {score:s,level:s<=1?"High":s<=3?"Medium":"Low",issues:I.map(function(x){return x.k;})};}
function cmStatusDir(now,prev,good){if(now==null||prev==null||!isFinite(now)||!isFinite(prev))return "Not Available";var d=now-prev;
  if(good==="near1"){var a=Math.round(Math.abs(1-now)*1000),b=Math.round(Math.abs(1-prev)*1000);return a===b?"Flat":a<b?"Better":"Worse";}
  if(!cmMoved(now,prev))return "Flat";return (d>0)===(good==="up")?"Better":"Worse";}
/* ---------- round 1: six members, six rule sets ---------- */
/* when a member's own rules find fewer than three points, it adds current facts in its own words (never another member's sentence) */
var CM_FILL={pes:["The largest part of the delta now is {0}: {1} of the Daily FC, {2}.","{0} carries the most shortfall KG: {1}.","Fulfillment is {0}; the Daily FC is {1}: the gap is what is at risk.","On time in full is {0} on the order lines: the rest is exposed."],
  opt:["{0} is the biggest single lever: {1} of the Daily FC, {2}.","","Current Fulfillment: {0}; the Daily FC is {1}.","On time in full is {0} on the order lines."],
  pug:["The headline turns on {0}: {1} of the Daily FC, {2}.","","Fulfillment is {0} on a Daily FC of {1}; that alone says nothing about why.","On time in full is {0}: read it beside the KPI before judging."],
  bia:["{0} is the largest code at {1} of the Daily FC ({2}): confirm it in the stand-up before naming a team.","{0} carries the most shortfall ({1}): compare it with its size before ranking it.","Fulfillment is {0}; the Daily FC is {1}; read it with the group sizes.","On time in full is {0} on the order lines, for every group alike."]};
function cmFill(L,F,min,who){var E=cmEv,T=CM_FILL[who]||CM_FILL.pes,top=F.codes.slice().sort(function(a,b){return b.raw-a.raw;})[0],c=F.cust[0];
  if(L.length<min&&top)L.push(cmFind("measured","neutral",T[0],[E("Reason code",cmCodeName(top)),E("Part of the Daily FC",cmQ(top.pt)),E("KG",cmK(top.kg))],"top-code"));
  if(L.length<min&&c&&T[1])L.push(cmFind("measured","neutral",T[1],[E("Customer",c.name),E("Shortfall KG",cmK(c.sh))],"top-cust"));
  if(L.length<min)L.push(cmFind("measured","neutral",T[2],[E("Fulfillment",cmP(F.cur.fulfil)),E("Daily FC",cmK(F.cur.F))],"headline"));
  if(L.length<min&&F.cur.otif!=null)L.push(cmFind("measured","neutral",T[3],[E("On time in full",cmP(F.cur.otif))],"otif-now"));return L;}
function cmConf(F,extra){var r=F.rel;return {level:r.level,why:"Data reliability "+r.level.toLowerCase()+(F.prv?(F.cmp.ok?"; the two periods are like for like":"; the two periods are not like for like"):"; no previous period to compare")+(extra?"; "+extra:"")};}
function cmRisers(F,dir){var c=F.cur,p=F.prv,out=[];if(!p)return out;
  ["p","dp","ch"].forEach(function(d){F.dims[d].forEach(function(x){if(x.share<0.05||!x.prev||x.fulfil==null||x.prev.fulfil==null)return;var dd=x.fulfil-x.prev.fulfil;if(dir==="down"?dd<=-0.01:dd>=0.01)out.push({x:x,dd:dd});});});
  return out.sort(function(a,b){return dir==="down"?a.dd-b.dd:b.dd-a.dd;}).slice(0,2);}
function cmPes(F){var c=F.cur,p=F.prv,L=[],E=cmEv;
  if(!p)L.push(cmFind("limitation","neutral","No previous period of the same length is in the data, so no deterioration can be measured.",[],"no-prev","The comparison needs the days before the selected dates."));
  if(p&&cmMoved(c.fulfil,p.fulfil)&&c.fulfil<p.fulfil)L.push(cmFind("measured","worse","Fulfillment fell from {1} to {0} ({2}).",[E("Fulfillment",cmP(c.fulfil)),E("Previous period",cmP(p.fulfil)),E("Relative change",cmRc(c.fulfil,p.fulfil))],"fulfil-down"));
  if(p&&c.sh>p.sh+0.05)L.push(cmFind("measured","worse","Shortfall rose from {1} to {0} of the Daily FC ({2}).",[E("Shortfall",cmQ(c.sh)),E("Previous period",cmQ(p.sh)),E("Relative change",cmRc(c.sh,p.sh))],"short-up"));
  F.codes.filter(function(x){return x.prevPt!=null&&x.pt-x.prevPt>=0.1;}).sort(function(a,b){return (b.pt-b.prevPt)-(a.pt-a.prevPt);}).slice(0,2).forEach(function(x){
    L.push(cmFind("measured","worse","{0} rose from {2} to {1} of the Daily FC ({3}); {4} now.",[E("Reason code",cmCodeName(x)),E("Now",cmQ(x.pt)),E("Previous period",cmQ(x.prevPt)),E("Relative change",cmRc(x.pt,x.prevPt)),E("KG",cmK(x.kg))],"code-up:"+x.key));});
  cmRisers(F,"down").forEach(function(r){var x=r.x;L.push(cmRef(x,cmFind("measured","worse","{0} {1}: Fulfillment fell from {3} to {2} ({4}), on {5} of the Daily FC.",[E("Group",x.dim),E(x.dim,x.name),E("Now",cmP(x.fulfil)),E("Previous period",cmP(x.prev.fulfil)),E("Relative change",cmRc(x.fulfil,x.prev.fulfil)),E("Share of the Daily FC",fmtPct(x.share,0))],"dim-down:"+x.key+"|"+x.v)));});
  if(F.rep.n&&F.rep.top){var t=F.rep.top;L.push(cmFind("measured","worse","{0} customer × SKU pairs were short on two days or more ({1}, {2} of the shortfall); the largest is {3} · {4}, short on {5} days.",
    [E("Pairs",F.rep.n),E("KG",cmK(F.rep.kg)),E("Share of the shortfall",fmtPct(F.rep.share,0)),E("Customer",t.cust),E("SKU",t.sku),E("Days",t.n)],"repeat"));}
  var worse=L.filter(function(x){return x.dir==="worse";}).length;
  if(worse&&c.days>0&&L.length<5)L.push(cmFind("projected","worse","If the shortfall went on at this period's rate ({0} a day), the next {1} days would miss about {2} — a projection that assumes nothing changes, not a measurement.",
    [E("Shortfall KG a day",cmK(c.shRaw/c.days)),E("Days",c.days),E("KG",cmK(c.shRaw))],"projection"));
  if(p&&!worse)L.unshift(cmFind("measured","neutral","No measured deterioration: Fulfillment is {0} against {1} in the previous period.",[E("Fulfillment",cmP(c.fulfil)),E("Previous period",cmP(p.fulfil))],"no-worse"));
  L=cmFill(L,F,3,"pes").slice(0,5);var fell=p&&cmMoved(c.fulfil,p.fulfil)&&c.fulfil<p.fulfil;
  return {assess:!p?{l:"Cannot compare",t:"na"}:fell?{l:"Deteriorating",t:"bad"}:worse?{l:"Risks rising",t:"warn"}:{l:"No measured deterioration",t:"ok"},findings:L,
    impact:cmImpact(F,"sh"),risks:L.filter(function(x){return x.dir==="worse";}).map(function(x){return x.text;}).slice(0,3),conf:cmConf(F,fell&&F.cmp&&!F.cmp.ok?"the fall may partly reflect the different period":"")};}
function cmOpt(F){var c=F.cur,p=F.prv,L=[],E=cmEv;
  if(!p)L.push(cmFind("limitation","neutral","No previous period of the same length is in the data, so no improvement can be measured.",[],"no-prev","The comparison needs the days before the selected dates."));
  if(p&&cmMoved(c.fulfil,p.fulfil)&&c.fulfil>p.fulfil)L.push(cmFind("measured","better","Fulfillment rose from {1} to {0} ({2}).",[E("Fulfillment",cmP(c.fulfil)),E("Previous period",cmP(p.fulfil)),E("Relative change",cmRc(c.fulfil,p.fulfil))],"fulfil-up"));
  if(p&&c.sh<p.sh-0.05)L.push(cmFind("measured","better","Shortfall fell from {1} to {0} of the Daily FC ({2}): more of the orders went out.",[E("Shortfall",cmQ(c.sh)),E("Previous period",cmQ(p.sh)),E("Relative change",cmRc(c.sh,p.sh))],"short-down"));
  else if(p&&c.ov<p.ov-0.05)L.push(cmFind("measured","better","Oversupply fell from {1} to {0} of the Daily FC ({2}).",[E("Oversupply",cmQ(c.ov)),E("Previous period",cmQ(p.ov)),E("Relative change",cmRc(c.ov,p.ov))],"over-down"));
  F.codes.filter(function(x){return x.prevPt!=null&&x.prevPt-x.pt>=0.1;}).sort(function(a,b){return (b.prevPt-b.pt)-(a.prevPt-a.pt);}).slice(0,2).forEach(function(x){
    L.push(cmFind("measured","better","{0} fell from {2} to {1} of the Daily FC ({3}).",[E("Reason code",cmCodeName(x)),E("Now",cmQ(x.pt)),E("Previous period",cmQ(x.prevPt)),E("Relative change",cmRc(x.pt,x.prevPt))],"code-down:"+x.key));});
  F.gone.filter(function(x){return x.prevPt>=0.1;}).slice(0,1).forEach(function(x){L.push(cmFind("measured","better","{0} is gone: it was {1} of the Daily FC in the previous period.",[E("Reason code",cmCodeName(x)),E("Previous period",cmQ(x.prevPt))],"code-gone:"+x.key));});
  cmRisers(F,"up").forEach(function(r){var x=r.x;L.push(cmRef(x,cmFind("measured","better","{0} {1}: Fulfillment rose from {3} to {2} ({4}), on {5} of the Daily FC.",[E("Group",x.dim),E(x.dim,x.name),E("Now",cmP(x.fulfil)),E("Previous period",cmP(x.prev.fulfil)),E("Relative change",cmRc(x.fulfil,x.prev.fulfil)),E("Share of the Daily FC",fmtPct(x.share,0))],"dim-up:"+x.key+"|"+x.v)));});
  var better=L.filter(function(x){return x.dir==="better";}).length;
  var best=F.dims.dp.concat(F.dims.ch).filter(function(x){return x.share>=0.05&&x.fulfil!=null;}).sort(function(a,b){return b.fulfil-a.fulfil;})[0];
  if(best&&L.length<5)L.push(cmFind("measured","neutral","The strongest large group now is {0} {1}: Fulfillment {2} on {3} of the Daily FC — worth studying what it does differently (a lead, not a proven cause).",[E("Group",best.dim),E(best.dim,best.name),E("Fulfillment",cmP(best.fulfil)),E("Share of the Daily FC",fmtPct(best.share,0))],"best:"+best.key+"|"+best.v));
  var full=F.dims.bp.filter(function(x){return x.share>=0.005&&x.fulfil!=null&&x.fulfil>=0.9995;});
  if(full.length&&L.length<5){var fs=full.reduce(function(a,x){return a+x.share;},0);L.push(cmFind("measured","neutral","{0} customers with a sizeable Daily FC were fully served (Fulfillment rounds to a hundred percent): together {1} of the Daily FC.",[E("Customers",full.length),E("Share of the Daily FC",fmtPct(fs,0))],"full-cust"));}
  if(p&&!better)L.unshift(cmFind("measured","neutral","No measured improvement: Fulfillment is {0} against {1} in the previous period.",[E("Fulfillment",cmP(c.fulfil)),E("Previous period",cmP(p.fulfil))],"no-better"));
  L=cmFill(L,F,3,"opt").slice(0,5);var up=p&&cmMoved(c.fulfil,p.fulfil)&&c.fulfil>p.fulfil,dn=p&&cmMoved(c.fulfil,p.fulfil)&&c.fulfil<p.fulfil;
  return {assess:!p?{l:"Cannot compare",t:"na"}:up?{l:"Improving",t:"ok"}:better?(dn?{l:"Gains in parts",t:"warn"}:{l:"Some gains",t:"ok"}):{l:"No measured improvement",t:"warn"},findings:L,
    impact:cmImpact(F,"best"),risks:[best?"Opportunity: "+best.dim.toLowerCase()+" "+best.name+" as the reference for the others":"",F.codes[0]?"Opportunity: the largest code, "+cmCodeName(F.codes.slice().sort(function(a,b){return b.raw-a.raw;})[0])+", is the biggest single lever":""].filter(Boolean),conf:cmConf(F)};}
function cmSkp(F){var A=F.A,c=F.cur,L=[],E=cmEv,dl=c.shRaw+c.ovRaw,has=function(k){return F.rel.issues.indexOf(k)>=0;};
  if(F.prv&&!F.cmp.ok)L.push(cmFind("limitation","neutral","The previous period is not like for like: {0} days with a Daily FC against {1}, and a Daily FC of {2} against {3}. Changes between the two are unreliable.",
    [E("Days now",c.days),E("Days before",F.prv.days),E("Daily FC now",cmK(c.F)),E("Daily FC before",cmK(F.prv.F))],"cmp-bad","Period changes are marked Unreliable."));
  if(has("hand"))L.push(cmFind("limitation","neutral",F.hand<0.005?"No reason code is set by hand yet ({0}): all of the shortfall ({1}) is inferred from the matching, so the causes named for it are suggestions.":"Only {0} of the shortfall KG has a reason code set by hand; the rest ({1}) is inferred from the matching, so the causes named for it are suggestions.",[E("Set by hand",fmtPct(F.hand,0)),E("Inferred KG",cmK(c.shRaw*(1-F.hand)))],"hand","Inferred codes are suggestions until set in the stand-up."));
  if(A.ambN)L.push(cmFind("limitation","neutral","{0} matching steps on {1} order lines ({2}) had more than one possible dispatch: the totals stand, the attribution could differ.",[E("Ambiguous steps",A.ambN),E("Order lines",A.ambLines.length),E("KG",cmK(A.ambKg))],"amb","Ambiguous steps are rated one confidence level lower."));
  if(A.dupN)L.push(cmFind("limitation","neutral","{0} identical source rows ({1}) may be duplicates.",[E("Identical rows",A.dupN),E("KG",cmK(A.dupKg))],"dup","Duplicates would inflate both the Daily FC and the delta."));
  if(F.open.length)L.push(cmFind("limitation","neutral","Late dispatch for {0} day(s) may still come: the dispatch data ends on {1}, inside the delay window. Their shortfall may shrink.",[E("Days",F.open.length),E("Last dispatch",dLabel(F.last))],"open","The latest days are provisional."));
  A.dq.slice(0,1).forEach(function(d){L.push(cmFind("limitation","neutral","{0}: {1} ({2}).",[E("Gap",d.name),E("Order lines",d.n),E("KG",cmK(d.kg))],"dq","These lines can't be attributed on that dimension."));});
  if(has("net"))L.push(cmFind("limitation","neutral","{0} of order failures are covered by other dispatch of the same product and size: the KPI nets them, the order view does not.",[E("KG",cmK(F.covered))],"net","The order view and the KPI differ by this amount."));
  if(A.rcBad.length)L.push(cmFind("limitation","neutral","{0} hand-set reason codes contradict the matching or their family.",[E("Codes to check",A.rcBad.length)],"rcbad","See the Command Center's match audit."));
  if(typeof mtStats==="function"&&S.mt&&S.mt.rows&&S.mt.rows.length&&L.length<5){var mt=mtStats();L.push(cmFind("limitation","neutral","Trade direct sales (Meridian) are kept out of these figures: {0} eligible in these dates and {1} excluded ({2} rows); their 1:1 coverage is a reporting assumption, not verified dispatch.",[E("Eligible KG",cmK(mt.okKg)),E("Excluded KG",cmK(mt.exKg)),E("Excluded rows",mt.exN)],"meridian","Trade 100% is a sales-based 1:1 reporting assumption."));}
  if(L.length<3&&!A.dupN)L.push(cmFind("check","ok","No identical source rows were found ({0}).",[E("Identical source rows",0)],"no-dup"));
  if(L.length<3&&!A.ambN)L.push(cmFind("check","ok","Every matching step had a single possible dispatch ({0} ambiguous).",[E("Ambiguous steps",0)],"no-amb"));
  if(L.length<3&&F.prv&&F.cmp.ok)L.push(cmFind("check","ok","The two periods are like for like: {0} and {1} days with a Daily FC, and a Daily FC of {2} against {3}.",[E("Days now",c.days),E("Days before",F.prv.days),E("Daily FC now",cmK(c.F)),E("Daily FC before",cmK(F.prv.F))],"cmp-ok"));
  if(L.length<3)L.push(cmFind("check",A.ok?"ok":"bad","The {0} reconciliation checks of the match audit {1}.",[E("Checks",A.checks.length),E("Result",A.ok?"all pass":"do not all pass")],"audit"));
  var lv=F.rel.level;return {assess:{l:"Reliability: "+lv,t:lv==="High"?"ok":lv==="Medium"?"warn":"bad"},findings:L.slice(0,5),impact:[],risks:L.filter(function(x){return x.kind==="limitation";}).map(function(x){return x.lim;}).slice(0,3),
    conf:{level:lv,why:F.rel.issues.length?F.rel.issues.length+" data issue"+(F.rel.issues.length===1?"":"s")+" weighed":"no data issue found"}};}
function cmFas(F){var c=F.cur,X=F.X,RS=F.RS,D=F.D,A=F.A,L=[],E=cmEv,ok=true,sumP=function(side){var s=0;F.codes.forEach(function(x){if(x.side===side)s+=x.pt;});return Math.round(s*10)/10;};
  var dAF=F.devAF,re=dAF!=null&&c.F?Math.max(0,1-dAF/c.F):null,f1=re!=null&&Math.abs(re-c.fulfil)<0.0005;
  L.push(cmFind("check",f1?"ok":"bad",f1?"Fulfillment recalculated as 1 − Σ|Dispatch − Daily FC| ÷ Daily FC: {0}, as reported; the delta, its complement, is {1}.":"Fulfillment recalculated from the deviation is {0}, the reported figure {2}: the formula is customised (Formulas page).",
    [E("Recalculated",cmP(re)),E("Delta",cmP(c.delta)),E("Reported",cmP(c.fulfil))],"recalc"));if(!f1)ok=false;
  var eq=A.checks[3]&&A.checks[3].ok;L.push(cmFind("check",eq?"ok":"bad",eq?"Shortfall {0} + Oversupply {1} = the delta {2} of the Daily FC.":"Shortfall {0} + Oversupply {1} is not the delta {3}: {4}",
    [E("Shortfall",cmQ(X.sh)),E("Oversupply",cmQ(X.ov)),E("Sum",cmQ(X.tot)),E("Delta",cmP(c.delta)),E("Why",fdWarnText(D)||"see the match audit")],"sides"));if(!eq)ok=false;
  var rp=Math.round(F.roots.reduce(function(a,r){return a+r.pt;},0)*10)/10,rk=F.roots.reduce(function(a,r){return a+r.kg;},0),r1=Math.abs(rp-X.tot)<0.051&&Math.abs(rk-X.tKg)<0.5;
  L.push(cmFind("check",r1?"ok":"bad",r1?"The five root causes add up to the delta: {0} and {1}.":"The root causes add up to {0} and {1}, not the delta {2} and {3}.",[E("Root causes",cmQ(rp)),E("KG",cmK(rk)),E("Delta",cmQ(X.tot)),E("Delta KG",cmK(X.tKg))],"roots"));if(!r1)ok=false;
  var cs=sumP("short"),co=sumP("over"),ck=F.codes.reduce(function(a,x){return a+x.kg;},0),c1=Math.abs(cs-X.sh)<0.051&&Math.abs(co-X.ov)<0.051&&Math.abs(ck-X.tKg)<0.5;
  L.push(cmFind("check",c1?"ok":"bad",c1?"Every reason code adds up: {0} to the Shortfall, {1} to the Oversupply, {2} in all.":"The reason codes add up to {0} and {1} ({2}), not the sides.",[E("Shortfall codes",cmQ(cs)),E("Oversupply codes",cmQ(co)),E("KG",cmK(ck))],"codes"));if(!c1)ok=false;
  var nb=A.checks.filter(function(x){return !x.ok;});L.push(cmFind("check",A.ok?"ok":"bad",A.ok?"The match audit's {0} reconciliation checks all pass.":"{1} of the match audit's {0} checks fail: {2}.",[E("Checks",A.checks.length),E("Failing",nb.length),E("Failing checks",nb.map(function(x){return x.name;}).join("; "))],"audit"));if(!A.ok)ok=false;
  if(F.prv){var pe=F.PD.std&&!F.PD.clamp&&Math.abs((F.prv.shRaw+F.prv.ovRaw)/F.prv.F-F.prv.delta)<5e-4;L.push(cmFind("check",pe?"ok":"bad",pe?"The previous period reconciles on its own Daily FC ({0}): Shortfall {1} + Oversupply {2} = {3}.":"The previous period does not reconcile on its own Daily FC ({0}).",
    [E("Previous Daily FC",cmK(F.prv.F)),E("Shortfall",cmQ(F.prv.sh)),E("Oversupply",cmQ(F.prv.ov)),E("Delta",cmQ(F.prv.tot))],"prev"));if(!pe)ok=false;}
  if(F.neg>0.5&&L.length<6)L.push(cmFind("check","ok","All quantities are KG. {0} of negative dispatch rows (returns) are left out of the matching, as the audit states.",[E("KG",cmK(F.neg))],"units"));
  var all=L.slice(),shown=L.slice().sort(function(a,b){return (a.dir==="bad"?0:1)-(b.dir==="bad"?0:1);}).slice(0,5); /* a failed check is always among those shown */
  return {ok:ok,all:all,bad:all.filter(function(x){return x.dir==="bad";}),assess:ok?{l:"Reconciles",t:"ok"}:{l:"Does not reconcile",t:"bad"},findings:shown,impact:[],risks:ok?[]:["A conclusion resting on a failed check is withheld."],conf:{level:ok?"High":"Low",why:ok?"every check passes":"at least one check fails"}};}
function cmBia(F){var L=[],E=cmEv,c=F.cur;
  ["dp","ch","p"].forEach(function(d){var g=F.dims[d].filter(function(x){return x.fulfil!=null;}).sort(function(a,b){return a.fulfil-b.fulfil;})[0];if(!g||g.share>=0.02||F.dims[d].length<3||L.length>=2)return;
    L.push(cmFind("measured","neutral","The lowest Fulfillment among {0}s is {1} ({2}), but it is only {3} of the Daily FC ({4}): ranked beside far larger groups it looks worse than its weight.",[E("Group",g.dim.toLowerCase()),E(g.dim,g.name),E("Fulfillment",cmP(g.fulfil)),E("Share of the Daily FC",fmtPct(g.share,1)),E("Daily FC",cmK(g.f))],"small:"+d+"|"+g.v));});
  var dp=F.dims.dp.filter(function(x){return x.sh>0;}).sort(function(a,b){return b.sh-a.sh;})[0],tsh=F.dims.dp.reduce(function(a,x){return a+x.sh;},0);
  if(dp&&tsh>0){var s1=dp.sh/tsh,r=dp.share?s1/dp.share:null;L.push(cmFind("measured","neutral",r!=null&&r<=1.2?"Depot {0} carries {1} of the shortfall on {2} of the Daily FC: in proportion to its volume, not an outlier.":"Depot {0} carries {1} of the shortfall on {2} of the Daily FC: more than its share — check its hand-set codes before naming a cause.",
    [E("Depot",dp.name),E("Share of the shortfall",fmtPct(s1,0)),E("Share of the Daily FC",fmtPct(dp.share,0))],"prop:"+dp.v));}
  var big=F.codes.filter(function(x){return x.side==="short"&&x.k!=="ushort";}).sort(function(a,b){return b.raw-a.raw;})[0];
  if(big&&big.hand!=null&&big.hand<0.5)L.push(cmFind("limitation","neutral","The largest shortfall code, {0}, is mostly inferred ({1} set by hand): it does not yet show which team caused it.",[E("Reason code",cmCodeName(big)),E("Set by hand",fmtPct(big.hand,0))],"blame:"+big.key,"Attribution to a team needs the stand-up's confirmed codes."));
  var thin=F.codes.slice().sort(function(a,b){return b.raw-a.raw;}).slice(0,5).filter(function(x){return x.side==="short"&&x.k!=="ushort"&&x.n>0&&x.n<5;})[0];
  if(thin)L.push(cmFind("limitation","neutral","{0} rests on {1} order line(s): its share can swing on a single order.",[E("Reason code",cmCodeName(thin)),E("Order lines",thin.n)],"thin:"+thin.key,"Small samples are read as indications, not trends."));
  if(F.prv)L.push(cmFind("limitation","neutral","A change between {0} and {1} shows what moved, not why: two periods alone prove no cause.",[E("Previous period",cmRange(F.prv)),E("This period",cmRange(F.cur))],"cause","Correlation is not causation."));
  var nc=F.A.dq.filter(function(d){return /customer/.test(d.name);})[0];if(nc&&L.length<5)L.push(cmFind("limitation","neutral","{0} order lines have no customer ({1}): every customer ranking leaves them out.",[E("Order lines",nc.n),E("KG",cmK(nc.kg))],"nocust","Customer rankings are incomplete by this amount."));
  L=cmFill(L,F,3,"bia").slice(0,5);var n=L.filter(function(x){return /^(small|blame|thin)/.test(x.tag)||/^prop/.test(x.tag)&&/more than its share/.test(x.text);}).length;
  return {assess:n?{l:n+" fairness point"+(n===1?"":"s"),t:"warn"}:{l:"Attribution fair",t:"ok"},findings:L,impact:[],risks:L.filter(function(x){return x.kind==="limitation";}).map(function(x){return x.lim;}).slice(0,3),conf:cmConf(F)};}
function cmPug(F){var L=[],E=cmEv,c=F.cur,p=F.prv,t=F.cust[0];
  if(t&&c.shRaw>0&&t.sh/c.shRaw>=0.2){var s=t.sh/c.shRaw;L.push(cmFind("measured","neutral","One customer, {0}, carries {1} of the shortfall ({2}): a concentration to check before reading the headline as an operational trend.",[E("Customer",t.name),E("Share of the shortfall",fmtPct(s,0)),E("KG",cmK(t.sh))],"conc"));}
  var top=F.codes.slice().sort(function(a,b){return b.raw-a.raw;})[0],dl=c.shRaw+c.ovRaw;if(top&&dl>0)L.push(cmFind("measured","neutral","A single code, {0}, is {1} of the whole delta: whoever owns it holds the largest lever.",[E("Reason code",cmCodeName(top)),E("Share of the delta",fmtPct(top.raw/dl,0))],"top-share"));
  if(p)L.push(cmFind("measured","neutral","Read the sides, not the headline: Shortfall went from {0} to {1} ({4}), Oversupply from {2} to {3} ({5}) of the Daily FC.",[E("Shortfall before",cmQ(p.sh)),E("Shortfall now",cmQ(c.sh)),E("Oversupply before",cmQ(p.ov)),E("Oversupply now",cmQ(c.ov)),E("Shortfall change",cmRc(c.sh,p.sh)),E("Oversupply change",cmRc(c.ov,p.ov))],"sides"));
  if(c.otif!=null&&c.otif<c.fulfil-0.02)L.push(cmFind("measured","neutral","On time in full is {0} on the order lines, against a Fulfillment of {1}: the KPI nets failures that customers still felt.",[E("On time in full",cmP(c.otif)),E("Fulfillment",cmP(c.fulfil))],"otif"));
  L=cmFill(L,F,3,"pug").slice(0,5);return {assess:{l:"Contrarian reading",t:"na"},findings:L,impact:cmImpact(F,"sh").slice(0,2),risks:[],conf:cmConf(F)};}
function cmImpact(F,kind){var out=[];
  if(kind==="sh"){F.cust.slice(0,2).forEach(function(c){out.push({dim:"bp",v:c.bp,label:"Customer",name:c.name,txt:cmK(c.sh)+" short"});});
    ["p","dp"].forEach(function(d){var g=F.dims[d].filter(function(x){return x.sh>0;}).sort(function(a,b){return b.sh-a.sh;})[0];if(g)out.push({dim:d,v:g.v,label:g.dim,name:g.name,txt:cmK(g.sh)+" short at the deviation level"});});}
  else{["p","dp","ch"].forEach(function(d){var g=F.dims[d].filter(function(x){return x.share>=0.05&&x.fulfil!=null;}).sort(function(a,b){return b.fulfil-a.fulfil;})[0];if(g)out.push({dim:d,v:g.v,label:g.dim,name:g.name,txt:"Fulfillment "+cmP(g.fulfil)});});}
  return out;}
/* ---------- round 2: challenges and rule-based answers ---------- */
function cmFindTag(M,id,re){var f=(M[id]&&M[id].findings||[]).filter(function(x){return re.test(x.tag);})[0];return f||null;}
function cmDebate(F,M){var c=F.cur,p=F.prv,E=cmEv,out=[],pug=[];
  function add(arr,by,to,f,tpl,ev,reply,rev,outcome,score){if(!f)return;arr.push({by:by,to:to,claim:f.text,ctag:f.tag,counter:cmT(tpl,ev),ev:ev,reply:cmT(reply,rev),rev:rev,outcome:outcome,score:score||0});}
  var up=cmFindTag(M,"opt",/^fulfil-up$/),down=cmFindTag(M,"pes",/^fulfil-down$/);
  if(up&&p&&c.sh>=p.sh-0.05)add(pug,"pug","opt",up,"The gain came from less oversupply ({0} → {1} of the Daily FC, {4}), not from serving more of the orders: Shortfall went from {2} to {3} ({5}).",[E("Oversupply before",cmQ(p.ov)),E("Oversupply now",cmQ(c.ov)),E("Shortfall before",cmQ(p.sh)),E("Shortfall now",cmQ(c.sh)),E("Oversupply change",cmRc(c.ov,p.ov)),E("Shortfall change",cmRc(c.sh,p.sh))],
    "Agreed: customers were not served more fully; the gain is in oversupply.",[],"Resolved — conceded",3);
  if(up&&p&&F.days.se!=null&&Math.abs(c.fulfil-p.fulfil)<F.days.se){var hold=F.days.above!=null&&F.days.n&&F.days.above/F.days.n>=0.6;
    add(pug,"pug","opt",up,"The rise ({0} → {1}, {3}) is smaller than the day-to-day spread of Fulfillment in this period (standard error {2}): it may be noise.",[E("Previous period",cmP(p.fulfil)),E("Now",cmP(c.fulfil)),E("Standard error",cmP(F.days.se)),E("Relative change",cmRc(c.fulfil,p.fulfil))],
      hold?"Holds: {0} of {1} days were above the previous period's Fulfillment.":"Agreed: only {0} of {1} days were above the previous period's Fulfillment; the rise is not established.",[E("Days above",F.days.above),E("Days",F.days.n)],hold?"Open":"Resolved — conceded",2);}
  if(down&&p&&F.days.se!=null&&Math.abs(c.fulfil-p.fulfil)<F.days.se){var hd=F.days.below!=null&&F.days.n&&F.days.below/F.days.n>=0.6;
    add(pug,"pug","pes",down,"The fall ({0} → {1}, {3}) is smaller than the day-to-day spread of Fulfillment in this period (standard error {2}): it may be noise.",[E("Previous period",cmP(p.fulfil)),E("Now",cmP(c.fulfil)),E("Standard error",cmP(F.days.se)),E("Relative change",cmRc(c.fulfil,p.fulfil))],
      hd?"Holds: {0} of {1} days were below the previous period's Fulfillment.":"Agreed: only {0} of {1} days were below the previous period's Fulfillment; the fall is not established.",[E("Days below",F.days.below),E("Days",F.days.n)],hd?"Open":"Resolved — conceded",2);}
  if(down&&p&&F.cust.length){var inc=F.cust.map(function(x){return {x:x,d:x.sh-(x.prev||0)};}).filter(function(z){return z.d>0;}).sort(function(a,b){return b.d-a.d;}),tot=inc.reduce(function(a,z){return a+z.d;},0);
    if(inc.length&&tot>0&&inc[0].d/tot>=0.5){var who=inc[0].x,rows=F.rows.filter(function(r){return r.bp!==who.bp;}),prow=filterRows(Object.assign({},S.f,{from:p.from,to:p.to})).filter(function(r){return r.bp!==who.bp;}),a=agg(rows).fulfil,b=agg(prow).fulfil,still=a!=null&&b!=null&&a<b-0.0005;
      add(pug,"pug","pes",down,"The fall is mostly one customer: {0} accounts for {1} of the rise in shortfall ({2}).",[E("Customer",who.name),E("Share of the rise",fmtPct(inc[0].d/tot,0)),E("KG",cmK(inc[0].d))],
        still?"Holds: without that customer, Fulfillment still fell, from {1} to {0} ({2}).":"Agreed: without that customer, Fulfillment went from {1} to {0} ({2}); the deterioration is one account.",[E("Without it now",cmP(a)),E("Without it before",cmP(b)),E("Relative change",cmRc(a,b))],still?"Resolved — finding stands":"Resolved — finding narrowed",3);}}
  ["pes"].forEach(function(id){(M[id].findings||[]).filter(function(f){return /^code-up:/.test(f.tag);}).slice(0,1).forEach(function(f){var x=F.codes.filter(function(y){return "code-up:"+y.key===f.tag;})[0];if(!x||x.hand==null||x.hand>=0.5)return;
    add(pug,"pug","pes",f,"{0} is mostly inferred ({1} set by hand): its rise may be another cause under a suggested label.",[E("Reason code",cmCodeName(x)),E("Set by hand",fmtPct(x.hand,0))],
      x.kg>x.prevKg?"Holds on the KG: the shortfall behind it rose from {0} to {1} whatever its label; the label stays open until the stand-up confirms it.":"Agreed in part: its KG went from {0} to {1}; only its share of the Daily FC rose, and the label stays open until the stand-up confirms it.",[E("KG before",cmK(x.prevKg)),E("KG now",cmK(x.kg))],"Open",2);});});
  var od=cmFindTag(M,"opt",/^over-down$/);if(od&&p&&c.sh>p.sh+0.05)add(pug,"pug","opt",od,"Less oversupply is not better service: in the same period Shortfall rose from {0} to {1} of the Daily FC.",[E("Shortfall before",cmQ(p.sh)),E("Shortfall now",cmQ(c.sh))],
    "Agreed: fewer extra KG went out, but more orders went short; the gain is in discipline, not in service.",[],"Resolved — narrowed",3);
  var cd=cmFindTag(M,"opt",/^code-down:short/);if(cd&&p&&c.shRaw>p.shRaw*1.0005){var y=F.codes.filter(function(z){return "code-down:"+z.key===cd.tag;})[0];if(y)add(pug,"pug","opt",cd,"{0} fell, but the shortfall as a whole rose from {1} to {2} ({3}): this code's fall did not reduce the total.",[E("Reason code",cmCodeName(y)),E("Shortfall KG before",cmK(p.shRaw)),E("Shortfall KG now",cmK(c.shRaw)),E("Relative change",cmRc(c.shRaw,p.shRaw))],
    "Agreed: the code improved; the total shortfall did not, so it is not yet a gain for customers.",[],"Resolved — narrowed",2);}
  var rep=cmFindTag(M,"pes",/^repeat$/);if(rep&&F.rep.top&&F.rep.top.share!=null&&F.rep.top.share<0.02){var hold2=F.rep.share>=0.1;
    add(pug,"pug","pes",rep,"The largest repeated pair is only {0} of the shortfall: the repetition is real but small.",[E("Largest pair's share",fmtPct(F.rep.top.share,1))],
      hold2?"Holds: all the repeated pairs together are {0} of the shortfall.":"Agreed: all the repeated pairs together are only {0} of the shortfall.",[E("All pairs' share",fmtPct(F.rep.share,0))],hold2?"Open":"Resolved — conceded",1);}
  var dl=c.shRaw+c.ovRaw,sf=cmFindTag(M,"skp",/^(amb|dup)$/);if(sf){var kgDoubt=(F.A.ambKg||0)+(F.A.dupKg||0),small=dl>0&&kgDoubt<0.02*dl;
    if(small)add(pug,"pug","skp",sf,"The ambiguous steps and identical rows touch {0}, {1} of the delta: they could shift the attribution, not the totals.",[E("KG in doubt",cmK(kgDoubt)),E("Share of the delta",fmtPct(dl?kgDoubt/dl:0,1))],
      "Agreed on the totals; the attribution of that KG stays uncertain.",[],"Resolved — narrowed",1);}
  var pr=cmFindTag(M,"bia",/^prop:/);if(pr&&p&&/in proportion/.test(pr.text)){var d=F.dims.dp.filter(function(x){return "prop:"+x.v===pr.tag;})[0],tg=scTarget("fulfil","");if(d&&d.prev&&d.fulfil!=null&&d.prev.fulfil!=null&&d.fulfil<d.prev.fulfil-0.0005&&d.fulfil<tg)
    add(pug,"pug","bia",pr,"In proportion or not, depot {0}'s Fulfillment fell from {2} to {1} ({4}) and is below the target {3}.",[E("Depot",d.name),E("Now",cmP(d.fulfil)),E("Previous period",cmP(d.prev.fulfil)),E("Target",cmP(tg)),E("Relative change",cmRc(d.fulfil,d.prev.fulfil))],
      "Agreed it fell; the point stands that its share of the shortfall matches its volume, so it is not singled out.",[],"Open",1);}
  pug.sort(function(a,b){return b.score-a.score;});pug=pug.slice(0,3);
  if(F.prv&&!F.cmp.ok)["pes","opt"].forEach(function(id){var f=(M[id].findings||[]).filter(function(x){return /^(fulfil|short|over|code|dim)-/.test(x.tag);})[0];
    add(out,"skp",id,f,"The two periods are not like for like ({0} against {1} days, a Daily FC of {2} against {3}): this change is unreliable.",[E("Days now",c.days),E("Days before",F.prv.days),E("Daily FC now",cmK(c.F)),E("Daily FC before",cmK(F.prv.F))],
      "Agreed: the finding is kept as a reading and marked unreliable.",[],"Resolved — marked unreliable",0);});
  var sm=cmFindTag(M,"pes",/^dim-down:/)||cmFindTag(M,"opt",/^dim-up:/);if(sm&&sm.ref){var g=F.dims[sm.ref.dim].filter(function(x){return x.v===sm.ref.v;})[0];
    if(g&&g.share<0.1)add(out,"bia",/^dim-down/.test(sm.tag)?"pes":"opt",sm,"{0} {1} is {2} of the Daily FC: a small base for a headline.",[E("Group",g.dim),E(g.dim,g.name),E("Share of the Daily FC",fmtPct(g.share,0))],
      "Agreed: it is reported as a group to watch, not as a trend of the whole.",[],"Resolved — narrowed",0);}
  var fas=M.fas;out.push({by:"fas",to:"all",claim:"Every figure quoted in round one",ctag:"verify",counter:fas.ok?"Verified: every figure in round one comes from the dashboard's engines, and the delta, its sides, root causes and codes reconcile.":"Not verified: "+fas.bad.map(function(x){return x.text;}).join(" "),
    ev:fas.ok?[]:[].concat.apply([],fas.bad.map(function(x){return x.ev;})),reply:fas.ok?"":"No member's numerical conclusion can be approved until the failing checks pass.",rev:[],outcome:fas.ok?"Resolved — reconciled":"Open — reconciliation fails",score:0});
  return {pug:pug,other:out,note:pug.length>=2?"":pug.length===1?"The data supports only one substantive challenge from the Pugnacious One.":"The Pugnacious One's rules found no weak point to challenge in these findings."};}
/* ---------- round 3: the Chairman ---------- */
function cmCompare(F,ok){var c=F.cur,p=F.prv,un=p&&(!F.cmp.ok||ok===false),rel=F.rel.level,row=function(nm,now,was,fmt,good){var st=!p?"Not Available":good?cmStatusDir(now,was,good):"—";if(un&&good&&st!=="Not Available")st="Unreliable";
    return {metric:nm,prev:p?fmt(was):"—",cur:fmt(now),rel:p?cmRc(now,was):"—",tip:p&&fmt!==cmK?rateChgTip(now,was):"",status:st,reli:!p?"—":un?"Low":rel};};
  var qq=function(v){return v==null?null:v/100;};
  return [row("Fulfillment %",c.fulfil,p&&p.fulfil,cmP,"up"),row("Fulfillment Delta %",c.delta,p&&p.delta,cmP,"down"),row("Shortfall % of the Daily FC",qq(c.sh),p&&qq(p.sh),cmP,"down"),row("Oversupply % of the Daily FC",qq(c.ov),p&&qq(p.ov),cmP,"down"),
    row("On time in full % (order lines)",c.otif,p&&p.otif,cmP,"up"),row("Attainment % (Dispatch ÷ Daily FC)",c.attain,p&&p.attain,cmP,"near1"),row("Monthly Fulfillment % (Dispatch ÷ CDP)",c.cov,p&&p.cov,cmP,"near1"),
    row("Forecast Accuracy %",c.fcacc,p&&p.fcacc,cmP,"up"),row("Daily FC KG",c.F,p&&p.F,cmK,null),row("Dispatch KG",c.A,p&&p.A,cmK,null)];}
function cmVerdict(F,M,Db){var c=F.cur,p=F.prv,E=cmEv,ok=M.fas.ok,top=F.codes.slice().sort(function(a,b){return b.raw-a.raw;}),rootTop=F.roots.slice().sort(function(a,b){return b.kg-a.kg;})[0];
  var head=ok?cmT("Fulfillment is {0}; the delta of {1} is Shortfall {2} + Oversupply {3} of the Daily FC."+(p?" Against the previous period, Fulfillment went from {4} to {0} ({5}).":""),[E("Fulfillment",cmP(c.fulfil)),E("Delta",cmP(c.delta)),E("Shortfall",cmQ(c.sh)),E("Oversupply",cmQ(c.ov)),E("Previous period",p?cmP(p.fulfil):""),E("Relative change",p?cmRc(c.fulfil,p.fulfil):"")])
    :"The figures do not reconcile — the Committee withholds its conclusions until the failing checks pass.";
  var agree=[],dis=[],proves=[],unc=[];
  var un=p&&!F.cmp.ok?" — a reading only: the periods are not like for like":"";
  if(!ok)agree.push("The figures do not reconcile, so the Committee reports no numerical agreement until the failing checks pass.");
  else{if(p){if(cmMoved(c.fulfil,p.fulfil)&&c.fulfil<p.fulfil)agree.push("Fulfillment fell: the Pessimist measures it and the Optimist finds no improvement in the headline"+un+".");else if(cmMoved(c.fulfil,p.fulfil)&&c.fulfil>p.fulfil)agree.push("Fulfillment rose: the Optimist measures it and the Pessimist finds no fall in the headline"+un+".");else agree.push("Fulfillment is flat against the previous period.");}
    if(top[0])agree.push(cmT("The largest single lever is {0}: {1} of the Daily FC, {2}.",[E("Reason code",cmCodeName(top[0])),E("Part",cmQ(top[0].pt)),E("KG",cmK(top[0].kg))]));
    agree.push("The delta, its sides, root causes and reason codes reconcile (the Fastidious One).");}
  Db.pug.concat(Db.other).filter(function(d){return /^Open/.test(d.outcome);}).forEach(function(d){dis.push(cmMemName(d.by)+" against "+cmMemName(d.to)+": "+d.counter);});
  if(ok){proves.push(head);if(rootTop)proves.push(cmT("The largest root cause is {0}: {1} of the Daily FC, {2}.",[E("Root cause",rootTop.name),E("Part",cmQ(rootTop.pt)),E("KG",cmK(rootTop.kg))]));}
  M.skp.findings.filter(function(x){return x.kind==="limitation";}).slice(0,3).forEach(function(x){unc.push(x.text);});
  var probs=top.slice(0,3).map(function(x,j){return {i:x.i,x:x,rank:j+1,txt:cmT("{0} — {1} of the Daily FC, {2}, {3} of the delta"+(x.prevPt!=null?"; {4} in the previous period":"")+".",[E("Reason code",cmCodeName(x)),E("Part",cmQ(x.pt)),E("KG",cmK(x.kg)),E("Share",fmtPct((c.shRaw+c.ovRaw)?x.raw/(c.shRaw+c.ovRaw):0,0)),E("Previous period",x.prevPt!=null?cmQ(x.prevPt):"")]),fin:"Not available — the workbook carries no price or cost data"};});
  var acts=pvA()?probs.map(function(pb){var x=pb.x,D=F.D.rc[x.i],gain=F.std&&!F.clamp&&c.F?Math.min(1,c.fulfil+x.raw/c.F):null,un2=x.k==="ushort"||x.k==="uover",swap=/^(sizechg|qualchg|catchg)$/.test(x.k)||x.root===fdRootName("subst");
    return {problem:pb.txt,code:cmCodeName(x),act:rccAct(D)||"—",owner:CM_ROLE[x.k]||"Operations (to assign)",monitor:cmT("{0} as % of the Daily FC (now {1}) and Fulfillment (now {2})",[E("Reason code",x.name),E("Part",cmQ(x.pt)),E("Fulfillment",cmP(c.fulfil))]),
      benefit:!ok?"Withheld until the figures reconcile.":un2?"Not calculated: the matching can't place this KG, so removing it is not an action.":gain!=null?cmT("Taking this code's KG out of the delta would move Fulfillment from {0} to {1} ({2}), all else equal"+(swap?"; a swap also has an oversupply leg elsewhere, so fixing both could add as much again":"")+".",[E("Now",cmP(c.fulfil)),E("Without it",cmP(gain)),E("Relative change",cmRc(gain,c.fulfil))]):"Not calculated: the Fulfillment formula is customised or clamped."};}):null;
  var open=[];if(F.hand!=null&&F.hand<0.5)open.push("Which causes are behind the inferred shortfall? The stand-up has not confirmed most of the reason codes.");
  if(F.open.length)open.push("Will late dispatch still arrive for the latest days?");if(!p)open.push("How did the previous period compare? It is not in the data.");
  open.push("Order fill rate, cycle time, perfect order and the other operational metrics: "+CM_NA.toLowerCase()+" (see the list below).");
  open.push(typeof S!=="undefined"&&S.mt&&S.mt.rows&&S.mt.rows.length?"Trade/Imports sold supplier-direct (Meridian) is shown apart, on the Overall Summary, as a 1:1 reporting proxy: it is not verified dispatch, and independent CDP, Daily FC and Dispatch are not yet supplied.":"Trade/Imports sold supplier-direct (Meridian) is not loaded, so it is not in these figures.");
  return {ok:ok,head:head,agree:agree,dis:dis.length?dis:["No open disagreement."],proves:proves.length?proves:["Nothing is proven while the figures fail to reconcile."],unc:unc.length?unc:["No material data limitation found."],probs:probs,acts:acts,open:open,cmp:cmCompare(F,ok)};}
function cmMemName(id){var m=CM_MEM.filter(function(x){return x[0]===id;})[0];return m?m[1]:id==="all"?"every member":id;}
/* the whole review, for the page, the exports and the tests */
function cmReview(sl){var F=cmFacts(sl);if(!F)return null;var M={pes:cmPes(F),opt:cmOpt(F),skp:cmSkp(F),pug:cmPug(F),fas:cmFas(F),bia:cmBia(F)},Db=cmDebate(F,M),V=cmVerdict(F,M,Db);return {F:F,M:M,Db:Db,V:V,matrix:cmMatrix(F,M.fas.ok)};}
function cmMatrix(F,ok){var un=F.prv&&(!F.cmp.ok||ok===false);return F.codes.slice().sort(function(a,b){return b.raw-a.raw;}).concat(F.gone).map(function(x){var dl=F.cur.shRaw+F.cur.ovRaw,st=x.prevPt==null?"Not Available":x.i==null?"Gone":x.prevPt===0&&x.pt>0?"New":Math.abs(x.pt-x.prevPt)<0.05?"Flat":x.pt<x.prevPt?"Better":"Worse";if(un&&st!=="Not Available")st="Unreliable";
    return {i:x.i,code:x.name,fam:x.fam,side:x.side==="short"?"Shortfall":"Oversupply",root:x.root,kg:x.kg,pt:x.pt,share:dl?x.raw/dl:0,prev:x.prevPt,rel:x.prevPt==null?"—":x.i==null?"−100.00%":cmRc(x.pt,x.prevPt),
      ev:x.i==null?"previous period only":x.side==="short"&&x.k!=="ushort"?x.n+" order line"+(x.n===1?"":"s")+(x.hand!=null?" · "+fmtPct(x.hand,0)+" set by hand":""):"matching rule, no order behind it",status:st};});}
/* ---------- the page ---------- */
var CM_TONE={ok:"cm-ok",warn:"cm-warn",bad:"cm-bad",na:"cm-na"};
function cmPill(a){return '<span class="cm-pill '+(CM_TONE[a.t]||"cm-na")+'">'+esc(a.l)+'</span>';}
function cmKind(k){return {measured:"Measured",projected:"Projection",limitation:"Limitation",hypothesis:"Hypothesis",check:"Check"}[k]||k;}
function cmFindHtml(f){return '<li class="cm-f cm-'+esc(f.kind)+'" data-tag="'+esc(f.tag)+'"><span class="cm-k">'+esc(cmKind(f.kind))+'</span> '+esc(f.text)+
  (f.ev.length?'<span class="cm-ev">'+f.ev.map(function(e){return '<i>'+esc(e.l)+': '+esc(e.t)+'</i>';}).join("")+'</span>':'')+(f.lim?'<span class="cm-lim">'+esc(f.lim)+'</span>':'')+'</li>';}
function cmCard(id,R){var m=CM_MEM.filter(function(x){return x[0]===id;})[0],X=R.M[id];
  return '<article class="cm-card cm-'+id+'" data-cm="'+id+'"><header><b>'+esc(m[1])+'</b><span>'+esc(m[2])+'</span>'+cmPill(X.assess)+'</header><ol class="cm-fl">'+X.findings.map(cmFindHtml).join("")+'</ol>'+
    (X.impact&&X.impact.length?'<div class="cm-imp"><b>Where it lands</b> '+X.impact.map(function(x){return (x.v&&x.v!=="(blank)"?'<button type="button" class="cm-go" data-cm-f="'+esc(x.dim+"|"+x.v)+'">'+esc(x.label+": "+x.name)+'</button>':'<span>'+esc(x.label+": "+x.name)+'</span>')+' <span>'+esc(x.txt)+'</span>';}).join(" · ")+'</div>':'')+
    (X.risks&&X.risks.length?'<div class="cm-risk"><b>'+(id==="opt"?"Opportunities":"Risks and limits")+'</b> '+esc(X.risks.join(" · "))+'</div>':'')+
    '<div class="cm-conf"><b>Confidence</b> '+esc(X.conf.level)+' — '+esc(X.conf.why)+'</div></article>';}
function cmDebHtml(d){return '<li class="cm-d" data-by="'+esc(d.by)+'" data-to="'+esc(d.to)+'"><div class="cm-dh"><b>'+esc(cmMemName(d.by))+'</b> → <b>'+esc(cmMemName(d.to))+'</b><span class="cm-pill '+(/^Open/.test(d.outcome)?"cm-warn":"cm-ok")+'">'+esc(d.outcome)+'</span></div>'+
  (d.ctag!=="verify"?'<div class="cm-claim"><i>Finding</i> '+esc(d.claim)+'</div>':'')+'<div class="cm-cnt"><i>'+(d.ctag==="verify"?"Verification":"Challenge")+'</i> '+esc(d.counter)+'</div>'+(d.reply?'<div class="cm-rep"><i>Answer</i> '+esc(d.reply)+'</div>':'')+
  (d.ev.length||d.rev.length?'<span class="cm-ev">'+d.ev.concat(d.rev).map(function(e){return '<i>'+esc(e.l)+': '+esc(e.t)+'</i>';}).join("")+'</span>':'')+'</li>';}
function cmSec(id,title,body,note0){return '<div class="grid cm-grid"><section class="v span12 cm-sec" id="'+id+'"><div class="vt"><h3>'+esc(title)+'</h3></div>'+body+(note0?note(note0):"")+'</section></div>';}
function cmBody(sl,R){var F=R.F,c=F.cur,p=F.prv,A=F.A,V=R.V,q=fdSideShare(F.X)||[0,0],nBad=A.checks.filter(function(x){return !x.ok;}).length,ex=can("export");
  var pl=p?cmRange(p):"",vs=function(now,was,good){return p?'<span class="cmd-p">'+chgPill(now,was,good)+'<span class="cmd-s">vs '+esc(pl)+'</span></span>':'<span class="cmd-p cmd-s">no previous period of the same length</span>';};
  var tools='<div class="cm-tools"><span class="cm-nav"><a href="#cmA">Summary</a><a href="#cmR1">Round 1</a><a href="#cmR2">Round 2</a><a href="#cmR3">Round 3</a><a href="#cmE">Decision matrix</a></span>'+
    '<span class="cm-links"><button type="button" class="btn ghost" data-cm-go="cc">Command Center</button><button type="button" class="btn ghost" data-cm-go="lines">360° Analysis</button><button type="button" class="btn ghost" data-cm-go="audit">Match audit</button><button type="button" class="btn ghost" data-cm-go="customers">Customers</button><button type="button" class="btn ghost" data-cm-go="skus">SKUs</button></span>'+
    (ex?'<span class="cm-exp"><button type="button" class="btn" data-cm-x="xlsx">Excel</button><button type="button" class="btn" data-cm-x="pdf">PDF</button><button type="button" class="btn" data-cm-x="pptx">PowerPoint</button><button type="button" class="btn" data-cm-x="png">PNG</button></span>':'')+'</div>';
  var A1='<div class="cmd-row">'+ccTile("Fulfillment %",fmtPct(c.fulfil,1),fmtKg(c.F)+" KG Daily FC",vs(c.fulfil,p&&p.fulfil,"up"))+ccTile("Fulfillment Delta %",fmtPct(c.delta,1),"100 % − Fulfillment %",vs(c.delta,p&&p.delta,"down"))+
    ccTile("Previous Fulfillment %",p?fmtPct(p.fulfil,1):"—",p?pl:"not in the data")+ccTile("Previous Delta %",p?fmtPct(p.delta,1):"—",p?pl:"not in the data")+'<div class="cmd-t" title="'+esc(p?rateChgTip(c.fulfil,p.fulfil):"")+'"><span class="cmd-l">Relative change %</span><b class="cmd-v">'+esc(p?cmRc(c.fulfil,p.fulfil):"—")+'</b><span class="cmd-s">'+esc(p?"of Fulfillment, this period against the previous":"no previous period")+'</span></div></div>'+
    '<div class="cmd-row">'+ccTile("Shortfall %",fdN(F.X.sh),q[0]+"% of the delta · "+fmtKg(F.X.shKg)+" KG","","","cmd-sh")+ccTile("Oversupply %",fdN(F.X.ov),q[1]+"% of the delta · "+fmtKg(F.X.ovKg)+" KG","","","cmd-ov")+
    ccTile("Reconciliation",R.M.fas.ok?"✓ Reconciled":"✗ "+R.M.fas.bad.length+" of "+R.M.fas.all.length+" checks",R.M.fas.all.length+" checks of the Fastidious One, the match audit among them","","",R.M.fas.ok?"cmd-ok":"cmd-no")+ccTile("Data reliability",F.rel.level,F.rel.issues.length?R.M.skp.findings.filter(function(x){return x.kind==="limitation";}).slice(0,2).map(function(x){return x.lim;}).join(" · "):"no data issue found","","",F.rel.level==="High"?"cmd-ok":F.rel.level==="Low"?"cmd-no":"")+'</div>'+
    (fdWarnText(F.D)?'<p class="fd-note">'+esc(fdWarnText(F.D))+'</p>':'');
  var B='<div class="cm-cards">'+CM_MEM.map(function(m){return cmCard(m[0],R);}).join("")+'</div>';
  var Cd='<h4 class="cm-h4">The Pugnacious One’s challenges</h4>'+(R.Db.pug.length?'<ol class="cm-dl">'+R.Db.pug.map(cmDebHtml).join("")+'</ol>':'')+(R.Db.note?'<p class="cm-note">'+esc(R.Db.note)+'</p>':'')+
    '<h4 class="cm-h4">The Skeptic, the Bias Checker and the Fastidious One</h4><ol class="cm-dl">'+R.Db.other.map(cmDebHtml).join("")+'</ol>';
  var ul=function(L){return '<ul class="cm-ul">'+L.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>';};
  var cmpT='<div class="tblwrap"><table class="mx cm-cmp"><thead><tr><th style="text-align:left">Metric</th><th>Previous</th><th>Current</th><th>Relative change %</th><th>Status</th><th>Reliability</th></tr></thead><tbody>'+
    V.cmp.map(function(r){return '<tr><td style="text-align:left">'+esc(r.metric)+'</td><td>'+esc(r.prev)+'</td><td>'+esc(r.cur)+'</td><td'+(r.tip?' title="'+esc(r.tip)+'"':'')+'>'+esc(r.rel)+'</td><td class="cm-st cm-st-'+esc(r.status.replace(/\W+/g,"").toLowerCase())+'">'+esc(r.status)+'</td><td>'+esc(r.reli)+'</td></tr>';}).join("")+'</tbody></table></div>'+
    '<p class="cm-note">Status follows each metric’s meaning: higher Fulfillment, on time in full and Forecast Accuracy are better; a lower delta, Shortfall and Oversupply are better; Attainment and Monthly Fulfillment are better closer to 100 %; volumes have no good or bad direction. Hover a change for the difference in percentage points.</p>';
  var D3='<div class="cm-head'+(V.ok?"":" cm-bad")+'">'+esc(V.head)+'</div><div class="cm-v2"><div><h4 class="cm-h4">Where the Committee agrees</h4>'+ul(V.agree)+'<h4 class="cm-h4">Where it disagrees</h4>'+ul(V.dis)+'</div><div><h4 class="cm-h4">What the evidence proves</h4>'+ul(V.proves)+'<h4 class="cm-h4">What stays uncertain</h4>'+ul(V.unc)+'</div></div>'+
    '<h4 class="cm-h4">A · Performance comparison</h4>'+cmpT+'<h4 class="cm-h4">B · The three most important problems'+(V.ok?'':' (provisional)')+'</h4><ol class="cm-pb">'+V.probs.map(function(pb){return '<li><button type="button" class="cm-go" data-cm-rc="'+pb.i+'">'+esc(pb.txt)+'</button> <span class="cm-fin">Financial impact: '+esc(pb.fin)+'</span></li>';}).join("")+'</ol>'+
    '<h4 class="cm-h4">C · Three recommended actions'+(V.ok?'':' (provisional)')+'</h4>'+(V.acts?'<div class="tblwrap"><table class="mx cm-act"><thead><tr><th style="text-align:left">Problem</th><th style="text-align:left">Reason code</th><th style="text-align:left">Proposed action</th><th style="text-align:left">Suggested functional owner</th><th style="text-align:left">Metric to monitor</th><th style="text-align:left">Expected benefit</th></tr></thead><tbody>'+
      V.acts.map(function(a){return '<tr><td style="text-align:left">'+esc(a.problem)+'</td><td style="text-align:left">'+esc(a.code)+'</td><td style="text-align:left">'+esc(a.act)+'</td><td style="text-align:left">'+esc(a.owner)+'</td><td style="text-align:left">'+esc(a.monitor)+'</td><td style="text-align:left">'+esc(a.benefit)+'</td></tr>';}).join("")+'</tbody></table></div><p class="cm-note">Owners are functional roles from the reason code, never a named person; assign people in the stand-up.</p>'
      :'<p class="cm-note">Corrective actions and suggested owners show in the Admin angle.</p>')+'<h4 class="cm-h4">D · Open questions</h4>'+ul(V.open);
  var dl=c.shRaw+c.ovRaw,Et='<div class="tblwrap"><table class="mx cm-mx"><thead><tr><th style="text-align:left">Reason code</th><th style="text-align:left">Root-cause family</th><th>KG</th><th>Contribution % of Daily FC</th><th>Share % of Delta</th><th>Previous period</th><th>Current period</th><th>Relative change %</th><th style="text-align:left">Evidence</th><th>Status</th></tr></thead><tbody>'+
    R.matrix.map(function(r){return '<tr'+(r.i!=null?' class="click" data-cm-rc="'+r.i+'" tabindex="0"':'')+'><td style="text-align:left">'+esc(r.code)+(r.fam?' <i class="cm-fam">'+esc(r.fam)+'</i>':'')+'</td><td style="text-align:left">'+esc(r.root)+'</td><td>'+fmtKg(r.kg)+'</td><td>'+cmQ(r.pt)+'</td><td>'+fmtPct(r.share,0)+'</td><td>'+(r.prev==null?"—":cmQ(r.prev))+'</td><td>'+cmQ(r.pt)+'</td><td>'+esc(r.rel)+'</td><td style="text-align:left">'+esc(r.ev)+'</td><td class="cm-st cm-st-'+esc(r.status.replace(/\W+/g,"").toLowerCase())+'">'+esc(r.status)+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">Fulfillment delta</td><td></td><td>'+fmtKg(F.X.tKg)+'</td><td>'+cmQ(F.X.tot)+'</td><td>100%</td><td>'+(p?cmQ(p.tot):"—")+'</td><td>'+cmQ(F.X.tot)+'</td><td>'+(p?cmRc(F.X.tot,p.tot):"—")+'</td><td></td><td></td></tr></tbody></table></div>';
  var Ot='<div class="tblwrap"><table class="mx cm-oth"><thead><tr><th style="text-align:left">Metric</th><th style="text-align:left">Status</th><th style="text-align:left">Fields it needs</th></tr></thead><tbody>'+CM_OPT.map(function(o){return '<tr><td style="text-align:left">'+esc(o[0])+'</td><td style="text-align:left">'+esc(CM_NA)+'</td><td style="text-align:left">'+esc(o[1])+'</td></tr>';}).join("")+'</tbody></table></div>';
  return '<div class="cm">'+tools+cmSec("cmA","A · Performance summary — "+cmRange(c),A1,"Every figure comes from the dashboard’s own calculations (Formulas page and the 360° engine). The previous period is the same number of days just before.")+
    cmSec("cmR1","Round 1 · Six independent assessments (Section B)",B,"Six fixed rule sets read the same facts; each statement shows the evidence it rests on or the limitation it reports. An offline, six-perspective analytical Committee — no AI service is used.")+
    cmSec("cmR2","Round 2 · Adversarial review (Section C)",Cd,"Challenges and answers are rules over the same facts: a member concedes when the counter-evidence passes its test and holds otherwise; nothing new is introduced.")+
    cmSec("cmR3","Round 3 · Chairman’s verdict (Section D)",D3,V.ok?"":"The Chairman never overrides a failed reconciliation.")+
    cmSec("cmE","Section E · Root-cause decision matrix",Et,"Contributions are % of each period’s own Daily FC (the delta panel’s rounding); the share is of this period’s delta. Click a code for its card, its order lines and their match trace.")+
    cmSec("cmO","Other operational metrics",Ot,"The workbook has Daily FC, Dispatch, CDP and Monthly FC only. The 360° on time in full measures Daily FC lines dispatched on their day in full; it is not a shipment-against-promise rate.")+'</div>';}
function pgCommittee(el){var sl=slice();if(!sl.rows.length)return noData(el,"Committee");var R=cmReview(sl);
  if(!R){el.innerHTML=pageHead("Committee of Six — Operational Performance Review",sl,null,"No Daily FC in the selected dates — nothing to review")+emptyBox("No Daily FC lines in these dates.");return;}
  el.innerHTML=pageHead("Committee of Six — Operational Performance Review",sl,null,esc(R.V.head))+cmBody(sl,R);cmWire(el,sl);}
function cmWire(el,sl){el.querySelectorAll("[data-cm-go]").forEach(function(b){b.addEventListener("click",function(){var g=b.getAttribute("data-cm-go");
    if(g==="cc"||g==="lines"||g==="audit"){lsSet("of_rc_view",g==="lines"?"lines":"cc");goPage("rca");if(g==="audit")setTimeout(function(){var a=document.getElementById("ccAudit");if(a)a.scrollIntoView({block:"start"});},400);}else goPage(g);});});
  el.querySelectorAll("[data-cm-f]").forEach(function(b){b.addEventListener("click",function(){var v=b.getAttribute("data-cm-f"),i=v.indexOf("|");toggleFilter(v.slice(0,i),v.slice(i+1));});});
  el.querySelectorAll("[data-cm-rc]").forEach(function(b){var go=function(){rccOpen(+b.getAttribute("data-cm-rc"));};b.addEventListener("click",go);b.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();go();}});});
  el.querySelectorAll("[data-cm-x]").forEach(function(b){b.addEventListener("click",function(){cmExport(el,sl,b.getAttribute("data-cm-x"));});});
  el.querySelectorAll(".cm-nav a").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();var t=document.getElementById(a.getAttribute("href").slice(1));if(t)t.scrollIntoView({block:"start",behavior:moOK()?"smooth":"auto"});});});}
/* ---------- exports: the same figures as the page, the same permissions and angle ---------- */
function cmSheets(sl){var R=cmReview(sl);if(!R)return [];var F=R.F,V=R.V,sh=[],A=pvA();
  sh.push(["Summary",[["Committee of Six — Operational Performance Review",""],["Dates",cmRange(F.cur)],["Previous period",F.prv?cmRange(F.prv):"not in the data"],["Verdict",V.head],["Basis","An offline, six-perspective analytical Committee: fixed rules over the dashboard's own figures; no AI service."],["Angle",A?"Admin":"Management"],[],
    ["Metric","Previous","Current","Relative change %","Status","Reliability"]].concat(V.cmp.map(function(r){return [r.metric,r.prev,r.cur,r.rel,r.status,r.reli];}))]);
  var mrows=[["Member","Role","Assessment","Kind","Finding","Evidence","Limitation"]];CM_MEM.forEach(function(m){var X=R.M[m[0]];X.findings.forEach(function(f){mrows.push([m[1],m[2],X.assess.l,cmKind(f.kind),f.text,f.ev.map(function(e){return e.l+": "+e.t;}).join(" · "),f.lim]);});});sh.push(["Members",mrows]);
  sh.push(["Debate",[["By","To","Finding","Challenge or verification","Answer","Outcome","Evidence"]].concat(R.Db.pug.concat(R.Db.other).map(function(d){return [cmMemName(d.by),cmMemName(d.to),d.ctag==="verify"?"":d.claim,d.counter,d.reply,d.outcome,d.ev.concat(d.rev).map(function(e){return e.l+": "+e.t;}).join(" · ")];})).concat(R.Db.note?[["","","",R.Db.note,"","",""]]:[])]);
  var vr=[["Part","Statement"],["Headline",V.head]];V.agree.forEach(function(x){vr.push(["Agrees",x]);});V.dis.forEach(function(x){vr.push(["Disagrees",x]);});V.proves.forEach(function(x){vr.push(["Proves",x]);});V.unc.forEach(function(x){vr.push(["Uncertain",x]);});
  V.probs.forEach(function(p){vr.push(["Problem "+p.rank,p.txt+" Financial impact: "+p.fin]);});V.open.forEach(function(x){vr.push(["Open question",x]);});sh.push(["Verdict",vr]);
  if(A&&V.acts)sh.push(["Actions",[["Problem","Reason code","Proposed action","Suggested functional owner","Metric to monitor","Expected benefit"]].concat(V.acts.map(function(a){return [a.problem,a.code,a.act,a.owner,a.monitor,a.benefit];}))]);
  sh.push(["Decision matrix",[["Reason code","Family","Root-cause family","Side","KG","Contribution % of Daily FC","Share % of Delta","Previous period","Current period","Relative change %","Evidence","Status"]].concat(R.matrix.map(function(r){return [r.code,r.fam,r.root,r.side,Math.round(r.kg),cmQ(r.pt),fmtPct(r.share,0),r.prev==null?"—":cmQ(r.prev),cmQ(r.pt),r.rel,r.ev,r.status];}))]);
  sh.push(["Other metrics",[["Metric","Status","Fields it needs"]].concat(CM_OPT.map(function(o){return [o[0],CM_NA,o[1]];}))]);
  return sh;}
function cmFile(sl){return "Committee_of_Six_"+(sl.from||"all")+"_to_"+(sl.to||"all");}
function cmXlsx(sl){if(!can("export"))return false;if(!window.XLSX){toast("Excel export isn't available.",true);return false;}var wb=XLSX.utils.book_new(),used={};cmSheets(sl).forEach(function(s){xlAdd(wb,used,s[0],s[1]);});
  saveBlob(cmFile(sl)+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export","Committee of Six (.xlsx)");toast("Committee review downloaded.");return true;}
/* PDF / PowerPoint: one 16:9 slide per section (fitted, never stretched); PNG: the whole review as one picture */
function cmFrame(cv){var W=1920,H=1080,o=document.createElement("canvas");o.width=W;o.height=H;var g=o.getContext("2d");g.fillStyle=bgc();g.fillRect(0,0,W,H);var s=Math.min((W-80)/cv.width,(H-80)/cv.height,2),w=cv.width*s,h=cv.height*s;g.drawImage(cv,(W-w)/2,(H-h)/2,w,h);return o;}
function cmExport(el,sl,kind){if(!can("export"))return false;if(kind==="xlsx")return cmXlsx(sl);if(!window.html2canvas){toast("Capture isn’t available in this build.",true);return false;}
  var secs=Array.prototype.slice.call(el.querySelectorAll(".cm-sec")),opt={scale:1,backgroundColor:bgc(),windowWidth:Math.max(1440,window.innerWidth),onclone:function(doc){doc.documentElement.classList.add("shot-full");}}; /* tables at full height, as every capture */
  if(kind==="png"){toast("Capturing the review…");html2canvas(el.querySelector(".cm"),opt).then(toBlob).then(function(b){saveBlob(cmFile(sl)+".png",b);audit("Screenshot","Committee of Six");toast("Picture downloaded.");}).catch(function(){toast("Couldn't capture the review.",true);});return true;}
  toast("Building the review — "+secs.length+" slides…");var out=[],meta={title:"Committee of Six "+(sl.from||"")+" to "+(sl.to||""),slides:secs.map(function(s){return (s.querySelector(".vt h3")||{}).textContent||"";})};
  (function next(i){if(i>=secs.length){DK_META=meta;try{if(kind==="pdf"){saveBlob(cmFile(sl)+".pdf",dkPdfBlob(out.map(function(cv){return {jpg:dkB64(cv.toDataURL("image/jpeg",0.92)),w:cv.width,h:cv.height};})));audit("Download","Committee of Six (.pdf)");toast("PDF downloaded ("+out.length+" slides).");}
      else{saveBlob(cmFile(sl)+".pptx",dkPptxBlob(out.map(function(cv){return {png:cv.toDataURL("image/png"),w:cv.width,h:cv.height};})));audit("Download","Committee of Six (.pptx)");toast("PowerPoint downloaded ("+out.length+" slides).");}}finally{DK_META=null;}return;}
    html2canvas(secs[i],opt).then(function(cv){out.push(cmFrame(cv));next(i+1);}).catch(function(){toast("Couldn't capture section "+(i+1)+".",true);});})(0);return true;}
EXTRA_PAGES.committee=pgCommittee;
(function(){var tabs=document.getElementById("tabs"),after=tabs&&tabs.querySelector('[data-page="rca"]');if(!tabs||tabs.querySelector('[data-page="committee"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","committee");b.textContent="Committee";
  if(after&&after.nextSibling)tabs.insertBefore(b,after.nextSibling);else tabs.appendChild(b);})();
