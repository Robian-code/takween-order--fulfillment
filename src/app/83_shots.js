/* ================= Custom screenshots: pick one or several charts and tables =================
   Screenshot → "Charts & tables…" lists every chart, table and card on the page. Tick one or several and choose:
     · One image — the picked visuals stacked (one or two per row) under the logo header, or
     · Separate images — one PNG per visual (several come as one .zip).
   Every chart and table also gets a small camera button in its title bar for a one-click image of just that visual.
   Choices are remembered per page. Images are drawn here in the browser; nothing is uploaded.                  */
var SP_DEF={pick:null,mode:"stack",cols:"auto",head:true,filters:true,hand:null};
function spPrefs(){var o=Object.assign({},SP_DEF,lsGet("of_shotpick_"+S.page,{}));o.cols=String(o.cols);if(["auto","1","2","3","hand"].indexOf(o.cols)<0)o.cols="auto";return o;}
function spItems(){var page=document.getElementById("page"),out=[],seen={};if(!page)return out;
  Array.prototype.forEach.call(page.querySelectorAll(".cc-hero,.cc-mid > .cc-card,.cc-kpis,.cc-actw,.cc-tk,.kpis,.sumwrap,section.v"),function(el){
    if(el.offsetParent===null||out.some(function(o){return o.el.contains(el);}))return;
    var lab=el.matches(".cc-hero")?"Hero — total dispatched volume":el.matches(".cc-kpis,.kpis")?"Metric cards":el.matches(".cc-actw")?"Recent activity":el.matches(".cc-tk")?"Boardroom toolkit":
      el.matches(".sumwrap")?"Summary table — "+(((el.querySelector(".sumside thead th:last-child")||{}).textContent)||""):((el.querySelector(".vt h3,.cc-head h3")||{}).textContent||"Panel");
    lab=lab.trim().replace(/\s+/g," ");var n=seen[lab]=(seen[lab]||0)+1,key=lab+"#"+n;el.setAttribute("data-spid",key);
    var kind=el.matches(".kpis,.cc-kpis,.cc-hero")?"Cards":el.querySelector("canvas")?"Chart":el.querySelector("table")?"Table":el.querySelector("svg")?"Chart":"Panel";
    var par=el.parentElement,pw=par?par.clientWidth:0,span=pw?Math.max(1,Math.min(12,Math.round(el.offsetWidth/pw*12))):12;
    out.push({key:key,label:n>1?lab+" ("+n+")":lab,el:el,kind:kind,span:span});});
  return out;}
function spPeriod(){var sl=slice();return (sl.from?dLabel(sl.from,true):"")+" – "+(sl.to?dLabel(sl.to,true):"");}
function spPageName(){return ((document.querySelector("#tabs button.on")||{}).textContent||S.page).trim();}
function spFit(g,t,w){if(g.measureText(t).width<=w)return t;while(t.length>4&&g.measureText(t+"…").width>w)t=t.slice(0,-1);return t+"…";}
/* the logo header, drawn straight onto a canvas so it matches the full-page screenshot */
function spHeader(W,k,o,title){return new Promise(function(res){var ab=isAbyss(),H=Math.round((o.filters?84:64)*k),c=document.createElement("canvas");c.width=W;c.height=H;var g=c.getContext("2d");
  g.fillStyle=ab?"#2D3730":"#FFFFFF";g.fillRect(0,0,W,H);g.fillStyle=ab?"#C9A24A":"#1F3864";g.fillRect(0,H-3*k,W,3*k);
  function text(x){var maxw=W-x-16*k;g.textBaseline="top";g.fillStyle=ab?"#F3E7C4":"#1F3864";g.font=(ab?"600 ":"700 ")+(17*k)+"px "+(ab?"Georgia,serif":"Segoe UI,Arial,sans-serif");g.fillText(spFit(g,"Order Fulfillment — "+title,maxw),x,12*k);
    g.font=(12*k)+"px Segoe UI,Arial,sans-serif";g.fillStyle=ab?"#CDBF9C":"#605E5C";g.fillText(spFit(g,spPeriod()+" · captured "+new Date().toLocaleString(),maxw),x,36*k);
    if(o.filters){g.fillStyle=ab?"#F3E7C4":"#252423";g.fillText(spFit(g,"Filters: "+filtersText(),maxw),x,56*k);}res(c);}
  if(!o.head){text(16*k);return;}var img=new Image(); // the Takween corporate logo in every theme (on a white tile on the dark Dune header)
  img.onload=function(){var ih=(o.filters?60:46)*k,iw=img.width*ih/img.height,x=16*k,y=(H-3*k-ih)/2;
    if(ab){g.fillStyle="#FFFFFF";g.fillRect(x-5*k,y-4*k,iw+10*k,ih+8*k);g.strokeStyle="#C9A24A";g.lineWidth=1*k;g.strokeRect(x-5*k,y-4*k,iw+10*k,ih+8*k);}
    g.drawImage(img,x,y,iw,ih);text(x+iw+18*k);};img.onerror=function(){text(16*k);};img.src=LOGO_FULL;});}
function spCapture(it){var bg=bgc();return html2canvas(it.el,{scale:2,backgroundColor:bg,logging:false,scrollX:-window.scrollX,scrollY:-window.scrollY});}
function spCanvasBlob(c){return new Promise(function(res,rej){c.toBlob(function(b){b?res(b):rej(new Error("blob"));},"image/png");});}
/* a hairline around each visual in Dune (html2canvas keeps the card's own border, this just closes the edge cleanly) */
function spDecor(g,x,y,w,h,k){if(!isAbyss())return;g.save();g.strokeStyle="rgba(91,74,46,.35)";g.lineWidth=1*k;g.strokeRect(x+0.5*k,y+0.5*k,w-1*k,h-1*k);g.restore();}
/* v3.0.9 · arranging several visuals in one image. You found that taking an exhibit out (the MECE tree on the Overview)
   left the others out of line: they were simply paired in order at their real sizes. Now each visual keeps the width it
   has on the page (its share of 12 columns), rows are packed so they fill the width, and every row is scaled to the
   same width, so the image stays even whatever is left out. Modes:
     auto — tidy, as on the page: half-width visuals pair up (the next one that fits is pulled up), a visual left alone
            in a row is widened to the full row;
     "1"  — one per row, all the same width;  "2" / "3" — a grid of smaller tiles, 2 or 3 per row, the same size;
     hand — by hand: your order and your width for each (full, two thirds, half, third).                        */
function spLayout(items,mode,hand){var L=items.map(function(it,i){return {i:i,key:it.key,span:it.span||12};});
  if(mode==="hand"&&hand){var ord=hand.order||[],w=hand.w||{};L.sort(function(a,b){var x=ord.indexOf(a.key),y=ord.indexOf(b.key);return (x<0?999+a.i:x)-(y<0?999+b.i:y);});L.forEach(function(x){if(w[x.key])x.span=+w[x.key];});}
  if(mode==="1")L.forEach(function(x){x.span=12;});
  if(mode==="2"||mode==="3"){var sp=12/(+mode);L.forEach(function(x){x.span=sp;});}
  var rows=[],cur=[],used=0,rest=L.slice();
  while(rest.length){var x=rest.shift();if(used+x.span>12&&cur.length){
      if(mode==="auto"){for(var j=0;j<rest.length&&used<12;j++){if(used+rest[j].span<=12){cur.push(rest[j]);used+=rest[j].span;rest.splice(j,1);j--;}}}
      rows.push(cur);cur=[];used=0;}
    cur.push(x);used+=x.span;if(used>=12){rows.push(cur);cur=[];used=0;}}
  if(cur.length)rows.push(cur);
  return rows.map(function(r){var tot=r.reduce(function(a,x){return a+x.span;},0);return {items:r,fill:mode==="auto"||mode==="1"||mode==="hand"||tot>=12,tot:tot};});}
function spStack(caps,o,title,items){var k=2,pad=16*k,gap=16*k,mode=String(o.cols||"auto");if(mode!=="hand"&&["1","2","3"].indexOf(mode)<0)mode="auto";
  var its=items||caps.map(function(c,i){return {key:String(i),span:12};}),rows=spLayout(its,mode,o.hand);
  /* the content width: as wide as the widest visual would be at its page share (never wider than 4,000 px a column) */
  var W0=Math.max.apply(null,its.map(function(it,i){return caps[i].width*12/(it.span||12);}));W0=Math.min(W0,9000);
  var plan=rows.map(function(r){var n=r.items.length,base=r.fill?r.tot:12,slots=r.fill?n:Math.max(n,Math.round(12/r.items[0].span)),avail=W0-gap*(slots-1);
    var cells=r.items.map(function(x){var c=caps[x.i],sw=Math.round(avail*x.span/base),w=Math.min(sw,c.width),h=Math.round(c.height*w/c.width);return {c:c,w:w,h:h,sw:sw};}); /* v3.0.16 (audit): never drawn larger than captured (a half-width chart alone on its row came out stretched 2× and blurred): centred in its slot */
    return {cells:cells,h:Math.max.apply(null,cells.map(function(z){return z.h;}))};});
  var W=pad*2+W0,bodyH=plan.reduce(function(a,r){return a+r.h;},0)+gap*(plan.length-1)+pad*2;
  return (o.head||o.filters?spHeader(W,k,o,title):Promise.resolve(null)).then(function(hd){var H=(hd?hd.height:0)+bodyH,f=Math.min(1,16000/H,16000/W),out=document.createElement("canvas");
    out.width=Math.round(W*f);out.height=Math.round(H*f);var g=out.getContext("2d");g.scale(f,f);g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";g.fillStyle=bgc();g.fillRect(0,0,W,H);var y=0;if(hd){g.drawImage(hd,0,0);y=hd.height;}y+=pad;
    plan.forEach(function(r){var x=pad;r.cells.forEach(function(z){var cx=x+Math.round((z.sw-z.w)/2);g.drawImage(z.c,cx,y,z.w,z.h);spDecor(g,cx,y,z.w,z.h,k);x+=z.sw+gap;});y+=r.h+gap;});
    if(window.__TEST__)window.__SPLAST={W:out.width,H:out.height,rows:plan.map(function(r){return r.cells.map(function(z){return z.w;});})};return out;});}
function spWithHeader(c,o,title){var k=2,pad=16*k;return (o.head||o.filters?spHeader(c.width+pad*2,k,o,title):Promise.resolve(null)).then(function(hd){var hh=hd?hd.height:0,out=document.createElement("canvas");out.width=c.width+pad*2;out.height=hh+c.height+pad*2;
  var g=out.getContext("2d");g.fillStyle=bgc();g.fillRect(0,0,out.width,out.height);if(hd)g.drawImage(hd,0,0);g.drawImage(c,pad,hh+pad);spDecor(g,pad,hh+pad,c.width,c.height,k);return out;});}
function spName(s){return String(s).replace(/[^A-Za-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,60)||"visual";}
function spShoot(items,o){if(!window.html2canvas)return toast("Screenshots aren't available.",true);if(!items.length)return toast("Pick at least one chart or table.",true);
  var title=spPageName(),cover=document.createElement("div"),caps=[];cover.setAttribute("data-html2canvas-ignore","true");cover.className="spcover";document.body.appendChild(cover);
  function step(i){cover.textContent="Capturing "+(i+1)+" of "+items.length+"…";}
  var chain=Promise.resolve();items.forEach(function(it,i){chain=chain.then(function(){step(i);return spCapture(it).then(function(c){caps.push(c);});});});
  return chain.then(function(){var base="Order_Fulfillment_"+spName(S.page);
    if(o.mode==="stack"||items.length===1){return (items.length===1?spWithHeader(caps[0],o,title+" — "+items[0].label):spStack(caps,o,title,items)).then(spCanvasBlob).then(function(b){
      saveBlob(base+(items.length===1?"_"+spName(items[0].label):"_"+items.length+"_visuals")+".png",b);});}
    return Promise.all(caps.map(function(c,i){return spWithHeader(c,o,title+" — "+items[i].label).then(spCanvasBlob).then(function(b){return b.arrayBuffer();}).then(function(ab){return {name:String(i+1).padStart(2,"0")+"_"+spName(items[i].label)+".png",data:new Uint8Array(ab)};});}))
      .then(function(files){saveBlob(base+"_visuals.zip",new Blob([zipStore(files)],{type:"application/zip"}));});})
  .then(function(){cover.remove();audit("Screenshot",S.page+" — "+items.map(function(x){return x.label;}).join(", "));toast(items.length===1?"Screenshot downloaded.":o.mode==="stack"?"One image with "+items.length+" visuals downloaded.":items.length+" images downloaded as a .zip.");})
  .catch(function(){cover.remove();toast("Couldn't capture the visuals.",true);});}
var spHandRead=function(){return null;};
function openShotPick(){if(!window.html2canvas)return toast("Screenshots aren't available.",true);var items=spItems(),pr=spPrefs(),name=spPageName();
  if(!items.length)return toast("There's nothing to capture on this page yet.",true);
  var picked=function(it){return pr.pick?pr.pick.indexOf(it.key)>=0:true;};
  var body='<div class="note-box">Pick one or several charts, tables or cards from <b>'+esc(name)+'</b>. The page stays as it is; your choice is remembered for this page.</div>'+
    '<div class="fld"><label>Visuals <button type="button" class="btn" id="spAll" style="height:22px;margin-left:8px">All</button> <button type="button" class="btn" id="spNone" style="height:22px">None</button> <span class="vnote" id="spCount" style="margin-left:8px"></span></label>'+
      '<div class="spgrid">'+items.map(function(it){return '<label class="chk" title="'+esc(it.label)+'"><input type="checkbox" data-spk="'+esc(it.key)+'"'+(picked(it)?' checked':'')+'> <span class="sptag">'+it.kind+'</span><span class="splab">'+esc(it.label)+'</span></label>';}).join("")+'</div></div>'+
    '<div class="fld"><label>Output</label><div style="display:flex;gap:16px;flex-wrap:wrap"><label class="chk"><input type="radio" name="spMode" value="stack"'+(pr.mode!=="separate"?' checked':'')+'> One image — the picked visuals stacked</label>'+
      '<label class="chk"><input type="radio" name="spMode" value="separate"'+(pr.mode==="separate"?' checked':'')+'> Separate images — one PNG each (a .zip when more than one)</label></div></div>'+
    '<div class="fld" id="spColsF"><label>Arrange</label><div style="display:flex;gap:16px;flex-wrap:wrap">'+[["auto","Tidy, as on the page"],["2","Grid — 2 per row"],["3","Grid — 3 per row (smaller)"],["1","One per row"],["hand","By hand"]].map(function(o){return '<label class="chk"><input type="radio" name="spCols" value="'+o[0]+'"'+(pr.cols===o[0]?' checked':'')+'> '+o[1]+'</label>';}).join("")+'</div>'+
      '<div class="vnote">Tidy keeps each chart\'s width from the page and closes the gaps when you leave one out; every row fills the image.</div><div id="spHand" class="sp-hand"></div></div>'+
    '<div class="fld"><label>Header</label><div style="display:flex;gap:16px;flex-wrap:wrap"><label class="chk"><input type="checkbox" id="spHead"'+(pr.head?' checked':'')+'> Logo header (page, date range, time)</label><label class="chk"><input type="checkbox" id="spFlt"'+(pr.filters?' checked':'')+'> Write the active filters</label></div>'+
      '<div class="vnote" style="margin-top:4px">'+esc(filtersText())+'</div></div>';
  var m=modal("Screenshot — charts & tables",body,[{label:"Cancel"},{label:"Capture",pri:true,onClick:function(back){
    var keys=Array.prototype.filter.call(back.querySelectorAll("[data-spk]"),function(c){return c.checked;}).map(function(c){return c.getAttribute("data-spk");});
    if(!keys.length){toast("Pick at least one chart or table.",true);return false;}
    var o={pick:keys,mode:(back.querySelector('input[name="spMode"]:checked')||{}).value||"stack",cols:(back.querySelector('input[name="spCols"]:checked')||{}).value||"auto",head:back.querySelector("#spHead").checked,filters:back.querySelector("#spFlt").checked,hand:spHandRead(back)||pr.hand};
    lsSet("of_shotpick_"+S.page,o);var sel=items.filter(function(it){return keys.indexOf(it.key)>=0;});setTimeout(function(){spShoot(sel,o);},60);}}]);
  var hand=pr.hand?JSON.parse(JSON.stringify(pr.hand)):{order:[],w:{}};
  function drawHand(){var box=m.el.querySelector("#spHand"),on=(m.el.querySelector('input[name="spCols"]:checked')||{}).value==="hand";if(!on){box.innerHTML="";return;}
    var keys=Array.prototype.filter.call(m.el.querySelectorAll("[data-spk]"),function(c){return c.checked;}).map(function(c){return c.getAttribute("data-spk");}),
      its=items.filter(function(it){return keys.indexOf(it.key)>=0;});
    its.sort(function(a,b){var x=hand.order.indexOf(a.key),y=hand.order.indexOf(b.key);return (x<0?999+items.indexOf(a):x)-(y<0?999+items.indexOf(b):y);});hand.order=its.map(function(it){return it.key;});
    box.innerHTML='<div class="vnote">Top to bottom, left to right. Widths share a row of 12 columns: two halves sit side by side, three thirds make a row.</div>'+its.map(function(it,i){var w=hand.w[it.key]||it.span||12;
      return '<div class="sp-hrow" data-sph="'+esc(it.key)+'"><span class="sp-hn">'+(i+1)+'</span><span class="splab">'+esc(it.label)+'</span><select data-spw aria-label="Width of '+esc(it.label)+'">'+[[12,"Full width"],[8,"Two thirds"],[6,"Half"],[4,"Third"]].map(function(o){return '<option value="'+o[0]+'"'+(+w===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join("")+'</select>'+
        '<button type="button" class="btn" data-spup'+(i===0?' disabled':'')+' aria-label="Move up">↑</button><button type="button" class="btn" data-spdn'+(i===its.length-1?' disabled':'')+' aria-label="Move down">↓</button></div>';}).join("");
    box.querySelectorAll("[data-sph]").forEach(function(r){var k=r.getAttribute("data-sph"),i=hand.order.indexOf(k);
      r.querySelector("[data-spw]").addEventListener("change",function(e){hand.w[k]=+e.target.value;});
      r.querySelector("[data-spup]").addEventListener("click",function(){if(i>0){hand.order.splice(i,1);hand.order.splice(i-1,0,k);drawHand();}});
      r.querySelector("[data-spdn]").addEventListener("click",function(){if(i<hand.order.length-1){hand.order.splice(i,1);hand.order.splice(i+1,0,k);drawHand();}});});}
  spHandRead=function(back){var on=(back.querySelector('input[name="spCols"]:checked')||{}).value==="hand";if(!on)return null;items.forEach(function(it){if(!hand.w[it.key])hand.w[it.key]=it.span||12;});return hand;};
  function sync(){var n=m.el.querySelectorAll("[data-spk]:checked").length,sep=(m.el.querySelector('input[name="spMode"]:checked')||{}).value==="separate";m.el.querySelector("#spCount").textContent=n+" of "+items.length+" picked";
    m.el.querySelector("#spColsF").style.display=sep||n<2?"none":"";drawHand();}
  m.el.querySelectorAll("[data-spk],input[name=spMode],input[name=spCols]").forEach(function(c){c.addEventListener("change",sync);});
  m.el.querySelector("#spAll").addEventListener("click",function(){m.el.querySelectorAll("[data-spk]").forEach(function(c){c.checked=true;});sync();});
  m.el.querySelector("#spNone").addEventListener("click",function(){m.el.querySelectorAll("[data-spk]").forEach(function(c){c.checked=false;});sync();});sync();}
/* menu entry + a camera button on every chart and table */
(function(){var menu=document.getElementById("shotMenu"),full=document.getElementById("shotFull");if(!menu||document.getElementById("shotPick"))return;
  var b=document.createElement("button");b.type="button";b.id="shotPick";b.textContent="Charts & tables…";b.title="Pick one or several charts or tables — one image or separate images";
  if(full&&full.nextSibling)menu.insertBefore(b,full.nextSibling);else menu.appendChild(b);
  b.addEventListener("click",function(){menu.classList.add("hidden");openShotPick();});})();
var SP_CAM='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
function spMarkCams(){var page=document.getElementById("page");if(!page||!window.html2canvas||["data","admin","guide","formulas"].indexOf(S.page)>=0)return;
  page.querySelectorAll("section.v > .vt, .cc-mid > .cc-card > .cc-head, .cc-actw > .cc-head").forEach(function(vt){if(vt.querySelector(".vshot"))return;var host=vt.closest("section.v,.cc-card");if(!host||!host.querySelector("canvas,svg,table"))return;
    var b=document.createElement("button");b.type="button";b.className="vshot";b.setAttribute("data-html2canvas-ignore","true");var t=((vt.querySelector("h3,h4")||{}).textContent||"this visual").trim();b.title="Screenshot of “"+t+"”";b.setAttribute("aria-label",b.title);b.innerHTML=SP_CAM;
    var slot=vt.querySelector(":scope > span:last-child");if(slot&&slot!==vt.firstElementChild)slot.appendChild(b);else vt.appendChild(b);
    b.addEventListener("click",function(e){e.stopPropagation();var items=spItems(),it=items.filter(function(x){return x.el===host;})[0];if(!it)return;var pr=spPrefs();spShoot([it],{mode:"stack",cols:1,head:pr.head,filters:pr.filters});});});}
var _renderPageSP=renderPage;renderPage=function(k){_renderPageSP(k);try{spMarkCams();}catch(e){}};
