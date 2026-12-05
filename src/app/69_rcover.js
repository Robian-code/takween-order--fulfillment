/* ================= Fulfillment 360° — overview: where the delta comes from, by angle =================
   One view of the page's Daily FC matching across the five angles the business runs on: Product, Category, HO/WR Size
   (sizes grouped by product in the setup order, with product totals, as on the Overall Summary), Channel and Depot.
   Two measures, each MECE, never mixed (v1.28):
   · Fulfillment delta (the default) — the KPI's gap, 100 % − Fulfillment, from the MECE split of 94_fdelta: every atom of
     the delta goes to one value of each angle, so an angle's values add up to the delta (the Total row is the panel's
     matrix, cell for cell); columns are % of the page's Daily FC — shortfall, oversupply and the five root causes.
   · OTIF gap — the order view: ordered KG, on time in full, the OTIF gap (100 % − on time in full) and the % of it
     each cause takes — quality change, size variation, category change, dispatch delay, short quantity, nothing
     dispatched — so the six always add up to the OTIF gap.
   A stacked bar shows the mix; Δ is against the previous period of the same length. The outcomes are the page's own (rcRun allocations); nothing new is computed. The cause colours
   are a validated set (colour-blind separation and contrast, light / Dune cream and dark each checked); every cell
   carries its number too. Lines view only; a row click filters the dashboard to it.                              */
var OV_CAUSES=["quality","size","cat","late","short","none"];
var OV_SHORT={quality:"Quality",size:"Size",cat:"Category",late:"Delay",short:"Short",none:"Nothing disp."};
var OV_ANG=[["p","Product"],["c","Category"],["s","HO/WR Size"],["ch","Channel"],["dp","Depot"]];
function ovPal(){var o={};OV_CAUSES.forEach(function(c){o[c]=css("--ov-"+c)||"#888888";});return o;}
function ovRgba(hex,a){var h=String(hex).replace("#","");if(h.length===3)h=h.replace(/./g,"$&$&");var n=parseInt(h,16);return "rgba("+(n>>16&255)+","+(n>>8&255)+","+(n&255)+","+a.toFixed(3)+")";}
/* ordered, on time in full and the failure KG by cause, for any grouping of the order lines */
function ovAgg(lines,kf){var by={};
  lines.forEach(function(f){var k=kf(f),x=by[k]||(by[k]={k:k,f:0,ok:0,by:{}});x.f+=f.f;
    f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")x.ok+=a.kg;else x.by[a.cause]=(x.by[a.cause]||0)+a.kg;});});
  Object.keys(by).forEach(function(k){var x=by[k];x.miss=Math.max(0,x.f-x.ok);x.fd=x.f?x.miss/x.f:null;});return by;}
function ovKey(f,d){var v=f[d];return v==null||v===""?"(blank)":String(v);}
function ovTop(x){return OV_CAUSES.slice().sort(function(a,b){return (x.by[b]||0)-(x.by[a]||0);})[0];}
function ovPP(v){return pctOf(v);} // a share of a Daily FC, as % since v1.32
/* the gap against the previous period, both rates and the relative change: up is worse */
function ovD(now,prev){return chgPill(now,prev,"down");}
function ovBar(x,maxFd,pal){if(!x.f||!x.miss)return '<div class="ov-bar"></div>';
  return '<div class="ov-bar" style="width:'+Math.max(4,Math.round((x.fd||0)/(maxFd||1)*100))+'%">'+OV_CAUSES.filter(function(c){return (x.by[c]||0)>0.5;}).map(function(c){
    return '<span style="flex:'+(x.by[c]/x.miss).toFixed(4)+';background:'+pal[c]+'" title="'+esc(RC_LBL[c]+": "+ovPP(x.by[c]/x.f)+" of the Daily FC · "+fmtKg(x.by[c])+" KG")+'"></span>';}).join("")+'</div>';}
function ovCells(x,maxPP,pal){return OV_CAUSES.map(function(c){var kg=x.by[c]||0,v=x.f?kg/x.f:0;
  return kg<0.5?'<td class="ov-c">—</td>':'<td class="ov-c" style="background:'+ovRgba(pal[c],0.08+0.5*Math.min(1,v/(maxPP||1)))+'" title="'+esc(RC_LBL[c]+": "+fmtKg(kg)+" KG")+'">'+ovPP(v)+'</td>';}).join("");}
function ovRow(x,prev,lbl,f,maxFd,maxPP,pal,cls){
  return '<tr'+(cls||f?' class="'+(cls||"")+(f?" click":"")+'"':'')+(f?' data-f="'+esc(f)+'"':'')+'>'+lbl+'<td>'+fmtKg(x.f)+'</td><td>'+dkCf(x.f?x.ok/x.f:null)+'</td><td><b>'+fmtPct(x.fd,1)+'</b></td><td>'+fmtKg(x.miss)+'</td><td class="ov-mixc">'+ovBar(x,maxFd,pal)+'</td>'+ovCells(x,maxPP,pal)+'<td>'+ovD(x.fd,prev?prev.fd:null)+'</td></tr>';}
function ovHead(first,pal){return '<thead><tr>'+first+'<th>Daily FC KG</th><th>On time in full</th><th>OTIF gap</th><th>Not on time in full KG</th><th style="text-align:left">Where it comes from</th>'+
  OV_CAUSES.map(function(c){return '<th title="'+esc(RC_LBL[c])+' — % of the row\'s Daily FC; the six add up to its OTIF gap"><span class="ov-sw" style="background:'+pal[c]+'"></span>'+esc(OV_SHORT[c])+'</th>';}).join("")+'<th>Δ vs previous</th></tr></thead>';}
function ovMax(rows){var fd=0,pp=0;rows.forEach(function(x){if(x.fd!=null)fd=Math.max(fd,x.fd);OV_CAUSES.forEach(function(c){if(x.f)pp=Math.max(pp,(x.by[c]||0)/x.f);});});return {fd:fd,pp:pp};}
/* one sentence per angle: who carries the most failure KG, and the highest rate among the values that weigh */
function ovInsight(rows,lbl,tot){var real=rows.filter(function(x){return x.miss>0.5&&!/^\(/.test(x.k);});if(!real.length)return "Nothing missed in this angle.";
  var big=real.slice().sort(function(a,b){return b.miss-a.miss;})[0],tc=ovTop(big),rate=real.filter(function(x){return x.f>=0.05*tot;}).sort(function(a,b){return b.fd-a.fd;})[0];
  return '<b>'+esc(lbl(big))+'</b> carries the largest OTIF gap: '+fmtKg(big.miss)+' KG ('+fmtPct(big.fd,1)+' of its Daily FC), mostly '+esc(RC_LBL[tc].toLowerCase())+' ('+fmtPct(big.miss?(big.by[tc]||0)/big.miss:null,0)+')'+
    (rate&&rate!==big?'. Highest rate among the larger ones: <b>'+esc(lbl(rate))+'</b> at '+fmtPct(rate.fd,1)+'.':'.');}
function ovAngle(R,P,d,name,pal){var lines=R.lines,pl=P?P.R.lines:[];
  if(d==="s"){var cur=ovAgg(lines,function(f){return ovKey(f,"p")+"\u0001"+ovKey(f,"s");}),pre=ovAgg(pl,function(f){return ovKey(f,"p")+"\u0001"+ovKey(f,"s");}),
      pt=ovAgg(lines,function(f){return ovKey(f,"p");}),ppt=ovAgg(pl,function(f){return ovKey(f,"p");}),all=Object.keys(cur).map(function(k){return cur[k];}),M=ovMax(all),
      prods=sortVals("p",Object.keys(pt)),body="";
    prods.forEach(function(p){var ks=sortVals("s",Object.keys(cur).filter(function(k){return k.split("\u0001")[0]===p;}).map(function(k){return k.split("\u0001")[1];}));
      ks.forEach(function(s,i){var x=cur[p+"\u0001"+s],blank=/^\(/.test(s);
        body+=ovRow(x,pre[p+"\u0001"+s],(i?'':'<td class="ov-p" rowspan="'+ks.length+'">'+esc(p)+'</td>')+'<td class="ov-s">'+esc(s)+'</td>',blank?"":"p|"+p+"||s|"+s,M.fd,M.pp,pal);});
      body+=ovRow(pt[p],ppt[p],'<td colspan="2" style="text-align:left">'+esc(p)+' total</td>',"p|"+p,M.fd,M.pp,pal,"tot");});
    return {rows:all,html:'<table class="mx ov-tbl">'+ovHead('<th style="text-align:left">Product</th><th>HO/WR Size</th>',pal)+'<tbody>'+body+'</tbody></table>',lbl:function(x){return x.k.replace("\u0001"," ");}};}
  var cur2=ovAgg(lines,function(f){return ovKey(f,d);}),pre2=ovAgg(pl,function(f){return ovKey(f,d);}),keys=sortVals(d,Object.keys(cur2)),rows=keys.map(function(k){return cur2[k];}),M2=ovMax(rows),
    lbl=function(x){return x.k;};
  return {rows:rows,lbl:lbl,html:'<table class="mx ov-tbl">'+ovHead('<th style="text-align:left">'+esc(name)+'</th>',pal)+'<tbody>'+
    rows.map(function(x){return ovRow(x,pre2[x.k],'<td style="text-align:left">'+esc(x.k)+'</td>',/^\(/.test(x.k)?"":d+"|"+x.k,M2.fd,M2.pp,pal);}).join("")+'</tbody></table>'};}
/* ---------- the Fulfillment delta by angle (v1.28, the default) ----------
   Raw KG per value of the angle: its Daily FC, and the delta atoms by side and root cause. An atom traced to an order or a
   dispatch line carries that line's values; an unexplained remainder only what its grain key fixes, so for the other
   angles it sits in "(not attributable)" — never guessed. */
function ovdKey(at,d){var v=d==="s"?(at.p&&at.s?at.p+"\u0001"+at.s:at.u?"":(at.p||"(blank)")+"\u0001"+(at.s||"(blank)")):at[d];return v?String(v):at.u?"(not attributable)":"(blank)";}
function ovdRows(D,sl,d){var by=Object.create(null),F=function(k){return by[k]||(by[k]={k:k,f:0,kg:0,sh:0,ov:0,c:{}});};
  sl.rows.forEach(function(r){if(!(r.f>0))return;F(d==="s"?ovKey(r,"p")+"\u0001"+ovKey(r,"s"):ovKey(r,d)).f+=r.f;});
  D.atoms.forEach(function(a){var x=F(ovdKey(a.at,d)),c=x.c[a.root]||(x.c[a.root]={sh:0,ov:0}),sd=a.side==="short"?"sh":"ov";x.kg+=a.kg;x[sd]+=a.kg;c[sd]+=a.kg;});return by;}
/* shown % of the page's Daily FC (×100), rounded inside each (root cause, side) cell of the panel's matrix — so the values
   of an angle add up to the panel, cell for cell, and every row's parts add up to the row */
function ovdShown(by,D,X){var F=D.F,keys=Object.keys(by),pt={};keys.forEach(function(k){pt[k]={sh:0,ov:0,c:{}};FD_ROOTS.forEach(function(r){pt[k].c[r[0]]=0;});});
  FD_ROOTS.forEach(function(r){["sh","ov"].forEach(function(sd){var tgt=X.cell[r[0]][sd];if(tgt==null)return;var v=fdRound(keys.map(function(k){var c=by[k].c[r[0]];return F&&c?c[sd]/F*100:0;}),1,tgt);
    keys.forEach(function(k,i){pt[k].c[r[0]]=Math.round((pt[k].c[r[0]]+v[i])*10)/10;pt[k][sd]=Math.round((pt[k][sd]+v[i])*10)/10;});});});
  var tk=sum(keys,function(k){return by[k].kg;}),sh=fdRound(keys.map(function(k){return tk?by[k].kg/tk*100:0;}),0);
  keys.forEach(function(k,i){pt[k].tot=Math.round((pt[k].sh+pt[k].ov)*10)/10;pt[k].share=tk?sh[i]:0;});return pt;}
function ovdSum(L){var o={sh:0,ov:0,tot:0,share:0,f:0,c:{}};FD_ROOTS.forEach(function(r){o.c[r[0]]=0;});L.forEach(function(x){var p=x[0],f=x[1];o.sh+=p.sh;o.ov+=p.ov;o.tot+=p.tot;o.share+=p.share;o.f+=f;FD_ROOTS.forEach(function(r){o.c[r[0]]+=p.c[r[0]];});});
  ["sh","ov","tot"].forEach(function(k){o[k]=Math.round(o[k]*10)/10;});FD_ROOTS.forEach(function(r){o.c[r[0]]=Math.round(o.c[r[0]]*10)/10;});return o;}
function ovdBar(p,mx){if(!(p.tot>0))return '<div class="ov-bar"></div>';
  return '<div class="ov-bar" style="width:'+Math.max(4,Math.round(p.tot/(mx||1)*100))+'%">'+FD_ROOTS.filter(function(r){return p.c[r[0]]>0;}).map(function(r){
    return '<span style="flex:'+(p.c[r[0]]/p.tot).toFixed(4)+';background:var(--mc-'+r[0]+')" title="'+esc(r[1]+": "+fdN(p.c[r[0]])+"")+'"></span>';}).join("")+'</div>';}
function ovdRow(lbl,p,f,raw,prev,mx,mxC,fk,cls){var dl=ovD(p.tot/100,prev==null?null:prev/100);
  return '<tr'+(cls||fk?' class="'+(cls||"")+(fk?" click":"")+'"':'')+(fk?' data-f="'+esc(fk)+'"':'')+(raw&&f?' title="'+esc("Delta "+fmtKg(raw.kg)+" KG = "+fmtPct(raw.kg/f,1)+" of its own Daily FC")+'"':'')+'>'+lbl+
    '<td>'+fmtKg(f)+'</td><td><b>'+fdN(p.tot)+'</b></td><td>'+p.share+'%</td><td>'+fdN(p.sh)+'</td><td>'+fdN(p.ov)+'</td><td class="ov-mixc">'+ovdBar(p,mx)+'</td>'+
    FD_ROOTS.map(function(r){var v=p.c[r[0]];return v>0?'<td class="ov-c" style="background:'+ovRgba(css("--mc-"+r[0])||"#888888",0.08+0.5*Math.min(1,v/(mxC||1)))+'">'+fdN(v)+'</td>':'<td class="ov-c">—</td>';}).join("")+'<td>'+dl+'</td></tr>';}
function ovdHead(first){return '<thead><tr>'+first+'<th>Daily FC KG</th><th>Delta, % of Daily FC</th><th>Share of the delta</th><th>Shortfall</th><th>Oversupply</th><th style="text-align:left">Where it comes from</th>'+
  FD_ROOTS.map(function(r){return '<th title="'+esc(r[1]+" — "+r[2])+'"><span class="ov-sw" style="background:var(--mc-'+r[0]+')"></span>'+esc(r[0]==="backlog"?"Backlog":r[0]==="timing"?"Timing":r[0]==="subst"?"Substitution":r[0]==="floor"?"Floor balance / off-forecast":"Unexplained")+'</th>';}).join("")+'<th>Δ vs previous</th></tr></thead>';}
function ovdInsight(keys,by,pt,lbl,F){var real=keys.filter(function(k){return pt[k].tot>0&&!/^\(/.test(k);});if(!real.length)return "No delta in this angle.";
  var big=real.slice().sort(function(a,b){return by[b].kg-by[a].kg;})[0],x=by[big],rk=function(r){var c=x.c[r[0]];return c?c.sh+c.ov:0;},tr=FD_ROOTS.slice().sort(function(a,b){return rk(b)-rk(a);})[0],
    rate=real.filter(function(k){return by[k].f>=0.05*F;}).sort(function(a,b){return by[b].kg/by[b].f-by[a].kg/by[a].f;})[0];
  return '<b>'+esc(lbl(big))+'</b> carries the largest part of the delta: '+fdN(pt[big].tot)+' of the Daily FC ('+pt[big].share+'% of the delta), mostly '+esc(tr[1].toLowerCase())+' ('+fmtPct(x.kg?rk(tr)/x.kg:null,0)+')'+
    (rate&&rate!==big?'. Highest rate among the larger ones: <b>'+esc(lbl(rate))+'</b>, a delta of '+fmtPct(by[rate].kg/by[rate].f,1)+' of its own Daily FC.':'.');}
function ovdAngle(D,X,sl,Pv,d,name){var by=ovdRows(D,sl,d),pt=ovdShown(by,D,X),pb=Pv?ovdRows(Pv.D,Pv.sl,d):null,prev=function(k){return pb&&pb[k]&&Pv.D.F?Math.round(pb[k].kg/Pv.D.F*1000)/10:pb?0:null;},
    keys=Object.keys(by),na=function(k){return /^\(not attributable/.test(k);},mx=0,mxC=0;keys.forEach(function(k){mx=Math.max(mx,pt[k].tot);FD_ROOTS.forEach(function(r){mxC=Math.max(mxC,pt[k].c[r[0]]);});});
  var tot=ovdSum(keys.map(function(k){return [pt[k],by[k].f];})),totPrev=Pv?Math.round(Pv.X.tot*10)/10:null,body="",lbl;
  mx=tot.tot||mx; // bars against the angle's total: the values read as parts of the delta
  if(d==="s"){var prods=sortVals("p",uniq(keys.filter(function(k){return !na(k);}).map(function(k){return k.split("\u0001")[0];})));
    prods.forEach(function(p){var ks=sortVals("s",keys.filter(function(k){return !na(k)&&k.split("\u0001")[0]===p;}).map(function(k){return k.split("\u0001")[1];}));
      ks.forEach(function(s,i){var k=p+"\u0001"+s,blank=/^\(/.test(s);body+=ovdRow((i?'':'<td class="ov-p" rowspan="'+ks.length+'">'+esc(p)+'</td>')+'<td class="ov-s">'+esc(s)+'</td>',pt[k],by[k].f,by[k],prev(k),mx,mxC,blank?"":"p|"+p+"||s|"+s);});
      var pk=ks.map(function(s){return p+"\u0001"+s;}),ps=ovdSum(pk.map(function(k){return [pt[k],by[k].f];})),pp=pb?Math.round(pk.reduce(function(a,k){return a+(prev(k)||0);},0)*10)/10:null;
      body+=ovdRow('<td colspan="2" style="text-align:left">'+esc(p)+' total</td>',ps,ps.f,null,pp,mx,mxC,"p|"+p,"tot");});
    keys.filter(na).forEach(function(k){body+=ovdRow('<td colspan="2" style="text-align:left">'+esc(k)+'</td>',pt[k],by[k].f,null,prev(k),mx,mxC,"");});
    lbl=function(k){return k.replace("\u0001"," ");};
    body+=ovdRow('<td colspan="2" style="text-align:left">Total — the Fulfillment delta</td>',tot,tot.f,null,totPrev,mx,mxC,"","tot ovd-all");
    return {keys:keys,by:by,pt:pt,lbl:lbl,html:'<table class="mx ov-tbl ovd-tbl">'+ovdHead('<th style="text-align:left">Product</th><th>HO/WR Size</th>')+'<tbody>'+body+'</tbody></table>'};}
  var ks=sortVals(d,keys.filter(function(k){return !na(k);})).concat(keys.filter(na));lbl=function(k){return k;};
  body=ks.map(function(k){return ovdRow('<td style="text-align:left">'+esc(k)+'</td>',pt[k],by[k].f,by[k],prev(k),mx,mxC,/^\(/.test(k)?"":d+"|"+k);}).join("")+
    ovdRow('<td style="text-align:left">Total — the Fulfillment delta</td>',tot,tot.f,null,totPrev,mx,mxC,"","tot ovd-all");
  return {keys:keys,by:by,pt:pt,lbl:lbl,html:'<table class="mx ov-tbl ovd-tbl">'+ovdHead('<th style="text-align:left">'+esc(name)+'</th>')+'<tbody>'+body+'</tbody></table>'};}
function ovMeas(){var m=lsGet("of_ov_meas","delta");return m==="otif"?"otif":"delta";}
function ovPanel(el){var grid=el.querySelector(".grid");if(!grid||!S.rows.length)return;var sl=slice(),R=rcSlice(sl);if(!R.f)return;
  var P=raPrev(sl,R),pal=ovPal(),only=lsGet("of_ov_ang","all"),meas=ovMeas();if(only!=="all"&&!OV_ANG.some(function(a){return a[0]===only;}))only="all";
  var ctl='<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin:6px 0 2px;flex-wrap:wrap"><span class="dk-small">Measure</span>'+anSeg("ovmeas",[["delta","Fulfillment delta"],["otif","OTIF gap (orders)"]],meas)+'<span class="dk-small">Show</span>'+anSeg("ovang",[["all","All five"]].concat(OV_ANG),only)+'</div>';
  var head,parts,title,nt,D=meas==="delta"?fdCalc(sl):null;
  if(D&&D.F&&D.fulfil!=null){var X=fdShown(D),Pv=null;
    if(P){var psl={from:P.from,to:P.to,rows:filterRows(Object.assign({},S.f,{from:P.from,to:P.to}))},PD=fdCalc(psl);if(PD.F)Pv={D:PD,X:fdShown(PD),sl:psl};}
    var top=FD_ROOTS.slice().sort(function(a,b){return X.cell[b[0]].pts-X.cell[a[0]].pts;})[0];
    head='<div class="ov-head"><div class="ov-big"><span>Fulfillment delta</span><b>'+fmtPct(D.delta,1)+'</b><i>Shortfall '+fdN(X.sh)+' + Oversupply '+fdN(X.ov)+' of '+fmtKg(D.F)+' KG Daily FC'+(Pv?' · '+ovD(X.tot/100,Pv.X.tot/100)+' vs '+esc(dLabel(P.from))+' – '+esc(dLabel(P.to)):'')+'</i></div>'+
      '<div class="ov-leg">'+FD_ROOTS.map(function(r){return '<span><i class="ov-sw" style="background:var(--mc-'+r[0]+')"></i>'+esc(r[1])+' <b>'+fdN(X.cell[r[0]].pts)+'</b> · '+fmtKg(X.cell[r[0]].kg)+' KG</span>';}).join("")+'</div></div>'+
      '<div class="ov-mix" role="img" aria-label="'+esc("The Fulfillment delta by root cause: "+FD_ROOTS.map(function(r){return r[1]+" "+fdN(X.cell[r[0]].pts)+"";}).join(", "))+'">'+
        FD_ROOTS.filter(function(r){return X.cell[r[0]].pts>0;}).map(function(r){return '<span style="flex:'+(X.cell[r[0]].pts/(X.tot||1)).toFixed(4)+';background:var(--mc-'+r[0]+')" title="'+esc(r[1]+": "+fdN(X.cell[r[0]].pts)+" · "+fmtKg(X.cell[r[0]].kg)+" KG · "+X.cell[r[0]].share+"% of the delta")+'"></span>';}).join("")+'</div>'+
      '<p class="ov-ins">'+(X.tot>0?'The largest root cause overall: <b>'+esc(top[1].toLowerCase())+'</b>, '+fdN(X.cell[top[0]].pts)+' of the Daily FC, of a delta of '+fdN(X.tot)+'. ':'')+'Each table below splits the same delta by angle: its values add up to the delta (the Total row is the panel’s matrix), and in every row Shortfall + Oversupply and the five root-cause columns both add up to its delta.</p>'+ctl;
    parts=OV_ANG.filter(function(a){return only==="all"||a[0]===only;}).map(function(a){var A=ovdAngle(D,X,sl,Pv,a[0],a[1]);
      return '<h4 class="ov-h" data-ovang="'+a[0]+'">By '+esc(lcLbl(a[1]))+'</h4><p class="ov-ins">'+ovdInsight(A.keys,A.by,A.pt,A.lbl,D.F)+'</p><div class="tblwrap">'+A.html+'</div>';}).join("");
    title="360° overview — the Fulfillment delta, MECE by angle: product, category, HO/WR Size, channel, depot";
    nt="The Fulfillment delta of the panel at the top of this page, split by angle: each KG of the delta belongs to one value of each angle, so the values add up to the delta (the Total row is the panel’s matrix, cell for cell). Values are % of the page’s Daily FC; the share is of the delta; hover a row for its delta against its own Daily FC. A part the grain cannot trace (unexplained) sits in “(not attributable)” for the angles the grain does not fix. Δ = the row’s % of the Daily FC in the previous period of the same length → now, and the relative change (up is worse; hover for the absolute difference). HO/WR Size: HO (head-on) size for orvex, WR (whole round) size for lumora, in the setup order. Click a row to filter the dashboard to it. “OTIF gap (orders)” shows the order view instead.";}
  else{var T=ovAgg(R.lines,function(){return "all";}).all,PT=P?ovAgg(P.R.lines,function(){return "all";}).all:null,tc=ovTop(T);
    head='<div class="ov-head"><div class="ov-big"><span>OTIF gap</span><b>'+fmtPct(T.fd,1)+'</b><i>'+fmtKg(T.miss)+' of '+fmtKg(T.f)+' KG Daily FC not on time in full'+(PT&&PT.fd!=null&&T.fd!=null?' · '+ovD(T.fd,PT.fd)+' vs '+esc(dLabel(P.from))+' – '+esc(dLabel(P.to)):'')+'</i></div>'+
    '<div class="ov-leg">'+OV_CAUSES.map(function(c){var kg=T.by[c]||0;return '<span><i class="ov-sw" style="background:'+pal[c]+'"></i>'+esc(RC_LBL[c])+' <b>'+ovPP(T.f?kg/T.f:0)+'</b> · '+fmtKg(kg)+' KG</span>';}).join("")+'</div></div>'+
    '<div class="ov-mix" role="img" aria-label="'+esc("The OTIF gap by cause: "+OV_CAUSES.map(function(c){return RC_LBL[c]+" "+ovPP(T.f?(T.by[c]||0)/T.f:0);}).join(", "))+'">'+
      OV_CAUSES.filter(function(c){return (T.by[c]||0)>0.5;}).map(function(c){return '<span style="flex:'+(T.by[c]/(T.miss||1)).toFixed(4)+';background:'+pal[c]+'" title="'+esc(RC_LBL[c]+": "+ovPP(T.by[c]/T.f)+" of the Daily FC · "+fmtKg(T.by[c])+" KG · "+fmtPct(T.by[c]/(T.miss||1),0)+" of the OTIF gap")+'"></span>';}).join("")+'</div>'+
    '<p class="ov-ins">The largest cause overall: <b>'+esc(RC_LBL[tc].toLowerCase())+'</b>, '+ovPP(T.f?(T.by[tc]||0)/T.f:0)+' of the Daily FC, of an OTIF gap of '+ovPP(T.fd)+'. Each table below splits the same OTIF gap by angle; the six cause columns add up to the OTIF gap of the row.</p>'+
    ctl;
    parts=OV_ANG.filter(function(a){return only==="all"||a[0]===only;}).map(function(a){var A=ovAngle(R,P,a[0],a[1],pal);
    return '<h4 class="ov-h" data-ovang="'+a[0]+'">By '+esc(lcLbl(a[1]))+'</h4><p class="ov-ins">'+ovInsight(A.rows,A.lbl,R.f)+'</p><div class="tblwrap">'+A.html+'</div>';}).join("");
    title="360° overview — the OTIF gap by cause: product, category, HO/WR Size, channel, depot";
    nt="The order view — the same Daily FC matching as the rest of this page. OTIF gap = 100 % − on time in full (SKU or pack changes count as on time in full). The six cause columns are % of each row's own Daily FC and add up to its OTIF gap; the bar shows the same mix, its length against the largest OTIF gap in the table. Δ = the OTIF gap in the previous period of the same length → now, and the relative change (up is worse; hover for the absolute difference). HO/WR Size: HO (head-on) size for orvex, WR (whole round) size for lumora, in the setup order. Click a row to filter the dashboard to it. The bridge in the panel at the top of the page links the OTIF gap to the Fulfillment delta.";}
  var w=document.createElement("div");
  w.innerHTML=visual(12,title,metaFor(sl),'<div class="ov">'+head+parts+'</div>',note(nt));
  var sec=w.firstChild,ra=grid.querySelector(".ra-ledger"),at=ra&&ra.closest(".v");
  if(at&&at.parentNode===grid)grid.insertBefore(sec,at);else grid.insertBefore(sec,grid.firstChild);
  [["ovang","of_ov_ang"],["ovmeas","of_ov_meas"]].forEach(function(q){sec.querySelectorAll("[data-anseg="+q[0]+"]").forEach(function(b){b.addEventListener("click",function(){lsSet(q[1],b.getAttribute("data-v"));renderPage(true);});});});
  wireClicks(sec);}
var _pgRcaOV=pgRca;pgRca=function(el){_pgRcaOV(el);if(lsGet("of_rc_view","lines")!=="deck"&&S.rows.length){try{ovPanel(el);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;
