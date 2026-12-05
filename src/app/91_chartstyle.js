/* ================= Chart style — change any chart, keep the default one click away =================
   A palette icon on every chart opens its style: chart type (bar, line, area, stacked bar, horizontal bar, pie,
   doughnut), colours, smooth lines, points, line / bar weight, data labels, gridlines and legend. Preview tries it,
   Save keeps it for that chart in this browser, Reset to default goes back to the dashboard's own chart. Charts nobody
   has changed are drawn exactly as before — a style is only applied where one was saved or is being previewed.         */
var CS_PAL={corporate:["#1F3864","#2E75B6","#9DC3E6","#156082","#5B9BD5","#BDD7EE","#203864","#8FAADC"],earth:["#4F6B2A","#B08D57","#7A5BB0","#1A63A8","#B05A22","#3F5A2A","#B57D12","#6B5E4A"],
  contrast:["#000000","#D55E00","#0072B2","#009E73","#CC79A7","#E69F00","#56B4E9","#7F7F7F"],okabe:["#0072B2","#E69F00","#009E73","#D55E00","#56B4E9","#CC79A7","#F0E442","#000000"]};
var CS_OPTS={type:[["default","Default"],["bar","Bar"],["line","Line"],["area","Area"],["stacked","Stacked bar"],["hbar","Horizontal bar"],["pie","Pie"],["doughnut","Doughnut"]],
  palette:[["default","Default colours"],["corporate","Corporate blues"],["earth","Earth (Dune)"],["contrast","High contrast"],["okabe","Colour-blind safe (Okabe–Ito)"]],
  smooth:[["default","Default"],["on","Smooth"],["off","Straight"]],points:[["default","Default"],["none","No points"],["large","Large points"]],weight:[["default","Default"],["thin","Thin"],["bold","Bold"]],
  labels:[["default","Default"],["on","Show values"],["off","Hide values"]],grid:[["default","Default"],["on","Show"],["off","Hide"]],legend:[["default","Default"],["top","Top"],["bottom","Bottom"],["right","Right"],["none","Hidden"]]};
var CS_LBL={type:"Chart type",palette:"Colours",smooth:"Lines",points:"Points",weight:"Line / bar weight",labels:"Data labels",grid:"Gridlines",legend:"Legend"};
var CS_TEMP={};
function csSaved(){return lsGet("of_cstyle",{})||{};}
function csStyle(id){return CS_TEMP[id]||csSaved()[id]||null;}
function csAlpha(c,a){var h=cxHex(c);if(!h)return c;var n=parseInt(h,16);return "rgba("+(n>>16)+","+((n>>8)&255)+","+(n&255)+","+a+")";}
/* what a chart allows: no type change for floating bars, scatter or charts with their own plugins drawing on the axes */
function csCaps(cfg){var D=(cfg.data&&cfg.data.datasets)||[],t=cfg.type,floating=D.some(function(d){return (d.data||[]).some(function(v){return Array.isArray(v);});}),xy=t==="scatter"||t==="bubble"||D.some(function(d){return d.type==="scatter"||d.type==="bubble";});
  var y2=D.some(function(d){return d.yAxisID&&d.yAxisID!=="y";});return {retype:!floating&&!xy&&t!=="pie"&&t!=="doughnut",pie:!floating&&!xy&&D.length>=1&&(cfg.data.labels||[]).length>0,hbar:!y2,xy:xy,floating:floating};}
function csApply(id,cfg){var st=csStyle(id);if(!st||!cfg||!cfg.data)return cfg;var D=cfg.data.datasets||[],o=cfg.options||(cfg.options={}),P=o.plugins||(o.plugins={}),cap=csCaps(cfg),sc=o.scales||{};
  var main=D.filter(function(d){return !d.yAxisID||d.yAxisID==="y";});
  if(st.type&&st.type!=="default"&&cap.retype){var T=st.type;
    if(T==="pie"||T==="doughnut"){if(cap.pie){var d0=main[0]||D[0];cfg.type=T;cfg.data.datasets=[Object.assign({},d0,{type:undefined,yAxisID:undefined,fill:false,borderWidth:1,borderColor:"#fff"})];delete o.scales;if(P.legend)P.legend.display=true;else P.legend={display:true};D=cfg.data.datasets;main=D;}}
    else{main.forEach(function(d){if(T==="line"||T==="area"){d.type="line";d.fill=T==="area"?"origin":false;if(T==="area")d.backgroundColor=csAlpha(typeof d.borderColor==="string"?d.borderColor:(typeof d.backgroundColor==="string"?d.backgroundColor:"#1A63A8"),0.28);if(d.pointRadius==null)d.pointRadius=2;}
        else{d.type="bar";d.fill=false;}});
      if(cfg.type==="line"&&(T==="bar"||T==="stacked"||T==="hbar"))cfg.type="bar";if(cfg.type==="bar"&&(T==="line"||T==="area")&&D.every(function(d){return d.type==="line";}))cfg.type="line";
      if(T==="stacked"){["x","y"].forEach(function(k){if(sc[k])sc[k].stacked=true;});}
      if(T==="hbar"&&cap.hbar){o.indexAxis="y";var x=sc.x,y=sc.y;if(x&&y){sc.x=y;sc.y=x;}}}}
  if(st.palette&&st.palette!=="default"&&CS_PAL[st.palette]){var pal=CS_PAL[st.palette];
    if(cfg.type==="pie"||cfg.type==="doughnut"){D.forEach(function(d){d.backgroundColor=(cfg.data.labels||[]).map(function(_,i){return pal[i%pal.length];});});}
    else D.forEach(function(d,i){var c=pal[i%pal.length];d.borderColor=c;d.backgroundColor=(d.type||cfg.type)==="line"?(d.fill&&d.fill!==false?csAlpha(c,0.28):c):c;d.pointBackgroundColor=c;});}
  if(st.smooth&&st.smooth!=="default")D.forEach(function(d){if((d.type||cfg.type)==="line")d.tension=st.smooth==="on"?0.4:0;});
  if(st.points&&st.points!=="default")D.forEach(function(d){if((d.type||cfg.type)==="line"){d.pointRadius=st.points==="none"?0:5;d.pointHoverRadius=st.points==="none"?4:7;}});
  if(st.weight&&st.weight!=="default")D.forEach(function(d){if((d.type||cfg.type)==="line")d.borderWidth=st.weight==="thin"?1:3.5;else{d.maxBarThickness=st.weight==="thin"?14:56;}});
  if(st.labels&&st.labels!=="default"){P.datalabels=P.datalabels||{};P.datalabels.display=st.labels==="on"?"auto":false;}
  if(st.grid&&st.grid!=="default"&&o.scales)Object.keys(o.scales).forEach(function(k){var s=o.scales[k];if(s){s.grid=Object.assign({},s.grid||{},{display:st.grid==="on"});}});
  if(st.legend&&st.legend!=="default"){P.legend=P.legend||{};if(st.legend==="none")P.legend.display=false;else{P.legend.display=true;P.legend.position=st.legend;}}
  return cfg;}
var _mkCS=mk;mk=function(id,cfg,target){try{cfg=csApply(id,cfg);}catch(e){console.warn("chart style",e);}return _mkCS(id,cfg,target);};
/* ---------- the style dialog ---------- */
function csOpen(host){var cvs=Array.prototype.filter.call(host.querySelectorAll("canvas"),function(c){return c.id&&window.Chart&&Chart.getChart(c);});if(!cvs.length)return;
  var title=((host.querySelector(".vt h3,.cc-head h3,h3,h4")||{}).textContent||"Chart").trim(),cur=cvs[0].id;
  function form(id){var st=csStyle(id)||{},ch=Chart.getChart(document.getElementById(id)),cap=csCaps(ch?ch.config:{data:{datasets:[]}});
    return (cvs.length>1?'<div class="fld"><label>Chart</label><select id="csWhich">'+cvs.map(function(c,i){return '<option value="'+esc(c.id)+'"'+(c.id===id?' selected':'')+'>Chart '+(i+1)+'</option>';}).join("")+'</select></div>':'')+
      '<div class="csgrid">'+Object.keys(CS_OPTS).map(function(k){var opts=CS_OPTS[k].filter(function(x){if(k!=="type")return true;if(x[0]==="default")return true;if(!cap.retype)return false;if((x[0]==="pie"||x[0]==="doughnut")&&!cap.pie)return false;if(x[0]==="hbar"&&!cap.hbar)return false;return true;});
        return '<div class="fld"><label>'+CS_LBL[k]+'</label><select data-cs="'+k+'">'+opts.map(function(x){return '<option value="'+x[0]+'"'+((st[k]||"default")===x[0]?' selected':'')+'>'+esc(x[1])+'</option>';}).join("")+'</select></div>';}).join("")+'</div>'+
      (!cap.retype?'<div class="vnote">This chart’s type is fixed (floating bars, scatter or pie) — colours, labels, grid and legend can still change.</div>':'')+
      '<div class="vnote">'+(csSaved()[id]?'<b>Your saved style is in use.</b> ':'The dashboard’s default style is in use. ')+'Preview tries the style on the page; Save keeps it for this chart in this browser; Reset to default removes it.</div>';}
  function read(back){var st={};back.querySelectorAll("[data-cs]").forEach(function(s){if(s.value!=="default")st[s.getAttribute("data-cs")]=s.value;});return st;}
  var m=modal("Chart style — "+title,'<div id="csBody">'+form(cur)+'</div>',[{label:"Reset to default",onClick:function(back){var all=csSaved();delete all[cur];lsSet("of_cstyle",all);delete CS_TEMP[cur];renderPage(true);toast("Back to the default chart.");}},
    {label:"Preview",onClick:function(back){var st=read(back);if(Object.keys(st).length)CS_TEMP[cur]=st;else delete CS_TEMP[cur];renderPage(true);toast("Previewing — Save to keep it.");return true;}},
    {label:"Save my style",pri:true,onClick:function(back){var st=read(back),all=csSaved();if(Object.keys(st).length)all[cur]=st;else delete all[cur];lsSet("of_cstyle",all);delete CS_TEMP[cur];renderPage(true);toast(Object.keys(st).length?"Style saved for this chart.":"Default style kept.");}}],false,function(){});
  var body=m.el.querySelector("#csBody");function wire(){var w=body.querySelector("#csWhich");if(w)w.addEventListener("change",function(){cur=w.value;body.innerHTML=form(cur);wire();});}wire();}
var CS_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A5.6 5.6 0 0 0 22 9.8C22 5.5 17.5 2 12 2z"/></svg>';
function csMark(){var page=document.getElementById("page");if(!page)return;var saved=csSaved();
  page.querySelectorAll("section.v > .vt, .cc-mid > .cc-card > .cc-head, .cc-actw > .cc-head, .cc-tk > .cc-head, .cc-trend > .cc-head").forEach(function(vt){var host=vt.closest("section.v,.cc-card");if(!host)return;
    var cvs=Array.prototype.filter.call(host.querySelectorAll("canvas"),function(c){return c.id&&window.Chart&&Chart.getChart(c);});var old=vt.querySelector(".vstyle");if(!cvs.length){if(old)old.remove();return;}
    var custom=cvs.some(function(c){return saved[c.id]||CS_TEMP[c.id];});if(old){old.classList.toggle("on",custom);return;}
    var b=document.createElement("button");b.type="button";b.className="vshot vstyle"+(custom?" on":"");b.setAttribute("data-html2canvas-ignore","true");var t=((vt.querySelector("h3,h4")||{}).textContent||"this chart").trim();b.title="Chart style of “"+t+"” — change it, save it, or go back to the default";b.setAttribute("aria-label",b.title);b.innerHTML=CS_ICON;
    var slot=vt.querySelector(":scope > span:last-child");if(slot&&slot!==vt.firstElementChild)slot.appendChild(b);else vt.appendChild(b);
    b.addEventListener("click",function(e){e.stopPropagation();csOpen(host);});});}
var _renderPageCS=renderPage;renderPage=function(k){_renderPageCS(k);try{csMark();}catch(e){}};
