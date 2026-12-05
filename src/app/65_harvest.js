/* ================= Harvest Plan — harvest plan vs Daily FC, CDP and Dispatch (ABW, volume, CV) =================
   Activated per product (Lumora by default). Each size is read as a weight range in grams
   ("400/600", "600g-800g", "Below 600g", "3000g+") and its midpoint is that size's ABW; the ranges
   can be edited. From the KG per size of each measure:
     ABW  — fish-count weighted (biomass ÷ number of fish, number = KG ÷ size ABW), or KG-weighted.
     CV   — standard deviation ÷ ABW of the same distribution, counting the spread inside each range.
   The harvest plan (Harvest tool: mean ABW ± acceptance, volume, CV) is compared with all three. */
TPL.harvest="content-takwa-line";
var HV_M=[["f","Daily FC"],["cdp","CDP"],["a","Dispatch"]],HV_DEF={abw:1200,tol:200,vol:0,volMode:"day",cv:15};
function isNumV(x){return typeof x==="number"&&isFinite(x);}
function hvCfg(){var h=S.settings.harvest||(S.settings.harvest={});if(!h.products)h.products={};if(h.weight!=="kg")h.weight="fish";return h;}
function hvProd(p){var h=hvCfg(),c=h.products[p];if(!c)c=h.products[p]=Object.assign({on:p==="Lumora",sizes:{}},HV_DEF);if(!c.sizes)c.sizes={};return c;}
function hvActive(sl){var ps=uniq(((sl||slice()).rows).map(function(r){return r.p;}));return sortVals("p",ps).filter(function(p){return hvProd(p).on;});}
/* "400/600" → 400–600 g · "600g-800g" · "Below 600g" (open below) · "3000g+" / ">3000" (open above) · "1.2kg" */
function hvParse(s){var t=String(s==null?"":s).toLowerCase().replace(/,/g,"").trim(),k=/\dkg|\d\s*kg|kg\b/.test(t)?1000:1;
  var n=(t.match(/\d+(\.\d+)?/g)||[]).map(function(x){return parseFloat(x)*k;});if(!n.length)return null;
  if(n.length>=2&&/[\/\-–~]|\bto\b/.test(t)){var lo=Math.min(n[0],n[1]),hi=Math.max(n[0],n[1]);if(hi>lo)return {lo:lo,hi:hi};}
  if(/below|under|less|up ?to|^<|^≤/.test(t))return {lo:null,hi:n[0]};
  if(/\+|above|over|more|plus|^>|^≥/.test(t))return {lo:n[0],hi:null};
  return n.length===1?{lo:n[0],hi:n[0]}:null;}
/* size → {lo, hi, mid (ABW g), w}; open ends borrow the width of the neighbouring range */
function hvSizes(p,list){var c=hvProd(p),out={},parsed=list.map(function(s){return {s:s,r:hvParse(s)};});
  var closed=parsed.filter(function(x){return x.r&&x.r.lo!=null&&x.r.hi!=null&&x.r.hi>x.r.lo;}).map(function(x){return x.r;});
  parsed.forEach(function(x){var r=x.r,lo=null,hi=null;
    if(r){lo=r.lo;hi=r.hi;
      if(lo==null){var nx=closed.filter(function(q){return q.lo>=hi-1e-9;}).sort(function(a,b){return a.lo-b.lo;})[0];lo=Math.max(0,hi-(nx?nx.hi-nx.lo:hi/3));}
      if(hi==null){var pv=closed.filter(function(q){return q.hi<=lo+1e-9;}).sort(function(a,b){return b.hi-a.hi;})[0];hi=lo+(pv?pv.hi-pv.lo:lo*0.3);}}
    var o=c.sizes[x.s]||{};if(isNumV(o.lo))lo=o.lo;if(isNumV(o.hi))hi=o.hi;
    var mid=isNumV(o.abw)?o.abw:(lo!=null&&hi!=null?(lo+hi)/2:null);
    out[x.s]={lo:lo,hi:hi,mid:mid>0?mid:null,w:lo!=null&&hi!=null?Math.max(0,hi-lo):0,openLo:!!(r&&r.lo==null&&!isNumV(o.lo)),openHi:!!(r&&r.hi==null&&!isNumV(o.hi)),edited:!!c.sizes[x.s]};});
  return out;}
/* ABW, SD and CV of a KG-by-size distribution */
function hvDist(kg,SZ,weight){var K=0,Ks=0,N=0,sx=0,parts=[];
  Object.keys(kg).forEach(function(s){var v=kg[s]||0;K+=v;var z=SZ[s];if(!z||!z.mid||v<=0)return;Ks+=v;var wt=weight==="kg"?v:v/z.mid;N+=wt;sx+=wt*z.mid;parts.push([wt,z]);});
  if(!N)return {kg:K,kgSized:Ks,abw:null,sd:null,cv:null};
  var mu=sx/N,vr=0;parts.forEach(function(x){var d=x[1].mid-mu;vr+=x[0]*(d*d+x[1].w*x[1].w/12);});
  var sd=Math.sqrt(vr/N);return {kg:K,kgSized:Ks,abw:mu,sd:sd,cv:mu?sd/mu:null};}
/* share of the sized KG whose weight falls inside harvest ABW ± acceptance (even spread inside each range) */
function hvInBand(kg,SZ,cfg){var a=cfg.abw-cfg.tol,b=cfg.abw+cfg.tol,ins=0,tot=0;
  Object.keys(kg).forEach(function(s){var v=kg[s]||0,z=SZ[s];if(!z||!z.mid||v<=0)return;tot+=v;
    var f=z.w>0?Math.max(0,Math.min(b,z.hi)-Math.max(a,z.lo))/z.w:(z.mid>=a&&z.mid<=b?1:0);ins+=v*f;});
  return tot?ins/tot:null;}
function hvPhi(x){if(x===Infinity)return 1;if(x===-Infinity)return 0;var t=1/(1+0.3275911*Math.abs(x)/Math.SQRT2),
  y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x/2);return x>=0?(1+y)/2:(1-y)/2;}
/* expected harvest KG per size: fish weights ~ Normal(ABW, CV × ABW), KG = fish share × size ABW */
function hvExpected(SZ,sizes,cfg,H){var sd=cfg.abw*cfg.cv/100,out={},w={},tot=0;
  sizes.forEach(function(s){var z=SZ[s];if(!z||!z.mid)return;var lo=z.openLo?-Infinity:z.lo,hi=z.openHi?Infinity:z.hi,pr;
    if(sd>0)pr=hvPhi((hi-cfg.abw)/sd)-hvPhi((lo-cfg.abw)/sd);else pr=cfg.abw>=lo&&cfg.abw<(hi===lo?hi+1e-9:hi)?1:0;
    w[s]=Math.max(0,pr)*z.mid;tot+=w[s];});
  sizes.forEach(function(s){out[s]=tot&&w[s]!=null?H*w[s]/tot:0;});return out;}
function hvCages(c){return c.multi&&Array.isArray(c.cages)?c.cages.map(function(g){return {name:String(g.name||"").trim()||"Cage",abw:+g.abw,kg:+g.kg,cv:isNumV(+g.cv)?+g.cv:+c.cv};}).filter(function(g){return isNumV(g.abw)&&g.abw>0&&isNumV(g.kg)&&g.kg>0;}):[];}
/* several cages with different ABW: the harvest plan is their mixture — ABW fish-weighted (or KG-weighted), SD from the
   spread inside each cage plus the spread between the cages; the cage volumes become shares of the HP-table volume when
   the tables cover the dates */
function hvMix(cages,H,days,volMode,weight){var K=cages.map(function(g){return volMode==="day"?g.kg*days:g.kg;}),tot=K.reduce(function(a,b){return a+b;},0),scale=H&&tot?H/tot:1;
  var items=cages.map(function(g,i){var kg=K[i]*scale,fish=kg*1000/g.abw;return {name:g.name,abw:g.abw,cv:g.cv,sd:g.abw*g.cv/100,kg:kg,fish:fish,share:(H||tot)?kg/(H||tot):0};});
  var sw=0,sx=0;items.forEach(function(it){var w=weight==="kg"?it.kg:it.fish;it.w=w;sw+=w;sx+=w*it.abw;});var mu=sw?sx/sw:null,vr=0;items.forEach(function(it){var d=it.abw-mu;vr+=it.w*(it.sd*it.sd+d*d);});
  var sd=sw?Math.sqrt(vr/sw):null;return {items:items,kg:H||tot,abw:mu,sd:sd,cv:mu?sd/mu:null};}
function hvCageBand(it,abw,tol){return it.sd>0?hvPhi((abw+tol-it.abw)/it.sd)-hvPhi((abw-tol-it.abw)/it.sd):(Math.abs(it.abw-abw)<=tol?1:0);}
function hvCompute(p,rows,opt){opt=opt||{};var c0=hvProd(p),c=c0,weight=hvCfg().weight,sl=opt.lite?null:slice(),plan=opt.lite?null:hvPlanKg(p,sl.from,sl.to),list=uniq(rows.map(function(r){return r.s;}));
  if(!opt.lite){if(plan)list=list.concat(Object.keys(plan.bySize));if(S.hvAct.some(function(r){return r.p===p;}))list=list.concat(hvPlanSizes(p));}
  var sizes=sortVals("s",uniq(list)),SZ=hvSizes(p,sizes),by={};
  sizes.forEach(function(s){by[s]={f:0,cdp:0,a:0,m:0};});rows.forEach(function(r){var b=by[r.s];b.f+=r.f;b.cdp+=r.cdp;b.a+=r.a;b.m+=r.m||0;});
  var days=uniq(rows.map(function(r){return r.d;})).length,cg=hvCages(c0),mix=cg.length?hvMix(cg,plan?plan.kg:null,days,c0.volMode,weight):null;
  if(mix)c=Object.assign({},c0,{abw:mix.abw,cv:mix.cv*100,cages:mix.items,base:c0}); // the effective harvest plan is the combined harvest
  var M={};HV_M.concat([["m","Monthly FC"]]).forEach(function(m){var kg={};sizes.forEach(function(s){kg[s]=by[s][m[0]];});var d=hvDist(kg,SZ,weight);d.inBand=hvInBand(kg,SZ,c);d.bySize=kg;M[m[0]]=d;});
  var H=plan?plan.kg:mix?mix.kg:(c.volMode==="day"?(+c.vol||0)*days:(+c.vol||0)),sd=c.abw*c.cv/100,hv;
  if(mix){var ins=0;mix.items.forEach(function(it){it.inBand=hvCageBand(it,mix.abw,c.tol);ins+=it.kg*it.inBand;});hv={kg:H,abw:mix.abw,sd:mix.sd,cv:mix.cv,inBand:H?ins/H:null,source:plan?"plan":"cages",cages:mix.items};
    if(plan)hv.bySize=plan.bySize;else{hv.bySize={};sizes.forEach(function(s){hv.bySize[s]=0;});mix.items.forEach(function(it){var e=hvExpected(SZ,sizes,{abw:it.abw,cv:it.cv},it.kg);sizes.forEach(function(s){hv.bySize[s]+=e[s]||0;});});}}
  else{hv={kg:H,abw:c.abw,sd:sd,cv:c.cv/100,inBand:sd>0?hvPhi(c.tol/sd)-hvPhi(-c.tol/sd):1,source:plan?"plan":"input"};hv.bySize=plan?plan.bySize:hvExpected(SZ,sizes,c,H);}
  var unsized=sizes.filter(function(s){return !SZ[s].mid;}),act=opt.lite?null:hvActStats(p,sl.from,sl.to,SZ,sizes.filter(function(s){return SZ[s].mid;}),weight,c);
  return {p:p,cfg:c,weight:weight,sizes:sizes,SZ:SZ,M:M,hv:hv,act:act,plan:plan,days:days,unsized:unsized,unsizedKg:unsized.reduce(function(a,s){return a+by[s].a+by[s].f;},0)};}
function fmtG(v){return v==null||!isFinite(v)?"—":Math.round(v).toLocaleString("en-US")+" g";}
function hvAbwStatus(x,c){if(x==null)return '<span class="vnote" style="margin:0">—</span>';var d=x-c.abw;
  return Math.abs(d)<=c.tol?'<span style="color:var(--good);font-weight:600">Within ±'+fmtKg(c.tol)+' g</span>':'<span style="color:var(--bad);font-weight:600">'+(d>0?"Above":"Below")+' by '+fmtKg(Math.abs(d)-c.tol)+' g</span>';}
function hvDevPct(x,h){return h>0&&x!=null?(x-h)/h:null;}
function hvSignedPct(v){return v==null?"—":'<span style="color:'+(Math.abs(v)<=0.05?"var(--good)":v<0?"var(--bad)":"var(--warn)")+'">'+fmtSigned(v)+'</span>';}
function hvPP(now,was){return now==null||was==null?"—":'<span title="'+esc(rateChgTip(now,was))+'">'+relChg(now,was)+'</span>';} // the CV against the harvest's: the relative change, the difference on hover

var HV_TABS=[["kpi","KPIs & curves"],["plan","Weekly harvest plan (HP)"],["actual","Actual harvest"]];
function pgHarvest(el){
  var sl=slice();if(!sl.rows.length)return noData(el,"Harvest Plan");
  var tab=S.hv.tab,prods=sortVals("p",uniq(sl.rows.map(function(r){return r.p;}))),act=hvActive(sl),H=hvCfg(),canSave=can("formulas");
  var head=pageHead("Harvest Plan",sl,null,!act.length?"Tick a product to compare its harvest with the orders":{kpi:"Harvest plan and actual harvest vs Daily FC, CDP and Dispatch — ABW, volume and CV",plan:"Weekly harvest plan: HP against the sales forecast, with the floor balance",actual:"Actual harvest received, merged into the dashboard sizes"}[tab]);
  var ctl='<div class="frow" data-html2canvas-ignore="true" style="align-items:flex-end"><div class="fld"><label>Activate for</label><div style="display:flex;gap:14px;flex-wrap:wrap">'+
    prods.map(function(p){return '<label class="chk"><input type="checkbox" data-hvon="'+esc(p)+'"'+(hvProd(p).on?' checked':'')+'> '+esc(p)+'</label>';}).join("")+'</div></div>'+
    '<div class="fld"><label>ABW from</label><select id="hvW"><option value="fish"'+(H.weight==="fish"?' selected':'')+'>Fish count (biomass ÷ number of fish)</option><option value="kg"'+(H.weight==="kg"?' selected':'')+'>KG-weighted size midpoints</option></select></div></div>';
  var h=head+'<div class="frow" data-html2canvas-ignore="true" style="margin:0 0 12px">'+anSeg("hvtab",HV_TABS,tab)+'</div>';
  if(tab!=="kpi"){el.innerHTML=h+'<div class="grid">'+visual(12,"Products","",ctl,"")+'</div><div id="hvBody"></div>';hvWireTop(el);
    (tab==="plan"?hvPlanTab:hvActualTab)(document.getElementById("hvBody"),sl,act);return;}
  var inputs=act.map(function(p){var c=hvProd(p),pk=hvPlanKg(p,sl.from,sl.to);return '<div class="filecard" data-hvp="'+esc(p)+'"><h4>'+esc(p)+' — harvest plan</h4><div class="frow">'+
    '<div class="fld"><label>Harvest Plan ABW (g)</label><input type="number" min="1" step="10" data-hv="abw" value="'+c.abw+'"></div>'+
    '<div class="fld"><label>Acceptance ± (g)</label><input type="number" min="0" step="10" data-hv="tol" value="'+c.tol+'"></div>'+
    '<div class="fld"><label>Harvest volume (KG)'+(pk?' — HP tables in use':'')+'</label><input type="number" min="0" step="100" data-hv="vol" value="'+c.vol+'"'+(pk?' title="The weekly HP tables cover these dates, so their '+fmtKg(pk.kg)+' KG is used instead"':'')+'></div>'+
    '<div class="fld"><label>Volume is</label><select data-hv="volMode"><option value="day"'+(c.volMode==="day"?' selected':'')+'>per day</option><option value="period"'+(c.volMode==="period"?' selected':'')+'>for the selected dates</option></select></div>'+
    '<div class="fld"><label>Harvest CV (%)</label><input type="number" min="0" max="100" step="0.5" data-hv="cv" value="'+c.cv+'"></div>'+
    '<button class="btn" type="button" data-hvsz="'+esc(p)+'">Size ranges…</button></div>'+hvCagesHtml(p,c)+'</div>';}).join("");
  h+='<div class="grid">'+visual(12,"Harvest tool","",ctl+inputs+(act.length?'<div class="frow" data-html2canvas-ignore="true"><button class="btn pri" type="button" id="hvApply">Apply</button><span class="vnote" style="margin:0">'+(canSave?"Saved with the dashboard's settings.":"Your role can try values here; they aren't saved.")+'</span></div>':''),
    note("Each size is read as a weight range — 400/600 means 400 to 600 g, so its ABW is 500 g; 800/1000 is 900 g. “Below …” and “… +” sizes borrow the width of the next range. When the weekly HP tables cover the selected dates, the harvest plan volume and its split by size come from them; otherwise from the volume typed here."));
  var R=act.map(function(p){return hvCompute(p,sl.rows.filter(function(r){return r.p===p;}));});
  R.forEach(function(x,i){h+=hvSection(x,i,sl);});
  if(!act.length)h+=visual(12,"Not active","",emptyBox("Tick <b>Lumora</b> (or another product whose sizes are weight ranges) under <b>Activate for</b>."),"");
  el.innerHTML=h+'</div>';
  R.forEach(function(x,i){hvCharts(x,i,sl);});
  hvWireTop(el);
  var ap=document.getElementById("hvApply");if(ap)ap.addEventListener("click",function(){var bad=null;
    el.querySelectorAll("[data-hvp]").forEach(function(card){var c=hvProd(card.getAttribute("data-hvp")),p=card.getAttribute("data-hvp"),mu=card.querySelector("[data-hvmulti]");
      if(mu){c.multi=mu.checked;var cg=[];card.querySelectorAll("tr[data-hvcg]").forEach(function(tr){var g=function(k){var i=tr.querySelector('[data-hvc="'+k+'"]');return i?i.value:"";},abw=parseFloat(g("abw")),kg=parseFloat(g("kg")),cv=parseFloat(g("cv")),nm=g("name").trim();
          if(!nm&&!isFinite(abw)&&!isFinite(kg))return;if(!(abw>0)||!(kg>=0)||(isFinite(cv)&&(cv<0||cv>100))){bad=bad||"Check the cages for "+p+" (ABW above 0, volume 0 or more, CV 0–100).";return;}cg.push({name:nm||("Cage "+(cg.length+1)),abw:abw,kg:kg,cv:isFinite(cv)?cv:c.cv});});
        c.cages=cg;if(c.multi&&!cg.some(function(g){return g.kg>0;}))bad=bad||"Give at least one cage a volume for "+p+", or untick “several cages”.";}
      card.querySelectorAll("[data-hv]").forEach(function(i){var k=i.getAttribute("data-hv");
      if(k==="volMode"){c.volMode=i.value;return;}var v=parseFloat(i.value);if(!isFinite(v)||v<0||(k==="abw"&&v<=0)||(k==="cv"&&v>100)){bad=bad||"Check "+k+" for "+card.getAttribute("data-hvp")+".";return;}c[k]=v;});});
    if(bad){toast(bad,true);return;}hvSave(true);});
  el.querySelectorAll("[data-hvsz]").forEach(function(b){b.addEventListener("click",function(){hvSizeModal(b.getAttribute("data-hvsz"),sl);});});
  hvWireCages(el);
  el.querySelectorAll("[data-hvg]").forEach(function(s){s.addEventListener("change",function(){lsSet("of_hv_group",s.value);renderPage(true);});});
  el.querySelectorAll("[data-hvcv]").forEach(function(cb){cb.addEventListener("change",function(){var o=hvCurveOn();o[cb.getAttribute("data-hvcv")]=cb.checked?1:0;lsSet("of_hv_curves",o);renderPage(true);});});
  el.querySelectorAll("[data-hvcvm]").forEach(function(s){s.addEventListener("change",function(){lsSet("of_hv_cvm",s.value);renderPage(true);});});
}
function hvWireTop(el){var H=hvCfg();
  el.querySelectorAll('[data-anseg="hvtab"]').forEach(function(b){b.addEventListener("click",function(){S.hv.tab=b.getAttribute("data-v");S.hv.edit=null;S.hv.draft=null;renderPage();});});
  el.querySelectorAll("[data-hvon]").forEach(function(cb){cb.addEventListener("change",function(){hvProd(cb.getAttribute("data-hvon")).on=cb.checked;hvSave();});});
  var w=document.getElementById("hvW");if(w)w.addEventListener("change",function(){H.weight=w.value;hvSave();});}
var HV_CURVES=[["hp","Harvest Plan"],["act","Actual harvest"],["a","Dispatch"],["f","Daily FC"],["cdp","CDP"],["m","Monthly FC"]];
function hvCurveOn(){var o=lsGet("of_hv_curves",null)||{};HV_CURVES.forEach(function(c){if(o[c[0]]===undefined)o[c[0]]=1;});return o;}
function hvColors(){var t=theme(),ab=isAbyss();return {hp:ab?"#B57D12":"#D97706",act:ab?"#0A7D5A":"#0D9488",a:t.disp,f:t.dfc,cdp:t.cdp,m:t.sub};} // Harvest Plan amber, actual harvest teal (deep green in Dune) — no pink
function hvSave(msg){if(can("formulas"))saveSettings().then(function(){if(msg)toast("Harvest plan saved.");}).catch(function(){});else if(msg)toast("Applied for this session.");renderPage(true);}
function hvSizeModal(p,sl){var rows=sl.rows.filter(function(r){return r.p===p;}),sizes=sortVals("s",uniq(rows.map(function(r){return r.s;}))),SZ=hvSizes(p,sizes);
  var b='<div class="vnote" style="margin-top:0">Min and max are the weight range of each size in grams; ABW is their midpoint unless you type one. Leave a size blank (e.g. Mixed) to keep it out of ABW and CV — its KG still counts in volume.</div><div class="tblwrap" style="max-height:55vh"><table class="mx"><thead><tr><th>HO/WR Size</th><th>Min g</th><th>Max g</th><th>ABW g</th></tr></thead><tbody>'+
    sizes.map(function(s){var z=SZ[s],r=function(v){return v==null?"":Math.round(v);};return '<tr><td style="text-align:left">'+esc(s)+'</td><td><input type="number" min="0" data-szk="lo" data-sz="'+esc(s)+'" value="'+r(z.lo)+'" style="width:90px"></td><td><input type="number" min="0" data-szk="hi" data-sz="'+esc(s)+'" value="'+r(z.hi)+'" style="width:90px"></td><td><input type="number" min="0" data-szk="abw" data-sz="'+esc(s)+'" placeholder="'+r(z.lo!=null&&z.hi!=null?(z.lo+z.hi)/2:null)+'" value="'+(isNumV((hvProd(p).sizes[s]||{}).abw)?hvProd(p).sizes[s].abw:"")+'" style="width:90px"></td></tr>';}).join("")+'</tbody></table></div>';
  modal(p+" — size ranges",b,[{label:"Reset to automatic",onClick:function(){hvProd(p).sizes={};hvSave(true);}},{label:"Cancel"},{label:"Save ranges",pri:true,onClick:function(back){var c=hvProd(p),o={},keep=c.sizes;
    c.sizes={};var base=hvSizes(p,sizes);c.sizes=keep; // automatic ranges: only values that differ are stored
    sizes.forEach(function(s){var g=function(k){var i=back.querySelector('[data-sz="'+CSS.escape(s)+'"][data-szk="'+k+'"]'),v=i&&i.value!==""?parseFloat(i.value):null;return isNumV(v)?v:null;};
      var lo=g("lo"),hi=g("hi"),ab=g("abw"),e={};if(lo!=null&&lo!==Math.round(base[s].lo==null?-1:base[s].lo))e.lo=lo;if(hi!=null&&hi!==Math.round(base[s].hi==null?-1:base[s].hi))e.hi=hi;if(ab!=null)e.abw=ab;
      if(lo==null&&hi==null&&ab==null&&base[s].mid)e.abw=0;if(Object.keys(e).length)o[s]=e;});
    c.sizes=o;hvSave(true);}}],false);}
function hvSection(x,i,sl){var c=x.cfg,hv=x.hv,M=x.M,act=x.act,t=x.p,tol=c.tol;
  var rows=[["Harvest Plan"+(hv.source==="plan"?" (HP tables)":"")+(hv.cages?" — "+hv.cages.length+" cages":""),hv.kg,hv.abw,hv.cv,hv.inBand,true]].concat(hv.cages?hv.cages.map(function(g){return ["↳ "+g.name+" · CV "+fmtPct(g.cv/100,0),g.kg,g.abw,g.cv/100,g.inBand,false,true];}):[]).concat(act?[["Actual harvest",act.kg,act.abw,act.cv,act.inBand,false]]:[]).concat(HV_M.map(function(m){var d=M[m[0]];return [m[1],d.kg,d.abw,d.cv,d.inBand,false];}));
  var tb='<div class="tblwrap"><table class="mx"><thead><tr><th>Source</th><th>Volume KG</th><th>Volume vs harvest plan</th><th>ABW</th><th>ABW vs harvest</th><th>Acceptance '+fmtKg(c.abw-tol)+'–'+fmtKg(c.abw+tol)+' g</th><th>CV</th><th>CV vs harvest</th><th>KG within acceptance</th></tr></thead><tbody>'+
    rows.map(function(r){return '<tr'+(r[5]?' style="font-weight:600"':r[6]?' class="hvcage"':'')+'><td style="text-align:left">'+esc(r[0])+'</td><td>'+(r[5]&&!hv.kg?'<span class="vnote" style="margin:0">enter a volume or HP table</span>':fmtKg(r[1]))+'</td><td>'+(r[5]?"—":r[6]?fmtPct(hv.kg?r[1]/hv.kg:null,0)+" of the plan":hvSignedPct(hvDevPct(r[1],hv.kg)))+'</td><td>'+fmtG(r[2])+'</td><td>'+(r[5]?"—":(r[2]==null?"—":(r[2]-c.abw>=0?"+":"−")+fmtKg(Math.abs(r[2]-c.abw))+" g ("+fmtSigned((r[2]-c.abw)/c.abw)+")"))+'</td><td>'+(r[5]?"Target":hvAbwStatus(r[2],c))+'</td><td>'+fmtPct(r[3],1)+'</td><td>'+(r[5]?"—":hvPP(r[3],hv.cv))+'</td><td>'+fmtPct(r[4],0)+'</td></tr>';}).join("")+'</tbody></table></div>';
  var d=M.a,kp='<div class="kpis">'+(act?kpiCard("ABW actual harvest",fmtG(act.abw),hvAbwStatus(act.abw,c),act.lots+" lot(s), "+fmtKg(act.pcs)+" pieces"):"")+kpiCard("ABW dispatch",fmtG(d.abw),hvAbwStatus(d.abw,c),"Harvest "+fmtG(c.abw)+" ± "+tol+" g")+(act?"":kpiCard("ABW Daily FC",fmtG(M.f.abw),hvAbwStatus(M.f.abw,c),""))+
    (act?kpiCard("Actual vs plan volume",hv.kg?hvSignedPct(hvDevPct(act.kg,hv.kg)):"—",fmtKg(act.kg)+(hv.kg?" vs "+fmtKg(hv.kg):"")+" KG",""):"")+
    kpiCard("Volume dispatch vs plan",hv.kg?hvSignedPct(hvDevPct(d.kg,hv.kg)):"—",hv.kg?fmtKg(d.kg)+" vs "+fmtKg(hv.kg)+" KG":"Enter a harvest volume","")+kpiCard("CV dispatch",fmtPct(d.cv,1),"Harvest "+fmtPct(hv.cv,1)+" · "+relChg(d.cv,hv.cv)+(act?" · actual "+fmtPct(act.cv,1):""),"")+'</div>';
  var gk=lsGet("of_hv_group","s"),gopts=[["s","HO/WR Size"],["ch","Channel"],["c","Category"],["rg","Region"],["dp","Depot"]].concat(imUsed().map(function(a){return [a.key,a.label];}));if(!gopts.some(function(o){return o[0]===gk;}))gk="s";
  var gsel='<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:6px"><div class="fld"><label>Break down by</label><select data-hvg>'+gopts.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===gk?' selected':'')+'>'+esc(o[1])+'</option>';}).join("")+'</select></div></div>';
  var basis=x.weight==="kg"?"KG-weighted midpoints":"fish count: biomass ÷ number of fish";
  var on=hvCurveOn(),mode=lsGet("of_hv_cvm","kg"),cctl='<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:6px;align-items:center">'+HV_CURVES.map(function(cv){return '<label class="chk"><input type="checkbox" data-hvcv="'+cv[0]+'"'+(on[cv[0]]?' checked':'')+'> '+cv[1]+'</label>';}).join("")+(hv.cages&&hv.source!=="plan"?'<label class="chk"><input type="checkbox" data-hvcv="cg"'+(on.cg!==0?' checked':'')+'> Each cage</label>':'')+
    '<div class="fld" style="margin-left:auto"><label>Show</label><select data-hvcvm><option value="kg"'+(mode!=="pct"?' selected':'')+'>KG</option><option value="pct"'+(mode==="pct"?' selected':'')+'>% of each total (shape)</option></select></div></div>';
  return '<div class="span12" style="grid-column:1/-1"><h3 style="margin:14px 0 2px">'+esc(t)+' · harvest '+fmtG(c.abw)+(hv.cages?' from '+hv.cages.length+' cages':'')+' ± '+tol+' g'+(hv.kg?' · '+fmtKg(hv.kg)+' KG planned':'')+(act?' · '+fmtKg(act.kg)+' KG received':'')+' · CV '+fmtPct(hv.cv,1)+'</h3></div>'+
    '<div class="span12" style="grid-column:1/-1">'+kp+'</div>'+
    visual(12,"KPI summary — harvest vs Daily FC, CDP and Dispatch",metaFor(sl),tb,note("ABW basis: "+basis+(act?"; actual harvest ABW = weight ÷ pieces of the graded lots":"")+". Harvest plan volume "+(hv.source==="plan"?"from the weekly HP tables ("+x.plan.days+" harvest day(s) in view)"+(hv.cages?", split over the cages in the ratio of their volumes":""):hv.source==="cages"?"= the cages' volumes added up"+(c.volMode==="day"?" (per day × "+x.days+" day(s) in view)":""):(c.volMode==="day"?"= "+fmtKg(c.vol)+" KG per day × "+x.days+" day(s) in view":"typed for the selected dates"))+"."+(hv.cages?" Combined harvest of "+hv.cages.map(function(g){return g.name+" "+fmtG(g.abw)+" × "+fmtKg(g.kg)+" KG (CV "+fmtPct(g.cv/100,0)+")";}).join(", ")+" — the plan ABW and CV are those of the mixture ("+(x.weight==="kg"?"KG":"fish-count")+"-weighted); the acceptance range sits around the mixture ABW.":"")+(x.unsized.length?" Not in ABW/CV (no weight range): "+x.unsized.join(", ")+" — "+fmtKg(x.unsizedKg)+" KG of Daily FC + Dispatch.":"")+(act&&act.unmatchedKg?" "+fmtKg(act.unmatchedKg)+" KG of actual harvest has no matching size.":"")))+
    visual(4,"KPI-1 · ABW vs harvest",metaFor(sl),canvas("hvA"+i),note("Shaded band = acceptance (target) range "+fmtKg(c.abw-tol)+"–"+fmtKg(c.abw+tol)+" g. Bars outside it are red."),["hvA"+i])+
    visual(4,"KPI-2 · Volume vs harvest plan",metaFor(sl),canvas("hvV"+i),note(hv.kg?"Dots = deviation from the harvest plan volume (right axis).":"Enter a harvest volume or HP table to see the deviation."),["hvV"+i])+
    visual(4,"KPI-3 · CV (coefficient of variation)",metaFor(sl),canvas("hvC"+i),note("CV = standard deviation ÷ ABW. Lower = more uniform sizes."),["hvC"+i])+
    visual(12,"Size curve — harvest plan, actual harvest, Dispatch, Daily FC, CDP and Monthly FC",metaFor(sl),cctl+canvas("hvS"+i,"tall"),note((hv.source==="plan"?"Harvest plan by size from the weekly HP tables.":"Harvest plan by size assumes fish weights spread normally around the harvest ABW with the harvest CV.")+" Actual harvest: graded sizes merged into these ranges. Choose the curves above; “% of each total” compares the shapes."),["hvS"+i])+
    visual(12,"Daily curve — volume per day",metaFor(sl),canvas("hvD"+i),note("Same curves per day. Harvest plan per day comes from the HP tables when they cover the dates."),["hvD"+i])+
    visual(12,"ABW by day",metaFor(sl),canvas("hvT"+i),note("Shaded band = acceptance (target) range; dotted line = Harvest Plan ABW."),["hvT"+i])+
    visual(12,"Harvest KPIs by "+lcLbl(gopts.filter(function(o){return o[0]===gk;})[0][1]),metaFor(sl),gsel+hvGroupTable(x,sl.rows.filter(function(r){return r.p===x.p;}),gk),"")+
    (act&&act.byPond&&(act.byPond.length>1||hv.cages)?visual(12,"Actual harvest by pond / cage",metaFor(sl),hvPondTable(x),note("ABW per pond = weight ÷ pieces of its graded lots"+(hv.cages?"; the closest planned cage is matched by ABW":"")+".")):"");}
/* the harvest tool: several cages with their own ABW, volume and CV */
function hvCagesHtml(p,c){var cg=Array.isArray(c.cages)?c.cages:[],rows=cg.length?cg:[{},{}];
  var v=function(x){return x===undefined||x===null||x===""?"":x;};
  var tr=function(g,i){return '<tr data-hvcg><td><input type="text" data-hvc="name" value="'+esc(g.name||"")+'" placeholder="Cage '+(i+1)+'"></td><td><input type="number" min="1" step="10" data-hvc="abw" value="'+v(g.abw)+'"></td><td><input type="number" min="0" step="100" data-hvc="kg" value="'+v(g.kg)+'"></td><td><input type="number" min="0" max="100" step="0.5" data-hvc="cv" value="'+v(g.cv)+'" placeholder="'+c.cv+'"></td><td><button type="button" class="btn" data-hvcgdel title="Remove this cage">×</button></td></tr>';};
  return '<div class="hvcg"><label class="chk"><input type="checkbox" data-hvmulti'+(c.multi?' checked':'')+'> <b>Harvest from several cages</b> with different ABW (2, 3 or more)</label>'+
    '<div class="hvcgt" style="display:'+(c.multi?"block":"none")+'"><div class="tblwrap"><table class="mx"><thead><tr><th style="text-align:left">Cage</th><th>ABW (g)</th><th>Volume (KG)</th><th>CV (%)</th><th></th></tr></thead><tbody>'+rows.map(tr).join("")+'</tbody></table></div>'+
    '<div class="frow" style="align-items:center;margin-top:6px"><button type="button" class="btn" data-hvcgadd>+ Add cage</button><span class="vnote" style="margin:0">Volume follows “Volume is” above (per day or for the selected dates); with HP tables in view the volumes act as shares. The single ABW, volume and CV above are not used while this is on — the plan becomes the combined harvest.</span></div></div></div>';}
function hvWireCages(el){el.querySelectorAll("[data-hvmulti]").forEach(function(cb){cb.addEventListener("change",function(){var card=cb.closest("[data-hvp]");card.querySelector(".hvcgt").style.display=cb.checked?"block":"none";card.querySelectorAll('[data-hv="abw"],[data-hv="vol"],[data-hv="cv"]').forEach(function(i){i.style.opacity=cb.checked?".45":"";});});if(cb.checked)cb.dispatchEvent(new Event("change"));});
  el.querySelectorAll("[data-hvcgadd]").forEach(function(b){b.addEventListener("click",function(){var tb=b.closest(".hvcgt").querySelector("tbody"),n=tb.querySelectorAll("tr").length,tr=document.createElement("tr");tr.setAttribute("data-hvcg","");
    tr.innerHTML='<td><input type="text" data-hvc="name" value="" placeholder="Cage '+(n+1)+'"></td><td><input type="number" min="1" step="10" data-hvc="abw" value=""></td><td><input type="number" min="0" step="100" data-hvc="kg" value=""></td><td><input type="number" min="0" max="100" step="0.5" data-hvc="cv" value=""></td><td><button type="button" class="btn" data-hvcgdel title="Remove this cage">×</button></td>';
    tb.appendChild(tr);tr.querySelector("[data-hvcgdel]").addEventListener("click",function(){tr.remove();});tr.querySelector("input").focus();});});
  el.querySelectorAll("[data-hvcgdel]").forEach(function(b){b.addEventListener("click",function(){b.closest("tr").remove();});});}
function hvPondTable(x){var act=x.act,c=x.cfg,hv=x.hv;
  return '<div class="tblwrap"><table class="mx"><thead><tr><th style="text-align:left">Pond / cage</th><th>Lots</th><th>Received KG</th><th>Pieces</th><th>Share</th><th>ABW</th><th>vs harvest ABW</th>'+(hv.cages?'<th>Closest planned cage</th>':'')+'</tr></thead><tbody>'+
    act.byPond.map(function(q){var near=null;if(hv.cages)hv.cages.forEach(function(g){var d=Math.abs(g.abw-(q.abw||0));if(!near||d<near.d)near={g:g,d:d};});
      return '<tr><td style="text-align:left">'+esc(q.name)+'</td><td>'+q.lots+'</td><td>'+fmtKg(q.kg)+'</td><td>'+fmtKg(q.pcs)+'</td><td>'+fmtPct(act.kg?q.kg/act.kg:null,0)+'</td><td>'+fmtG(q.abw)+'</td><td>'+hvAbwStatus(q.abw,c)+'</td>'+(hv.cages?'<td>'+(near&&q.abw!=null?esc(near.g.name)+" ("+fmtG(near.g.abw)+", "+(q.abw-near.g.abw>=0?"+":"−")+fmtKg(Math.abs(q.abw-near.g.abw))+" g)":"—")+'</td>':'')+'</tr>';}).join("")+'</tbody></table></div>';}
function hvGroupTable(x,rows,dim){var c=x.cfg,hv=x.hv,SZ=x.SZ;
  if(dim==="s"){var act=x.act;return '<div class="tblwrap"><table class="mx"><thead><tr><th>HO/WR Size</th><th>Range</th><th>ABW</th><th>In acceptance</th><th>Harvest Plan KG'+(hv.source==="plan"?"":" (expected)")+'</th>'+(act?'<th>Actual harvest KG</th><th>Actual vs plan</th>':'')+'<th>Daily FC</th><th>CDP</th><th>Dispatch</th><th>Dispatch − plan</th><th>Dispatch vs plan</th></tr></thead><tbody>'+
    x.sizes.map(function(s){var z=SZ[s],e=hv.bySize[s]||0,a=x.M.a.bySize[s]||0,ak=act?(act.bySize[s]||0):0,inb=z.mid&&z.hi!=null&&z.lo!=null&&z.hi>=c.abw-c.tol&&z.lo<=c.abw+c.tol,big=hv.kg&&z.mid&&e>=Math.max(1,hv.kg*0.005);
      return '<tr><td style="text-align:left">'+esc(s)+'</td><td>'+(z.lo!=null&&z.hi!=null?fmtKg(z.lo)+"–"+fmtKg(z.hi)+" g":"—")+'</td><td>'+fmtG(z.mid)+'</td><td>'+(z.mid?(inb?'<span style="color:var(--good)">Yes</span>':"No"):"—")+'</td><td>'+(hv.kg?fmtKg(e):"—")+'</td>'+
        (act?'<td>'+(z.mid?fmtKg(ak):"—")+'</td><td>'+(big?hvSignedPct(hvDevPct(ak,e)):"—")+'</td>':'')+'<td>'+fmtKg(x.M.f.bySize[s])+'</td><td>'+fmtKg(x.M.cdp.bySize[s])+'</td><td>'+fmtKg(a)+'</td><td>'+(hv.kg&&z.mid?fmtKg(a-e):"—")+'</td><td>'+(big?hvSignedPct(hvDevPct(a,e)):(hv.kg&&z.mid?'<span class="vnote" style="margin:0" title="Less than 0.5% of the harvest plan is in this size">little harvest</span>':"—"))+'</td></tr>';}).join("")+'</tbody></table></div>';}
  var keys=sortVals(dim,uniq(rows.map(function(r){return r[dim]||"(blank)";})));
  return '<div class="tblwrap"><table class="mx"><thead><tr><th>'+esc(DIMS[dim]||(imAttr(dim)||{}).label||dim)+'</th><th>Daily FC KG</th><th>CDP KG</th><th>Dispatch KG</th><th>ABW Daily FC</th><th>ABW CDP</th><th>ABW Dispatch</th><th>Dispatch vs harvest ABW</th><th>CV Daily FC</th><th>CV CDP</th><th>CV Dispatch</th></tr></thead><tbody>'+
    keys.map(function(k){var g=hvCompute(x.p,rows.filter(function(r){return (r[dim]||"(blank)")===k;}),{lite:true}),M=g.M;
      return '<tr><td style="text-align:left">'+esc(k)+'</td><td>'+fmtKg(M.f.kg)+'</td><td>'+fmtKg(M.cdp.kg)+'</td><td>'+fmtKg(M.a.kg)+'</td><td>'+fmtG(M.f.abw)+'</td><td>'+fmtG(M.cdp.abw)+'</td><td>'+fmtG(M.a.abw)+'</td><td>'+hvAbwStatus(M.a.abw,c)+'</td><td>'+fmtPct(M.f.cv,1)+'</td><td>'+fmtPct(M.cdp.cv,1)+'</td><td>'+fmtPct(M.a.cv,1)+'</td></tr>';}).join("")+'</tbody></table></div>';}
function hvCharts(x,i,sl){var t=theme(),C=hvColors(),c=x.cfg,hv=x.hv,M=x.M,act=x.act;
  var S5=[["hp","Harvest Plan"]].concat(act?[["act","Actual harvest"]]:[]).concat([["f","Daily FC"],["cdp","CDP"],["a","Dispatch"]]),L=S5.map(function(z){return z[1];}),col=S5.map(function(z){return C[z[0]];});
  var val=function(k,f){return k==="hp"?f(hv):k==="act"?f(act):f(M[k]);};
  function gOpts(id,unit){var o=baseOpts({id:id,legend:false});o.scales.y.beginAtZero=unit!=="g";o.scales.y.ticks.callback=function(v){return unit==="g"?fmtKg(v)+" g":fmtShort(v);};
    o.plugins.tooltip.callbacks.label=function(ctx){var v=ctx.raw;return " "+ctx.dataset.label+": "+(v==null?"—":unit==="g"?fmtG(v):fmtKg(v)+" KG");};
    o.plugins.datalabels.formatter=function(v){return unit==="g"?Math.round(v).toLocaleString("en-US"):fmtShort(v);};return o;}
  var CG=hv.cages||[],abw=S5.map(function(z){return val(z[0],function(d){return d.abw;});}).concat(CG.map(function(g){return g.abw;})),LA=L.concat(CG.map(function(g){return g.name;})),lo=c.abw-c.tol,hi=c.abw+c.tol;
  var oA=gOpts("hvA"+i,"g");var mn=Math.min.apply(null,abw.filter(isNumV).concat([lo])),mx=Math.max.apply(null,abw.filter(isNumV).concat([hi]));oA.scales.y.suggestedMin=Math.max(0,mn-(mx-mn)*0.4);oA.scales.y.suggestedMax=mx+(mx-mn)*0.15;
  mk("hvA"+i,{type:"bar",plugins:[hvBand(lo,hi)],data:{labels:LA,datasets:[
    {label:"ABW",data:abw,backgroundColor:abw.map(function(v,k){return k===0?col[0]:k>=S5.length?hvRgba(C.hp,.5):(v!=null&&Math.abs(v-c.abw)<=c.tol?col[k]:t.bad);}),order:1}]},options:oA});
  var vol=S5.map(function(z){return z[0]==="hp"?(hv.kg||null):val(z[0],function(d){return d.kg;});}),oV=gOpts("hvV"+i,"kg");oV.scales.y2={position:"right",grid:{display:false},ticks:{color:t.sub,font:{size:11},callback:function(v){return v+"%";}},border:{display:false}};
  var tl=oV.plugins.tooltip.callbacks.label;oV.plugins.tooltip.callbacks.label=function(ctx){return ctx.dataset.yAxisID==="y2"?" vs harvest plan: "+(ctx.raw==null?"—":(ctx.raw>0?"+":"")+ctx.raw+"%"):tl(ctx);};
  oV.plugins.datalabels.formatter=function(v,ctx){return ctx.dataset.yAxisID==="y2"?(v>0?"+":"")+v+"%":fmtShort(v);};
  mk("hvV"+i,{type:"bar",data:{labels:L,datasets:[{type:"line",label:"Deviation",yAxisID:"y2",data:vol.map(function(v,k){return k&&hv.kg?pctv(hvDevPct(v,hv.kg)):null;}),borderColor:t.ink,backgroundColor:t.ink,pointRadius:4,showLine:false,order:0},
    {label:"Volume",data:vol,backgroundColor:col,order:1}]},options:oV});
  var cv=S5.map(function(z){return pctv(val(z[0],function(d){return d.cv;}));}),oC=baseOpts({id:"hvC"+i,pct:true,legend:false});
  mk("hvC"+i,{type:"bar",data:{labels:L,datasets:[{type:"line",label:"Harvest CV",data:L.map(function(){return pctv(hv.cv);}),borderColor:C.hp,borderDash:[2,3],pointRadius:0,datalabels:{display:function(c){return labelsOn("hvC"+i)&&c.dataIndex===c.dataset.data.length-1?"auto":false;},align:"top"},order:0},{label:"CV",data:cv,backgroundColor:col,order:1}]},options:oC});
  /* curves: by size and by day, with the chosen series */
  var on=hvCurveOn(),pct=lsGet("of_hv_cvm","kg")==="pct",sized=x.sizes.filter(function(s){return x.SZ[s].mid;});
  function series(k){if(k==="hp")return hv.kg?{size:hv.bySize,day:x.plan?x.plan.byDay:null}:null;if(k==="act")return act?{size:act.bySize,day:act.byDay}:null;return {size:M[k].bySize,day:null,k:k};}
  var rows=sl.rows.filter(function(r){return r.p===x.p;}),byD={};rows.forEach(function(r){var b=byD[r.d]||(byD[r.d]={f:0,cdp:0,a:0,m:0});b.f+=r.f;b.cdp+=r.cdp;b.a+=r.a;b.m+=r.m||0;});
  var dset={};Object.keys(byD).forEach(function(d){dset[d]=1;});if(x.plan)Object.keys(x.plan.byDay).forEach(function(d){dset[d]=1;});if(act)Object.keys(act.byDay).forEach(function(d){dset[d]=1;});
  var dates=Object.keys(dset).sort();
  function ds(lbl,data,color,dash){return {label:lbl,data:data,borderColor:color,backgroundColor:color,borderDash:dash||[],borderWidth:2,pointRadius:2.5,tension:.4,fill:false,spanGaps:true};}
  function scale(arr){if(!pct)return arr;var tot=arr.reduce(function(a,v){return a+(v||0);},0);return tot?arr.map(function(v){return v==null?null:Math.round(v/tot*1000)/10;}):arr;}
  var dsS=[],dsD=[];HV_CURVES.forEach(function(cv){var k=cv[0];if(!on[k])return;var sr=series(k);if(!sr)return;
    var sz=sized.map(function(s){return sr.size[s]||0;});if(k==="m"&&!sz.some(function(v){return v;}))return;
    dsS.push(ds(cv[1],scale(sz),C[k],k==="m"?[6,4]:null));
    var dy=dates.map(function(d){return sr.k?(byD[d]?byD[d][k]:null):(sr.day?(sr.day[d]||null):null);});if(dy.some(function(v){return v;}))dsD.push(ds(cv[1],scale(dy),C[k],k==="m"?[6,4]:null));});
  if(on.cg!==0&&hv.cages&&hv.source!=="plan"){var dashes=[[6,3],[2,3],[8,3,2,3],[4,4],[10,4],[1,3]];hv.cages.forEach(function(g,j){var e=hvExpected(x.SZ,sized,{abw:g.abw,cv:g.cv},g.kg);dsS.push(ds(g.name+" ("+fmtG(g.abw)+")",scale(sized.map(function(s){return e[s]||0;})),hvRgba(C.hp,.7),dashes[j%dashes.length]));});}
  var oS=baseOpts({id:"hvS"+i,pct:pct});oS.scales.y.title={display:true,text:pct?"% of each total":"KG",color:t.sub};
  mk("hvS"+i,{type:"line",data:{labels:sized,datasets:dsS},options:oS});
  var oD=baseOpts({id:"hvD"+i,pct:pct});mk("hvD"+i,{type:"line",data:{labels:dates.map(function(d){return dLabel(d);}),datasets:dsD},options:oD});
  /* ABW by day, with the actual harvest ABW of each day */
  var perD={};rows.forEach(function(r){var b=perD[r.d]||(perD[r.d]={f:{},cdp:{},a:{}});b.f[r.s]=(b.f[r.s]||0)+r.f;b.cdp[r.s]=(b.cdp[r.s]||0)+r.cdp;b.a[r.s]=(b.a[r.s]||0)+r.a;});
  var actD={};if(act)act.recs.forEach(function(r){var b=actD[r.d]||(actD[r.d]={kg:0,pcs:0,w:0,sx:0});var m=r.pcs>0?r.kg*1000/r.pcs:null;if(m==null)return;b.kg+=r.kg;b.pcs+=r.pcs;b.w+=r.kg;b.sx+=r.kg*m;});
  var abwD=function(d,k){var b=perD[d];return b?hvDist(b[k],x.SZ,x.weight).abw:null;};
  var oT=gOpts("hvT"+i,"g");oT.plugins.legend={display:true,position:"bottom",labels:{color:t.sub,boxWidth:10,boxHeight:10,font:{size:11}}};
  function ln(lbl,data,color,dash){return {label:lbl,data:data,borderColor:color,backgroundColor:color,borderDash:dash||[],pointRadius:dash?0:2,tension:.25,spanGaps:true,datalabels:dash?{display:false}:undefined};}
  var tds=[ln("Daily FC",dates.map(function(d){return abwD(d,"f");}),C.f),ln("CDP",dates.map(function(d){return abwD(d,"cdp");}),C.cdp),ln("Dispatch",dates.map(function(d){return abwD(d,"a");}),C.a)];
  if(act)tds.push(ln("Actual harvest",dates.map(function(d){var b=actD[d];return b&&b.pcs?(x.weight==="kg"?b.sx/b.w:b.kg*1000/b.pcs):null;}),C.act));
  tds.push(ln("Harvest Plan",dates.map(function(){return c.abw;}),C.hp,[2,3]));
  if(hv.cages)hv.cages.forEach(function(g){tds.push(ln(g.name,dates.map(function(){return g.abw;}),hvRgba(C.hp,.75),[1,3]));});
  var tv=[];tds.forEach(function(d){d.data.forEach(function(v){if(isNumV(v))tv.push(v);});});var tmn=Math.min.apply(null,tv.concat([lo])),tmx=Math.max.apply(null,tv.concat([hi]));oT.scales.y.suggestedMin=Math.max(0,tmn-(tmx-tmn)*0.15);oT.scales.y.suggestedMax=tmx+(tmx-tmn)*0.1;
  mk("hvT"+i,{type:"line",plugins:[hvBand(lo,hi)],data:{labels:dates.map(function(d){return dLabel(d);}),datasets:tds},options:oT});}
/* the acceptance (target) range as a shaded band across the plot, labelled inside — no extra legend entries */
function hvRgba(c,a){c=String(c||"").trim();var m=c.match(/^#([0-9a-f]{6})$/i);if(m){var n=parseInt(m[1],16);return "rgba("+(n>>16)+","+((n>>8)&255)+","+(n&255)+","+a+")";}
  m=c.match(/^rgba?\(([^)]+)\)/i);if(m){var p=m[1].split(",").slice(0,3);return "rgba("+p.join(",")+","+a+")";}return "rgba(46,139,87,"+a+")";}
function hvBand(lo,hi){var col=theme().good,txt="Acceptance range "+fmtKg(lo)+"–"+fmtKg(hi)+" g";
  function box(ch){var y=ch.scales.y,A=ch.chartArea;if(!y||!A)return null;var t=Math.max(A.top,Math.min(A.bottom,y.getPixelForValue(hi))),b=Math.max(A.top,Math.min(A.bottom,y.getPixelForValue(lo)));return b>t?{x:A.left,w:A.right-A.left,t:t,b:b}:null;}
  return {id:"hvBand",beforeDatasetsDraw:function(ch){var r=box(ch);if(!r)return;var g=ch.ctx;g.save();g.fillStyle=hvRgba(col,0.16);g.fillRect(r.x,r.t,r.w,r.b-r.t);
      g.strokeStyle=hvRgba(col,0.55);g.lineWidth=1;g.setLineDash([4,3]);g.beginPath();g.moveTo(r.x,r.t+0.5);g.lineTo(r.x+r.w,r.t+0.5);g.moveTo(r.x,r.b-0.5);g.lineTo(r.x+r.w,r.b-0.5);g.stroke();g.restore();},
    afterDraw:function(ch){var r=box(ch);if(!r)return;var g=ch.ctx;g.save();g.font="600 10.5px "+(getComputedStyle(document.body).fontFamily||"sans-serif");
      var w=g.measureText(txt).width+12,x=r.x+6,y=r.t+3;if(r.b-r.t<18)y=r.t-18;g.fillStyle=hvRgba(isAbyss()?"#F7F1E1":"#FFFFFF",0.85);g.fillRect(x,y,w,15);
      g.fillStyle=col;g.textBaseline="middle";g.fillText(txt,x+6,y+7.5);g.restore();}};}
EXTRA_PAGES.harvest=pgHarvest;

/* ---------- Item attributes page: the harvest KPIs by the selected attribute ---------- */
var _pgAttrs6=pgAttrs;pgAttrs=function(el){_pgAttrs6(el);if(!S.im||!imUsed().length)return;var sl=slice(),grid=el.querySelector(".grid");if(!grid||!sl.rows.length)return;
  var key=imSelKey(),a=imAttr(key);if(!a)return;var act=hvActive(sl);if(!act.length)return;var h="";
  act.forEach(function(p){var rows=sl.rows.filter(function(r){return r.p===p;}),x=hvCompute(p,rows);
    h+=visual(12,p+" — Harvest Plan ABW, volume and CV by "+lcLbl(a.label),metaFor(sl),hvGroupTable(x,rows,key),note("Harvest plan "+fmtG(x.cfg.abw)+" ± "+x.cfg.tol+" g, CV "+fmtPct(x.hv.cv,1)+" — set it on the Harvest Plan page."));});
  var d=document.createElement("div");d.innerHTML=h;while(d.firstChild)grid.appendChild(d.firstChild);};
EXTRA_PAGES.attrs=pgAttrs;

/* ---------- Excel export: one sheet with the harvest KPIs ---------- */
var _extraSheets6=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheets6(wb,sl,byDims,add);var act=hvActive(sl);if(!act.length)return;var out=[];
  act.forEach(function(p){var x=hvCompute(p,sl.rows.filter(function(r){return r.p===p;})),c=x.cfg,hv=x.hv,r1=function(v){return v==null||!isFinite(v)?"":Math.round(v);},r3=function(v){return v==null||!isFinite(v)?"":Math.round(v*1000)/1000;};
    out.push([p+" — Harvest Plan ABW "+c.abw+" g ± "+c.tol+" g, CV "+c.cv+"%, volume "+r1(hv.kg)+" KG"]);
    out.push(["Source","Volume KG","Volume vs harvest","ABW g","ABW − harvest g","Within acceptance","CV","CV − harvest","KG within acceptance"]);
    out.push(["Harvest Plan"+(hv.source==="plan"?" (HP tables)":"")+(hv.cages?" — "+hv.cages.length+" cages":""),r1(hv.kg),"",r1(hv.abw),"","Target",r3(hv.cv),"",r3(hv.inBand)]);var A=x.act;
    if(hv.cages)hv.cages.forEach(function(g){out.push(["  "+g.name,r1(g.kg),r3(g.share),r1(g.abw),r1(g.abw-c.abw),Math.abs(g.abw-c.abw)<=c.tol?"Yes":"No",r3(g.cv/100),r3(g.cv/100-hv.cv),r3(g.inBand)]);});
    if(A)out.push(["Actual harvest",r1(A.kg),r3(hvDevPct(A.kg,hv.kg)),r1(A.abw),A.abw==null?"":r1(A.abw-c.abw),A.abw==null?"":(Math.abs(A.abw-c.abw)<=c.tol?"Yes":"No"),r3(A.cv),A.cv==null?"":r3(A.cv-hv.cv),r3(A.inBand)]);
    HV_M.forEach(function(m){var d=x.M[m[0]];out.push([m[1],r1(d.kg),r3(hvDevPct(d.kg,hv.kg)),r1(d.abw),d.abw==null?"":r1(d.abw-c.abw),d.abw==null?"":(Math.abs(d.abw-c.abw)<=c.tol?"Yes":"No"),r3(d.cv),d.cv==null?"":r3(d.cv-hv.cv),r3(d.inBand)]);});
    out.push([]);out.push(["HO/WR Size","Min g","Max g","ABW g","Harvest Plan KG","Actual harvest KG","Daily FC KG","CDP KG","Dispatch KG","Monthly FC KG"]);
    x.sizes.forEach(function(s){var z=x.SZ[s];out.push([s,r1(z.lo),r1(z.hi),r1(z.mid),hv.kg?r1(hv.bySize[s]):"",A?r1(A.bySize[s]||0):"",r1(x.M.f.bySize[s]),r1(x.M.cdp.bySize[s]),r1(x.M.a.bySize[s]),r1(x.M.m.bySize[s])]);});out.push([]);});
  add("Harvest Plan KPIs",out,[]);
  var lg=[["Product","Week start","Date","HO/WR Size","HP MT","SF MT","Floor balance MT","Cage","ABW kg","Note"]];
  act.forEach(function(p){hvLedger(p).forEach(function(x){x.days.forEach(function(d){x.sizes.forEach(function(s,k){var i=d.info||{};lg.push([p,x.start,d.d,s,Math.round(d.hp[s]*1000)/1000,Math.round(d.sf[s]*1000)/1000,Math.round(d.floor[s]*1000)/1000,k?"":hvDayCages(i).map(function(g){return g.cage||"";}).join(" / "),k?"":hvDayCages(i).map(function(g){return g.abw==null?"":g.abw;}).join(" / "),k?"":(i.note||"")]);});});});});
  if(lg.length>1)add("Harvest plan (HP)",lg,[]);
  var ah=[["Product","Date","Pond","Lot","Graded size","Min g","Max g","Pieces","Weight KG","ABW g"]];
  S.hvAct.filter(function(r){return act.indexOf(r.p)>=0;}).forEach(function(r){ah.push([r.p,r.d,r.pond,r.lot,r.s,r.lo==null?"":r.lo,r.hi==null?"":r.hi,r.pcs,r.kg,r.pcs?Math.round(r.kg*1000/r.pcs):""]);});
  if(ah.length>1)add("Actual harvest",ah,[]);};
