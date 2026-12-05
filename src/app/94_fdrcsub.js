/* ================= Floor Balance / Off-Forecast Order — four sub-codes, set by hand per dispatch line (v2.0) =================
   The root cause stays "Floor Balance / Off-Forecast Order" (dispatch with no Daily FC line behind it). Its reason codes are
   four sub-codes, set by hand for each such dispatch line, like every stand-up code:
     Floor balance cleared · Spot sale from stock · Backlog released after production / QC · VAP / special B2B order.
   A line with none reads "Sub-code not set" — never guessed. The choice is kept in the stand-up notes (field "sub", checked
   in suClean), so it is saved in the file and read by Viewers like the other codes. Totals never change: the sub-codes split
   the code's KG, they don't move it.                                                                                        */
var SU_SUB=[["fbc","Floor balance cleared"],["spot","Spot sale from stock"],["blqc","Backlog released after production / QC"],["vap","VAP / special B2B order"]];
function ofSubName(k){var x=SU_SUB.filter(function(s){return s[0]===k;})[0];return x?x[1]:"Sub-code not set";}
function ofKey(x){return "of|"+[x.d,x.bp,x.p,x.c,x.s,x.q||"",x.sku||""].join("|");}
/* the off-forecast dispatch lines of the slice, each with its KG and its sub-code */
function ofLines(sl){var R=rcSlice(sl),notes=(suStore()||{}).notes||{};return (R.overLines||[]).map(function(x){var k=ofKey(x),n=notes[k];return {key:k,d:x.d,bp:x.bp,cust:rcCustName(x.bp),p:x.p,c:x.c,s:x.s,ch:x.ch,sku:x.sku||"",kg:x.left,sub:n&&n.sub?n.sub:""};}).sort(function(a,b){return b.kg-a.kg;});}
function ofSplit(L){var o={},t=0;L.forEach(function(l){o[l.sub]=(o[l.sub]||0)+l.kg;t+=l.kg;});return {by:o,tot:t};}
function ofSet(key,sub){if(!suCanEdit())return false;var st=suStore(),n=st.notes[key]||(st.notes[key]={action:"",owner:"",status:"open",rc:""});n.sub=SU_SUB.some(function(s){return s[0]===sub;})?sub:"";
  if(!n.sub&&!n.action&&!n.owner&&!n.rc&&n.status==="open")delete st.notes[key];suSave(st,"Sub-code saved.");return true;}
var OF_ALL=false;
function ofPanel(sl){var L=ofLines(sl),Z=ofSplit(L),ed=suCanEdit(),top=OF_ALL?L:L.slice(0,40);if(!L.length)return "";var D=fdCalc(sl),fc=(D.rc||[]).filter(function(x){return x.side==="over"&&x.k==="floor";})[0],inD=fc?fc.kg:0;
  var sum='<div class="of-sum">'+SU_SUB.concat([["","Sub-code not set"]]).map(function(s){var kg=Z.by[s[0]]||0;return kg>0.5?'<span><b>'+esc(s[1])+'</b> '+esc(fmtKg(kg))+' KG · '+esc(fmtPct(Z.tot?kg/Z.tot:0,0))+'</span>':'';}).join("")+'</div>';
  return '<div class="of-box"><h4>Sub-codes — set per dispatch line</h4><p class="vnote">'+L.length+' dispatch lines, '+esc(fmtKg(Z.tot))+' KG, have no Daily FC behind them in these dates; '+esc(fmtKg(inD))+' KG of that is in the Fulfillment delta as this code (the rest offsets shortfalls at the deviation level). Each line gets one of four sub-codes by hand'+(ed?'':' (set by an Admin or Editor)')+'. A line without one reads “Sub-code not set”. The sub-codes split these lines’ KG; no total changes.</p>'+sum+
    '<div class="tblwrap"><table class="mx of-tbl"><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th style="text-align:left">HO/WR Size</th><th>KG</th><th style="text-align:left">Sub-code</th></tr></thead><tbody>'+
    top.map(function(l){return '<tr><td style="text-align:left">'+esc(dLabel(l.d))+'</td><td style="text-align:left">'+esc(l.cust)+'</td><td style="text-align:left">'+esc(l.p+(l.c?" · "+l.c:""))+'</td><td style="text-align:left">'+esc(l.s)+'</td><td>'+fmtKg(l.kg)+'</td><td style="text-align:left">'+
      (ed?'<select data-ofk="'+esc(l.key)+'" aria-label="Sub-code"><option value="">Sub-code not set</option>'+SU_SUB.map(function(s){return '<option value="'+s[0]+'"'+(l.sub===s[0]?' selected':'')+'>'+esc(s[1])+'</option>';}).join("")+'</select>':esc(ofSubName(l.sub)))+'</td></tr>';}).join("")+'</tbody></table></div>'+
    (L.length>top.length?'<p class="vnote">The '+top.length+' largest of '+L.length+' lines are listed. <button type="button" class="btn ghost" data-of-all>Show all '+L.length+' lines</button></p>':'')+'</div>';}
function ofSumHtml(){var Z=ofSplit(ofLines(slice()));return SU_SUB.concat([["","Sub-code not set"]]).map(function(q){var kg=Z.by[q[0]]||0;return kg>0.5?'<span><b>'+esc(q[1])+'</b> '+esc(fmtKg(kg))+' KG · '+esc(fmtPct(Z.tot?kg/Z.tot:0,0))+'</span>':'';}).join("");}
/* the panel is part of the card's own HTML (rccBody), so "Back" from a match trace keeps it; its controls work through one delegated listener */
var _rccBodyOF=rccBody;rccBody=function(Z){var h=_rccBodyOF(Z);try{if(Z&&Z.x&&Z.x.side==="over"&&Z.x.k==="floor")h+=ofPanel(slice());}catch(e){console.error(e);}return h;};
document.addEventListener("change",function(e){var s=e.target&&e.target.closest?e.target.closest("select[data-ofk]"):null;if(!s)return;ofSet(s.getAttribute("data-ofk"),s.value);var sm=s.closest(".of-box");sm=sm&&sm.querySelector(".of-sum");if(sm)sm.innerHTML=ofSumHtml();});
document.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest("[data-of-all]"):null;if(!b)return;OF_ALL=true;var box=b.closest(".of-box");if(box){var w=document.createElement("div");w.innerHTML=ofPanel(slice());if(w.firstChild)box.replaceWith(w.firstChild);}OF_ALL=false;});
