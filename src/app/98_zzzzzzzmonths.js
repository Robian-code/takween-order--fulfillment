/* v5.1.0 · Months — your request of 3 Dec 2026: "add month merging on dates also on both dashboards and also on the raw data
   extracted should read the month as per midnight rule dispatched or sales data by month too".
   · "Dates by: Day | Week | Month" in the slicer bar: the date charts (Overview, Trend) merge their days into ISO weeks or
     calendar months. Kept in this browser. The email's chart stays by day.
   · "Months": one chip per month in the data. A click on a month sets the dates to that whole month; a click on another
     month merges the two (and every month between); a click on a month at either end takes it off again.
   · Every month is read from the line's date as the dashboard counts it: a dispatch loaded between midnight and the end of
     the midnight rule's window counts for the day before (02_night.js), so a load on 1 Oct at 02:00 is September's. The
     Excel extract carries that month beside the date the file gave (87_excelopts.js), and the Actual Sales lines with
     their invoice month. */
var TG_KEY="of_tg",TG_MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function tgGet(){var g=lsGet(TG_KEY,"day");return g==="week"||g==="month"?g:"day";}
function tgWeekStart(iso){var d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);}
function tgKey(d,g){return g==="month"?String(d).slice(0,7):g==="week"?tgWeekStart(d):d;}
function ymLabel(ym){var p=String(ym).split("-");return p.length>=2&&+p[1]>=1&&+p[1]<=12?TG_MON[+p[1]-1]+" "+p[0]:String(ym);}
function tgLabel(k,g){return g==="month"?ymLabel(k):g==="week"?"Wk of "+dLabel(k):dLabel(k);}
function tgName(g){return g==="month"?"Monthly":g==="week"?"Weekly":"Daily";}
function tgUnit(g){return g==="month"?"month":g==="week"?"week":"day";}
/* the days with Daily FC or Dispatch, merged into the grain: {keys, by:{key:{f,a,cdp,m,rows}}, label} */
function tgSeries(sl,g){var ds=dailySeries(sl);if(g!=="week"&&g!=="month")return {keys:ds.act,by:ds.by,label:function(k){return dLabel(k);}};
  var by={},keys=[];ds.act.forEach(function(d){var k=tgKey(d,g),b=by[k],x=ds.by[d];if(!b){b=by[k]={f:0,a:0,cdp:0,m:0,rows:[]};keys.push(k);}b.f+=x.f;b.a+=x.a;b.cdp+=x.cdp;b.m+=x.m;Array.prototype.push.apply(b.rows,x.rows);});
  return {keys:keys,by:by,label:function(k){return tgLabel(k,g);}};}
function tgSet(g){if(g!=="week"&&g!=="month")g="day";if(g===tgGet())return;lsSet(TG_KEY,g);tgUI();renderPage(true);}
/* the months in the data, and those the dates cover whole */
function moList(){var s=Object.create(null);(typeof allDates==="function"?allDates():[]).forEach(function(d){if(d)s[String(d).slice(0,7)]=1;});return Object.keys(s).sort();}
function moFirst(ym){return ym+"-01";}
function moLast(ym){return ym+"-"+pad(daysInMonth(ym+"-01"));}
function moOn(){var f=S.f,L=moList();if(!f.from&&!f.to)return [];return L.filter(function(m){return (!f.from||f.from<=moFirst(m))&&(!f.to||f.to>=moLast(m));});}
function moClick(ym){var L=moList(),on=moOn(),i=L.indexOf(ym);if(i<0)return;
  var whole=on.length&&S.f.from===moFirst(on[0])&&S.f.to===moLast(on[on.length-1]); /* the dates are exactly whole months */
  if(!whole||!on.length){S.f.from=moFirst(ym);S.f.to=moLast(ym);}
  else if(on.indexOf(ym)<0){var a=ym<on[0]?ym:on[0],b=ym>on[on.length-1]?ym:on[on.length-1];S.f.from=moFirst(a);S.f.to=moLast(b);}
  else if(on.length===1){S.f.from=S.f.to="";}
  else if(ym===on[0]){S.f.from=moFirst(on[1]);}
  else if(ym===on[on.length-1]){S.f.to=moLast(on[on.length-2]);}
  else{S.f.from=moFirst(ym);S.f.to=moLast(ym);}
  renderSlicers();renderPage();}
function tgUI(){var g=tgGet();Array.prototype.forEach.call(document.querySelectorAll("#tgSeg [data-tg]"),function(x){var on=x.getAttribute("data-tg")===g;x.classList.toggle("on",on);x.setAttribute("aria-checked",on?"true":"false");});
  var box=document.getElementById("moChips");if(!box)return;var L=moList(),on=moOn();box.parentNode.hidden=L.length<1;
  box.innerHTML=L.map(function(m){var o=on.indexOf(m)>=0;return '<button type="button" class="qbtn mo'+(o?" on":"")+'" data-mo="'+esc(m)+'" aria-pressed="'+(o?"true":"false")+'" title="'+esc(o?(on.length>1?"Take "+ymLabel(m)+" off (when it is at either end)":"Show every date again"):(on.length?"Merge "+ymLabel(m)+" with the months chosen":"Show "+ymLabel(m)+" only"))+'">'+esc(ymLabel(m))+'</button>';}).join("");}
(function(){var dr=document.querySelector(".daterow"),sl=dr&&dr.closest(".sl");if(!sl||document.getElementById("tgSeg"))return;
  var a=document.createElement("div");a.className="sl sl-tg";a.innerHTML='<label id="tgLbl">Dates by</label><div class="seg" id="tgSeg" role="radiogroup" aria-labelledby="tgLbl">'+
    [["day","Day"],["week","Week"],["month","Month"]].map(function(x){return '<button type="button" class="qbtn" data-tg="'+x[0]+'" role="radio" title="The date charts by '+x[1].toLowerCase()+'">'+x[1]+'</button>';}).join("")+'</div>';
  var b=document.createElement("div");b.className="sl sl-mo";b.innerHTML='<label id="moLbl">Months</label><div class="mochips" id="moChips" role="group" aria-labelledby="moLbl"></div>';
  sl.parentNode.insertBefore(a,sl.nextSibling);sl.parentNode.insertBefore(b,a.nextSibling);
  a.addEventListener("click",function(e){var t=e.target.closest("[data-tg]");if(t)tgSet(t.getAttribute("data-tg"));});
  b.addEventListener("click",function(e){var t=e.target.closest("[data-mo]");if(t)moClick(t.getAttribute("data-mo"));});tgUI();})();
var _renderSlicersMO=renderSlicers;renderSlicers=function(){var r=_renderSlicersMO.apply(this,arguments);try{tgUI();}catch(e){console.error(e);}return r;};
if(window.__TEST__)window.__MO={get:tgGet,set:tgSet,series:function(g){var s=tgSeries(slice(),g);return s.keys.map(function(k){var b=s.by[k];return {k:k,label:s.label(k),f:b.f,a:b.a,cdp:b.cdp,n:b.rows.length};});},list:moList,on:moOn,click:moClick};
