/* ================= Hairline figures — isometric line drawings of the data =================
   After lucasmarkes/hairline (MIT): an orthographic camera turned 45° at the 2:1 view, rounded solids drawn as the hull
   of their lid and floor rings with one crease, filled with the plate colour and painted back to front, five-tone
   hairlines, and tiles that rise on a spring when the pointer comes near. Rebuilt here from the published idea —
   nothing of the package is loaded — and driven by the dashboard's own numbers:
     hlTree     Rebuild-style: ordered → product → category; the tile under the pointer and its subtree rise hop by hop
     hlHub      Hub-style: on time in full at the centre, the failure outcomes around it, each tile as tall as its share
     hlTerrain  Terrain-style: a field of pillars (height = KG, lid stroke = fulfillment band) that rises around the pointer
   Every figure: a 400 × 320 viewBox scaled to its column, a caption that reads what is under the pointer (live region),
   arrow keys walk the items, Enter or a click acts (filter, focus). Motion stops with prefers-reduced-motion and every
   capture shows the resting figure.                                                                                  */
var HL_NS="http://www.w3.org/2000/svg";
function hlEl(tag,attrs,parent){var e=document.createElementNS(HL_NS,tag);for(var k in attrs)if(attrs[k]!=null)e.setAttribute(k,attrs[k]);if(parent)parent.appendChild(e);return e;}
function hlR2(n){return Math.round(n*100)/100;}
function hlPoly(pts){return "M"+pts.map(function(p){return hlR2(p[0])+" "+hlR2(p[1]);}).join("L")+"Z";}
function hlSeg(a,b){return "M"+hlR2(a[0])+" "+hlR2(a[1])+"L"+hlR2(b[0])+" "+hlR2(b[1]);}
function hlCam(azDeg,k){return {az:azDeg*Math.PI/180,k:k,S:1,ox:0,oy:0};}
function hlProj(C){var c=Math.cos(C.az),s=Math.sin(C.az),zf=Math.sqrt(1-C.k*C.k);return function(x,y,z){var X=x*c-y*s,Y=x*s+y*c;return [C.ox+C.S*X,C.oy+C.S*(Y*C.k-z*zf)];};}
/* scale and centre the camera so the points fill a w × h box centred on (cx, cy) */
function hlFit(C,pts,cx,cy,w,h){C.S=1;C.ox=0;C.oy=0;var P=hlProj(C),a=1e9,b=-1e9,c=1e9,d=-1e9;pts.forEach(function(p){var q=P(p[0],p[1],p[2]);a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1]);});
  C.S=Math.min(w/Math.max(1,b-a),h/Math.max(1,d-c));C.ox=cx-C.S*(a+b)/2;C.oy=cy-C.S*(c+d)/2;}
function hlRR(u0,v0,u1,v1,r,n){n=n||4;r=Math.max(0,Math.min(r,(u1-u0)/2,(v1-v0)/2));var out=[];[[u1-r,v1-r,0],[u0+r,v1-r,90],[u0+r,v0+r,180],[u1-r,v0+r,270]].forEach(function(q){for(var k=0;k<=n;k++){var a=(q[2]+90*k/n)*Math.PI/180;out.push([q[0]+r*Math.cos(a),q[1]+r*Math.sin(a)]);}});return out;}
function hlCirc(R,n){var out=[];for(var k=0;k<n;k++){var a=k/n*Math.PI*2;out.push([R*Math.cos(a),R*Math.sin(a)]);}return out;}
function hlHull(input){var pts=input.slice().sort(function(a,b){return a[0]-b[0]||a[1]-b[1];}),x=function(o,a,b){return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);},lo=[],up=[];
  pts.forEach(function(p){while(lo.length>1&&x(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);});for(var i=pts.length-1;i>=0;i--){var p=pts[i];while(up.length>1&&x(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}lo.pop();up.pop();return lo.concat(up);}
function hlRing(P,ring,z){return ring.map(function(q){return P(q[0],q[1],z);});}
function hlInside(q,pg){var s=pg.map(function(a,i){var b=pg[(i+1)%pg.length];return (b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);});return s.every(function(v){return v>=0;})||s.every(function(v){return v<=0;});}
/* a solid: silhouette (hull of lid and floor) filled with the plate colour, and the lid drawn over it as the crease */
function hlSolid(g){var s=hlEl("g",{},g);return {g:s,sil:hlEl("path",{class:"sil"},s),lid:hlEl("path",{class:"lid nf"},s)};}
function hlPut(o,P,ring,z0,z1){var top=hlRing(P,ring,z1);o.sil.setAttribute("d",hlPoly(hlHull(top.concat(hlRing(P,ring,z0)))));o.lid.setAttribute("d",hlPoly(top));return top;}
function hlEase(t){return 1-Math.pow(1-t,3);}
function hlBand(v){var B=bands();return v==null?"":v>=B.good?"g":v>=B.warn?"a":"r";}
/* the frame every figure shares: box, svg, caption, pointer in viewBox units, keyboard, a clock that sleeps when still */
function hlFrame(host,label,cls){host.innerHTML="";var box=document.createElement("div");box.className="hl "+(cls||"");box.tabIndex=0;box.setAttribute("role","group");box.setAttribute("aria-label",label);
  var svg=hlEl("svg",{viewBox:"0 0 400 320",role:"img","aria-label":label},box),cap=document.createElement("div");cap.className="hl-cap";cap.setAttribute("role","status");cap.setAttribute("aria-live","polite");
  host.appendChild(box);host.appendChild(cap);
  var F={box:box,svg:svg,cap:cap,g:hlEl("g",{},svg),labels:null,tick:null,raf:0,
    pt:function(e){var r=svg.getBoundingClientRect();return [(e.clientX-r.left)/r.width*400,(e.clientY-r.top)/r.height*320];},
    wake:function(){if(F.raf)return;var loop=function(now){F.raf=0;if(F.tick&&F.tick(now))F.raf=requestAnimationFrame(loop);};F.raf=requestAnimationFrame(loop);}};
  F.labels=hlEl("g",{class:"hl-labels"},svg);return F;}
function hlTween(v){return {from:v,to:v,t0:-1e9,dur:600,delay:0};}
function hlTset(t,to,now,delay,dur){if(t.to===to)return;t.from=hlTval(t,now);t.to=to;t.t0=now;t.delay=delay||0;t.dur=dur||600;}
function hlTval(t,now){var k=(now-t.t0-t.delay)/t.dur;if(k<=0)return t.from;if(k>=1)return t.to;return t.from+(t.to-t.from)*hlEase(k);}
function hlTdone(t,now){return now-t.t0-t.delay>=t.dur;}
function hlText(g,x,y,txt,cls){var t=hlEl("text",{x:hlR2(x),y:hlR2(y),class:cls||"hl-t","text-anchor":"middle"},g);t.textContent=txt;return t;}

/* ---------- hlTree: nodes [{label, sub, parent (index, −1 for the root), v (KG), band, info, pick}] ---------- */
function hlTree(host,nodes,opts){opts=opts||{};var F=hlFrame(host,opts.label||"Tree","hl-tree"),N=nodes.map(function(n,i){return Object.assign({i:i,tw:hlTween(0),kids:[]},n);});
  N.forEach(function(n){if(n.parent>=0)N[n.parent].kids.push(n.i);});
  var lev=function(n){var l=0;for(var p=n.parent;p>=0;p=N[p].parent)l++;return l;};N.forEach(function(n){n.l=lev(n);});
  var vmax=Math.max.apply(null,N.filter(function(n){return n.l>0;}).map(function(n){return n.v||0;}).concat([1]));
  // leaves spread evenly across; a parent sits between its children
  var leaves=N.filter(function(n){return !n.kids.length;}),gap=Math.max(26,Math.min(38,240/Math.max(1,leaves.length-1)));
  leaves.forEach(function(n,k){n.s=(k-(leaves.length-1)/2)*gap;});
  for(var L=Math.max.apply(null,N.map(function(n){return n.l;}));L>=0;L--)N.filter(function(n){return n.l===L&&n.kids.length;}).forEach(function(n){n.s=n.kids.reduce(function(a,k){return a+N[k].s;},0)/n.kids.length;});
  N.forEach(function(n){var d=n.l*58;n.x=d+n.s;n.y=d-n.s;n.h=n.l===0?19:Math.max(9,Math.min(15,8+8*Math.sqrt((n.v||0)/vmax)));n.t=n.l===0?5:3;n.ring=hlRR(n.x-n.h,n.y-n.h,n.x+n.h,n.y+n.h,n.l?4:6,6);});
  var C=hlCam(45,0.5),ext=[];N.forEach(function(n){ext.push([n.x-n.h,n.y-n.h,0],[n.x+n.h,n.y+n.h,0],[n.x,n.y,26]);});hlFit(C,ext,200,170,370,270);var P=hlProj(C);
  // floor: dashed links and footprints first
  var links=N.filter(function(n){return n.parent>=0;}).map(function(n){var q=N[n.parent];return {n:n,el:hlEl("path",{d:hlSeg(P(q.x,q.y,0),P(n.x,n.y,0)),class:"nf dash"},F.g)};});
  N.forEach(function(n){hlEl("path",{d:hlPoly(hlRing(P,n.ring,0)),class:"nf lo"},F.g);});
  var order=N.slice().sort(function(a,b){return a.x+a.y-(b.x+b.y);});order.forEach(function(n){n.el=hlSolid(F.g);if(n.band)n.el.lid.classList.add("b-"+n.band);});
  N.forEach(function(n){n.lab=hlText(F.labels,0,0,n.label,"hl-t");n.lab2=hlText(F.labels,0,0,n.sub||"","hl-s hl-v");});
  var under=function(a,b){for(var i=b;i>=0;i=N[i].parent)if(i===a)return true;return false;},hops=function(a,b){var h=0;for(var i=b;i>=0&&i!==a;i=N[i].parent)h++;return h;},act=-1,rise=opts.rise||16;
  var draw=function(n,h){var top=hlPut(n.el,P,n.ring,h,h+n.t),c=P(n.x,n.y,h+n.t);n.lab.setAttribute("x",hlR2(c[0]));n.lab.setAttribute("y",hlR2(c[1]-n.h*C.S*0.55-4));var fr=P(n.x+n.h,n.y+n.h,0);n.lab2.setAttribute("x",hlR2(fr[0]));n.lab2.setAttribute("y",hlR2(fr[1]+9));n.top=top;};
  var target=function(n){return act>=0&&under(act,n.i)?rise*Math.pow(0.72,hops(act,n.i)):0;};
  F.tick=function(now){var moving=false;N.forEach(function(n){var h=hlTval(n.tw,now);if(!hlTdone(n.tw,now))moving=true;if(h!==n.drawn){n.drawn=h;draw(n,h);}});return moving;};
  var set=function(a){if(a===act)return;act=a;var now=performance.now(),red=reducedMotion();
    N.forEach(function(n){var t=target(n),up=t>n.tw.to;hlTset(n.tw,t,now,red?0:(up&&a>=0?hops(a,n.i)*110:0),red?1:(up?650:1100));});
    links.forEach(function(L){var on=a>=0&&under(a,L.n.i)&&L.n.i!==a;L.el.classList.toggle("dash",!on);L.el.classList.toggle("on",on);});
    N.forEach(function(n){n.el.sil.classList.toggle("hi",n.i===(a<0?0:a));});
    var n=N[a<0?0:a];F.cap.textContent=n.info||n.label;F.wake();};
  N.forEach(function(n){draw(n,0);});set(0);set(-1);
  var hit=function(p){for(var k=order.length-1;k>=0;k--){var n=order[k],z=target(n);if(hlInside(p,hlHull(hlRing(P,n.ring,0).concat(hlRing(P,n.ring,z+n.t)))))return n.i;}return -1;};
  F.box.addEventListener("pointermove",function(e){var h=hit(F.pt(e));if(h>=0)set(h);});F.box.addEventListener("pointerleave",function(){set(-1);});
  F.box.addEventListener("click",function(e){var h=hit(F.pt(e));if(h>=0&&N[h].pick)N[h].pick();});
  F.box.addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();set((act+1)%N.length);}else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();set((act<=0?N.length:act)-1);}else if(e.key==="Enter"&&act>=0&&N[act].pick){e.preventDefault();N[act].pick();}else if(e.key==="Escape")set(-1);});
  return F;}

/* ---------- hlHub: centre {label, sub, info}, tiles [{label, sub, share 0..1, band, info, pick}] ---------- */
function hlHub(host,centre,tiles,opts){opts=opts||{};var F=hlFrame(host,opts.label||"Hub","hl-hub"),n=tiles.length,R=n>8?104:92,smax=Math.max.apply(null,tiles.map(function(t){return t.share||0;}).concat([0.0001]));
  var T=tiles.map(function(t,i){var a=(i/n)*Math.PI*2-Math.PI*3/4;return Object.assign({i:i,x:R*Math.cos(a),y:R*Math.sin(a),h:11,t:2+16*Math.sqrt((t.share||0)/smax),tw:hlTween(0)},t);});
  T.forEach(function(t){t.ring=hlRR(t.x-t.h,t.y-t.h,t.x+t.h,t.y+t.h,4,6);});
  var cRing=hlCirc(26,72),C=hlCam(45,0.5),ext=[[-R-16,-R-16,0],[R+16,R+16,0],[0,0,40],[R+16,R+16,-14]];hlFit(C,ext,200,160,370,270);var P=hlProj(C);
  var links=T.map(function(t){var dx=t.x,dy=t.y,L=Math.hypot(dx,dy),a=28/L,e=1-(t.h+3)/L;return {t:t,el:hlEl("path",{d:hlSeg(P(dx*a,dy*a,0),P(dx*e,dy*e,0)),class:"nf dash"},F.g)};});
  T.forEach(function(t){hlEl("path",{d:hlPoly(hlRing(P,t.ring,0)),class:"nf lo"},F.g);});
  var all=T.concat([{i:-1,x:0,y:0,centre:true}]).sort(function(a,b){return a.x+a.y-(b.x+b.y);}),cEl;
  all.forEach(function(o){if(o.centre){cEl=hlSolid(F.g);hlPut(cEl,P,cRing,0,9);cEl.sil.classList.add("hi");if(centre.band)cEl.lid.classList.add("b-"+centre.band);}else{o.el=hlSolid(F.g);if(o.color)o.el.lid.style.stroke=o.color;else if(o.band)o.el.lid.classList.add("b-"+o.band);}});
  var cc=P(0,0,9);hlText(F.labels,cc[0],cc[1]-1,centre.label,"hl-big");hlText(F.labels,cc[0],cc[1]+11,centre.sub||"","hl-s hl-v");
  T.forEach(function(t){t.lab=hlText(F.labels,0,0,t.label,"hl-t");t.lab2=hlText(F.labels,0,0,t.sub||"","hl-s hl-v");});
  var act=-1,lift=opts.lift||14;
  var draw=function(t,h){hlPut(t.el,P,t.ring,h,h+t.t);var c=P(t.x,t.y,h+t.t),f=P(t.x+t.h,t.y+t.h,0);t.lab.setAttribute("x",hlR2(f[0]));t.lab.setAttribute("y",hlR2(f[1]+10));t.lab2.setAttribute("x",hlR2(f[0]));t.lab2.setAttribute("y",hlR2(f[1]+19));};
  F.tick=function(now){var m=false;T.forEach(function(t){var h=hlTval(t.tw,now);if(!hlTdone(t.tw,now))m=true;if(h!==t.drawn){t.drawn=h;draw(t,h);}});return m;};
  var set=function(a){if(a===act)return;act=a;var now=performance.now(),red=reducedMotion();T.forEach(function(t){hlTset(t.tw,t.i===a?lift:0,now,0,red?1:(t.i===a?520:900));t.el.sil.classList.toggle("hi",t.i===a);});
    links.forEach(function(L){var on=L.t.i===a;L.el.classList.toggle("dash",!on);L.el.classList.toggle("on",on);});F.cap.textContent=a>=0?T[a].info:centre.info;F.wake();};
  T.forEach(function(t){draw(t,0);});F.cap.textContent=centre.info;
  var hit=function(p){for(var k=all.length-1;k>=0;k--){var t=all[k];if(t.centre)continue;var z=(t.i===act?lift:0)+t.t;if(hlInside(p,hlHull(hlRing(P,t.ring,0).concat(hlRing(P,t.ring,z)))))return t.i;}return -1;};
  F.box.addEventListener("pointermove",function(e){var h=hit(F.pt(e));if(h>=0)set(h);});F.box.addEventListener("pointerleave",function(){set(-1);});
  F.box.addEventListener("click",function(e){var h=hit(F.pt(e));if(h>=0&&T[h].pick)T[h].pick();});
  F.box.addEventListener("keydown",function(e){if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();set((act+1)%n);}else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();set((act<=0?n:act)-1);}else if(e.key==="Enter"&&act>=0&&T[act].pick){e.preventDefault();T[act].pick();}else if(e.key==="Escape")set(-1);});
  return F;}

/* ---------- hlTerrain: rows × cols of {v (KG), band, info, pick}; pillars rise around the pointer ---------- */
function hlTerrain(host,rows,cols,cell,opts){opts=opts||{};var F=hlFrame(host,opts.label||"Terrain","hl-terrain"),R=rows.length,K=cols.length,step=14,half=5.6,vmax=1,cells=[];
  for(var r=0;r<R;r++)for(var c=0;c<K;c++){var o=cell(r,c);if(o&&o.v>vmax)vmax=o.v;cells.push({r:r,c:c,o:o});}
  var cx=(K-1)*step/2,cy=(R-1)*step/2;cells.forEach(function(q){q.x=q.c*step-cx;q.y=q.r*step-cy;q.ring=hlRR(q.x-half,q.y-half,q.x+half,q.y+half,1.6,3);q.base=q.o&&q.o.v>0?2+30*Math.sqrt(q.o.v/vmax):0.6;q.lift=0;q.tw=hlTween(0);});
  var plinth=hlRR(-cx-11,-cy-11,cx+11,cy+11,6,6),C=hlCam(45,0.5),ext=[[-cx-11,-cy-11,0],[cx+11,cy+11,0],[-cx,-cy,48],[cx,cy,-3]];hlFit(C,ext,200,166,380,280);var P=hlProj(C);
  var pl=hlSolid(F.g);hlPut(pl,P,plinth,-3,0);
  // row and column names on the floor along the near edges
  rows.forEach(function(nm,r){var p=P(cx+12,r*step-cy,0);var t=hlText(F.labels,p[0]+4,p[1]+3,dkCutHL(nm,16),"hl-s");t.setAttribute("text-anchor","start");});
  cols.forEach(function(nm,c){var p=P(c*step-cx,cy+12,0);var t=hlText(F.labels,p[0]-4,p[1]+6,dkCutHL(nm,16),"hl-s");t.setAttribute("text-anchor","end");});
  cells.sort(function(a,b){return a.x+a.y-(b.x+b.y);}).forEach(function(q){q.el=hlSolid(F.g);if(q.o&&q.o.band)q.el.lid.classList.add("b-"+q.o.band);if(!q.o||!(q.o.v>0))q.el.g.classList.add("hl-empty");});
  var draw=function(q,lift){hlPut(q.el,P,q.ring,0,q.base+lift);};cells.forEach(function(q){draw(q,0);});
  var act=null,reach=opts.reach||16,rise=opts.rise||10;
  F.tick=function(now){var m=false;cells.forEach(function(q){var h=hlTval(q.tw,now);if(!hlTdone(q.tw,now))m=true;if(h!==q.drawn){q.drawn=h;draw(q,h);}});return m;};
  var unproj=function(sx,sy){var c=Math.cos(C.az),s=Math.sin(C.az),zf=Math.sqrt(1-C.k*C.k),X=(sx-C.ox)/C.S,Y=((sy-C.oy)/C.S)/C.k;return [X*c+Y*s,-X*s+Y*c];};
  var aim=function(w){var now=performance.now(),red=reducedMotion(),best=null,bd=1e9;cells.forEach(function(q){var d=w?Math.hypot(q.x-w[0],q.y-w[1]):1e9,t=w&&d<reach?rise*Math.exp(-(d*d)/(2*(reach/2.2)*(reach/2.2))):0;hlTset(q.tw,t,now,0,red?1:(t>q.tw.to?380:800));if(d<bd){bd=d;best=q;}});
    var hitq=w&&bd<step*0.75?best:null;if(hitq!==act){if(act)act.el.sil.classList.remove("hi");act=hitq;if(act)act.el.sil.classList.add("hi");F.cap.textContent=act&&act.o?act.o.info:(opts.info||"");}F.wake();};
  F.cap.textContent=opts.info||"";
  F.box.addEventListener("pointermove",function(e){var p=F.pt(e);aim(unproj(p[0],p[1]));});F.box.addEventListener("pointerleave",function(){aim(null);});
  F.box.addEventListener("click",function(){if(act&&act.o&&act.o.pick)act.o.pick();});
  var ki=-1,live=cells.filter(function(q){return q.o&&q.o.v>0;});
  F.box.addEventListener("keydown",function(e){if(!live.length)return;if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();ki=(ki+1)%live.length;aim([live[ki].x,live[ki].y]);}else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();ki=(ki<=0?live.length:ki)-1;aim([live[ki].x,live[ki].y]);}else if(e.key==="Enter"&&act&&act.o&&act.o.pick){e.preventDefault();act.o.pick();}else if(e.key==="Escape"){ki=-1;aim(null);}});
  return F;}
function dkCutHL(s,n){s=String(s);return s.length>n?s.slice(0,n-1)+"…":s;}

/* ---------- on the 360° page: failure tree, outcome hub, and the delta against the previous period ---------- */
var HL_CAUSE={qdown:"quality",qup:"quality",szup:"size",szdn:"size",cat:"cat",late:"late",short:"short",none:"none"};
function hlPrevRange(from,to){var n=Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/864e5)+1,pTo=addDays(from,-1);return {from:addDays(pTo,-(n-1)),to:pTo,n:n};}
function hlRcData(sl){var R=rcSlice(sl),all=dkFull(R.lines,R.overLines),pr=hlPrevRange(sl.from,sl.to),R0=rcSlice({from:pr.from,to:pr.to}),all0=dkFull(R0.lines,R0.overLines);return {R:R,all:all,R0:R0,all0:all0,pr:pr};}
function hlTopFail(Z){var x=DK_FULL.slice(1).slice().sort(function(a,b){return Z.b[b[0]]-Z.b[a[0]];})[0];return x&&Z.b[x[0]]>0.5?x[1].toLowerCase()+" "+fmtPct(Z.b[x[0]]/Z.base,1):"nothing failed";}
function hlTreeNodes(R,all){var pct=function(Z){return Z.base?Z.b.ok/Z.base:null;},topf=hlTopFail;
  var info=function(name,Z){return name+" — "+fmtKg(Z.base)+" KG (Daily FC + floor balance / off-forecast): "+fmtPct(pct(Z),1)+" fulfilled; largest failure: "+topf(Z)+".";};
  var N=[{label:"Ordered",sub:fmtPct(pct(all),0)+" fulfilled · "+fmtShort(all.base)+" KG",parent:-1,v:all.base,band:hlBand(pct(all)),info:info("All products",all),pick:function(){applyFilters({p:[],c:[]});}}];
  prodsAll().forEach(function(p){var L=dkFullLevels(R,p);if(!L.length)return;var pi=N.length,Z=L[0].Z;N.push({label:p,sub:fmtPct(pct(Z),0)+" · "+fmtShort(Z.base)+" KG",parent:0,v:Z.base,band:hlBand(pct(Z)),info:info(p,Z),pick:function(){applyFilters({p:[p],c:[]});}});
    L.slice(1).forEach(function(s){N.push({label:s.p==="Consumer Pack"?"Cons. Pack":s.p,sub:fmtPct(pct(s.Z),0)+" · "+fmtShort(s.Z.base)+" KG",parent:pi,v:s.Z.base,band:hlBand(pct(s.Z)),info:info(p+" · "+s.p,s.Z),pick:function(){applyFilters({p:[p],c:[s.p]});}});});});
  return N;}
function hlRcVisuals(el){if(!S.rows.length||!el.querySelector(".grid"))return;var sl=slice();if(!sl.from||!sl.to)return;var D;try{D=hlRcData(sl);}catch(e){console.error(e);return;}if(!D.all.base)return;
  var grid=el.querySelector(".grid"),all=D.all,all0=D.all0,ok=all.base?all.b.ok/all.base:null,prevOk=all0.base?all0.b.ok/all0.base:null,pl=dLabel(D.pr.from)+" – "+dLabel(D.pr.to);
  var wkg=lsGet("of_wkg",null)||(document.documentElement.getAttribute("data-theme")==="abyss"?"flow":"tiles");
  var w=document.createElement("div");w.innerHTML=visual(7,"Where the KG went — ordered → product → category",metaFor(sl),'<div class="frow wkg-tog" data-html2canvas-ignore="true">'+anSeg("wkg",[["tiles","Tiles"],["flow","Flow — to the outcome"]],wkg)+'</div><div class="hl-host" id="hlTree"'+(wkg==="flow"?" hidden":"")+'></div><div class="fl-host" id="kgFlow"'+(wkg==="flow"?"":" hidden")+'></div>',note("Tiles: each tile is a product or a category, sized by its KG and edged by its fulfillment band; point at one and it rises with everything under it. Flow: every ribbon is as wide as its KG, from the ordered total to product, category and outcome. Click a product or a category to filter, an outcome to list its order lines; arrow keys walk the tiles or nodes, Enter acts."))+
    visual(5,"Outcome hub — what happened to every KG",metaFor(sl),'<div class="hl-host" id="hlHub"></div>',note("On time in full sits in the middle; each outcome around it is as tall as its share. Point at a tile to read it; click to list its order lines."))+
    visual(12,"On time in full — this period against the one before ("+pl+")",metaFor(sl),dlBody(all,all0,D.pr,sl),note("Left: the bridge walks on time in full from the previous period of the same length to now. Each step is one outcome’s change in its share of Daily FC + floor balance / off-forecast: a failure that shrank lifts fulfilment (green ▲), one that grew holds it back (red ▼); the steps add up exactly to the change. Right: every outcome’s share before (○) and now (●). Click a step or a dot to list its order lines."));
  var fulls=[].slice.call(grid.querySelectorAll('canvas[id^="rcFull"]')).map(function(c){return c.closest("section");}),lastFull=fulls[fulls.length-1],anchor=lastFull?lastFull.nextSibling:(grid.children[2]||null);while(w.firstChild)grid.insertBefore(w.firstChild,anchor);
  el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});
  hlTree(el.querySelector("#hlTree"),hlTreeNodes(D.R,all),{label:"Failure tree: ordered, product, category"});
  var flPick=function(n){if(n.kind==="p")applyFilters({p:[n.p],c:[]});else if(n.kind==="c")applyFilters({c:n.c?[n.c]:[]});else if(n.kind==="o"){var big=n.keys.slice().sort(function(a,b){return (n.split[b]||0)-(n.split[a]||0);})[0],cz=HL_CAUSE[big];if(cz)rcFocus(el,cz);else{var t=el.querySelector(big==="floor"?"table.rc-over":"table.rc-lines");if(t)t.scrollIntoView({behavior:"smooth",block:"center"});}}};
  var flHost=el.querySelector("#kgFlow"),flShow=function(){if(!flHost.firstChild)flDraw(flHost,flModel(D.R,all),{pick:flPick,info:fmtKg(all.base)+" KG of Daily FC + floor balance / off-forecast: product → category → outcome. The gold ribbons carry the largest failure. Point at a node or a ribbon to read it."});};
  if(wkg==="flow")flShow();
  var wsec=flHost.closest("section");wsec.querySelectorAll('[data-anseg="wkg"]').forEach(function(b){b.addEventListener("click",function(){var v=b.getAttribute("data-v");lsSet("of_wkg",v);wsec.querySelectorAll('[data-anseg="wkg"]').forEach(function(x){x.classList.toggle("on",x===b);});el.querySelector("#hlTree").hidden=v==="flow";flHost.hidden=v!=="flow";if(v==="flow")flShow();});});
  var tiles=DK_FULL.slice(1).filter(function(x){return all.b[x[0]]>0.5;}).map(function(x){var v=all.b[x[0]]/all.base,cz=HL_CAUSE[x[0]];return {label:x[0]==="floor"?"Floor balance / off-forecast":x[1].replace("Quality change — ","Quality ").replace("Size change — ","Size ").replace(" size sent","").replace("Dispatched late","Late").replace("Short (part not sent)","Short"),sub:fmtPct(v,1)+" · "+fmtShort(all.b[x[0]])+" KG",share:v,color:dkFullCol()[x[0]],
    info:x[1]+": "+fmtKg(all.b[x[0]])+" KG, "+fmtPct(v,1)+" of Daily FC + floor balance / off-forecast"+(all0.base?" (against "+fmtPct(all0.b[x[0]]/all0.base,1)+" for "+pl+", "+dkPP(v,all0.b[x[0]]/all0.base)+")":"")+".",pick:function(){if(cz){rcFocus(el,cz);}else{var t=el.querySelector("table.rc-over");if(t)t.scrollIntoView({behavior:"smooth",block:"center"});}}};});
  hlHub(el.querySelector("#hlHub"),{label:fmtPct(ok,1),sub:"on time, in full · "+fmtShort(all.b.ok)+" KG",band:hlBand(ok),info:"On time, in full: "+fmtKg(all.b.ok)+" KG, "+fmtPct(ok,1)+(prevOk!=null?" (against "+fmtPct(prevOk,1)+" for "+pl+", "+dkPP(ok,prevOk)+")":"")+"."},tiles,{label:"Outcome hub"});
  dlCharts(el,all,all0,D.pr,sl);}
function hlDeltaTbl(all,all0,pr){var pl=dLabel(pr.from)+" – "+dLabel(pr.to),z='<span class="dk-z">—</span>';
  return '<div class="tblwrap"><table class="mx hl-delta"><thead><tr><th style="text-align:left">Outcome</th><th>Now %</th><th>'+esc(pl)+' %</th><th>Change</th><th>Now KG</th><th>Before KG</th></tr></thead><tbody>'+
    DK_FULL.map(function(x){var v=all.base?all.b[x[0]]/all.base:null,v0=all0.base?all0.b[x[0]]/all0.base:null,d=v!=null&&v0!=null?(v-v0)*100:null,good=d==null||Math.abs(d)<0.05?"":((d>0)===(x[0]==="ok")?"g":"r");
      return '<tr><td style="text-align:left"><span class="dk-sw2" style="background:'+dkFullCol()[x[0]]+'"></span>'+esc(x[1])+'</td><td>'+fmtPct(v,1)+'</td><td>'+(v0==null?z:fmtPct(v0,1))+'</td><td>'+(d==null?z:'<span class="cf '+(good==="g"?"g":good==="r"?"r":"n")+'" title="'+esc(rateChgTip(v,v0))+'">'+relChg(v,v0)+'</span>')+'</td><td>'+fmtKg(all.b[x[0]])+'</td><td>'+(all0.base?fmtKg(all0.b[x[0]]):z)+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">Total — Daily FC + floor balance / off-forecast</td><td>100.0%</td><td>'+(all0.base?"100.0%":"—")+'</td><td></td><td>'+fmtKg(all.base)+'</td><td>'+(all0.base?fmtKg(all0.base):"—")+'</td></tr></tbody></table></div>';}
var _pgRcaHL=pgRca;pgRca=function(el){_pgRcaHL(el);if(lsGet("of_rc_view","lines")!=="deck"){try{hlRcVisuals(el);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;

/* ---------- Dune major pages: Overview terrain, Size terrain, Customers hub ---------- */
function hlDuneOverview(el){var sl=slice();if(!sl.rows.length)return;var grid=el.querySelector(".grid");if(!grid)return;
  var chs=groupBy(sl.rows,["ch"]).filter(function(g){return g.m.f>0;}).sort(function(a,b){return b.m.f-a.m.f;}).slice(0,7).map(function(g){return g.ch;}),pcs=[];
  prodsAll().forEach(function(p){CATEGORIES.forEach(function(c){if(sl.rows.some(function(r){return r.p===p&&r.c===c&&r.f>0;}))pcs.push(p+"|"+c);});});
  if(chs.length<2||pcs.length<2)return;var by={};groupBy(sl.rows,["ch","p","c"]).forEach(function(g){by[g.ch+"|"+g.p+"|"+g.c]=g.m;});
  var w=document.createElement("div");w.innerHTML=visual(12,"Daily FC terrain — channel × product and category",metaFor(sl),'<div class="hl-host hl-wide" id="hlOvT"></div>',note("Each pillar is a channel and a product–category: its height is the Daily FC KG, its top edge the fulfillment band. Pillars rise around the pointer; the caption reads the one under it. Click to filter."));
  grid.insertBefore(w.firstChild,grid.children[1]||null);el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});
  hlTerrain(el.querySelector("#hlOvT"),chs,pcs.map(function(k){var a=k.split("|");return a[0]==="Lumora"?"Lumo · "+a[1]:a[0]+" · "+a[1];}),function(ri,ci){var ch=chs[ri],a=pcs[ci].split("|"),m=by[ch+"|"+a[0]+"|"+a[1]];
    return m&&m.f>0?{v:m.f,band:hlBand(m.fulfil),info:ch+" · "+a[0]+" "+a[1].toLowerCase()+" — Daily FC "+fmtKg(m.f)+" KG, dispatch "+fmtKg(m.a)+" KG, fulfillment "+fmtPct(m.fulfil,1)+".",pick:function(){applyFilters({ch:[ch],p:[a[0]],c:[a[1]]});}}:null;},{label:"Daily FC terrain",info:"Point at a pillar to read it."});}
function hlDuneSize(el){var sl=slice();if(!sl.rows.length)return;var grid=el.querySelector(".grid");if(!grid)return;
  var weeks=uniq(sl.rows.map(function(r){return isoWeek(r.d);})).sort(),G=groupBy(sl.rows,["p","s"]).filter(function(g){return g.m.f>0;}).sort(function(a,b){return b.m.f-a.m.f;}).slice(0,12);
  if(weeks.length<2||G.length<2)return;var cells={};sl.rows.forEach(function(r){var k=r.p+"|"+r.s+"|"+isoWeek(r.d);(cells[k]=cells[k]||[]).push(r);});
  var rowsL=G.map(function(g){return (g.p==="Lumora"?"Lumo ":"Orvex ")+g.s;}),wl=function(w){var m=/W?(\d+)$/.exec(w);return "Wk"+(m?m[1]:w);};
  var w=document.createElement("div");w.innerHTML=visual(12,"Size terrain — the 12 largest sizes × week",metaFor(sl),'<div class="hl-host hl-wide" id="hlSzT"></div>',note("Each pillar is a size in a week: height = Daily FC KG, top edge = fulfillment band. Pillars rise around the pointer; click one to filter to that size and week."));
  grid.insertBefore(w.firstChild,grid.children[2]||null);el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});
  hlTerrain(el.querySelector("#hlSzT"),rowsL,weeks.map(wl),function(ri,ci){var g=G[ri],wkk=weeks[ci],wk=wl(wkk),L=cells[g.p+"|"+g.s+"|"+wkk];if(!L)return null;var m=agg(L);
    return m.f>0?{v:m.f,band:hlBand(m.fulfil),info:g.p+" "+g.s+" · "+wk+" — Daily FC "+fmtKg(m.f)+" KG, dispatch "+fmtKg(m.a)+" KG, fulfillment "+fmtPct(m.fulfil,1)+".",pick:function(){var ds=L.map(function(r){return r.d;}).sort();applyFilters({p:[g.p],s:[g.s],from:ds[0],to:ds[ds.length-1]});}}:null;},{label:"Size terrain",info:"Point at a pillar to read it."});}
function hlDuneCustomers(el){var sl=slice();if(!sl.rows.length)return;var grid=el.querySelector(".grid");if(!grid)return;
  var G=groupBy(sl.rows,["bp"]).filter(function(g){return g.m.f>0;}).sort(function(a,b){return b.m.f-a.m.f;}),top=G.slice(0,8),all=agg(sl.rows),tf=sum(G,function(g){return g.m.f;});if(top.length<3)return;
  var nm=function(bp){var n=typeof custName==="function"?custName(bp):"";return n||bp;};
  var w=document.createElement("div");w.innerHTML=visual(12,"Customer hub — the 8 largest customers by Daily FC",metaFor(sl),'<div class="hl-host hl-wide" id="hlCuH"></div>',note("Fulfillment of all customers sits in the middle; each tile is a customer, as tall as its share of the Daily FC and edged by its fulfillment band. Point at one to read it; click to filter to that customer."));
  grid.insertBefore(w.firstChild,grid.children[1]||null);el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});
  hlHub(el.querySelector("#hlCuH"),{label:fmtPct(all.fulfil,1),sub:"fulfillment",band:hlBand(all.fulfil),info:"All customers: Daily FC "+fmtKg(all.f)+" KG, fulfillment "+fmtPct(all.fulfil,1)+". The 8 shown carry "+fmtPct(tf?sum(top,function(g){return g.m.f;})/tf:null,0)+" of it."},
    top.map(function(g){var short=dkCutHL(nm(g.bp),15),dup=top.filter(function(x){return dkCutHL(nm(x.bp),15)===short;}).length>1;return {label:dup?dkCutHL(nm(g.bp),9)+" · "+g.bp.slice(-4):short,sub:fmtPct(g.m.fulfil,0),share:tf?g.m.f/tf:0,band:hlBand(g.m.fulfil),info:nm(g.bp)+" ("+g.bp+") — Daily FC "+fmtKg(g.m.f)+" KG ("+fmtPct(tf?g.m.f/tf:null,1)+"), dispatch "+fmtKg(g.m.a)+" KG, fulfillment "+fmtPct(g.m.fulfil,1)+".",pick:function(){applyFilters({bp:[g.bp]});}};}),{label:"Customer hub"});}
var _pgOverviewHL=pgOverview;pgOverview=function(el){_pgOverviewHL(el);if(isAbyss()){try{hlDuneOverview(el);}catch(e){console.error(e);}}};
var _pgSizeHL=pgSize;pgSize=function(el){_pgSizeHL(el);if(isAbyss()){try{hlDuneSize(el);}catch(e){console.error(e);}}};
var _pgCustomersHL=pgCustomers;pgCustomers=function(el){_pgCustomersHL(el);if(isAbyss()){try{hlDuneCustomers(el);}catch(e){console.error(e);}}};
