/* ================= Dune problem-solving tools — consulting frameworks run on the loaded data =================
   Four more tabs in the Boardroom toolkit (Dune theme only), from the same measures and slicers:
     · Issue tree — a MECE split of the deviation behind fulfillment, by the state of each cell: shortfall (no dispatch for the
       item / dispatched short) and oversupply (above the Daily FC / with no Daily FC), each down to its largest cells; the children always add up
     · Hypotheses — six falsifiable explanations, each tested Expected vs Actual, with a control row that would disprove it
     · Five whys — one chain down the dominant branch; the data answers the first four, the team writes the root cause
     · Actions — "so what" blocks: Process, Result, Insight, with an owner and a date (the assignability test)
   Every toolkit exhibit also gets an action title (the takeaway as a sentence) and its Zelazny comparison type.
   Rule-based, in this browser, no network. The tools describe the data; they do not claim causes it cannot show. */
var CS_TABS=["tree","hyp","whys","actions"];
function csKey(r,G){return G==="p_s"?r.p+"|"+r.s:G==="p_s_ch"?r.p+"|"+r.s+"|"+r.ch:G==="p_s_c"?r.p+"|"+r.s+"|"+r.c:G==="p"?r.p:"*";}
/* the cells deviations are taken at (the Formulas page level), summed over the selection */
function csCells(rows){var G=S.settings.grain||"p_s",m=Object.create(null),out=[];
  rows.forEach(function(r){var k=csKey(r,G),c=m[k];if(!c){c=m[k]={k:k,p:r.p,s:r.s,ch:r.ch,c:r.c,f:0,a:0,cdp:0,rows:[]};out.push(c);}c.f+=r.f;c.a+=r.a;c.cdp+=r.cdp;c.rows.push(r);});
  out.forEach(function(c){c.d=c.a-c.f;});return out;}
function csLbl(c){var G=S.settings.grain||"p_s";return G==="p_s"?c.p+" "+c.s:G==="p_s_ch"?c.p+" "+c.s+" · "+c.ch:G==="p_s_c"?c.p+" "+c.s+" · "+c.c:G==="p"?c.p:"All rows";}
function csFilter(c){var G=S.settings.grain||"p_s",f={};if(G==="*")return f;f.p=[c.p];if(G!=="p")f.s=[c.s];if(G==="p_s_ch")f.ch=[c.ch];if(G==="p_s_c")f.c=[c.c];return f;}
function csShare(a,b){return b?a/b:null;}
function csPP(now,tgt){return now==null||tgt==null?"—":relChg(now,tgt).replace(/^[+−]/,"");} // how far below the target, relative to it (v1.32)
function csNextMeet(iso){return addDays(addDays(iso,-((new Date(iso+"T00:00:00Z").getUTCDay()+6)%7)),7);} /* the Monday after the date */
/* ---------- 1 · issue tree ---------- */
function csTree(F){var cells=csCells(F.sl.rows),t=F.t;
  function node(l,s_,list,kind,why){list=list.slice().sort(function(a,b){return Math.abs(b.d)-Math.abs(a.d);});var v=sum(list,function(c){return Math.abs(c.d);}),nk=list.length<=4?list.length:3,kids=list.slice(0,nk).map(function(c){return {l:csLbl(c),v:Math.abs(c.d),c:c,leaf:true,kind:kind};});
    if(list.length>nk)kids.push({l:"Other "+(list.length-nk)+" cells",v:v-sum(kids,function(x){return x.v;}),leaf:true,other:true,kind:kind,list:list.slice(nk)});
    return {l:l,s:s_,v:v,n:list.length,kind:kind,why:why,kids:kids};}
  var miss=cells.filter(function(c){return c.d<0&&!(c.a>0);}),part=cells.filter(function(c){return c.d<0&&c.a>0;}),above=cells.filter(function(c){return c.d>0&&c.f>0;}),nofc=cells.filter(function(c){return c.d>0&&!(c.f>0);});
  var b1=node("No dispatch for the item","no dispatch",miss,"bad","A Daily FC and no dispatch of the item at all (the cell)"),b2=node("Dispatched short","dispatched short",part,"bad","Some dispatch, below the Daily FC"),b3=node("Above the Daily FC","above plan",above,"warn","More dispatched than planned"),b4=node("No Daily FC","no Daily FC",nofc,"warn","Dispatched with nothing planned");
  var sh={l:"Shortfall",s:"shortfall",v:b1.v+b2.v,n:b1.n+b2.n,kind:"bad",why:"Cells dispatched below the Daily FC",kids:[b1,b2]},ov={l:"Oversupply",s:"oversupply",v:b3.v+b4.v,n:b3.n+b4.n,kind:"warn",why:"Cells dispatched above the Daily FC",kids:[b3,b4]};
  var root={l:"Fulfillment delta — deviation from the Daily FC",s:"deviation",v:sh.v+ov.v,n:sh.n+ov.n,kids:[sh,ov],root:true};
  function adds(n){if(!n.kids||!n.kids.length)return true;return Math.abs(sum(n.kids,function(k){return k.v;})-n.v)<0.5&&n.kids.every(adds);}
  var mece=adds(root)&&Math.abs(root.v-t.V.DEV_AF)<0.5;
  var leafs=[b1,b2,b3,b4].sort(function(a,b){return b.v-a.v;}),big=leafs[0];
  for(var n=root;n&&n.kids&&n.kids.length;){n=n.kids.filter(function(k){return !k.other;}).sort(function(a,b){return b.v-a.v;})[0];if(!n||!(n.v>0))break;n.hot=true;} // one shaded path: the largest child (a real cell, not "Other") at each level
  return {root:root,sh:sh,ov:ov,branches:[b1,b2,b3,b4],big:big,mece:mece,cells:cells.length,loss:csShare(root.v,t.f)};}
function csBox(n,par){var pct=par?csShare(n.v,par.v):null,empty=!n.root&&!n.leaf&&!(n.v>0),cls="itr-box"+(n.kind?" "+n.kind:"")+(n.hot?" hot":"")+(n.root?" root":"")+(n.leaf?" leaf":"")+(empty?" empty":"")+(n.leaf&&!n.other?" click":"");
  if(empty)return '<div class="'+cls+'"><span class="itr-l">'+esc(n.l)+'</span><span class="itr-m">0 KG — no cells</span></div>';
  var bar=par?'<i class="itr-bar"><i style="width:'+Math.max(0,Math.min(100,Math.round((pct||0)*100)))+'%"></i></i>':'';
  if(n.leaf)return '<div class="'+cls+'"'+(n.other?'':' data-itcell="'+esc(n.c.k)+'" title="Filter the dashboard to this cell"')+'><span class="itr-row"><span class="itr-l">'+esc(n.l)+'</span><b>'+fmtKg(n.v)+'</b></span><span class="itr-m">'+fmtPct(pct,0)+' of '+esc(par.s)+'</span>'+bar+'</div>';
  return '<div class="'+cls+'"><span class="itr-l">'+esc(n.l)+'</span><b>'+fmtKg(n.v)+' KG</b><span class="itr-m">'+(par?fmtPct(pct,0)+' of '+esc(par.s)+' · ':'')+n.n+' cell'+(n.n===1?'':'s')+(n.root?' off plan':'')+'</span>'+bar+(n.why?'<span class="itr-why">'+esc(n.why)+'</span>':'')+'</div>';}
function csNode(n,par){return '<div class="itr-node">'+csBox(n,par)+(n.kids&&n.kids.length?'<div class="itr-kids">'+n.kids.map(function(k){return csNode(k,n);}).join("")+'</div>':'')+'</div>';}
function csTreeHtml(T,F){var t=F.t;
  return '<div class="tk-stat"><div><span>Fulfillment</span><b>'+fmtPct(t.fulfil,1)+'</b></div><div><span>Gap to target</span><b'+(t.fulfil!=null&&t.fulfil<F.B.good?' style="color:var(--bad)"':'')+'>'+(t.fulfil!=null&&t.fulfil<F.B.good?'<span title="'+esc(rateChgTip(t.fulfil,F.B.good))+'">'+csPP(t.fulfil,F.B.good)+' below</span>':"on target")+'</b></div><div><span>Deviation</span><b>'+fmtKg(T.root.v)+' KG</b></div><div><span>Deviation ÷ Daily FC</span><b>'+fmtPct(T.loss,1)+'</b></div></div>'+
    '<div class="itr-wrap"><div class="itr">'+csNode(T.root,null)+'</div></div>'+
    '<div class="itr-mece '+(T.mece?"ok":"no")+'">'+(T.mece?"✓ MECE — every cell sits in exactly one branch, and each level adds up to its parent ("+fmtKg(T.root.v)+" KG = Σ|Dispatch − Daily FC| over the "+T.root.n+" cells off plan).":"The branches do not add up to the total deviation — check the data.")+'</div>'+
    '<div class="tk-note">Leaf values are KG. The deviation the fulfillment formula uses, split without overlap: shortfall (cells dispatched below their Daily FC) and oversupply (cells above it), then by how it happened, down to the largest cells at the Formulas page level. The shaded path is the largest branch at each level. Click a cell to filter the dashboard.</div>';}
function csTreeText(T){var out=[T.root.l+" — "+fmtKg(T.root.v)+" KG"];
  function walk(n,pre){n.kids.forEach(function(k,i){var last=i===n.kids.length-1;out.push(pre+(last?"└── ":"├── ")+k.l+" — "+fmtKg(k.v)+" KG ("+fmtPct(csShare(k.v,n.v),0)+")");if(k.kids)walk(k,pre+(last?"    ":"│   "));});}
  walk(T.root,"");return out.join("\n");}
/* ---------- 2 · hypotheses ---------- */
function csVerdict(h){var rs=h.rows.filter(function(r){return r.ok!=null;}),k=rs.filter(function(r){return r.ok;}).length,ctrl=h.rows.filter(function(r){return r.ctrl;})[0];h.k=k;h.n=rs.length;
  h.v=!rs.length?"na":k===rs.length?"yes":ctrl&&ctrl.ok===false?"ctrl":k/rs.length>=0.5?"part":"no";
  h.vl={na:"Not testable on this selection",yes:"Supported",ctrl:"Contradicted by the control",part:"Partly supported",no:"Not supported"}[h.v];h.score=(h.v==="yes"?3:h.v==="part"?2:h.v==="ctrl"?1:0)+(rs.length?k/rs.length:0);return h;}
function csHyps(F){var t=F.t,B=F.B,rows=F.sl.rows,sh=F.short,cells=csCells(rows),shortC=cells.filter(function(c){return c.d<0;}),H=[];
  function row(v,e,a,ok,ctrl){return {v:v,e:e,a:a,ok:ok,ctrl:!!ctrl};}
  // H1 — forecast above demand
  var shHi=sum(shortC.filter(function(c){return c.f>c.cdp;}),function(c){return -c.d;}),scA=sum(shortC,function(c){return c.a;}),scC=sum(shortC,function(c){return c.cdp;});
  H.push({id:"H1",t:"The shortfall is mainly a forecast problem: the Daily FC was set above real demand (CDP), so part of the “shortfall” was never ordered.",rows:[
    row("Forecast bias (Daily FC vs CDP)","Above +5 %",fmtSigned(t.bias),t.bias==null?null:t.bias>0.05),
    row("FC accuracy","Below the "+fmtPct(B.good,0)+" target",fmtPct(t.fcacc,1),t.fcacc==null?null:t.fcacc<B.good),
    row("Share of the shortfall in cells where Daily FC > CDP","Over 60 %",sh?fmtPct(shHi/sh,0):"—",sh?shHi/sh>0.6:null),
    row("Dispatch ÷ CDP in the short cells","90 % or more — if demand really was lower, the short cells still served their CDP",scC?fmtPct(scA/scC,1):"—",scC?scA/scC>=0.9:null,true)]});
  // H2 — a few sizes
  var sizes=groupBy(rows,["p","s"]).filter(function(g){return g.m.f>0;}),top=F.sizes.slice(0,F.n80),topK={};top.forEach(function(g){topK[g.p+"|"+g.s]=1;});
  var rest=agg(rows.filter(function(r){return !topK[r.p+"|"+r.s];}));
  H.push({id:"H2",t:"A few sizes cause most of the shortfall (80/20)"+pv(": fix them and most of the gap closes.",": most of the gap sits in them."),rows:[
    row("Sizes behind 80 % of the shortfall","30 % of the sizes or fewer",F.sizes.length?F.n80+" of "+sizes.length+" ("+fmtPct(csShare(F.n80,sizes.length),0)+")":"—",F.sizes.length&&sizes.length?F.n80/sizes.length<=0.3:null),
    row("Largest size’s share of the shortfall","20 % or more",F.sizes.length&&sh?String(F.sizes[0].p+" "+F.sizes[0].s)+" "+fmtPct(-F.sizes[0].m.short/sh,0):"—",F.sizes.length&&sh?-F.sizes[0].m.short/sh>=0.2:null),
    row("Fulfillment of all the other sizes","On target ("+fmtPct(B.good,0)+" or more) — if the rest misses too, the problem is broad, not concentrated",fmtPct(rest.fulfil,1),F.sizes.length&&rest.fulfil!=null?rest.fulfil>=B.good:null,true)]});
  // H3 — not enough product overall
  var swap=0;uniq(cells.map(function(c){return c.p;})).forEach(function(p){var cs=cells.filter(function(c){return c.p===p;}),s=sum(cs,function(c){return c.d<0?-c.d:0;}),o=sum(cs,function(c){return c.d>0?c.d:0;});swap+=Math.min(s,o);});
  H.push({id:"H3",t:"There was not enough product overall: the shortfall is a supply problem, not a size-mix problem.",rows:[
    row("Attainment (Dispatch ÷ Daily FC)","Below 95 %",fmtPct(t.attain,1),t.attain==null?null:t.attain<0.95),
    row("Oversupply ÷ shortfall","Under 25 % — little product went to other cells",sh?fmtPct(t.over/sh,0):"—",sh?t.over/sh<0.25:null),
    row("Same product over in one size and short in another","Under 10 % of the shortfall — a size mix would show here",sh?fmtKg(swap)+" KG ("+fmtPct(swap/sh,0)+")":"—",sh&&(S.settings.grain||"p_s")!=="p"?swap/sh<0.1:null,true)]});
  // H4 — one channel
  var ch=groupBy(rows,["ch"]).filter(function(g){return g.m.f>0;}).sort(function(a,b){return a.m.short-b.m.short;}),chT=-sum(ch,function(g){return Math.min(0,g.m.short);}),c0=ch[0],oth=c0?agg(rows.filter(function(r){return r.ch!==c0.ch;})):null,two=ch.length>=2&&c0&&c0.m.short<0;
  H.push({id:"H4",t:"One channel causes most of the shortfall"+(two?" ("+c0.ch+")":"")+".",rows:[
    row("Largest channel’s share of the channel shortfalls","50 % or more",two&&chT?String(c0.ch)+" "+fmtPct(-c0.m.short/chT,0):"—",two&&chT?-c0.m.short/chT>=0.5:null),
    row("That channel’s fulfillment","Below the "+fmtPct(B.good,0)+" target",two?fmtPct(c0.m.fulfil,1):"—",two&&c0.m.fulfil!=null?c0.m.fulfil<B.good:null),
    row("Fulfillment of the other channels","On target — if they miss as well, it is not one channel",two?fmtPct(oth.fulfil,1):"—",two&&oth.fulfil!=null?oth.fulfil>=B.good:null,true)]});
  // H5 — a few bad days
  var days=groupBy(rows,["d"]).filter(function(g){return g.m.f>0;}),dsh=days.map(function(g){return -g.m.short;}).sort(function(a,b){return b-a;}),dT=sum(dsh,function(x){return x;}),n20=Math.max(1,Math.round(days.length*0.2)),fl=days.map(function(g){return g.m.fulfil;}).filter(function(x){return x!=null;}).sort(function(a,b){return a-b;}),med=fl.length?fl[Math.floor(fl.length/2)]:null,low=fl.filter(function(x){return x<B.good;}).length,okD=days.length>=5;
  H.push({id:"H5",t:"The shortfall comes from a few bad days, not a steady drift.",rows:[
    row("Worst 20 % of days’ share of the shortfall","50 % or more",okD&&dT?n20+" days: "+fmtPct(sum(dsh.slice(0,n20),function(x){return x;})/dT,0):"—",okD&&dT?sum(dsh.slice(0,n20),function(x){return x;})/dT>=0.5:null),
    row("Days below target","30 % of the days or fewer",okD?low+" of "+fl.length+" ("+fmtPct(csShare(low,fl.length),0)+")":"—",okD&&fl.length?low/fl.length<=0.3:null),
    row("Median day’s fulfillment","On target — a typical day is fine if a few days drive it",okD?fmtPct(med,1):"—",okD&&med!=null?med>=B.good:null,true)]});
  // H6 — a few customers
  var cu=F.cust,c3=sum(cu.slice(0,3),function(x){return x.gap;}),k3={};cu.slice(0,3).forEach(function(x){k3[x.k]=1;});var cr=cu.length>=4?agg(rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&r.bp!=="(blank)"&&!k3[r.bp];})):null;
  H.push({id:"H6",t:"A few customers carry most of the customer gap.",rows:[
    row("Top three customers’ share of the customer gap","50 % or more",cu.length>=4&&F.custGap?fmtPct(c3/F.custGap,0):"—",cu.length>=4&&F.custGap?c3/F.custGap>=0.5:null),
    row("Customers short","Under a third of the customers with a Daily FC",cu.length>=4?cu.length+" of "+groupBy(rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&r.bp!=="(blank)"&&r.f>0;}),["bp"]).length:"—",cu.length>=4?cu.length/Math.max(1,groupBy(rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&r.bp!=="(blank)"&&r.f>0;}),["bp"]).length)<1/3:null),
    row("Fulfillment of all the other customers","On target — if the rest misses too, it is not a few accounts",cr?fmtPct(cr.fulfil,1):"—",cr&&cr.fulfil!=null?cr.fulfil>=B.good:null,true)]});
  H.forEach(csVerdict);var best=H.filter(function(h){return h.v==="yes"||h.v==="part";}).sort(function(a,b){return b.score-a.score;})[0]||null;
  return {H:H,best:best};}
function csHypHtml(R){var ic={yes:"✓",part:"◐",no:"✗",ctrl:"✗",na:"–"};
  var open=R.best||R.H.slice().sort(function(a,b){return b.score-a.score;})[0];
  return R.H.map(function(h){return '<details class="hy"'+(open&&h.id===open.id?' open':'')+'><summary><b>'+h.id+'</b> '+esc(h.t)+' <span class="hy-v '+h.v+'">'+ic[h.v]+' '+esc(h.vl)+'</span>'+(h.n?' <span class="hy-n">'+h.k+' of '+h.n+' rows match</span>':'')+'</summary><div class="tblwrap"><table class="mx"><thead><tr><th>Variable</th><th>Expected if true</th><th>Actual</th><th>Match</th></tr></thead><tbody>'+
      h.rows.map(function(r){return '<tr'+(r.ctrl?' class="hy-ctrl"':'')+'><td style="text-align:left">'+esc(r.v)+(r.ctrl?' <span class="hy-tag">control</span>':'')+'</td><td style="text-align:left">'+esc(r.e)+'</td><td>'+esc(r.a)+'</td><td>'+(r.ok==null?'<span class="hy-v na">no data</span>':r.ok?'<span class="hy-v yes">✓ matches</span>':'<span class="hy-v no">✗ does not</span>')+'</td></tr>';}).join("")+'</tbody></table></div></details>';}).join("")+
    '<div class="tk-note">Hypothesis-driven: each statement is falsifiable. The control row describes something that holds if the hypothesis is true and would disprove it if not — so the table tests the idea rather than confirming it. A match shows the data is consistent with the idea; it does not prove the cause.</div>';}
function csHypText(R){return "HYPOTHESES\n"+R.H.map(function(h){return "\n"+h.id+" — "+h.t+"\nVerdict: "+h.vl+(h.n?" ("+h.k+" of "+h.n+" rows match)":"")+"\n"+h.rows.map(function(r){return "  • "+r.v+(r.ctrl?" [control]":"")+": expected "+r.e+"; actual "+r.a+" → "+(r.ok==null?"no data":r.ok?"matches":"does not match");}).join("\n");}).join("\n");}
/* ---------- 3 · five whys ---------- */
function csWhyKey(sl){return (sl.from||"")+"|"+(sl.to||"")+"|"+JSON.stringify(DIM_ORDER.map(function(d){return S.f[d]||[];}));}
function csWhys(F){var t=F.t,B=F.B,T=csTree(F),sl=F.sl,W=[],shortSide=T.sh.v>=T.ov.v,side=shortSide?T.sh:T.ov,br=side.kids.slice().sort(function(a,b){return b.v-a.v;})[0],cell=br&&br.kids[0]&&!br.kids[0].other?br.kids[0].c:null;
  var prob=t.fulfil==null?"There is no Daily FC to judge fulfillment against.":"Fulfillment was "+fmtPct(t.fulfil,1)+" against the "+fmtPct(B.good,0)+" target"+(t.fulfil<B.good?" — "+csPP(t.fulfil,B.good)+" below it":" — on target; the chain follows the deviation that is left")+".";
  if(!T.root.v)return {prob:prob,W:[],cell:null};
  W.push("Dispatch moved away from the Daily FC by "+fmtKg(T.root.v)+" KG ("+fmtPct(T.loss,1)+" of the Daily FC): "+fmtKg(T.sh.v)+" KG short and "+fmtKg(T.ov.v)+" KG over.");
  W.push((shortSide?"Most of it is shortfall — ":"Most of it is oversupply — ")+fmtKg(side.v)+" KG ("+fmtPct(csShare(side.v,T.root.v),0)+"); the largest part is “"+br.l.toLowerCase()+"”: "+fmtKg(br.v)+" KG in "+br.n+" cell"+(br.n===1?"":"s")+".");
  if(cell){var cm=agg(cell.rows),chs=groupBy(cell.rows,["ch"]).sort(function(a,b){return shortSide?a.m.short-b.m.short:b.m.over-a.m.over;}),c0=chs[0];
    W.push(csLbl(cell)+" leads it with "+fmtKg(Math.abs(cell.d))+" KG ("+fmtPct(csShare(Math.abs(cell.d),side.v),0)+" of the "+(shortSide?"shortfall":"oversupply")+"), Daily FC "+fmtKg(cell.f)+" KG, dispatch "+fmtKg(cell.a)+" KG"+(c0&&chs.length>1&&(S.settings.grain||"p_s")==="p_s"?", mostly in "+c0.ch:"")+".");
    var cu=groupBy(cell.rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&r.bp!=="(blank)"&&(r.k==="a"||r.k==="f");}),["bp"]).map(function(g){return {k:g.bp,gap:g.m.f-g.m.a};}).filter(function(x){return shortSide?x.gap>0:x.gap<0;}).sort(function(a,b){return shortSide?b.gap-a.gap:a.gap-b.gap;}),u0=cu[0];
    if(shortSide)W.push(cell.f>cell.cdp*1.05?"Its Daily FC was "+fmtPct(cell.cdp?cell.f/cell.cdp-1:null,0)+" above CDP — the plan asked for more than customers ordered"+(u0?"; "+tkLbl("bp",u0.k)+" has the largest gap ("+fmtKg(u0.gap)+" KG)":"")+".":
      "Customers ordered it (CDP "+fmtKg(cell.cdp)+" KG ≥ Daily FC) but dispatch covered only "+fmtPct(cell.cdp?cell.a/cell.cdp:null,0)+" of CDP"+(u0?"; "+tkLbl("bp",u0.k)+" alone was "+fmtKg(u0.gap)+" KG short":"")+".");
    else W.push(!(cell.f>0)?"It had no Daily FC at all — the dispatch was never in the plan"+(u0?"; "+tkLbl("bp",u0.k)+" took the most ("+fmtKg(-u0.gap)+" KG)":"")+".":"Dispatch ran "+fmtPct(cell.f?cell.a/cell.f-1:null,0)+" above its Daily FC"+(cell.cdp?" and "+fmtPct(cell.a/cell.cdp-1,0)+" above CDP":"")+(u0?"; "+tkLbl("bp",u0.k)+" took the most extra ("+fmtKg(-u0.gap)+" KG)":"")+".");}
  return {prob:prob,W:W,cell:cell,shortSide:shortSide,key:csWhyKey(sl)};}
function csWhySaved(k){return (lsGet("of_tk_why",{})[k])||{};}
function csWhysHtml(Y){var sv=csWhySaved(Y.key),n=Y.W.length;
  return '<div class="wy-prob"><span class="cc-lbl">Starting problem</span><p>'+esc(Y.prob)+'</p></div><ol class="wy">'+Y.W.map(function(w,i){return '<li><b>Why?</b> <span>'+esc(w)+'</span><em>from the data</em></li>';}).join("")+
    (n&&!pvA()?(sv.w5?'<li class="team"><b>Why?</b> <span>'+esc(sv.w5)+'</span><em>the team</em></li>':''):'')+(n&&pvA()?'<li class="team"><b>Why?</b> <textarea data-wy="w5" rows="2" placeholder="The team’s answer — what in the process let this happen? e.g. the harvest for this size was not scheduled; stock went to another channel first; the forecast was not updated after the order changed">'+esc(sv.w5||"")+'</textarea><em>the team</em></li>':'')+'</ol>'+
    (n&&!pvA()?(sv.root?'<div class="wy-root"><span class="cc-lbl">Root cause</span><p>'+esc(sv.root)+'</p></div>':''):'')+(n&&pvA()?'<div class="wy-root"><span class="cc-lbl">Root cause</span><textarea data-wy="root" rows="2" placeholder="One sentence: a process, policy, incentive or data flow you can change — not “someone made a mistake”">'+esc(sv.root||"")+'</textarea></div>':n?'':emptyBox("No deviation from the Daily FC in this selection."))+
    '<div class="tk-note">Five whys drills one chain — the largest branch of the issue tree — instead of going wide. The data answers the first '+n+' levels; the last level and the root cause '+pv('need the team’s knowledge and are kept in this browser only, for this period and these slicers.','come from the team, when written.')+'</div>';}
function csWhysText(Y){var sv=csWhySaved(Y.key);return "FIVE WHYS\nStarting problem: "+Y.prob+"\n"+Y.W.map(function(w,i){return (i+1)+". Why? "+w;}).join("\n")+(Y.W.length?"\n"+(Y.W.length+1)+". Why? "+(sv.w5||"(the team)")+"\nRoot cause: "+(sv.root||pv("(to be agreed)","(not set)")):"");}
/* ---------- 4 · actions (so what) ---------- */
function csActs(F){var t=F.t,B=F.B,sl=F.sl,A=[],due=csNextMeet(sl.to),per=dLabel(sl.from,true)+" – "+dLabel(sl.to,true),top=F.sizes.slice(0,3),L=F.lever(3);
  if(F.short>0&&top.length)A.push({id:"supply",h:"Supply the sizes that make the shortfall",owner:"Dispatch and supply planning",
    P:"Shortfall by size at the Formulas page level (dispatch vs Daily FC), "+per+".",
    R:F.n80+" of "+groupBy(sl.rows,["p","s"]).filter(function(g){return g.m.f>0;}).length+" sizes make 80 % of the "+fmtKg(F.short)+" KG shortfall; "+top[0].p+" "+top[0].s+" alone is "+fmtKg(-top[0].m.short)+" KG ("+fmtPct(-top[0].m.short/F.short,0)+") at "+fmtPct(top[0].m.fulfil,1)+" fulfillment.",
    I:"Plan stock and harvest for "+top.map(function(g){return g.p+" "+g.s;}).join(", ")+" first: put "+fmtKg(sum(top,function(g){return -g.m.short;}))+" KG of extra cover for them into next week’s dispatch plan, and report their fulfillment (target "+fmtPct(B.good,0)+") at the board."});
  if(F.cust.length){var c3=F.cust.slice(0,3);A.push({id:"cust",h:"Agree volumes with the customers who were short",owner:"Sales and key accounts",
    P:"Customer gaps — Daily FC minus dispatch per customer, where short — "+per+".",
    R:F.cust.length+" customers were short, "+fmtKg(F.custGap)+" KG in all; the three largest ("+c3.map(function(x){return tkLbl("bp",x.k);}).join(", ")+") are "+fmtPct(F.custGap?sum(c3,function(x){return x.gap;})/F.custGap:null,0)+" of it.",
    I:"Call "+c3.map(function(x){return tkLbl("bp",x.k);}).join(", ")+" before the next dispatch plan to agree volumes and dates; serving them in full recovers "+fmtKg(L.kg)+" KG and lifts fulfillment from "+fmtPct(t.fulfil,1)+" to "+fmtPct(L.r.fulfil,1)+"."});}
  var bz=groupBy(sl.rows,["p","s"]).filter(function(g){return g.m.cdp>0&&g.m.f>0;}).map(function(g){return {l:g.p+" "+g.s,b:g.m.f-g.m.cdp};}).sort(function(a,b){return Math.abs(b.b)-Math.abs(a.b);}).slice(0,3);
  A.push({id:"fc",h:"Correct the daily forecast",owner:"Demand planning",
    P:"Daily FC against CDP (customer demand): FC accuracy and bias, "+per+".",
    R:"FC accuracy "+fmtPct(t.fcacc,1)+", bias "+fmtSigned(t.bias)+"; the largest gaps are "+(bz.length?bz.map(function(x){return x.l+" ("+(x.b>=0?"+":"−")+fmtKg(Math.abs(x.b))+" KG)";}).join(", "):"—")+(F.nofc>0?"; "+fmtKg(F.nofc)+" KG went out with no Daily FC":"")+".",
    I:(t.bias!=null&&Math.abs(t.bias)>0.05?"Move the Daily FC "+(t.bias>0?"down":"up")+" towards CDP for "+bz.map(function(x){return x.l;}).join(", ")+" in the next forecast; aim for bias within ±5 % and FC accuracy of "+fmtPct(B.good,0)+" or more.":t.fcacc!=null&&t.fcacc<B.good?"Review the daily forecast for "+bz.map(function(x){return x.l;}).join(", ")+" line by line against CDP; aim for FC accuracy of "+fmtPct(B.good,0)+" or more.":"Keep the forecast process"+(F.nofc>0?", and add the lines dispatched with no Daily FC to it so they are planned next time":"")+".")});
  if(t.f&&t.over>0.1*t.f)A.push({id:"over",h:"Stop dispatching above the plan",owner:"Dispatch",
    P:"Oversupply — cells dispatched above their Daily FC or with none — "+per+".",
    R:fmtKg(t.over)+" KG went out above the plan ("+fmtPct(t.over/t.f,1)+" of the Daily FC), while "+fmtKg(F.short)+" KG was short elsewhere.",
    I:"Check each dispatch above its Daily FC against the plan before it leaves, and move that stock to the short sizes first."});
  var sv=lsGet("of_tk_act",{});A.forEach(function(a){var o=sv[a.id]||{};a.owner=o.owner!=null?o.owner:a.owner;a.due=o.due||due;a.ok=!!(a.owner&&String(a.owner).trim()&&a.due&&a.I);});return {A:A,due:due};}
function csActsHtml(R){return '<div class="sw">'+R.A.map(function(a,i){return '<div class="sw-b" data-swid="'+a.id+'"><h4><span>'+(i+1)+'</span>'+esc(a.h)+'</h4><dl><dt>Process</dt><dd>'+esc(a.P)+'</dd><dt>Result</dt><dd>'+esc(a.R)+'</dd><dt>Insight</dt><dd class="ins">'+esc(a.I)+'</dd></dl>'+
    '<div class="sw-who"><label>Owner <input type="text" data-sw="owner" value="'+esc(a.owner)+'" maxlength="60"></label><label>By <input type="date" data-sw="due" value="'+esc(a.due)+'"></label><span class="sw-ok '+(a.ok?"ok":"no")+'">'+(a.ok?"✓ who · what · by when":"name an owner and a date")+'</span></div></div>';}).join("")+'</div>'+
    '<div class="tk-note">The “so what” test: each finding becomes an action a named owner can take by a date. The default date is next Monday ('+esc(dLabel(R.due,true))+'). Owners and dates are kept in this browser only.</div>';}
function csActsText(R){return "ACTIONS\n"+R.A.map(function(a,i){return "\n"+(i+1)+". "+a.h+"\nProcess: "+a.P+"\nResult: "+a.R+"\nInsight: "+a.I+"\nOwner: "+(a.owner||"—")+" · by "+dLabel(a.due,true);}).join("\n");}
/* ---------- action titles and comparison types for every toolkit exhibit ---------- */
var CS_Z={brief:"Answer first — SCQA and pyramid",tree:"Component comparison — a MECE split",hyp:"Test table — expected vs actual",whys:"Root-cause chain",pareto:"Item comparison — ranked bars with a cumulative line",matrix:"Correlation — volume against fulfillment",bridge:"Component comparison — waterfall",levers:"Item comparison — scenarios",actions:"So what — owner and date"};
function csTitle(tab,F,d,M){var lab=((TK_DIMS.filter(function(x){return x[0]===d;})[0]||["",""])[1]||"").toLowerCase(),t=F.t;
  if(tab==="tree"){var T=M;if(!T.root.v)return "Dispatch matched the Daily FC in every cell — there is no deviation to split.";var b=T.big;return (T.sh.v>=T.ov.v?"Shortfall":"Oversupply")+" is "+fmtPct(csShare(Math.max(T.sh.v,T.ov.v),T.root.v),0)+" of the "+fmtKg(T.root.v)+" KG deviation; the largest branch is “"+b.l.toLowerCase()+"” at "+fmtKg(b.v)+" KG"+(b.kids[0]&&!b.kids[0].other?", led by "+b.kids[0].l:"")+".";}
  if(tab==="hyp")return M.best?"Best supported: "+M.best.t.replace(/[.:]\s.*$/,"").replace(/\.$/,"")+" ("+M.best.k+" of "+M.best.n+" rows, control "+(M.best.rows.filter(function(r){return r.ctrl;})[0].ok===false?"fails":"holds")+").":"None of the six explanations holds on this selection"+pv(" — look at the issue tree for where the gap is.",".");
  if(tab==="whys")return M.W.length?"The chain runs from "+fmtPct(t.fulfil,1)+" fulfillment to "+(M.cell?csLbl(M.cell):"one branch")+pv(" — the team writes the root cause.","."):"No deviation from the Daily FC — nothing to drill.";
  if(tab==="actions")return M.A.length+" action"+(M.A.length===1?"":"s")+", each with an owner and a date — "+M.A.filter(function(a){return a.ok;}).length+" ready to assign.";
  if(tab==="pareto"){var P=tkPareto(F,d);return P.n?P.n80+" of "+P.all+" "+lab+"s make 80 % of the "+fmtKg(P.tot)+" KG shortfall — "+tkLbl(d,P.items[0].k)+" alone is "+fmtPct(P.tot?P.items[0].v/P.tot:null,0)+".":"No "+lab+" is short of its Daily FC.";}
  if(tab==="matrix"){var X=tkMatrix(F,d),kg=sum(X.fix,function(x){return x.gap;});return X.counts.fix?X.counts.fix+" high-volume "+lab+(X.counts.fix===1?"":"s")+" below target hold "+fmtKg(kg)+" KG of gap"+pv(" — fix "+(X.counts.fix===1?"it":"them")+" first.","."):"No high-volume "+lab+" is below target"+pv(" — protect them and watch the small ones.",".");}
  if(tab==="bridge"){var st=tkBridge(F,d).filter(function(s){return s.kind==="neg";}).sort(function(a,b){return a.delta-b.delta;})[0];return st?tkLbl(d,st.l)+" takes the most off the plan (−"+fmtKg(Math.abs(st.delta))+" KG) on the way from Daily FC "+fmtKg(t.f)+" KG to Dispatch "+fmtKg(t.a)+" KG.":"Every "+lab+" dispatched at or above its Daily FC.";}
  if(tab==="levers"){var L=F.lever(3);return F.cust.length?pv("Serving the three largest customer gaps in full recovers "+fmtKg(L.kg)+" KG and lifts fulfillment from "+fmtPct(t.fulfil,1)+" to "+fmtPct(L.r.fulfil,1)+".","The three largest customer gaps are "+fmtKg(L.kg)+" KG; without them fulfillment would be "+fmtPct(L.r.fulfil,1)+" instead of "+fmtPct(t.fulfil,1)+"."):pv("No customer was short — there is no customer lever to pull.","No customer was short.");}
  return "";}
function csHead(tab,F,d,M){var s=csTitle(tab,F,d,M);return (s?'<div class="tk-action">'+esc(s)+'</div>':'')+'<div class="tk-z">'+esc(CS_Z[tab]||"")+'</div>';}
function csCopyBtn(id,lbl){return '<div style="margin-top:10px"><button type="button" class="btn" id="'+id+'">'+esc(lbl)+'</button></div>';}
var _tkRenderCS=tkRender;tkRender=function(host,sl){var tab=tkTab();
  if(CS_TABS.indexOf(tab)<0){_tkRenderCS(host,sl);var b0=host.querySelector(".tk-body");if(b0&&tab!=="brief"){var F0=tkFacts(sl),d0=lsGet("of_tk_dim",{brief:"bp",pareto:"bp",matrix:"bp",bridge:"ch",levers:"bp"})[tab]||(tab==="bridge"?"ch":"bp");b0.insertAdjacentHTML("afterbegin",csHead(tab,F0,d0,null));}
    else if(b0)b0.insertAdjacentHTML("afterbegin",'<div class="tk-z">'+esc(CS_Z.brief)+'</div>');return;}
  var F=tkFacts(sl),body=host.querySelector(".tk-body");host.querySelector(".tk-dim").innerHTML="";killTk();
  if(tab==="tree"){var T=csTree(F);body.innerHTML=csHead("tree",F,"",T)+(T.root.v?csTreeHtml(T,F):emptyBox("Dispatch matched the Daily FC in every cell."))+(T.root.v?csCopyBtn("csCopy","Copy the tree as text"):"");
    body.querySelectorAll("[data-itcell]").forEach(function(el){el.addEventListener("click",function(){var k=el.getAttribute("data-itcell"),c=csCells(sl.rows).filter(function(x){return x.k===k;})[0];if(c)applyFilters(csFilter(c));});});
    if(T.root.v)body.querySelector("#csCopy").addEventListener("click",function(){copyText(csTreeText(T));});}
  else if(tab==="hyp"){var R=csHyps(F);body.innerHTML=csHead("hyp",F,"",R)+csHypHtml(R)+csCopyBtn("csCopy","Copy the tests as text");body.querySelector("#csCopy").addEventListener("click",function(){copyText(csHypText(R));});}
  else if(tab==="whys"){var Y=csWhys(F);body.innerHTML=csHead("whys",F,"",Y)+csWhysHtml(Y)+(Y.W.length?csCopyBtn("csCopy","Copy the chain as text"):"");
    body.querySelectorAll("textarea[data-wy]").forEach(function(ta){ta.addEventListener("input",function(){var all=lsGet("of_tk_why",{}),o=all[Y.key]||{};o[ta.getAttribute("data-wy")]=ta.value;all[Y.key]=o;lsSet("of_tk_why",all);});});
    if(Y.W.length)body.querySelector("#csCopy").addEventListener("click",function(){copyText(csWhysText(Y));});}
  else{var A=csActs(F);body.innerHTML=csHead("actions",F,"",A)+csActsHtml(A)+csCopyBtn("csCopy","Copy the actions as text");
    body.querySelectorAll(".sw-b").forEach(function(bx){var id=bx.getAttribute("data-swid");bx.querySelectorAll("input[data-sw]").forEach(function(inp){inp.addEventListener("change",function(){var all=lsGet("of_tk_act",{}),o=all[id]||{};o[inp.getAttribute("data-sw")]=inp.value;all[id]=o;lsSet("of_tk_act",all);
      var a=A.A.filter(function(x){return x.id===id;})[0];if(a){a[inp.getAttribute("data-sw")]=inp.value;a.ok=!!(a.owner&&String(a.owner).trim()&&a.due);var s=bx.querySelector(".sw-ok");s.className="sw-ok "+(a.ok?"ok":"no");s.textContent=a.ok?"✓ who · what · by when":"name an owner and a date";}});});});
    body.querySelector("#csCopy").addEventListener("click",function(){copyText(csActsText(A));});}};
