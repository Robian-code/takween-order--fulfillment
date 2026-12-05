/* ================= KG flow — a Sankey of where every KG went (v1.21) =================
   Product → category → outcome, every ribbon as wide as its KG (one px-per-KG scale for the whole figure), on the same
   outcome split as the outcome hub (dkFullLevels / DK_FULL), so every column adds up to Daily FC + floor balance / off-forecast.
   Drawn to the Sankey rules of cathrynlavery/diagram-design: exactly three columns, outcomes grouped in the page's own
   words (On time in full · Changed · Late · Backlog / Not dispatched · Floor balance / off-forecast), ribbons muted with one accent path (the
   largest failure), both curve controls on the midpoint, no arrowheads, column eyebrows, labels outside column 1,
   centred in the gutter above column 2, beside column 3.
   Motion (Dune only, ideas from Dakkshin/after-effects-mcp's keyframed layers and the motion rules of
   nextlevelbuilder/ui-ux-pro-max-skill and Leonxlnx/taste-skill): one reveal on arrival that ends complete — columns,
   then ribbons wiping left to right, then labels; one slow flow token loops along the accent path (≥ 3 s). Transform,
   opacity and clip only; captures, the static frame and reduced motion show the complete figure.                     */
var FL_GROUPS=[["ok","On time, in full",["ok"]],["chg","Changed",["qdown","qup","szup","szdn","cat"]],["late","Late",["late"]],["miss","Backlog",["short","none"]],["floor","Floor balance / off-forecast",["floor"]]];
function flModel(R,all){var t=theme(),dc=dkFullCol(),gcol={ok:t.good,chg:dc.qdown,late:dc.late,miss:t.bad,floor:dc.floor},cols=[[],[],[]],links=[],cat={},out={};
  prodsAll().forEach(function(p){var L=dkFullLevels(R,p);if(!L.length||!(L[0].Z.base>0.5))return;var pid="p:"+p;cols[0].push({id:pid,label:p,kg:L[0].Z.base,kind:"p",p:p,color:prodColor(p)});
    var rest=L[0].Z.base,rb={};DK_FULL.forEach(function(x){rb[x[0]]=L[0].Z.b[x[0]]||0;});
    L.slice(1).forEach(function(s){if(!(s.Z.base>0.5))return;rest-=s.Z.base;DK_FULL.forEach(function(x){rb[x[0]]-=s.Z.b[x[0]]||0;});var cid="c:"+s.p;(cat[cid]=cat[cid]||{id:cid,label:s.p,kg:0,kind:"c",c:s.p,b:{}}).kg+=s.Z.base;links.push({s:pid,t:cid,kg:s.Z.base});DK_FULL.forEach(function(x){cat[cid].b[x[0]]=(cat[cid].b[x[0]]||0)+(s.Z.b[x[0]]||0);});});
    if(rest>0.5){var oid="c:Other";(cat[oid]=cat[oid]||{id:oid,label:"Other",kg:0,kind:"c",c:null,b:{}}).kg+=rest;links.push({s:pid,t:oid,kg:rest});DK_FULL.forEach(function(x){cat[oid].b[x[0]]=(cat[oid].b[x[0]]||0)+Math.max(0,rb[x[0]]);});}});
  cols[0].sort(function(a,b){return b.kg-a.kg;});
  cols[1]=Object.keys(cat).map(function(k){return cat[k];}).sort(function(a,b){var o=["Fresh","Frozen","Consumer Pack","Other"];return o.indexOf(a.label)-o.indexOf(b.label);});
  cols[1].forEach(function(c){c.color=t.sub;FL_GROUPS.forEach(function(g){var v=g[2].reduce(function(a,k){return a+(c.b[k]||0);},0);if(v<=0.5)return;var oid="o:"+g[0];
    var o=out[oid]=out[oid]||{id:oid,label:g[1],kg:0,kind:"o",g:g[0],keys:g[2],color:gcol[g[0]],split:{}};o.kg+=v;g[2].forEach(function(k){o.split[k]=(o.split[k]||0)+(c.b[k]||0);});links.push({s:c.id,t:oid,kg:v});});});
  cols[2]=FL_GROUPS.map(function(g){return out["o:"+g[0]];}).filter(Boolean);
  var fail=cols[2].filter(function(o){return o.g==="chg"||o.g==="late"||o.g==="miss";}).sort(function(a,b){return b.kg-a.kg;})[0];
  return {cols:cols,links:links,total:all.base,focus:fail?fail.id:null};}
function flAnimOk(){return document.documentElement.getAttribute("data-theme")==="abyss"&&!reducedMotion()&&!(typeof DK!=="undefined"&&DK.exporting);}
function flDraw(host,M,opts){opts=opts||{};host.innerHTML="";var NS="http://www.w3.org/2000/svg",W=Math.max(340,Math.round(host.clientWidth||640)),wh=parseInt(getComputedStyle(document.documentElement).getPropertyValue("--wh"),10)||640,H=Math.round(Math.max(300,Math.min(W*0.6,wh*0.62,720)));
  var anim=flAnimOk()&&(typeof amFresh!=="function"||amFresh()),box=document.createElement("div");box.className="fl"+(anim?" fl-anim":"")+(flAnimOk()?" fl-live":"");box.tabIndex=0;box.setAttribute("role","group");box.setAttribute("aria-label","KG flow: product, category, outcome");host.appendChild(box);
  var svg=document.createElementNS(NS,"svg");svg.setAttribute("viewBox","0 0 "+W+" "+H);svg.setAttribute("width",W);svg.setAttribute("height",H);svg.setAttribute("role","img");box.appendChild(svg);
  var cap=document.createElement("div");cap.className="fl-cap";cap.setAttribute("aria-live","polite");box.appendChild(cap);
  var el=function(tag,a,p){var e=document.createElementNS(NS,tag);for(var k in a)if(a[k]!=null)e.setAttribute(k,a[k]);(p||svg).appendChild(e);return e;};
  var nw=12,head=22,padB=10,gap=Math.max(14,Math.round(H*0.05)),labL=Math.min(130,Math.round(W*0.17)),labR=Math.min(170,Math.round(W*0.22)),xs=[labL,Math.round((labL+W-labR-nw)/2),W-labR-nw];
  var avail=H-head-padB,k=Infinity;M.cols.forEach(function(c){var tot=c.reduce(function(a,n){return a+n.kg;},0);if(tot>0)k=Math.min(k,(avail-gap*(c.length-1))/tot);});if(!isFinite(k)||k<=0)k=0.0001;
  var N={};M.cols.forEach(function(c,ci){var tot=c.reduce(function(a,n){return a+n.kg*k;},0)+gap*(c.length-1),y=head+(avail-tot)/2;c.forEach(function(n){n.ci=ci;n.x=xs[ci];n.h=Math.max(1,n.kg*k);n.y=y;n.so=0;n.to=0;y+=n.kg*k+gap;N[n.id]=n;});});
  ["Product","Category","Outcome"].forEach(function(h,i){var e=el("text",{x:xs[i]+nw/2,y:11,class:"fl-eye","text-anchor":"middle"});e.textContent=h.toUpperCase();});
  var gL=el("g",{class:"fl-links"}),gA=el("g",{class:"fl-links fl-acc"}),gF=el("g",{class:"fl-token"}),gN=el("g",{class:"fl-nodes"}),gT=el("g",{class:"fl-labels"});
  var L=M.links.filter(function(l){return N[l.s]&&N[l.t]&&l.kg>0.5;});
  // every flow gets its own offset range: outgoing in target order, incoming in source order (no crossings at a node)
  L.slice().sort(function(a,b){return N[a.s].y-N[b.s].y||N[a.t].y-N[b.t].y;}).forEach(function(l){var s=N[l.s];l.w=l.kg*k;l.sy=s.y+s.so;s.so+=l.w;});
  L.slice().sort(function(a,b){return N[a.t].y-N[b.t].y||N[a.s].y-N[b.s].y;}).forEach(function(l){var t=N[l.t];l.ty=t.y+t.to;t.to+=l.w;});
  var acc=null;L.forEach(function(l){var s=N[l.s],t=N[l.t],a=s.x+nw,b=t.x,m=((a+b)/2).toFixed(1),f=function(v){return v.toFixed(2);},isA=!!M.focus&&l.t===M.focus;
    var d="M"+a+" "+f(l.sy)+"C"+m+" "+f(l.sy)+" "+m+" "+f(l.ty)+" "+b+" "+f(l.ty)+"L"+b+" "+f(l.ty+l.w)+"C"+m+" "+f(l.ty+l.w)+" "+m+" "+f(l.sy+l.w)+" "+a+" "+f(l.sy+l.w)+"Z";
    l.el=el("path",{d:d,class:"fl-link"+(isA?" acc":""),"data-kg":Math.round(l.kg),"data-s":l.s,"data-t":l.t,style:"--d:"+(380+s.ci*300)+"ms"},isA?gA:gL);
    if(isA&&(!acc||l.w>acc.w))acc=l;});
  if(acc){var s=N[acc.s],t=N[acc.t],a=s.x+nw,b=t.x,m=((a+b)/2).toFixed(1),y1=(acc.sy+acc.w/2).toFixed(2),y2=(acc.ty+acc.w/2).toFixed(2);el("path",{d:"M"+a+" "+y1+"C"+m+" "+y1+" "+m+" "+y2+" "+b+" "+y2,class:"fl-tok",pathLength:"1","aria-hidden":"true"},gF);}
  var nodes=[];M.cols.forEach(function(c){c.forEach(function(n){var g=el("g",{class:"fl-node fl-"+n.kind,style:"--d:"+(n.ci*180)+"ms","data-id":n.id},gN);n.el=el("rect",{x:n.x,y:n.y.toFixed(2),width:nw,height:n.h.toFixed(2),rx:1.5,fill:n.color},g);n.g=g;nodes.push(n);
    var pct=M.total?n.kg/M.total:null,cy=n.y+n.h/2,tx,ty,anc;if(n.ci===0){tx=n.x-8;ty=cy;anc="end";}else if(n.ci===1){tx=n.x+nw/2;ty=n.y-gap/2+4;anc="middle";}else{tx=n.x+nw+8;ty=cy;anc="start";}
    if(n.ci===1){var t1=el("text",{x:tx,y:(ty-1).toFixed(1),class:"fl-t","text-anchor":anc,style:"--d:"+(1000+n.ci*140)+"ms"},gT);t1.textContent=n.label+" · "+fmtShort(n.kg)+" KG";}
    else{var a1=el("text",{x:tx,y:(ty-2).toFixed(1),class:"fl-t","text-anchor":anc,style:"--d:"+(1000+n.ci*140)+"ms"},gT);a1.textContent=n.label;var a2=el("text",{x:tx,y:(ty+11).toFixed(1),class:"fl-s","text-anchor":anc,style:"--d:"+(1000+n.ci*140)+"ms"},gT);a2.textContent=fmtShort(n.kg)+" KG · "+fmtPct(pct,1);}});});
  var lbl=function(k){var x=DK_FULL.filter(function(r){return r[0]===k;})[0];return x?x[1]:k;};
  var info=function(o){if(o.s){var s=N[o.s],t=N[o.t];return s.label+" → "+t.label+": "+fmtKg(o.kg)+" KG — "+fmtPct(s.kg?o.kg/s.kg:null,1)+" of "+s.label+", "+fmtPct(M.total?o.kg/M.total:null,1)+" of all.";}
    var tail=o.kind==="o"&&o.keys.length>1?" ("+o.keys.filter(function(k){return o.split[k]>0.5;}).map(function(k){return lbl(k)+" "+fmtKg(o.split[k]);}).join(" · ")+")":"";
    return o.label+": "+fmtKg(o.kg)+" KG, "+fmtPct(M.total?o.kg/M.total:null,1)+" of Daily FC + floor balance / off-forecast"+tail+(o.kind==="o"?" — click to list its order lines.":" — click to filter.");};
  var rest=opts.info||"Point at a node or a ribbon to read it.";cap.textContent=rest;
  var hi=function(nodeId,link){box.classList.toggle("fl-focus",!!(nodeId||link));L.forEach(function(l){l.el.classList.toggle("on",link?l===link:!!nodeId&&(l.s===nodeId||l.t===nodeId));});nodes.forEach(function(n){n.g.classList.toggle("on",!!nodeId&&n.id===nodeId||!!link&&(link.s===n.id||link.t===n.id));});};
  L.forEach(function(l){l.el.addEventListener("pointerenter",function(){hi(null,l);cap.textContent=info(l);});});
  nodes.forEach(function(n){n.g.addEventListener("pointerenter",function(){hi(n.id,null);cap.textContent=info(n);});n.g.addEventListener("click",function(){if(opts.pick)opts.pick(n);});});
  box.addEventListener("pointerleave",function(){hi(null,null);cap.textContent=rest;});
  var act=-1;box.addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();act=(act+1)%nodes.length;}else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();act=(act<=0?nodes.length:act)-1;}else if(e.key==="Enter"&&act>=0){if(opts.pick)opts.pick(nodes[act]);return;}else if(e.key==="Escape"){act=-1;hi(null,null);cap.textContent=rest;return;}else return;hi(nodes[act].id,null);cap.textContent=info(nodes[act]);});
  if(box.classList.contains("fl-live")&&window.IntersectionObserver){var io=new IntersectionObserver(function(es){es.forEach(function(x){box.classList.toggle("fl-run",x.isIntersecting&&!document.hidden);});});io.observe(box);}
  return {box:box,svg:svg,nodes:nodes,links:L,cap:cap,model:M};}
