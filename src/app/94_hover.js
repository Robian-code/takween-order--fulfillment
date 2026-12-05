/* ================= Hover — the pointed category lights up, and the tooltip reads it =================
   On every bar and line chart with categories (days, sizes, customers…): the category under the pointer gets a soft band
   across the plot, its bars an outline, and its axis label turns bold — so the reader sees which row or column the
   figures belong to. The tooltip is index mode along the category axis (rows on a horizontal chart), so it always
   reads the category under the pointer, every series at once. Ideas from the dataviz interaction rules (the mark is the
   hit target; the hovered mark lifts; one tooltip, every series) and ui-ux-pro-max's chart table (compare categories:
   hover; focus reveals the values) — rebuilt here, nothing of theirs loaded. Keyboard: Tab to a chart, ← → (or ↑ ↓)
   walk the categories with the same highlight and tooltip; Esc clears.                                                */
function hovScale(ch){var s=ch.options.indexAxis==="y"?ch.scales.y:ch.scales.x;return s&&s.type==="category"?s:null;}
function hovIdx(ch){var a=ch.getActiveElements&&ch.getActiveElements();return a&&a.length?a[0].index:null;}
function hovRgba(col,a){var c=lblRgb(col)||[0,0,0];return "rgba("+c[0]+","+c[1]+","+c[2]+","+a+")";}
function hovStep(s){var n=(s.max-s.min)+1;return n>1?Math.abs(s.getPixelForValue(s.min+1)-s.getPixelForValue(s.min)):(s.isHorizontal()?s.width:s.height);}
var HOV_PLUGIN={id:"ofHover",
  beforeUpdate:function(ch){var o=ch.config.options;if(!o||o.$ofHov)return;var it=o.interaction=o.interaction||{};if((it.mode||"index")==="index"&&o.indexAxis==="y"&&!it.axis)it.axis="y";},
  beforeDatasetsDraw:function(ch){var i=hovIdx(ch),s=i==null?null:hovScale(ch);if(!s)return;var ca=ch.chartArea,c=ch.ctx,p=s.getPixelForValue(i),h=hovStep(s)/2;
    c.save();c.fillStyle=hovRgba(css("--ink"),0.07);if(s.isHorizontal())c.fillRect(p-h,ca.top,h*2,ca.bottom-ca.top);else c.fillRect(ca.left,p-h,ca.right-ca.left,h*2);c.restore();},
  afterDatasetsDraw:function(ch){var a=ch.getActiveElements&&ch.getActiveElements();if(!a||!a.length||!hovScale(ch))return;var c=ch.ctx;c.save();c.strokeStyle=css("--ink");c.lineWidth=1.5;
    a.forEach(function(x){var el=x.element;if(!el||!el.constructor||el.constructor.id!=="bar")return;var p=el.getProps(["x","y","base","width","height","horizontal"],true),r=p.horizontal?{l:Math.min(p.x,p.base),t:p.y-p.height/2,w:Math.abs(p.x-p.base),h:p.height}:{l:p.x-p.width/2,t:Math.min(p.y,p.base),w:p.width,h:Math.abs(p.base-p.y)};
      if(r.w>0.5&&r.h>0.5)c.strokeRect(r.l+0.75,r.t+0.75,Math.max(0,r.w-1.5),Math.max(0,r.h-1.5));});c.restore();},
  afterDraw:function(ch){var i=hovIdx(ch),s=i==null?null:hovScale(ch);if(!s||!s._labelItems)return;var k=-1;(s.ticks||[]).forEach(function(t,j){if(t.value===i)k=j;});var it=k>=0?s._labelItems[k]:null;if(!it||it.label==null)return;
    var c=ch.ctx,o=it.options||{},tr=o.translation||[0,0],f=it.font||{},txt=Array.isArray(it.label)?it.label.join(" "):String(it.label),bold=(f.style&&f.style!=="normal"?f.style+" ":"")+"700 "+(f.size||11)+"px "+(f.family||Chart.defaults.font.family);
    c.save();c.translate(tr[0],tr[1]);c.rotate(o.rotation||0);c.textAlign=o.textAlign||"center";c.textBaseline=o.textBaseline||"middle";var off=it.textOffset||0;c.font=bold;var w=c.measureText(txt).width,h=(f.size||11)*1.3,x0=c.textAlign==="right"||c.textAlign==="end"?-w:c.textAlign==="center"?-w/2:0,y0=c.textBaseline==="top"?off:c.textBaseline==="bottom"?off-h:off-h/2;
    c.font=(f.style&&f.style!=="normal"?f.style+" ":"")+(f.weight||"normal")+" "+(f.size||11)+"px "+(f.family||Chart.defaults.font.family);var w0=c.measureText(txt).width;
    c.fillStyle=css("--card");c.fillRect(x0-Math.max(0,w0-w)-2,y0-1,Math.max(w,w0)+4,h+2); // cover the regular label, then draw it bold
    c.font=bold;c.fillStyle=css("--ink");c.fillText(txt,0,off);c.restore();}};
if(window.Chart)Chart.register(HOV_PLUGIN);
/* keyboard: a focused chart walks its categories with the same highlight and tooltip */
function hovKey(e){var cv=e.target;if(!cv||cv.tagName!=="CANVAS")return;var ch=window.Chart&&Chart.getChart(cv);if(!ch)return;var s=hovScale(ch);if(!s)return;
  var n=(ch.data.labels||[]).length;if(!n)return;var cur=hovIdx(ch),next=null,fw=e.key==="ArrowRight"||e.key==="ArrowDown",bk=e.key==="ArrowLeft"||e.key==="ArrowUp";
  if(e.key==="Escape"){ch.setActiveElements([]);ch.tooltip.setActiveElements([],{x:0,y:0});ch.update();return;}
  if(!fw&&!bk)return;e.preventDefault();next=cur==null?(fw?0:n-1):Math.max(0,Math.min(n-1,cur+(fw?1:-1)));
  var act=[];ch.data.datasets.forEach(function(d,di){if(ch.isDatasetVisible(di)&&d.data&&d.data[next]!=null)act.push({datasetIndex:di,index:next});});if(!act.length)return;
  var el=ch.getDatasetMeta(act[0].datasetIndex).data[next],pt=el?{x:el.x,y:el.y}:{x:0,y:0};ch.setActiveElements(act);ch.tooltip.setActiveElements(act,pt);ch.update();}
document.addEventListener("keydown",hovKey);
var _mkHov=mk;mk=function(id,cfg,target){var c=_mkHov(id,cfg,target);try{if(c&&c.canvas&&hovScale(c)){c.canvas.tabIndex=0;if(!c.canvas.getAttribute("aria-label"))c.canvas.setAttribute("aria-label","Chart — use the arrow keys to read each category");}}catch(e){}return c;};
