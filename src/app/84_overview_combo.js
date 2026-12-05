/* ================= Overview: fulfillment bars + attainment line (combo option) =================
   “Fulfillment by category” and “Fulfillment by channel” get an “Attainment line” tick box. When it is on,
   each product's attainment (Dispatch ÷ Daily FC, or the Formulas page version) is drawn as a line over its
   fulfillment bars, on the same % axis. The choice is remembered per chart.                               */
function ovComboOn(id){return lsGet("of_ov_att_"+id,false)===true;}
function ovAttLine(id,sl,dim){var ch=CHARTS.filter(function(c){return c.canvas&&c.canvas.id===id;})[0];if(!ch)return;
  var vals=ch.data.labels,gm={};groupBy(sl.rows,["p",dim]).forEach(function(g){gm[g.p+"|"+g[dim]]=g.m;});
  selProducts(sl).forEach(function(p){var c=prodColor(p);
    ch.data.datasets.push({type:"line",label:p+" attainment",data:vals.map(function(v){var m=gm[p+"|"+v];return m?pctv(m.attain):null;}),
      borderColor:c,backgroundColor:"#FFFFFF",borderWidth:2,borderDash:[5,3],pointRadius:4,pointBorderWidth:2,pointStyle:"rectRot",tension:0,spanGaps:true,order:-1});});
  ch.data.datasets.forEach(function(d){if(d.type!=="line"&&!/fulfillment$/.test(d.label))d.label=d.label+" fulfillment";});
  ch.update("none");}
var _pgOverview8=pgOverview;pgOverview=function(el){_pgOverview8(el);var sl=slice();if(!sl.rows.length)return;
  [["oCat","c"],["oCh","ch"]].forEach(function(x){var cv=document.getElementById(x[0]);if(!cv)return;var sec=cv.closest("section.v"),meta=sec&&sec.querySelector(".vt > span");if(!meta)return;
    meta.insertAdjacentHTML("afterbegin",'<label class="lblchk" data-html2canvas-ignore="true" title="Add each product\'s attainment as a line over the fulfillment bars"><input type="checkbox" data-ovatt="'+x[0]+'"'+(ovComboOn(x[0])?' checked':'')+'> Attainment line</label>');
    if(ovComboOn(x[0]))ovAttLine(x[0],sl,x[1]);
    var h3=sec.querySelector(".vt h3");if(h3&&ovComboOn(x[0]))h3.textContent=h3.textContent.replace(/^Fulfillment by/,"Fulfillment & attainment by");});
  el.querySelectorAll("[data-ovatt]").forEach(function(cb){cb.addEventListener("change",function(){lsSet("of_ov_att_"+cb.getAttribute("data-ovatt"),cb.checked);renderPage(true);});});};
