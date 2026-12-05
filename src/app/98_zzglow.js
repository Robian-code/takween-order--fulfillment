/* ================= v3.0.13 · Glow KPI board (Overview) and Present mode (Warp cards) =================
   Not on the corporate theme (you asked): in Light — and System while the computer is in light mode — the board and its
   Present button are hidden by the stylesheet, so the Overview there is as before; Dark, Glass and Dune show them. CSS
   does it, so switching the theme shows or hides the board at once, without redrawing the page.
   You approved the two designs, in your colours: a clear off-white background (#F5F7FA), navy (#1E3A8A) and mint green
   (#10B981).
   A · Glow board — a strip of seven tiles at the top of the Overview, under the page title: Fulfillment (ring), Dispatch vs
       Daily FC by day, Consumer Pack trays, depot fill, Consumer Pack returns rate, the reporting days of the range, and
       what needs attention. Every figure is the dashboard's own, read from the current selection, so every slicer moves it:
       Fulfillment and the day / depot figures are agg() on the slice; trays are the SKUs page's trays (trOf, item master
       "Packs"); returns and sell-through are the 360 Consumer Pack page's (cpfData), shown only when a sales file is loaded.
   B · Present — a button on the board opens the key figures as cards on a curved track, full screen, for a weekly review:
       ‹ › buttons or the arrow keys move, Esc or Close leaves (the keys work only while Present is open).
   Nothing is sent anywhere, no font or library is loaded: the board is plain markup and CSS inside the one file, the glow
   is a slow CSS pulse that stops for anyone whose computer asks for reduced motion. */
var GLW_DAYS=31;
function glwCp(rows){return rows.filter(function(r){return r.c===TR_CP;});}
function glwData(){var sl=slice(),rows=sl.rows,mo=agg(rows),o={sl:sl,fulfil:mo.fulfil,a:mo.a,f:mo.f};
  /* by day */
  var gd=groupBy(rows,["d"]).sort(function(x,y){return x.d<y.d?-1:x.d>y.d?1:0;});
  o.dayN=gd.length;o.days=gd.slice(-GLW_DAYS).map(function(g){return {d:g.d,a:g.m.a||0,f:g.m.f||0};});
  /* depots: largest Daily FC first, (blank) left out */
  var dg=groupBy(rows,["dp"]).filter(function(g){return g.dp&&g.dp!=="(blank)"&&g.m.f>0;});o.depN=dg.length;
  o.deps=dg.sort(function(x,y){return y.m.f-x.m.f;}).slice(0,5)
    .map(function(g){return {dp:g.dp,fulfil:g.m.fulfil,cls:cfClass(g.m.fulfil)};});
  /* Consumer Pack trays dispatched (the SKUs page's figure) */
  var A=typeof trPackAttr==="function"?trPackAttr():null,cp=glwCp(rows);o.cpRows=cp.length;o.packName=A?String(A.label).trim():"";o.trays=null;o.noPack=0;o.mine=typeof trAnySet==="function"&&trAnySet(); /* v4.5.0: your grams per tray are set (Cleaning tool → Tray weights) */
  if((A||(typeof trAnySet==="function"&&trAnySet()))&&cp.length){var t=0,any=false;groupBy(cp,["sku"]).forEach(function(g){var x=trOf(g.rows,A);if(x.ta==null){if(x.wa)o.noPack++;return;}t+=x.ta;any=true;});o.trays=any?t:null;}
  /* returns and sell-through from the 360 Consumer Pack page, only with a sales file */
  o.sales=!!(S.sales&&S.sales.length);o.rr=null;o.st=null;
  if(o.sales&&typeof cpfData==="function"){try{var Z=cpfData({unit:"ho",scope:"cp"}); /* v3.0.16: always Consumer Pack, in KG HO/WR — not the 360 Consumer Pack page's own unit and products */o.rr=Z.T.gross?Z.T.ret/Z.T.gross:null;o.st=Z.T.arr?Z.T.net/Z.T.arr:null;}catch(e){console.error(e);}}
  /* reporting days of the range: dispatch on the day, Daily FC with no dispatch, or nothing */
  var to=sl.to||(gd.length?gd[gd.length-1].d:""),from=sl.from||(gd.length?gd[0].d:""),st={};
  gd.forEach(function(g){st[g.d]=g.m.a>0?"ok":(g.m.f>0?"miss":"none");});
  /* v3.0.16 (independent audit): the days with no dispatch are counted over the whole range, not only the last 35 the
     calendar draws (a 91-day range said 26 where it had 58) */
  var full=[];if(from&&to){var d=from;if(to>=from){var n=0;while(d<=to&&n<400){full.push({d:d,s:st[d]||"none"});d=addDays(d,1);n++;}}}
  o.calN=full.length;o.cal=full.slice(-35);o.missDays=full.filter(function(x){return x.s!=="ok";}).length;
  /* needs attention */
  o.lowSkus=groupBy(rows,["sku"]).filter(function(g){return g.sku&&g.m.f>0&&g.m.fulfil!=null&&g.m.fulfil<0.8;}).length;
  return o;}
function glwPct(v,d){return v==null||!isFinite(v)?"—":fmtPct(v,d==null?1:d);}
function glwRing(v){var C=2*Math.PI*62,p=v==null||!isFinite(v)?0:Math.max(0,Math.min(1,v));
  return '<svg class="glw-ring" viewBox="0 0 150 150" role="img" aria-label="Fulfillment '+esc(glwPct(v))+'"><circle cx="75" cy="75" r="62" class="glw-ring-bg"></circle>'+
    '<circle cx="75" cy="75" r="62" class="glw-ring-fg" stroke-dasharray="'+(C*p).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 75 75)"></circle>'+
    '<text x="75" y="84" text-anchor="middle">'+esc(glwPct(v))+'</text></svg>';}
function glwBars(days){if(!days.length)return '<div class="glw-empty">No day in this selection.</div>';var mx=0;days.forEach(function(x){mx=Math.max(mx,x.a,x.f);});mx=mx||1;
  var h=function(v){return Math.max(1,Math.round(v/mx*1000)/10);};
  return '<div class="glw-bars" role="img" aria-label="Dispatch and Daily FC for '+days.length+' days">'+days.map(function(x){
      return '<div class="glw-bar" title="'+esc(x.d+" · Dispatch "+fmtKg(x.a)+" KG · Daily FC "+fmtKg(x.f)+" KG")+'"><i class="glw-b-a" style="height:'+h(x.a)+'%"></i><i class="glw-b-f" style="height:'+h(x.f)+'%"></i></div>';}).join("")+'</div>'+
    '<div class="glw-axis"><span>'+esc(days[0].d)+'</span><span>'+esc(days[days.length-1].d)+'</span></div>';}
function glwCal(cal){if(!cal.length)return '<div class="glw-empty">No dates in this selection.</div>';
  var cnt={ok:0,miss:0,none:0};cal.forEach(function(x){cnt[x.s]=(cnt[x.s]||0)+1;});
  var sr='<span class="sr">'+esc(dLabel(cal[0].d)+" – "+dLabel(cal[cal.length-1].d)+": "+cnt.ok+" day"+(cnt.ok===1?"":"s")+" with dispatch reported, "+cnt.miss+" with Daily FC but no dispatch, "+cnt.none+" with no rows.")+'</span>';
  var wd=new Date(cal[0].d+"T00:00:00Z").getUTCDay(),h=sr+'<div class="glw-cal" aria-hidden="true">'+["S","M","T","W","T","F","S"].map(function(x){return '<span class="glw-cal-h" aria-hidden="true">'+x+'</span>';}).join("");
  for(var i=0;i<wd;i++)h+='<span></span>';
  cal.forEach(function(x){var lab=x.s==="ok"?"dispatch reported":x.s==="miss"?"Daily FC but no dispatch":"no rows";h+='<span class="glw-day glw-d-'+x.s+'" title="'+esc(x.d+" · "+lab)+'">'+(+x.d.slice(8))+'</span>';});
  return h+'</div>';}
function glwTile(cls,label,body,foot){return '<div class="glw-tile '+cls+'"><div class="glw-l">'+label+'</div>'+body+(foot?'<div class="glw-f">'+foot+'</div>':'')+'</div>';}
/* v4.5.0: what the trays are divided by, in words — "" when nothing gives a tray weight */
function glwTS(o){return o.packName?(o.mine?"your grams per tray, else item master “"+o.packName+"”":"item master “"+o.packName+"”"):(o.mine?"your grams per tray":"");}
function glwHtml(o){var TS=glwTS(o),cp=o.cpRows?(TS?(o.trays!=null?'<div class="glw-big" data-glw="trays">'+esc(fmtKg(o.trays))+'</div>':'<div class="glw-empty">No Consumer Pack item has a tray weight.</div>'):'<div class="glw-empty">Trays need an item master with a “Packs” column — none loaded yet.</div>'):'<div class="glw-empty">No Consumer Pack in this selection.</div>';
  var deps=o.deps.length?'<div class="glw-deps">'+o.deps.map(function(d){var w=d.fulfil==null?0:Math.max(0,Math.min(100,d.fulfil*100));
      return '<div class="glw-dep"><div class="glw-dep-t"><span>'+esc(d.dp)+'</span><span class="'+(d.cls==="g"?"":"glw-warn")+'">'+esc(glwPct(d.fulfil,0))+(d.cls==="g"?'':' ⚠')+'</span></div><div class="glw-track"><i class="'+(d.cls==="g"?"":"glw-amber")+'" style="width:'+w.toFixed(1)+'%"></i></div></div>';}).join("")+'</div>':'<div class="glw-empty">No depot with a Daily FC here.</div>';
  var att=[[o.lowSkus>0,o.lowSkus+" SKU"+(o.lowSkus===1?"":"s")+" below 80% fulfillment"],[o.missDays>0,o.missDays+" day"+(o.missDays===1?"":"s")+" in the range with no dispatch"],
    [!TS,o.packName?"Item master: “"+o.packName+"” column found":o.mine?"Tray weights: your grams per tray are set":"No item master tray column (“Packs”) yet"],[!o.sales,o.sales?"Sales file loaded":"No sales file yet — returns need one"]];
  return '<section class="glw" aria-label="At a glance">'+
    '<div class="glw-head"><div><div class="glw-kick">At a glance · follows every slicer</div><div class="glw-title">Order Fulfillment at a glance</div></div>'+
      '<button type="button" class="glw-present" data-glw-present aria-haspopup="dialog">Present</button></div>'+
    '<div class="glw-grid">'+
      glwTile("glw-m","Fulfillment",'<div class="glw-ringwrap" data-glw="fulfil">'+glwRing(o.fulfil)+'</div>',"1 − |Dispatch − Daily FC| ÷ Daily FC · Dispatch "+esc(fmtShort(o.a))+" KG, Daily FC "+esc(fmtShort(o.f))+" KG")+
      glwTile("glw-n glw-w2",'Dispatch vs Daily FC by day · KG'+(o.dayN>o.days.length?' · last '+o.days.length+' of '+o.dayN+' days':'')+' <span class="glw-key"><i class="glw-b-a"></i>Dispatch <i class="glw-b-f"></i>Daily FC</span>',glwBars(o.days),"")+
      glwTile("glw-m","Consumer Pack · trays dispatched",cp,TS?"Finished-product KG ÷ "+esc(TS)+(o.noPack?" · "+o.noPack+" SKU"+(o.noPack===1?"":"s")+" without a tray weight left out":""):"")+
      glwTile("glw-n","Depot fill · Fulfillment"+(o.depN>o.deps.length?" · top "+o.deps.length+" of "+o.depN+" by Daily FC":""),deps,"")+
      glwTile("glw-m","Consumer Pack · returns rate",o.sales?'<div class="glw-big" data-glw="rr">'+esc(glwPct(o.rr))+'</div>':'<div class="glw-empty">Returns need a sales file — none loaded yet.</div>',o.sales?"Returns ÷ gross sales · sell-through "+esc(glwPct(o.st,0)):"")+
      glwTile("glw-n","Reporting days"+(o.calN>o.cal.length?" · last "+o.cal.length+" of "+o.calN:""),glwCal(o.cal),'<span class="glw-sw glw-d-ok"></span>dispatch <span class="glw-sw glw-d-miss"></span>Daily FC, no dispatch')+
      glwTile("glw-m","Needs attention",'<ul class="glw-att">'+att.map(function(x){return '<li><span class="glw-dot'+(x[0]?' glw-amber':'')+'" aria-hidden="true"></span>'+esc(x[1])+'</li>';}).join("")+'</ul>',"")+
    '</div></section>';}
/* ---------- B · Present (Warp cards) ---------- */
var WRP_I=0;
function wrpCards(o){var gap=o.f?(o.a-o.f)/o.f:null,TS=glwTS(o);
  return [{k:"Overview",l:"Fulfillment",v:glwPct(o.fulfil),n:"1 − |Dispatch − Daily FC| ÷ Daily FC: Dispatch "+fmtKg(o.a)+" KG against a Daily FC of "+fmtKg(o.f)+" KG.",b:o.fulfil,c:"m"},
    {k:"Overview",l:"Dispatch vs Daily FC",v:gap==null?"—":(gap>=0?"+":"−")+Math.abs(gap*100).toFixed(1)+"%",n:"Dispatch − Daily FC: "+(o.a-o.f<0?"−":"")+fmtKg(Math.abs(o.a-o.f))+" KG over the selection.",b:gap==null?0:Math.min(1,Math.abs(gap)),c:gap!=null&&gap<0?"n":"m"},
    {k:"360 Consumer Pack",l:"Trays dispatched",v:o.trays!=null?fmtKg(o.trays):"—",n:TS?"Finished-product KG ÷ "+(o.mine?"":"the ")+TS+".":"Trays need an item master with a “Packs” column — none loaded yet.",b:o.trays!=null?1:0,c:"m"},
    {k:"360 Consumer Pack",l:"Sell-through",v:glwPct(o.st,0),n:o.sales?"Net sales ÷ arrived, after each depot’s transit days.":"Needs a sales file — none loaded yet.",b:o.st,c:"m"},
    {k:"360 Consumer Pack",l:"Returns rate",v:glwPct(o.rr),n:o.sales?"Returns ÷ gross sales.":"Needs a sales file — none loaded yet.",b:o.rr,c:"n"}];}
function wrpDraw(ov,cards){var N=cards.length;WRP_I=(WRP_I%N+N)%N;
  ov.querySelectorAll(".wrp-card").forEach(function(el,k){var off=k-WRP_I,a=Math.abs(off);
    el.style.transform="translateX("+(off*78)+"%) translateZ("+(-a*220)+"px) rotateY("+(-off*32)+"deg)";el.style.opacity=a>2?"0":"1";el.style.setProperty("--wo",String(1-a*0.3));el.style.zIndex=String(10-a);
    el.classList.toggle("on",a===0);el.setAttribute("aria-hidden",a===0?"false":"true");});
  ov.querySelectorAll(".wrp-dots i").forEach(function(d,k){d.classList.toggle("on",k===WRP_I);});
  var c=ov.querySelector(".wrp-count");if(c)c.textContent=String(WRP_I+1).padStart(2,"0")+" / "+String(N).padStart(2,"0");
  var live=ov.querySelector(".wrp-live");if(live)live.textContent="Card "+(WRP_I+1)+" of "+N+". "+cards[WRP_I].l+": "+cards[WRP_I].v+". "+cards[WRP_I].n;}
function wrpOpen(btn){var o=glwData(),cards=wrpCards(o),ov=document.createElement("div");WRP_I=0;
  ov.className="wrp";ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");ov.setAttribute("aria-labelledby","wrpH");ov.tabIndex=-1;
  ov.innerHTML='<div class="wrp-head"><div><div class="glw-kick">Present · '+esc(periodLabel(o.sl)||"all dates")+'</div><h2 class="glw-title" id="wrpH">Weekly fulfilment review</h2></div>'+
      '<div class="wrp-hr"><span class="wrp-count"></span><button type="button" class="wrp-btn wrp-close" data-wrp="close">Close</button></div></div>'+
    '<div class="wrp-stage">'+cards.map(function(c,k){var w=c.b==null||!isFinite(c.b)?0:Math.max(0,Math.min(1,c.b))*100;
      return '<div class="wrp-card wrp-'+c.c+'" role="group" aria-roledescription="card" aria-label="'+esc((k+1)+" of "+cards.length+": "+c.l)+'"><div class="wrp-k"><span>KPI-0'+(k+1)+'</span><span>'+esc(c.k)+'</span></div><div><div class="wrp-l">'+esc(c.l)+'</div><div class="wrp-v">'+esc(c.v)+'</div><div class="wrp-n">'+esc(c.n)+'</div></div>'+
        '<div class="glw-track"><i style="width:'+w.toFixed(1)+'%"></i></div></div>';}).join("")+'</div>'+
    '<div class="wrp-nav"><button type="button" class="wrp-btn wrp-arrow" data-wrp="prev" aria-label="Previous card">‹</button><div class="wrp-dots" aria-hidden="true">'+cards.map(function(){return '<i></i>';}).join("")+'</div>'+
      '<button type="button" class="wrp-btn wrp-arrow" data-wrp="next" aria-label="Next card">›</button></div><div class="wrp-live sr-only" aria-live="polite"></div>';
  /* v3.0.16 (independent audit): the page behind is inert while Present is open; closing gives focus back to Present
     even when the page was redrawn underneath (a resize, the zoom keys); signing out removes Present (lock, below) */
  var bg=[].slice.call(document.body.children).filter(function(n){return !n.inert&&n.tagName!=="SCRIPT";});bg.forEach(function(n){n.inert=true;});
  document.body.appendChild(ov);ov._bg=bg;
  var close=function(){wrpClose(ov);var b=btn&&document.body.contains(btn)?btn:document.querySelector("#page [data-glw-present]");try{(b||document.body).focus();}catch(e){}};
  ov.addEventListener("click",function(e){var b=e.target.closest("[data-wrp]");if(!b)return;var a=b.getAttribute("data-wrp");if(a==="close")return close();WRP_I+=a==="next"?1:-1;wrpDraw(ov,cards);});
  ov.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();close();}else if(e.key==="ArrowRight"){e.preventDefault();WRP_I++;wrpDraw(ov,cards);}else if(e.key==="ArrowLeft"){e.preventDefault();WRP_I--;wrpDraw(ov,cards);}
    else if(e.key==="Tab"){var f=[].slice.call(ov.querySelectorAll("button"));if(!f.length)return;var i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();}}});
  wrpDraw(ov,cards);var nx=ov.querySelector('[data-wrp="next"]');(nx||ov).focus();return ov;}
function wrpClose(ov){(ov._bg||[]).forEach(function(n){n.inert=false;});ov.remove();}
/* signing out (the button or the idle timer) leaves no figure on screen */
var _lockGLW=lock;lock=function(){document.querySelectorAll(".wrp").forEach(wrpClose);return _lockGLW.apply(this,arguments);};
/* mount the board under the Overview's title (after the hero), outermost of the Overview's hooks */
function glwMount(el){var o=glwData();if(!o.sl.rows.length)return;var box=document.createElement("div");box.innerHTML=glwHtml(o);var sec=box.firstChild,hero=el.querySelector(".hero");
  if(hero&&hero.parentNode===el)el.insertBefore(sec,hero.nextSibling);else el.insertBefore(sec,el.firstChild);
  var pb=sec.querySelector("[data-glw-present]");if(pb)pb.addEventListener("click",function(){wrpOpen(pb);});}
var _pgOverviewGLW=pgOverview;pgOverview=function(el){_pgOverviewGLW(el);try{glwMount(el);}catch(e){console.error(e);}};
if(window.__TEST__)window.__GLOW={data:function(){var o=glwData();delete o.sl;return o;},cards:function(){return wrpCards(glwData());}};
