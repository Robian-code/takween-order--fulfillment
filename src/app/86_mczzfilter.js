/* ================= v4.7.2 · Filters on every customer master column (the master cleaning tool) =================
   You asked: "in customer master cleaning add filter on major channels or region or depot I mean all the columns".
   Customer grouping (the customers and their grouping) and Customer health (the findings) now share one filter row:
   - Channel, Region and Depot (the columns every report reads) always there, as lists;
   - "+ Filter another column": any other column of the customer master (Channel Major, Customer Group, Area, City, RSM…),
     added as a chip with its own ×; "Clear filters" takes them all off.
   Each list shows the values the customers in your data have, with how many customers have each (counted with the other
   filters in force), and "(blank or Unassigned)". A value is read as the dashboard reads it: with the cleaning applied.
   In Customer health the filter narrows the findings (a finding about two customers shows when either matches), and
   "Apply the sure fixes shown" applies only those. The Replace bar of Customer grouping still replaces a value for every
   customer that has it; tick customers to change only the ones shown. Kept while the page is open. */
var MCF_BAD="__bad__",MCF_OPTS=Object.create(null);
function mcfState(){if(!MC_UI.cf||typeof MC_UI.cf!=="object")MC_UI.cf={};return MC_UI.cf;}
function mcfCols(){var G=mcGroupCols(),CC=mwCustCols()||{},out=[],seen=Object.create(null);
  function add(a){var k=a.virt?"v:"+a.virt:"a:"+a.i;if(seen[k]||a.virt==="cu"||a.virt==="nm")return;seen[k]=1;
    out.push({k:k,a:a,label:mcColName(a),quick:a===CC.ch||a.virt==="ch"||a===CC.rg||a.virt==="rg"||(!!CC.dp&&a===CC.dp)});}
  G.forEach(add);((S.cm&&S.cm.attrs)||[]).forEach(add);return out;}
/* a customer's value in a column, as the dashboard reads it (the cleaning applied) */
function mcfVal(x,k,G){G=G||mcGroupCols();var j=-1;
  if(k.charAt(0)==="v"){G.forEach(function(a,q){if(a.virt&&"v:"+a.virt===k)j=q;});return j<0||!x.vals?"":String(x.vals[j]==null?"":x.vals[j]).trim();}
  var i=+k.slice(2);G.forEach(function(a,q){if(!a.virt&&a.i===i)j=q;});if(j>=0&&x.vals)return String(x.vals[j]==null?"":x.vals[j]).trim();
  var it=cmItem(x.code);return it?String(it[2][i]==null?"":it[2][i]).trim():"";}
function mcfHit(v,want){return want===MCF_BAD?MC_BAD.test(v):v===want;}
function mcfOk(x,G,skip){var cf=mcfState();for(var k in cf){if(k===skip||!Object.prototype.hasOwnProperty.call(cf,k))continue;if(!mcfHit(mcfVal(x,k,G),cf[k]))return false;}return true;}
function mcfOn(){return Object.keys(mcfState()).length>0;}
/* a Customer health finding: shown when one of its customers matches */
function mcfIss(o,D){if(!mcfOn())return true;var G=mcGroupCols();return (o.codes&&o.codes.length?o.codes:[o.code]).some(function(c){var x=D&&D.by[c]||{code:c,vals:null};return mcfOk(x,G);});}
/* the values of one column among the customers, counted with the other filters in force */
function mcfOptions(all,col,G){var n=Object.create(null),bad=0;all.forEach(function(x){if(!mcfOk(x,G,col.k))return;var v=mcfVal(x,col.k,G);if(MC_BAD.test(v)){bad++;return;}n[v]=(n[v]||0)+1;});
  var L=Object.keys(n).sort(function(p,q){return n[q]-n[p]||(p<q?-1:1);}).slice(0,300).map(function(v){return {v:v,n:n[v]};});if(bad)L.push({v:MCF_BAD,n:bad});return L;}
function mcfOptHtml(L,cur){return '<option value="">All</option>'+L.map(function(o){return '<option value="'+esc(o.v)+'"'+(o.v===cur?' selected':'')+'>'+esc(o.v===MCF_BAD?"(blank or Unassigned)":o.v)+' ('+fmtKg(o.n)+')</option>';}).join("")+
  (cur&&!L.some(function(o){return o.v===cur;})?'<option value="'+esc(cur)+'" selected>'+esc(cur===MCF_BAD?"(blank or Unassigned)":cur)+' (0)</option>':'');}
function mcfBar(all,where,shown,total){if(!S.cm||!all)return "";var G=mcGroupCols(),cols=mcfCols(),cf=mcfState();if(!cols.length)return "";MCF_OPTS=Object.create(null);
  var quick=cols.filter(function(c){return c.quick;}),more=cols.filter(function(c){return !c.quick;});
  var q=quick.map(function(c){return '<label class="mcf-q"><span>'+esc(c.label)+'</span><select data-mcf="'+esc(c.k)+'" aria-label="'+esc("Filter by "+c.label)+'">'+mcfOptHtml(mcfOptions(all,c,G),cf[c.k]||"")+'</select></label>';}).join("");
  var chips=more.filter(function(c){return cf[c.k];}).map(function(c){var v=cf[c.k];return '<span class="mcf-chip">'+esc(c.label)+': <b>'+esc(v===MCF_BAD?"(blank or Unassigned)":v)+'</b><button type="button" data-mcfx="'+esc(c.k)+'" aria-label="'+esc("Remove the filter on "+c.label)+'">×</button></span>';}).join("");
  var avail=more.filter(function(c){return !cf[c.k];});avail.forEach(function(c){MCF_OPTS[c.k]=mcfOptHtml(mcfOptions(all,c,G),"");});
  var add=avail.length?'<details class="mcf-more"><summary>+ Filter another column</summary><div class="mcf-add"><select id="mcfCol" aria-label="Column"><option value="">Column…</option>'+avail.map(function(c){return '<option value="'+esc(c.k)+'">'+esc(c.label)+'</option>';}).join("")+'</select>'+
      '<select id="mcfVal" aria-label="Value" disabled><option value="">Value…</option></select><button type="button" class="btn" id="mcfAdd" disabled>Add</button></div></details>':'';
  var on=mcfOn(),what=where==="health"?"finding":"customer";
  return '<div class="mcf" role="group" aria-label="Filter by the customer master’s columns"><span class="mcf-l">Filter</span>'+q+chips+add+
    (on?'<button type="button" class="btn" id="mcfClear">Clear filters</button><span class="mcf-n">'+fmtKg(shown)+' of '+fmtKg(total)+' '+what+(total===1?'':'s')+' shown</span>':'')+'</div>'+
    (on&&where==="cust"?'<div class="vnote mcf-note">The Replace bar still replaces a value for every customer that has it, shown or not; tick customers to change only the ones shown.</div>':'');}
function mcfWire(host){var card=host.querySelector(".mcf");if(!card)return;
  card.addEventListener("change",function(e){var t=e.target,cf=mcfState();
    if(t.hasAttribute("data-mcf")){var k=t.getAttribute("data-mcf");if(t.value)cf[k]=t.value;else delete cf[k];MC_UI.n=40;CMH.n=25;mcRedraw();return;}
    if(t.id==="mcfCol"){var vs=card.querySelector("#mcfVal"),ad=card.querySelector("#mcfAdd");vs.innerHTML=t.value?MCF_OPTS[t.value]||"":'<option value="">Value…</option>';vs.disabled=!t.value;if(vs.options[0])vs.options[0].textContent="Value…";ad.disabled=true;return;}
    if(t.id==="mcfVal"){card.querySelector("#mcfAdd").disabled=!t.value;}});
  card.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var cf=mcfState();
    if(b.hasAttribute("data-mcfx")){delete cf[b.getAttribute("data-mcfx")];MC_UI.n=40;CMH.n=25;mcRedraw();return;}
    if(b.id==="mcfClear"){MC_UI.cf={};MC_UI.n=40;CMH.n=25;mcRedraw();return;}
    if(b.id==="mcfAdd"){var c=card.querySelector("#mcfCol").value,v=card.querySelector("#mcfVal").value;if(c&&v){cf[c]=v;MC_UI.n=40;CMH.n=25;mcRedraw();}}});}
var _mcWireMCF=mcWire;mcWire=function(host){_mcWireMCF(host);try{mcfWire(host);}catch(e){console.error(e);}};
if(window.__TEST__)window.__MCF={cols:function(){return mcfCols().map(function(c){return {k:c.k,label:c.label,quick:c.quick};});},state:function(){return JSON.parse(JSON.stringify(mcfState()));},set:function(o){MC_UI.cf=o||{};mcRedraw();}};
