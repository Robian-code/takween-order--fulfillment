/* ================= The node card — where a figure of the Fulfillment delta reads from (v2.7.0) =================
   A click (or Enter / Space on its button) on any node of the MECE tree — the delta, a side, a cause — or on a root
   cause of the matrix opens a side panel next to the tree:
   - the node's % of the Daily FC and its KG, as the tree shows them, its share of the delta and of its side;
   - the Daily FC, Dispatch and CDP on the same dates and SKUs as its KG (all customers);
   - its KG by customer, by SKU (item code and description) and by date, and its lines, each with its own readings.
   Every KG reads from one line, kept on the atom by fdCalc0 (off JSON): a shortfall from its Daily FC line (the order:
   its date, customer, SKU), an oversupply from the dispatch line, and "Unexplained" from no line — shown as such at its
   grain key, never shared out to customers. Each list is apportioned to the node's shown KG (largest remainder on the
   proportional quotas), so it adds up to the tree's figure exactly; the ✓ line is printed only when all three do.
   The readings are context, not a split: the slice rows on the same date × SKU as the KG (CDP rows carry no customer,
   so date × SKU is where the three meet), including other customers of that SKU on that day; untraced KG reads the rows
   of its grain key. They are never added across causes. A line's KG is its share of the gap at the grain after netting,
   so it can differ from its own Daily FC − Dispatch (said under the lines).
   The panel is not modal (Apple HIG: supplementary detail in a panel keeps the main view in sight). It sits below the
   sticky header and slicers and above the tabs, so they stay usable; it follows the slicers and closes when its node is
   no longer in the tree or the page has no tree. Esc closes it — after any open dropdown or dialog — and focus returns
   to the button that opened it. Every node holds a real <button> (CLAUDE.md: never role="button" on a whole card).
   No data leaves the page; the Excel button writes a local file, for users allowed to export.                          */
var FDN={sel:null,oi:0,Z:null,sync:0,raf:0};
var FDN_DESC={none:"Daily FC lines with nothing dispatched to the customer that day. Each KG reads from its order: the Daily FC line’s date, customer and SKU.",
  short:"Daily FC lines dispatched in part: the part not sent. Each KG reads from its order line.",
  later:"Daily FC lines dispatched after the dates, inside the late window. Each KG reads from its order line (the order’s date).",
  size:"Ordered in one size and sent in another: the size ordered, short here. Each KG reads from its order line.",
  cat:"Ordered in one category and sent in another: the category ordered, short here. Each KG reads from its order line.",
  quality:"Ordered in one quality and sent in another: the quality ordered, short here. Each KG reads from its order line.",
  chan:"Sent on time but booked under another channel, so it is a gap at this grain. Each KG reads from its order line.",
  ushort:"Shortfall the matching cannot trace to an order line at this grain. It is shown at its product and size, never shared out to customers.",
  floor:"Dispatch with no Daily FC line of its own: floor balance cleared to customers, or an off-forecast order. Each KG reads from its dispatch line.",
  size_in:"Sent in place of an ordered size: the size sent, over here. Each KG reads from the dispatch line.",
  cat_in:"Sent in place of an ordered category. Each KG reads from the dispatch line.",
  quality_in:"Sent in place of an ordered quality. Each KG reads from the dispatch line.",
  chan_in:"Booked under another channel than the order’s. Each KG reads from the dispatch line.",
  earlier:"Dispatched in the dates for an earlier day’s order. Each KG reads from the dispatch line (the dispatch date).",
  uover:"Oversupply the matching cannot trace at this grain (returns, lines the matching does not see). It is shown at its product and size."};
var FDN_TOP=8,FDN_LINES=100,FDN_RD="on the same dates and SKUs — all customers";
function fdnBtn(t){return '<button type="button" class="fdn-btn" aria-haspopup="dialog" aria-controls="fdnPanel" aria-expanded="false">'+esc(t)+'</button>';}
function fdnSku(v){return v==null||v===""?"(none)":String(v);}
function fdnSel(s){s=String(s==null?"all":s);var i=s.indexOf(":");return i<0?{t:s,k:""}:{t:s.slice(0,i),k:s.slice(i+1)};}
function fdnId(sel){return sel.t==="all"?"all":sel.t+":"+sel.k;}
function fdnOk(sel){if(!sel)return false;if(sel.t==="all")return true;if(sel.t==="side")return sel.k==="short"||sel.k==="over";
  if(sel.t==="why")return FD_SH.indexOf(sel.k)>=0||FD_OV.indexOf(sel.k)>=0;if(sel.t==="root")return FD_ROOTS.some(function(r){return r[0]===sel.k;});return false;}
function fdnAtoms(D,sel){var A=D.atoms||[];if(sel.t==="side")return A.filter(function(a){return a.side===sel.k;});if(sel.t==="why")return A.filter(function(a){return a.why===sel.k;});
  if(sel.t==="root")return A.filter(function(a){return a.root===sel.k;});return A;}
/* the parts apportioned to a whole: largest remainder on the proportional quotas, so the rounded parts always add up to
   the rounded whole, whatever the whole is (the node's KG is the sum of rounded leaves, which plain rounding of the parts
   cannot always reach — the v2.7.0 review found 13 cards in 6,245 that missed by 1 KG) */
function fdnApportion(v,target){var T=Math.round(target||0),s=v.reduce(function(a,x){return a+(x>0?x:0);},0);if(!s||T<=0)return v.map(function(){return 0;});
  var q=v.map(function(x){return (x>0?x:0)/s*T;}),f=q.map(Math.floor),left=T-f.reduce(function(a,x){return a+x;},0),ix=q.map(function(x,i){return i;}).sort(function(a,b){return (q[b]-f[b])-(q[a]-f[a])||v[b]-v[a];});
  for(var j=0;j<left;j++)f[ix[j%ix.length]]++;return f;}
/* one pass over the slice rows, once per fdCalc result: the readings of every node, and each line's own Daily FC and
   Dispatch (date × customer × SKU) and CDP (date × SKU, all customers) */
function fdnIndex(D){if(D._fdn)return D._fdn;var K=fdKeyFn(),byDS={},byGK={},lineK={},R={},ds={},gk={},line={},tot={f:0,a:0,cdp:0,n:0};
  (D.atoms||[]).forEach(function(a){var s=a.src,ids=["all","side:"+a.side,"why:"+a.why,"root:"+a.root],M;
    if(s){var kd=s.d+"|"+fdnSku(s.sku);M=byDS[kd]||(byDS[kd]={});lineK[s.d+"|"+(s.bp||"(none)")+"|"+fdnSku(s.sku)]=1;}else M=byGK[a.gk]||(byGK[a.gk]={});
    ids.forEach(function(id){M[id]=1;});});
  var hasG=Object.keys(byGK).length>0;
  /* v3.0.0: the same sums in the same order as fdnIndexRef below, without building two key texts and a set for every
     row (3.3 s of a 12 s Overview on 1.28 million rows): the keys of a date × SKU, of a deviation-level group and of a
     date × customer × SKU are worked out once and found again through small maps */
  var rows=D._rows||[],DS=new Map(),GK=new Map(),NONE={};
  for(var i=0;i<rows.length;i++){var r=rows[i],f=r.f||0,av=r.a||0,c=r.cdp||0;if(!f&&!av&&!c)continue;tot.f+=f;tot.a+=av;tot.cdp+=c;tot.n++;
    var md=DS.get(r.d);if(md===undefined)DS.set(r.d,md=new Map());var e=md.get(r.sku);
    if(e===undefined){var kd=r.d+"|"+fdnSku(r.sku);e={kd:kd,a1:byDS[kd]||null,x:null,ln:new Map(),cb:new Map()};md.set(r.sku,e);}
    var ge=null;
    if(hasG){var m1=GK.get(r.p);if(m1===undefined)GK.set(r.p,m1=new Map());var m2=m1.get(r.s);if(m2===undefined)m1.set(r.s,m2=new Map());var m3=m2.get(r.c);if(m3===undefined)m2.set(r.c,m3=new Map());ge=m3.get(r.ch);
      if(ge===undefined){var g=K(r.p,r.s,r.c,r.ch);ge={g:g,a2:g!=null?(byGK[g]||null):null,y:null};m3.set(r.ch,ge);}}
    var a1=e.a1,a2=ge?ge.a2:null;
    if(a1){var x=e.x||(e.x=ds[e.kd]||(ds[e.kd]={f:0,a:0,cdp:0}));x.f+=f;x.a+=av;x.cdp+=c;}
    if(a2){var y=ge.y||(ge.y=gk[ge.g]||(gk[ge.g]={f:0,a:0,cdp:0}));y.f+=f;y.a+=av;y.cdp+=c;}
    if(a1||a2){var ck=a2||NONE,L=e.cb.get(ck);
      if(L===undefined){var hit={},id;if(a1)for(id in a1)hit[id]=1;if(a2)for(id in a2)hit[id]=1;L=[];for(id in hit)L.push(R[id]||(R[id]={f:0,a:0,cdp:0,n:0}));e.cb.set(ck,L);}
      for(var j=0;j<L.length;j++){var o=L[j];o.f+=f;o.a+=av;o.cdp+=c;o.n++;}}
    var z=e.ln.get(r.bp);if(z===undefined){var kl=r.d+"|"+(r.bp||"(none)")+"|"+fdnSku(r.sku);z=lineK[kl]?(line[kl]||(line[kl]={f:0,a:0})):null;e.ln.set(r.bp,z);}
    if(z){z.f+=f;z.a+=av;}}
  var I={R:R,ds:ds,gk:gk,line:line,tot:tot};Object.defineProperty(D,"_fdn",{value:I});return I;}
/* the original loop, kept as the reference the fixtures compare with */
function fdnIndexRef(D){var K=fdKeyFn(),byDS={},byGK={},lineK={},R={},ds={},gk={},line={},tot={f:0,a:0,cdp:0,n:0};
  (D.atoms||[]).forEach(function(a){var s=a.src,ids=["all","side:"+a.side,"why:"+a.why,"root:"+a.root],M;
    if(s){var kd=s.d+"|"+fdnSku(s.sku);M=byDS[kd]||(byDS[kd]={});lineK[s.d+"|"+(s.bp||"(none)")+"|"+fdnSku(s.sku)]=1;}else M=byGK[a.gk]||(byGK[a.gk]={});
    ids.forEach(function(id){M[id]=1;});});
  var hasG=Object.keys(byGK).length>0;
  (D._rows||[]).forEach(function(r){var f=r.f||0,av=r.a||0,c=r.cdp||0;if(!f&&!av&&!c)return;tot.f+=f;tot.a+=av;tot.cdp+=c;tot.n++;
    var kd=r.d+"|"+fdnSku(r.sku),a1=byDS[kd],g=hasG?K(r.p,r.s,r.c,r.ch):null,a2=g!=null?byGK[g]:null,hit={},id;
    if(a1){for(id in a1)hit[id]=1;var x=ds[kd]||(ds[kd]={f:0,a:0,cdp:0});x.f+=f;x.a+=av;x.cdp+=c;}
    if(a2){for(id in a2)hit[id]=1;var y=gk[g]||(gk[g]={f:0,a:0,cdp:0});y.f+=f;y.a+=av;y.cdp+=c;}
    for(id in hit){var o=R[id]||(R[id]={f:0,a:0,cdp:0,n:0});o.f+=f;o.a+=av;o.cdp+=c;o.n++;}
    var kl=r.d+"|"+(r.bp||"(none)")+"|"+fdnSku(r.sku);if(lineK[kl]){var z=line[kl]||(line[kl]={f:0,a:0});z.f+=f;z.a+=av;}});
  return {R:R,ds:ds,gk:gk,line:line,tot:tot};}
if(window.__TEST__&&window.__FAST)window.__FAST.fdnRef=function(D){return fdnIndexRef(D);};
function fdnZero(){return {f:0,a:0,cdp:0,n:0};}
function fdnSigned(v){return Math.abs(v)<0.5?"0":(v>0?"+":"−")+fmtKg(Math.abs(v));}
function fdnGkLabel(gk){var o=fdKeyAt(gk);return [o.p,o.s,o.c,o.ch].filter(Boolean).join(" · ")||"the whole selection";}
function fdnCust(bp){return bp==="(none)"?"(no customer)":rcCustName(bp);}
function fdnSkuLabel(sku,desc){return (sku==="(none)"?"(no SKU)":sku)+(desc?" — "+desc:"");}
/* the node: its name and shown figures as in the tree, then every list apportioned to the shown KG */
function fdnData(D,X,sel){var one=D.from===D.to,t=sel.t,k=sel.k,o,warn=fdWarnText(D," on this card");
  if(t==="side")o={name:k==="short"?"Shortfall":"Oversupply",pts:k==="short"?X.sh:X.ov,kg:k==="short"?X.shKg:X.ovKg,side:k,eye:"Fulfillment delta",
    desc:k==="short"?"Daily FC above dispatch. Each KG reads from its order: the Daily FC line’s date, customer and SKU.":"Dispatch above the Daily FC. Each KG reads from the dispatch line: its date, customer and SKU."};
  else if(t==="why"){var sd=FD_SH.indexOf(k)>=0?"short":"over";o={name:fdWhyName(k,one),pts:X.P[k],kg:X.G[k],side:sd,root:FD_ROOT[k],eye:"Fulfillment delta · "+(sd==="short"?"Shortfall":"Oversupply")+" · "+fdRootName(FD_ROOT[k]),desc:FDN_DESC[k]||""};
    if(one&&k==="later")o.desc=o.desc.replace("after the dates","after the day");if(one&&k==="earlier")o.desc=o.desc.replace("in the dates","on the day");}
  else if(t==="root"){var c=X.cell[k]||{pts:0,kg:0},r=FD_ROOTS.filter(function(x){return x[0]===k;})[0];o={name:fdRootName(k),pts:c.pts,kg:c.kg,root:k,eye:"Fulfillment delta · root cause",desc:r?r[2].charAt(0).toUpperCase()+r[2].slice(1)+".":""};}
  else o={name:"Fulfillment delta",pts:X.tot,kg:X.tKg,eye:warn?"Fulfillment delta":"100 % − Fulfillment "+fmtPct(D.fulfil,1),desc:"Every KG of the delta, each in one place: a shortfall reads from its order line, an oversupply from its dispatch line."};
  var A=fdnAtoms(D,sel),I=fdnIndex(D),raw=sum(A,function(a){return a.kg;}),C={},Kq={},T={},L={},U={};
  var add=function(M,key,kg,ex){var e=M[key]||(M[key]={k:key,kg:0});e.kg+=kg;if(ex&&!e.desc)e.desc=ex;return e;};
  A.forEach(function(a){var s=a.src;if(s){var bp=s.bp||"(none)",sku=fdnSku(s.sku),kl=s.d+"|"+bp+"|"+sku;add(C,bp,a.kg);add(Kq,sku,a.kg,s.desc||"");add(T,s.d,a.kg);
      var l=L[kl]||(L[kl]={d:s.d,bp:bp,sku:sku,desc:"",p:s.p||"",s:s.s||"",kg:0,sh:0,ov:0});l.kg+=a.kg;l[a.side==="short"?"sh":"ov"]+=a.kg;if(!l.desc&&s.desc)l.desc=s.desc;}
    else{var u=U[a.gk]||(U[a.gk]={gk:a.gk,kg:0,sh:0,ov:0});u.kg+=a.kg;u[a.side==="short"?"sh":"ov"]+=a.kg;}});
  var unKg=sum(Object.keys(U).map(function(g){return U[g];}),function(u){return u.kg;});
  if(unKg>0){add(C,"\u0000u",unKg);add(Kq,"\u0000u",unKg);add(T,"\u0000u",unKg);}
  var list=function(M,byDate){var E=Object.keys(M).map(function(q){return M[q];});E.sort(byDate?function(a,b){return a.k==="\u0000u"?1:b.k==="\u0000u"?-1:a.k<b.k?-1:a.k>b.k?1:0;}:function(a,b){return b.kg-a.kg;});
    var g=fdnApportion(E.map(function(e){return e.kg;}),o.kg);E.forEach(function(e,i){e.shown=g[i];e.share=raw?e.kg/raw:null;});return E;};
  var lines=Object.keys(L).map(function(q){var l=L[q],x=I.line[q]||{f:0,a:0},c=I.ds[l.d+"|"+l.sku]||{cdp:0};l.f=x.f;l.a=x.a;l.cdp=c.cdp;return l;})
    .concat(Object.keys(U).map(function(g){var u=U[g],r=I.gk[g]||{f:0,a:0,cdp:0};return {d:"",bp:"",sku:"",desc:fdnGkLabel(g),un:true,gk:g,kg:u.kg,sh:u.sh,ov:u.ov,f:r.f,a:r.a,cdp:r.cdp};}))
    .sort(function(a,b){return b.kg-a.kg;});
  var side=o.side==="short"?X.shKg:o.side==="over"?X.ovKg:null,cust=list(C),skuL=list(Kq),date=list(T,true),tot=function(L){return L.reduce(function(a,e){return a+e.shown;},0);},kgR=Math.round(o.kg||0);
  return {sel:sel,id:fdnId(sel),name:o.name,eye:o.eye,desc:o.desc,pts:o.pts,kg:o.kg,raw:raw,share:X.tKg?o.kg/X.tKg:null,side:o.side||null,sideShare:side?o.kg/side:null,root:o.root||null,warn:warn,
    rd:I.R[fdnId(sel)]||fdnZero(),tot:I.tot,unKg:unKg,cust:cust,sku:skuL,date:date,lines:lines,adds:cust.length>0&&tot(cust)===kgR&&tot(skuL)===kgR&&tot(date)===kgR,
    dates:one?dLabel(D.from,true):dLabel(D.from)+" – "+dLabel(D.to),grain:fdGrainShort(D.grain),hasCdp:I.tot.cdp>0};}
function fdnRd(Z){var m=function(cls,l,v,s){return '<span class="fdn-m '+cls+'"><i><em class="fdn-dot"></em>'+esc(l)+'</i><b>'+v+'</b><small>'+esc(s)+'</small></span>';},r=Z.rd;
  return '<h4 class="fdn-sh">Daily FC, Dispatch and CDP '+esc(FDN_RD)+'</h4><div class="fdn-rd">'+m("dfc","Daily FC",fmtKg(r.f),"KG")+m("disp","Dispatch",fmtKg(r.a),"KG")+m("cdp","CDP",Z.hasCdp?fmtKg(r.cdp):"—",Z.hasCdp?"KG":"no CDP loaded")+
    m("gap","Dispatch − Daily FC",fdnSigned(r.a-r.f),"KG")+'</div>'+
    '<p class="fdn-n">Context, not a split: the '+fmtKg(r.n)+' rows on the same dates and SKUs as this KG, for every customer of those SKUs — CDP has no customer, so date × SKU is where the three meet'+
    (Z.unKg>0.5?'; the '+fmtKg(Z.unKg)+' KG no line explains reads the rows of its '+esc(Z.grain):'')+'. They are not added across causes.</p>';}
function fdnList(id,title,E,lab,all){var n=E.length,cut=!all&&n>FDN_TOP;if(!n)return '';var mx=Math.max.apply(null,E.map(function(e){return e.kg;}).concat([1]));
  var D2=all?E.filter(function(e){return e.k!=="\u0000u";}):[],mx2=Math.max.apply(null,D2.map(function(e){return e.kg;}).concat([1])),strip=D2.length>1?'<div class="fdn-strip" role="img" aria-label="'+esc("KG by date: "+D2.map(function(e){return dLabel(e.k)+" "+fmtKg(e.shown);}).join(", "))+'">'+
    D2.map(function(e){return '<i title="'+esc(dLabel(e.k)+" · "+fmtKg(e.shown)+" KG")+'"><em style="height:'+Math.max(2,Math.round(e.kg/mx2*100))+'%"></em></i>';}).join("")+'</div>':'';
  return '<section class="fdn-l" data-l="'+id+'" aria-label="'+esc(title)+'"><h4>'+esc(title)+' <small>'+n+'</small></h4>'+strip+'<ol'+(cut?' class="fdn-cut"':all?' class="fdn-dates"':'')+'>'+E.slice(0,300).map(function(e,i){var u=e.k==="\u0000u",t=u?"(not traced to a line)":lab(e);
    var sub=!u&&id==="sku"&&e.desc?'<small>'+esc(e.desc)+'</small>':'',main=!u&&id==="sku"?(e.k==="(none)"?"(no SKU)":e.k):t;
    return '<li'+(cut&&i>=FDN_TOP?' class="fdn-x"':'')+(u?' data-un="1"':'')+'><span title="'+esc(t)+'">'+esc(main)+sub+'</span><b>'+fmtKg(e.shown)+'</b><i>'+fmtPct(e.share,0)+'</i><em class="fdn-bar" style="width:'+Math.max(1,Math.round(e.kg/mx*100))+'%"></em></li>';}).join("")+'</ol>'+
    (cut?'<button type="button" class="fdn-more" data-fdn-more="'+id+'" aria-expanded="false">Show all '+n+'</button>':'')+(n>300?'<p class="fdn-n">The 300 largest are listed; Excel has all '+n+'.</p>':'')+'</section>';}
function fdnBody(Z){var k=function(l,v,s){return '<span><i>'+esc(l)+'</i><b>'+v+'</b>'+(s?'<small>'+esc(s)+'</small>':'')+'</span>';};
  var head='<div class="fdn-k">'+k("% of the Daily FC",fdN(Z.pts),"as in the tree")+k("KG",fmtKg(Z.kg),"")+k("Share of the delta",fmtPct(Z.share,0),"")+(Z.side?k("Share of the "+(Z.side==="short"?"shortfall":"oversupply"),fmtPct(Z.sideShare,0),""):"")+'</div>';
  var warn=Z.warn?'<p class="fd-note fdn-warn">'+esc(Z.warn)+'</p>':'';
  var sums=!Z.cust.length?'<p class="fdn-n">Nothing in this part of the delta for the dates and slicers set.</p>':Z.adds?'<p class="fdn-ok"><b class="fdn-ck">✓</b> The customers, the SKUs and the dates each add up to '+fmtKg(Z.kg)+' KG, the node’s KG in the tree.</p>':
    '<p class="fdn-n">The lists are rounded to whole KG; they add up to '+fmtKg(Z.cust.reduce(function(a,e){return a+e.shown;},0))+' KG.</p>';
  var lists='<div class="fdn-g">'+fdnList("cust","By customer",Z.cust,function(e){return fdnCust(e.k);})+fdnList("sku","By SKU — item code and description",Z.sku,function(e){return fdnSkuLabel(e.k,e.desc);})+
    fdnList("date","By date",Z.date,function(e){return dLabel(e.k);},true)+'</div>';
  var L=Z.lines,sh=L.slice(0,FDN_LINES),hc=Z.hasCdp;
  var tbl=L.length?'<h4 class="fdn-lh">Lines — '+fmtKg(L.length)+(L.length>FDN_LINES?', the '+FDN_LINES+' largest shown':'')+'</h4><div class="tblwrap fdn-lines"><table class="mx fdn-t"><thead><tr><th>Date</th><th style="text-align:left">Customer</th><th style="text-align:left">SKU</th><th style="text-align:left">Item description</th><th>KG of this part</th>'+
      '<th title="Daily FC of this customer, SKU and date">Daily FC</th><th title="Dispatch of this customer, SKU and date">Dispatch</th><th title="CDP of this SKU and date, all customers (CDP has no customer)">CDP</th></tr></thead><tbody>'+
    sh.map(function(l){return '<tr'+(l.un?' class="fdn-un"':'')+'><td>'+(l.un?'—':esc(dLabel(l.d)))+'</td><td style="text-align:left">'+(l.un?'<i>Not traced to a line</i>':esc(fdnCust(l.bp)))+'</td><td style="text-align:left">'+(l.un?'—':esc(l.sku==="(none)"?"(no SKU)":l.sku))+'</td><td style="text-align:left">'+esc(l.desc||"")+(l.un?' <span class="dk-small">'+esc(Z.grain)+'</span>':'')+'</td>'+
      '<td><b>'+fmtKg(l.kg)+'</b></td><td>'+fmtKg(l.f)+'</td><td>'+fmtKg(l.a)+'</td><td>'+(hc?fmtKg(l.cdp):'—')+'</td></tr>';}).join("")+'</tbody></table></div>'+
    '<p class="fdn-n">A line is a date, customer and SKU. Daily FC and Dispatch are that customer’s; CDP is the SKU’s on that date, all customers. A shortfall line is dated by its order, an oversupply line by its dispatch. “KG of this part” is the line’s share of the gap at its '+esc(Z.grain)+' after netting, in proportion, so it can differ from its own Daily FC − Dispatch.</p>':'';
  return head+warn+fdnRd(Z)+(Z.desc?'<p class="fdn-d">'+esc(Z.desc)+'</p>':'')+sums+lists+tbl;}
function fdnHtml(Z){var x=can("export")?'<button type="button" class="btn ghost fdn-xl" data-fdn-xl>Excel</button>':'';
  return '<header class="fdn-h"><div class="fdn-ht"><small class="fdn-eye">'+esc(Z.eye)+'</small><h3 id="fdnTitle" tabindex="-1">'+esc(Z.name)+'</h3><p class="fdn-dt">'+esc(Z.dates)+' · by '+esc(Z.grain)+'</p></div>'+
    '<div class="fdn-hb">'+x+'<button type="button" class="fdn-close" data-fdn-close aria-label="Close the card">×</button></div></header><div class="fdn-b" style="--fdn-c:'+(Z.root?"var(--mc-"+Z.root+")":Z.side==="short"?"var(--bad)":Z.side==="over"?"var(--warn)":"var(--sub)")+'">'+fdnBody(Z)+'</div>';}
/* the readings table at the end of the panel (before the hidden tree table, so the panel's Excel sheets keep their
   numbers): per root cause, the Daily FC, Dispatch and CDP on the same dates and SKUs as its KG; then the whole delta;
   then the whole selection, which equals the Overview's cards */
function fdnReadBlock(D,X){try{if(!D._rows)return "";var I=fdnIndex(D),hc=I.tot.cdp>0,row=function(at,name,o,cls){o=o||fdnZero();return '<tr'+(cls?' class="'+cls+'"':'')+at+'><td style="text-align:left">'+name+'</td><td>'+fmtKg(o.f)+'</td><td>'+fmtKg(o.a)+'</td><td>'+(hc?fmtKg(o.cdp):'—')+'</td><td>'+fdnSigned(o.a-o.f)+'</td><td>'+fmtKg(o.n)+'</td></tr>';};
    var th=function(cls,l){return '<th><em class="fdn-dot fdn-'+cls+'"></em>'+l+'</th>';};
    return '<div class="mc-col fdn-rdb"><h4 class="mc-h">Daily FC, Dispatch and CDP on the same dates and SKUs as each root cause</h4><div class="tblwrap"><table class="mx mc-rd"><thead><tr><th style="text-align:left">Root cause</th>'+th("dfc","Daily FC")+th("disp","Dispatch")+th("cdp","CDP")+'<th>Dispatch − Daily FC</th><th>Rows</th></tr></thead><tbody>'+
      FD_ROOTS.map(function(r){var c=X.cell[r[0]];return c&&c.kg>0?row(' data-fdn="root:'+r[0]+'"','<i class="mc-sw" style="background:var(--mc-'+r[0]+')"></i>'+fdnBtn(r[1]),I.R["root:"+r[0]],"click"):"";}).join("")+
      row(' data-fdn="all"',fdnBtn("The whole delta"),I.R.all,"click fdn-all")+row("","The whole selection (= the Overview’s cards)",I.tot,"tot")+'</tbody></table></div>'+
      '<p class="mc-check">Context, not a split: each root cause reads the rows on the same dates and SKUs as its KG, for every customer of those SKUs (CDP has no customer); KG no line explains reads its '+esc(fdGrainShort(D.grain))+'. A row can sit behind more than one root cause, so the rows are not added up; the last line is the whole selection, as on the Overview’s cards. Click a root cause for its card.</p></div>';}
  catch(e){console.error(e);return "";}}
function fdnExcel(Z){if(!window.XLSX||!can("export")){toast("Excel export isn't available.",true);return;}var wb=XLSX.utils.book_new(),used={};
  var add=function(name,aoa,fmt){var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=(aoa[0]||[]).map(function(h,i){return {wch:i===0?30:Math.max(12,String(h).length+2)};});
    (fmt||[]).forEach(function(f){for(var r=f[0];r<=(f[2]==null?aoa.length-1:f[2]);r++){var c=ws[XLSX.utils.encode_cell({r:r,c:f[1]})];if(c&&c.t==="n")c.z=f[3];}});
    var n=name.slice(0,31);while(used[n])n=n.slice(0,29)+"_"+Object.keys(used).length;used[n]=1;XLSX.utils.book_append_sheet(wb,ws,n);};
  var r=Z.rd,lab=function(e,f){return e.k==="\u0000u"?"(not traced to a line)":f(e);},sh=function(e){return e.share==null?"":e.share;};
  add("Card",[["Part of the delta",Z.name],["Where",Z.eye],["Dates",Z.dates],["Grain",Z.grain],["Filters",filtersText()],["% of the Daily FC",Z.pts/100],["KG",Math.round(Z.kg)],["Share of the delta",Z.share==null?"":Z.share],
    ["Daily FC on the same dates and SKUs, all customers (KG)",Math.round(r.f)],["Dispatch on the same dates and SKUs, all customers (KG)",Math.round(r.a)],["CDP on the same dates and SKUs (KG)",Z.hasCdp?Math.round(r.cdp):""],["Source rows",r.n],
    ["How it reads","Context, not a split: the rows on the same dates and SKUs as this KG, for every customer of those SKUs; CDP has no customer, so it is read at date × SKU. KG no line explains reads the rows of its grain key."],
    ["Note",Z.warn||""],["Exported",new Date().toLocaleString()]],[[5,1,5,"0.0%"],[7,1,7,"0%"]]);
  add("By customer",[["Customer","KG","Share"]].concat(Z.cust.map(function(e){return [lab(e,function(x){return fdnCust(x.k);}),e.shown,sh(e)];})),[[1,2,null,"0%"]]);
  add("By SKU",[["SKU","Item description","KG","Share"]].concat(Z.sku.map(function(e){return [lab(e,function(x){return x.k==="(none)"?"(no SKU)":x.k;}),e.k==="\u0000u"?"":e.desc||"",e.shown,sh(e)];})),[[1,3,null,"0%"]]);
  add("By date",[["Date","KG","Share"]].concat(Z.date.map(function(e){return [e.k==="\u0000u"?"(not traced to a line)":e.k,e.shown,sh(e)];})),[[1,2,null,"0%"]]);
  add("Lines",[["Date","Customer","SKU","Item description","KG of this part","Daily FC (this customer)","Dispatch (this customer)","CDP (the SKU, all customers)"]].concat(Z.lines.map(function(l){return l.un?["","Not traced to a line","",l.desc+" ("+Z.grain+")",Math.round(l.kg),Math.round(l.f),Math.round(l.a),Z.hasCdp?Math.round(l.cdp):""]:
    [l.d,fdnCust(l.bp),l.sku==="(none)"?"":l.sku,l.desc||"",Math.round(l.kg),Math.round(l.f),Math.round(l.a),Z.hasCdp?Math.round(l.cdp):""];})));
  var nm="Order_Fulfillment_delta_"+Z.name.replace(/[^A-Za-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,40)+".xlsx";
  saveBlob(nm,new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export delta card",Z.name);toast("Excel file downloaded.");}
function fdnMark(){document.querySelectorAll("#page [data-fdn]").forEach(function(n){var on=FDN.sel!=null&&n.getAttribute("data-fdn")===FDN.sel;n.classList.toggle("fdn-on",on);var b=n.querySelector(".fdn-btn");if(b)b.setAttribute("aria-expanded",on?"true":"false");});}
/* below the sticky header and slicers, above the tabs, so they stay usable while the card is open (a phone uses the bottom sheet) */
function fdnPlace(){var p=document.getElementById("fdnPanel");if(!p||p.hidden)return;if(window.matchMedia&&matchMedia("(max-width:640px)").matches){p.style.top="";p.style.bottom="";return;}
  var t=0,b=0,H=innerHeight;document.querySelectorAll(".appbar,.slicebar").forEach(function(e){var r=e.getBoundingClientRect();if(r.height&&r.top<H/2&&r.bottom>t)t=r.bottom;});
  var fb=document.getElementById("fbSave");for(var e=fb;e&&e!==document.body;e=e.parentElement){var ps=getComputedStyle(e).position;if(ps==="sticky"||ps==="fixed"){var r=e.getBoundingClientRect();if(r.height&&r.top<H/2&&r.bottom>t)t=r.bottom;break;}}
  var tb=document.getElementById("tabs");if(tb){var q=tb.getBoundingClientRect(),pq=getComputedStyle(tb).position;if(q.height&&q.top>H/2&&(pq==="fixed"||pq==="sticky"||q.bottom>=H-4))b=Math.max(0,H-q.top);} /* the tab bar at the foot of the window, whether fixed or the last row of the layout */
  t=Math.max(0,Math.min(Math.round(t),H-320));p.style.top=t+"px";p.style.bottom=Math.round(b)+"px";}
function fdnPlaceLater(){if(FDN.sel==null||FDN.raf)return;FDN.raf=requestAnimationFrame(function(){FDN.raf=0;fdnPlace();});}
function fdnPanel(){var p=document.getElementById("fdnPanel");if(p)return p;p=document.createElement("aside");p.id="fdnPanel";p.className="fdn";p.setAttribute("role","dialog");p.setAttribute("aria-labelledby","fdnTitle");p.setAttribute("data-html2canvas-ignore","true");p.hidden=true;
  p.addEventListener("click",function(e){if(e.target.closest("[data-fdn-close]")){fdnClose(true);return;}if(e.target.closest("[data-fdn-xl]")){if(FDN.Z)fdnExcel(FDN.Z);return;}
    var m=e.target.closest("[data-fdn-more]");if(m){var s=m.closest("section"),ol=s&&s.querySelector("ol"),open=m.getAttribute("aria-expanded")!=="true";if(ol)ol.classList.toggle("fdn-all",open);m.setAttribute("aria-expanded",open?"true":"false");m.textContent=open?"Show fewer":"Show all "+(ol?ol.children.length:"");}});
  document.body.appendChild(p);window.addEventListener("resize",fdnPlaceLater);window.addEventListener("scroll",fdnPlaceLater,true);return p;}
/* which control inside the card had the focus, so a redraw puts it back */
function fdnFocusKey(p){var a=document.activeElement;if(!a||!p.contains(a))return null;if(a.hasAttribute("data-fdn-close"))return "[data-fdn-close]";if(a.hasAttribute("data-fdn-xl"))return "[data-fdn-xl]";
  if(a.hasAttribute("data-fdn-more"))return '[data-fdn-more="'+a.getAttribute("data-fdn-more")+'"]';return "#fdnTitle";}
function fdnOpen(id,focus,oi){var sel=fdnSel(id);if(!fdnOk(sel))return false;var sl=slice();if(!sl.rows.length)return false;var D=fdCalc(sl);if(!D.F||D.fulfil==null)return false;
  var Z=fdnData(D,fdShown(D),sel),p=fdnPanel(),keep=p.querySelector(".fdn-b"),same=FDN.sel===Z.id,y=keep&&same?keep.scrollTop:0,fk=same?fdnFocusKey(p):null;
  if(oi!=null)FDN.oi=oi;else if(!same)FDN.oi=0;FDN.sel=Z.id;FDN.Z=Z;p.innerHTML=fdnHtml(Z);p.hidden=false;p.classList.add("on");document.documentElement.classList.add("fdn-open");fdnPlace();
  var b=p.querySelector(".fdn-b");if(b&&y)b.scrollTop=y;fdnMark();var f=focus?p.querySelector("#fdnTitle"):fk?p.querySelector(fk)||p.querySelector("#fdnTitle"):null;if(f)f.focus();return true;}
function fdnOpener(id){var L=document.querySelectorAll('#page [data-fdn="'+id+'"]'),n=L[FDN.oi]||L[0];return n?n.querySelector(".fdn-btn")||n:null;}
function fdnClose(back){var p=document.getElementById("fdnPanel"),id=FDN.sel,had=p&&p.contains(document.activeElement);FDN.sel=null;FDN.Z=null;if(p){p.classList.remove("on");p.hidden=true;p.innerHTML="";}document.documentElement.classList.remove("fdn-open");fdnMark();
  if(id&&(back||had)){var n=fdnOpener(id)||fdnOpener("all");if(n)n.focus();}}
/* after any redraw: the card follows the new slice while its node is in the tree; it closes when the node or the tree is gone */
function fdnSync(){FDN.sync=0;if(FDN.sel==null)return;if(!document.querySelector('#page .fd [data-fdn="'+FDN.sel+'"]')){fdnClose(false);return;}if(!fdnOpen(FDN.sel,false))fdnClose(false);}
function fdnLater(){if(!FDN.sync)FDN.sync=setTimeout(fdnSync,0);}
function fdnWire(el){var box=el.querySelector(".fd");if(!box||box._fdn)return;box._fdn=1;
  box.addEventListener("click",function(e){var n=e.target.closest("[data-fdn]");if(!n||!box.contains(n))return;if(e.target.closest("a,input,select,textarea")||(e.target.closest("button")&&!e.target.closest(".fdn-btn")))return;
    var id=n.getAttribute("data-fdn"),L=Array.prototype.slice.call(document.querySelectorAll('#page [data-fdn="'+id+'"]'));fdnOpen(id,true,Math.max(0,L.indexOf(n)));});}
/* Esc closes the card — but never in the same press as an open dropdown or dialog: those close first (capture phase, before
   the base's own Esc handlers run) */
document.addEventListener("keydown",function(e){if(e.key!=="Escape"||FDN.sel==null||e.defaultPrevented)return;var mr=document.getElementById("modalRoot");if(mr&&mr.firstChild)return;if(typeof openPop!=="undefined"&&openPop)return;
  if(document.querySelector(".ddpop,.dd-pop"))return;e.preventDefault();fdnClose(true);},true);
var _fdMountFDN=fdMount;fdMount=function(el,where){_fdMountFDN(el,where);try{fdnWire(el);fdnLater();}catch(e){console.error(e);}};
var _renderPageFDN=renderPage;renderPage=function(k){_renderPageFDN(k);if(FDN.sel!=null)fdnLater();};
