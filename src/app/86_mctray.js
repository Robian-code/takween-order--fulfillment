/* ================= v4.5.0 · Tray weights — your grams per tray for the Consumer Pack SKUs =================
   You found the tray figures still wrong for some Consumer Packs and asked to settle it in the dashboard itself: a
   cleaning tool that lists the Consumer Pack SKUs, where you type the correct grams of one tray beside each, and the
   dashboard works the trays out again from the finished-product weight — 40 KG of a SKU at 400 g a tray is 100 trays.
   - Data page → Masters & cleaning → Master cleaning tool → "Tray weights": every Consumer Pack SKU in the loaded files (or every SKU), with what the
     item master says, a box for your grams per tray, and the trays that gives. Many at once: paste "item code, grams"
     lines from Excel. Nothing changes until "Save tray weights".
   - Trays = finished-product KG × 1,000 ÷ the grams per tray. Your grams win; a SKU with none keeps the item master's
     "Packs" (as before), and is marked so. One function gives the tray weight (trPack, 97_trays.js) to every place that
     shows trays: the SKUs page, 360 Consumer Pack, the Overview's Consumer Pack tile and the Excel sheets.
   - Kept as rules with the other cleaning rules (S.mclean.tray: item code → grams): saved with the data, in backups and
     in a saved copy; a copy for a limited user carries only the weights of the items on their own lines.
   No KG measure, KPI or rate reads a tray weight. Nothing is sent anywhere. */
var TW={all:false,f:"all",q:"",draft:Object.create(null),msg:""};
function twG(v){return v==null?"":String(Math.round(v*10)/10);}
/* a typed weight → grams: "400" · "400 g" · "0.4 kg" · "0,4kg"; an empty box clears the SKU's own weight */
function twParse(v){var s=String(v==null?"":v).trim().replace(/(\d),(\d)/,"$1.$2");if(!s)return {clear:true};
  var m=/^(\d+(?:\.\d+)?)\s*(kgs?|g|gm|gms|gr|grams?)?\.?$/i.exec(s);if(!m)return {err:"“"+s.slice(0,20)+"” is not a weight: type the grams of one tray, e.g. 400."};
  var n=parseFloat(m[1]),kg=!!m[2]&&/^k/i.test(m[2]),g=kg?n*1000:n;
  if(!(g>0)||!isFinite(g))return {err:"A tray weighs more than 0 grams."};
  if(!m[2]&&n<10)return {err:"“"+s+"” looks like KG: type the grams of one tray (e.g. 400), or “"+s+" kg”."};
  if(g>100000)return {err:"“"+s+"” is over 100 KG for one tray: type the grams of one tray, e.g. 400."};
  return {g:Math.round(g*10)/10};}
function twBadKey(k){return !k||k==="__proto__"||k==="constructor"||k==="prototype"||k==="(none)";}
/* the SKUs the tool lists: Consumer Pack (or all) in the loaded workbook and sales, with their finished-product KG */
function twList(){var o=Object.create(null),A=trPackAttr();
  function slot(r){var c=r.sku;if(!c||c==="(none)")return null;if(!TW.all&&r.c!==TR_CP)return null;var k=imCode(c);if(twBadKey(k))return null;return o[k]||(o[k]={code:k,desc:r.desc||(S.skuDesc&&S.skuDesc[c])||"",p:r.p||"",s:r.s||"",c:r.c||"",wf:0,wa:0,r0:r});}
  for(var i=0;i<S.rows.length;i++){var r=S.rows[i];if(r.k!=="f"&&r.k!=="a")continue;var x=slot(r);if(!x)continue;var w=(typeof r.w==="number"&&isFinite(r.w))?r.w:(r.v||0)*yieldFor(r);if(r.k==="f")x.wf+=w;else x.wa+=w;}
  (S.sales||[]).forEach(function(r){slot(r);});
  return Object.keys(o).map(function(k){var x=o[k],L=A?imLookup(x.r0):null;x.raw=L?L.it[2][A.i]:"";x.imKg=L?trPackVal(x.raw):null;x.inIm=!!L;x.set=trSet(k);x.used=x.set||(x.imKg?x.imKg*1000:null);return x;})
    .sort(function(a,b){return (b.wa+b.wf)-(a.wa+a.wf)||(a.code<b.code?-1:a.code>b.code?1:0);});}
/* what a row would use with what is typed in its box (not yet saved) */
function twUsed(x){if(Object.prototype.hasOwnProperty.call(TW.draft,x.code)){var p=twParse(TW.draft[x.code]);if(p.g)return {g:p.g,src:"yours",bad:false};if(p.err)return {g:x.used,src:x.set?"yours":x.imKg?"im":"",bad:true};return {g:x.imKg?x.imKg*1000:null,src:x.imKg?"im":"",bad:false};}
  return {g:x.used,src:x.set?"yours":x.imKg?"im":"",bad:false};}
function twCells(x){var u=twUsed(x),t=function(w){return u.g?fmtKg(w*1000/u.g):'<span class="vnote" style="margin:0">—</span>';};
  return {used:u.g?twG(u.g)+" g":"—",src:u.src==="yours"?'<span class="pill trw-y">your grams</span>':u.src==="im"?'<span class="pill">item master</span>':'<span class="pill trw-n">no tray weight</span>',tf:t(x.wf),ta:t(x.wa),bad:u.bad};}
function twDirty(){var n=0,t=twStateRead();Object.keys(TW.draft).forEach(function(k){var p=twParse(TW.draft[k]),cur=Object.prototype.hasOwnProperty.call(t,k)?+t[k]:null;if(p.err||(p.clear&&cur!=null)||(p.g&&p.g!==cur))n++;});return n;}
function twStateRead(){return (S.mclean&&S.mclean.tray)||{};}
function twShown(L){var q=TW.q.trim().toLowerCase();return L.filter(function(x){var d=Object.prototype.hasOwnProperty.call(TW.draft,x.code);
    return (TW.f==="all"||(TW.f==="set"&&(x.set||d))||(TW.f==="im"&&!x.set&&x.imKg)||(TW.f==="none"&&!x.used))&&(!q||(x.code+" "+x.desc+" "+x.s).toLowerCase().indexOf(q)>=0);});}
function twRowsHtml(show,ed){var CAP=400;if(!show.length)return '<tr><td colspan="10" class="vnote" style="text-align:left">No SKU matches.</td></tr>';
  return show.slice(0,CAP).map(function(x){var c=twCells(x),has=Object.prototype.hasOwnProperty.call(TW.draft,x.code),val=has?TW.draft[x.code]:(x.set?twG(x.set):"");
    return '<tr data-twr="'+esc(x.code)+'"><td style="text-align:left">'+esc(x.code)+'</td><td style="text-align:left">'+esc(x.desc)+'</td><td>'+esc(x.s)+'</td>'+
      '<td title="'+esc(x.inIm?trPackName()+" in the item master: "+(x.raw===""||x.raw==null?"(blank)":x.raw):"This item is not in the item master")+(x.imKg>25?" — over 25 KG for one tray: check it":"")+'">'+(x.imKg?(x.imKg>25?'<span class="trw-warn">'+fmtKg(x.imKg)+' KG ?</span>':twG(x.imKg*1000)+" g"):'<span class="vnote" style="margin:0">'+(x.inIm?"—":"not in the item master")+'</span>')+'</td>'+
      '<td>'+(ed?'<input type="text" inputmode="decimal" class="trw-in'+(has?" mcl-ch":"")+(c.bad?" trw-bad":"")+'" data-twg="'+esc(x.code)+'" value="'+esc(val)+'" placeholder="'+(x.imKg&&x.imKg<=25?twG(x.imKg*1000):"grams")+'" aria-label="Grams per tray for '+esc(x.code)+'" autocomplete="off">':(x.set?twG(x.set)+" g":"—"))+'</td>'+
      '<td class="trw-u"><span data-twu>'+c.used+'</span> <span data-tws>'+c.src+'</span></td><td>'+fmtKg(x.wf)+'</td><td data-twtf>'+c.tf+'</td><td>'+fmtKg(x.wa)+'</td><td data-twta>'+c.ta+'</td></tr>';}).join("")+
    (show.length>CAP?'<tr><td colspan="10" class="vnote" style="text-align:left">The '+CAP+' SKUs with the most finished-product KG are listed; search for any other.</td></tr>':"");}
function twHtml(){var ed=mcCanEdit(),L=twList(),t=twStateRead(),inList=Object.create(null);L.forEach(function(x){inList[x.code]=1;});
  var nSet=L.filter(function(x){return x.set;}).length,nIm=L.filter(function(x){return !x.set&&x.imKg;}).length,nNone=L.filter(function(x){return !x.used;}).length,
    other=Object.keys(t).filter(function(k){return !inList[k]&&+t[k]>0;}).length,show=twShown(L),dirty=twDirty();
  var seg=function(v,l,n){return '<button type="button" data-twf="'+v+'" class="'+(TW.f===v?"on":"")+'">'+esc(l)+' · '+fmtKg(n)+'</button>';};
  var head='<div class="vt mcl-sub"><h4>Grams per tray</h4></div><div class="vnote">Trays = finished-product KG × 1,000 ÷ the grams of one tray: 40 KG of a SKU at 400 g a tray is 100 trays. Type the correct grams beside a SKU and save: the SKUs page, 360 Consumer Pack, the Overview’s Consumer Pack tile and the Excel sheets then count its trays from your grams. A SKU with no grams here keeps the item master’s “'+esc(trPackName())+'”. No KG figure, KPI or rate changes.</div>';
  if(!S.rows.length&&!(S.sales||[]).length)return head+'<div class="note-box">Load the Compiled Data first: the tool lists the Consumer Pack SKUs it finds in it.</div>';
  var ctl='<div class="frow mcl-filter"><div class="fld"><label>SKUs</label><div class="cattog" role="group"><button type="button" data-twall="0" class="'+(TW.all?"":"on")+'">Consumer Pack</button><button type="button" data-twall="1" class="'+(TW.all?"on":"")+'">All SKUs</button></div></div>'+
    '<div class="fld"><label>Show</label><div class="cattog" role="group">'+seg("all","All",L.length)+seg("set","Your grams",nSet)+seg("im","Item master",nIm)+seg("none","No tray weight",nNone)+'</div></div>'+
    '<div class="fld" style="flex:1;min-width:180px"><label for="twQ">Search</label><input id="twQ" type="search" placeholder="item code, description or size" value="'+esc(TW.q)+'" autocomplete="off"></div>'+
    (can("export")?'<button class="btn" id="twXl" type="button">Download this list (Excel)</button>':"")+'</div>';
  var bulk=ed?'<details class="mcl-bulk"'+(TW.msg?" open":"")+'><summary>Many at once — paste “item code, grams” lines from Excel</summary><textarea id="twBulk" rows="4" placeholder="9101000001234&#9;400"></textarea><div><button class="btn" id="twBulkAdd" type="button">Put these in the list</button></div><div class="vnote" id="twBulkMsg">'+esc(TW.msg)+'</div></details>':
    '<div class="vnote">Your role can see the tray weights but not change them.</div>';
  var tbl='<div class="tblwrap mcl-scroll"><table class="mx mcl-tbl trw-tbl"><thead><tr><th>Item code</th><th>Description</th><th>HO/WR Size</th><th>Item master “'+esc(trPackName())+'”</th><th>Your grams per tray</th><th>Tray weight used</th><th>Daily FC FP KG</th><th>Daily FC trays</th><th>Dispatch FP KG</th><th>Dispatch trays</th></tr></thead><tbody id="twBody">'+twRowsHtml(show,ed)+'</tbody></table></div>';
  var foot=ed?'<div class="frow trw-foot"><button class="btn pri" id="twSave" type="button"'+(dirty?"":" disabled")+'>Save tray weights</button><button class="btn" id="twDiscard" type="button"'+(dirty?"":" disabled")+'>Discard</button><span class="vnote" id="twDirty" role="status" style="margin:0">'+(dirty?dirty+" change"+(dirty>1?"s":"")+" not saved yet":"")+'</span><span class="errline" id="twErr" role="alert"></span></div>':"";
  return head+ctl+bulk+tbl+foot+(other?'<div class="vnote">'+fmtKg(other)+' more tray weight'+(other>1?"s are":" is")+' kept for SKUs not listed here ('+(TW.all?"not in the loaded files":"other categories, or not in the loaded files")+').</div>':"")+
    '<div class="vnote">Finished-product KG is the workbook’s Weight (Volume × the item’s yield where a line has none), over every date loaded. The figures in this list follow what is typed, before it is saved.</div>';}
function twFoot(host){var n=twDirty(),s=host.querySelector("#twSave"),d=host.querySelector("#twDiscard"),t=host.querySelector("#twDirty");if(s)s.disabled=!n;if(d)d.disabled=!n;if(t)t.textContent=n?n+" change"+(n>1?"s":"")+" not saved yet":"";}
function twSave(host){var m=mcState(),t=m.tray,err=host.querySelector("#twErr"),bad=null,set=0,clr=0,todo=[];if(!mcCanEdit())return;
  Object.keys(TW.draft).forEach(function(k){if(twBadKey(k))return;var p=twParse(TW.draft[k]);if(p.err){if(!bad)bad=k+": "+p.err;return;}todo.push([k,p]);});
  if(bad){if(err)err.textContent=bad;return;}
  todo.forEach(function(x){var k=x[0],p=x[1],has=Object.prototype.hasOwnProperty.call(t,k);if(p.clear){if(has){delete t[k];clr++;}}else if(!has||+t[k]!==p.g){t[k]=p.g;set++;}});
  TW.draft=Object.create(null);TW.msg="";if(!set&&!clr){toast("Nothing to save: the tray weights are as they were.");mcRedraw();return;}
  mcCommit("Tray weights",(set?set+" SKU"+(set>1?"s":"")+" set":"")+(set&&clr?", ":"")+(clr?clr+" cleared":""));}
/* pasted lines: an item code, then the grams; each line is read whole, and what is left out is named */
function twPaste(text){var L=twList(),known=Object.create(null),ok=0,out=[];L.forEach(function(x){known[x.code]=1;});
  String(text||"").split(/\r?\n/).forEach(function(line){var s=line.trim();if(!s)return;var parts=s.split(/[\t;,]+|\s{2,}/).map(function(x){return x.trim();}).filter(Boolean);if(parts.length<2)parts=s.split(/\s+/);
    if(parts.length<2){out.push("“"+s.slice(0,30)+"”: no grams");return;}var k=imCode(parts[0]),p=twParse(parts.slice(1).join(" "));
    if(twBadKey(k)||k.length>80){out.push("“"+String(parts[0]).slice(0,30)+"”: not an item code");return;}
    if(p.err||p.clear){out.push(k+": "+(p.err||"no grams"));return;}
    if(!known[k]&&!(typeof mcImByCode==="function"&&mcImByCode(k))){out.push("“"+k.slice(0,30)+"”: not in the loaded files or the item master");return;}
    TW.draft[k]=twG(p.g);ok++;});
  return ok+" line"+(ok===1?"":"s")+" put in the list"+(ok?" — check "+(ok===1?"it":"them")+" and press “Save tray weights”":"")+(out.length?". Left out ("+out.length+"): "+out.slice(0,8).join("; ")+(out.length>8?"; …":""):".");}
function twDownload(){if(!can("export"))return;if(!window.XLSX){toast("Excel export isn't available.",true);return;}var L=twList();
  var aoa=[["Item code","Description","Product","Category","HO/WR Size","Item master “"+trPackName()+"” (grams)","Your grams per tray","Used (grams)","From","Daily FC FP KG","Daily FC trays","Dispatch FP KG","Dispatch trays"]];
  L.forEach(function(x){aoa.push([String(x.code),x.desc,x.p,x.c,x.s,x.imKg?Math.round(x.imKg*10000)/10:"",x.set||"",x.used||"",x.set?"your grams":x.imKg?"item master":"no tray weight",x.wf,x.used?x.wf*1000/x.used:"",x.wa,x.used?x.wa*1000/x.used:""]);});
  var wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(aoa);for(var r=1;r<aoa.length;r++){var cell=ws[XLSX.utils.encode_cell({r:r,c:0})];if(cell){cell.t="s";cell.v=String(aoa[r][0]);delete cell.w;}}
  ws["!cols"]=aoa[0].map(function(h,i){return {wch:i===1?44:Math.max(12,String(h).length+2)};});XLSX.utils.book_append_sheet(wb,ws,"Tray weights");
  saveBlob("Tray_weights_"+new Date().toISOString().slice(0,10)+".xlsx",new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Tray weights","list downloaded ("+L.length+" SKUs)");}
function twWire(host){var tab=host.querySelector("#twTab");if(!tab)return;var byCode=null,rowOf=function(code){if(!byCode){byCode=Object.create(null);twList().forEach(function(x){byCode[x.code]=x;});}return byCode[code];};
  tab.addEventListener("input",function(e){var t=e.target,code=t.getAttribute&&t.getAttribute("data-twg");
    if(code){TW.draft[code]=t.value;var x=rowOf(code),tr=t.closest("tr");t.classList.add("mcl-ch");if(x&&tr){var c=twCells(x);t.classList.toggle("trw-bad",c.bad);tr.querySelector("[data-twu]").innerHTML=c.used;tr.querySelector("[data-tws]").innerHTML=c.src;tr.querySelector("[data-twtf]").innerHTML=c.tf;tr.querySelector("[data-twta]").innerHTML=c.ta;}
      var er=tab.querySelector("#twErr");if(er)er.textContent="";twFoot(tab);return;}
    if(t.id==="twQ"){TW.q=t.value;var b=tab.querySelector("#twBody");if(b)b.innerHTML=twRowsHtml(twShown(twList()),mcCanEdit());}});
  tab.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target.getAttribute&&e.target.getAttribute("data-twg")){e.preventDefault();var ins=Array.prototype.slice.call(tab.querySelectorAll("[data-twg]")),i=ins.indexOf(e.target);if(ins[i+1]){ins[i+1].focus();ins[i+1].select();}}});
  tab.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-twf")){TW.f=b.getAttribute("data-twf");mcRedraw();return;}
    if(b.hasAttribute("data-twall")){TW.all=b.getAttribute("data-twall")==="1";mcRedraw();return;}
    if(b.id==="twSave"){twSave(tab);return;}
    if(b.id==="twDiscard"){TW.draft=Object.create(null);TW.msg="";mcRedraw();return;}
    if(b.id==="twBulkAdd"){var ta=tab.querySelector("#twBulk");TW.msg=twPaste(ta?ta.value:"");TW.f="all";mcRedraw();return;}
    if(b.id==="twXl"){twDownload();return;}});}
if(window.__TEST__)window.__TW={parse:twParse,list:function(){return twList().map(function(x){return {code:x.code,c:x.c,s:x.s,imKg:x.imKg,set:x.set,used:x.used,wf:x.wf,wa:x.wa};});},state:function(){return JSON.parse(JSON.stringify(twStateRead()));},paste:twPaste,ui:TW};
