/* ================= Dune charts on the Size page: size pyramid and an interactive heatmap =================
   · Size pyramid — one bar per size, the plan to the left and the result to the right (Daily FC | Dispatch, or CDP |
     Daily FC), so a short or over-supplied size shows as a lopsided row. Click a size to filter.
   · Heatmap — size × week, coloured by fulfillment, attainment, FC accuracy or shortfall KG. Hover a cell for its
     numbers; click it to filter the dashboard to that size and week; the legend explains the colours.
   Native Chart.js and HTML — no extra library — and the area chart is a style option on every line or bar chart.        */
var AV_PAIRS=[["fa","Daily FC | Dispatch"],["cf","CDP | Daily FC"]],AV_METRICS=[["fulfil","Fulfillment"],["attain","Attainment"],["fcacc","FC accuracy"],["short","Shortfall KG"]];
function avSizeRows(sl){return groupBy(sl.rows,["p","s"]).filter(function(g){return g.m.f>0||g.m.a>0||g.m.cdp>0;}).sort(function(a,b){return a.p<b.p?-1:a.p>b.p?1:sortVals("s",[a.s,b.s])[0]===a.s?-1:1;});}
function avPyramid(el,sl){var pair=lsGet("of_av_pair","fa"),G=avSizeRows(sl),t=theme(),L=pair==="fa"?["Daily FC","Dispatch"]:["CDP","Daily FC"],K=pair==="fa"?["f","a"]:["cdp","f"],C=pair==="fa"?[t.dfc,t.disp]:[t.cdp,t.dfc];
  var labels=G.map(function(g){return (selProducts(sl).length>1?g.p+" ":"")+g.s;}),left=G.map(function(g){return -Math.round(g.m[K[0]]);}),right=G.map(function(g){return Math.round(g.m[K[1]]);});
  var o=baseOpts({id:"avPyr",horizontal:true,legend:true});o.indexAxis="y";o.scales.x.stacked=true;o.scales.y.stacked=true;o.scales.x.ticks.callback=function(v){return fmtShort(Math.abs(v));};
  o.plugins.tooltip.callbacks.label=function(ctx){var g=G[ctx.dataIndex],a=g.m[K[0]],b=g.m[K[1]];return " "+ctx.dataset.label+": "+fmtKg(Math.abs(ctx.raw))+" KG · "+L[1]+" ÷ "+L[0]+" "+fmtPct(a?b/a:null,1);};
  o.plugins.datalabels.formatter=function(v){return fmtShort(Math.abs(v));};
  o.onClick=function(evt,els){if(!els.length)return;var g=G[els[0].index];applyFilters({p:[g.p],s:[g.s]});};
  mk("avPyr",{type:"bar",data:{labels:labels,datasets:[{label:L[0]+" (left)",data:left,backgroundColor:C[0],borderRadius:3,maxBarThickness:18},{label:L[1]+" (right)",data:right,backgroundColor:C[1],borderRadius:3,maxBarThickness:18}]},options:o});
  return G.length;}
function avHeat(sl){var metric=lsGet("of_av_metric","fulfil"),B=bands(),weeks=uniq(sl.rows.map(function(r){return isoWeek(r.d);})).sort(),G=avSizeRows(sl),cells={},mx=0;
  G.forEach(function(g){var by={};g.rows.forEach(function(r){var w=isoWeek(r.d);(by[w]=by[w]||[]).push(r);});weeks.forEach(function(w){var m=by[w]?agg(by[w]):null;cells[g.p+"|"+g.s+"|"+w]=m;if(m&&-m.short>mx)mx=-m.short;});});
  function val(m){if(!m)return null;return metric==="short"?-m.short:m[metric];}
  function col(v){if(v==null)return "";if(metric==="short"){var k=mx?v/mx:0;return "background:rgba(166,58,43,"+(0.08+0.8*k).toFixed(2)+");color:"+(k>0.55?"#fff":"inherit");}
    return v>=B.good?"background:var(--goodbg);color:var(--good)":v>=B.warn?"background:var(--warnbg);color:var(--warn-ink,var(--warn))":"background:var(--badbg);color:var(--bad)";}
  function txt(v){return v==null?"":metric==="short"?(v>0.5?fmtShort(v):"0"):Math.round(v*100)+"%";}
  var wl=function(w){var m=/W?(\d+)$/.exec(w);return "Wk"+(m?m[1]:w);};
  var multi=selProducts(sl).length>1;
  var h='<div class="ahm-wrap"><table class="ahm"><thead><tr><th>HO/WR Size</th>'+weeks.map(function(w){return '<th>'+esc(wl(w))+'</th>';}).join("")+'</tr></thead><tbody>'+
    G.map(function(g){return '<tr><th>'+esc((multi?g.p+" ":"")+g.s)+'</th>'+weeks.map(function(w){var m=cells[g.p+"|"+g.s+"|"+w],v=val(m);
      var tip=m?(g.p+" "+g.s+" · "+wl(w)+" — fulfillment "+fmtPct(m.fulfil,1)+", attainment "+fmtPct(m.attain,1)+", Daily FC "+fmtKg(m.f)+" KG, dispatch "+fmtKg(m.a)+" KG, shortfall "+fmtKg(-m.short)+" KG"):g.p+" "+g.s+" · "+wl(w)+" — no data";
      return '<td class="'+(m?"on":"na")+'" style="'+col(v)+'" tabindex="'+(m?0:-1)+'" data-avc="'+esc(g.p+"|"+g.s+"|"+w)+'" aria-label="'+esc(tip)+'" data-tip="'+esc(tip)+'">'+txt(v)+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';
  var leg=metric==="short"?'<span class="ahm-leg"><i style="background:rgba(166,58,43,.12)"></i>little shortfall <i style="background:rgba(166,58,43,.88)"></i>most ('+fmtKg(mx)+' KG)</span>':
    '<span class="ahm-leg"><i style="background:var(--goodbg)"></i>≥ '+fmtPct(B.good,0)+' <i style="background:var(--warnbg)"></i>'+fmtPct(B.warn,0)+'–'+fmtPct(B.good,0)+' <i style="background:var(--badbg)"></i>&lt; '+fmtPct(B.warn,0)+'</span>';
  return {html:'<div class="frow" data-html2canvas-ignore="true" style="align-items:center;gap:12px;margin-bottom:8px">'+anSeg("avmetric",AV_METRICS,metric)+leg+'</div>'+h+'<div class="ahm-tip" role="status" aria-live="polite"></div>',weeks:weeks,G:G};}
function avWeekRange(sl,w){var ds=sl.rows.filter(function(r){return isoWeek(r.d)===w;}).map(function(r){return r.d;}).sort();return ds.length?[ds[0],ds[ds.length-1]]:null;}
var _pgSizeAV=pgSize;pgSize=function(el){_pgSizeAV(el);if(!isAbyss())return;var sl=slice(),grid=el.querySelector(".grid");if(!grid||!sl.rows.length)return;
  var H=avHeat(sl),wrap=document.createElement("div");
  wrap.innerHTML=visual(12,"Size pyramid — plan to the left, result to the right",metaFor(sl),'<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:6px">'+anSeg("avpair",AV_PAIRS,lsGet("of_av_pair","fa"))+'</div>'+canvas("avPyr","tall"),note("Each row is a size: the left bar is the plan, the right bar the result, both in KG. A row longer on the left is short, longer on the right is over-supplied. Click a size to filter."),["avPyr"])+
    visual(12,"Heatmap — size × week",metaFor(sl),H.html,note("Hover (or tab to) a cell for its numbers; click it to filter the dashboard to that size and week."));
  var first=grid.firstChild;while(wrap.firstChild)grid.insertBefore(wrap.firstChild,first);
  var pyr=el.querySelector("#avPyr"),box=pyr&&pyr.closest(".chartbox");if(box)box.style.height=Math.max(260,Math.min(900,H.G.length*22+80))+"px";
  avPyramid(el,sl);
  el.querySelectorAll("[data-anseg=avpair]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_av_pair",b.getAttribute("data-v"));renderPage(true);});});
  el.querySelectorAll("[data-anseg=avmetric]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_av_metric",b.getAttribute("data-v"));renderPage(true);});});
  var tip=el.querySelector(".ahm-tip");
  el.querySelectorAll(".ahm td.on").forEach(function(td){var show=function(){tip.textContent=td.getAttribute("data-tip");tip.classList.add("show");};
    td.addEventListener("mouseenter",show);td.addEventListener("focus",show);td.addEventListener("mouseleave",function(){tip.classList.remove("show");});
    var go=function(){var k=td.getAttribute("data-avc").split("|"),rg=avWeekRange(sl,k[2]),f={p:[k[0]],s:[k[1]]};if(rg){f.from=rg[0];f.to=rg[1];}applyFilters(f);};
    td.addEventListener("click",go);td.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});});};
