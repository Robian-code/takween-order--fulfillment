/* ================= v3.0.9 · Master cleaning tool — item code replacements and customer grouping fixes =================
   You asked for a cleaning tool on the Data page:
   1. Item codes: replace an item code found in the uploaded files with another one (an old or mistyped code → the code
      the item master knows). Every line with the old code, in the workbook and in Actual Sales, then reads as the new
      code, so the item master's Product, Category, Size and Product group follow it (86_masterwins.js).
   2. Customer grouping: fix a customer's grouping where the customer master has it wrong, blank, "Unassigned" or
      "CHECK", or where the customer is not in the customer master at all — Channel, Region, Depot, Customer group and
      the master's other grouping columns, one customer at a time or many at once.
   Both are kept as rules on top of the masters (S.mclean), saved with the data and in backups: loading a newer master
   keeps them, and removing a rule brings back the master's or the file's value. The files themselves are never
   changed: the file's own values stay beside every line (r._f) and are what is saved. Nothing is sent anywhere.   */
var MC_EP=0,MC_MAP=null,MC_MAPKEY=-1,MC_TAB="codes",MC_UI={f:"issues",q:"",n:40,col:""},MC_FROMS=[];
function mcState(){if(!S.mclean)S.mclean={codes:[],cust:{}};if(!S.mclean.codes)S.mclean.codes=[];if(!S.mclean.cust)S.mclean.cust={};if(!S.mclean.cmap)S.mclean.cmap=[];if(!S.mclean.dsel)S.mclean.dsel={};if(!S.mclean.nsel)S.mclean.nsel={};if(!S.mclean.tray||typeof S.mclean.tray!=="object")S.mclean.tray={};if(!S.mclean.chskip||typeof S.mclean.chskip!=="object")S.mclean.chskip={}; /* v4.5.0: item code → grams per tray */return S.mclean;}
function mcHasRules(){var m=S.mclean;return !!(m&&((m.codes&&m.codes.length)||(m.cust&&Object.keys(m.cust).length)||(m.cmap&&m.cmap.length)||(m.dsel&&Object.keys(m.dsel).length)||(m.nsel&&Object.keys(m.nsel).length)||(m.tray&&Object.keys(m.tray).length)||(m.chskip&&Object.keys(m.chskip).length)||(m.spell&&m.spell.length)));}
/* old code → final code (a chain a→b→c resolves to c; a loop is refused when the rule is added) */
function mcCodeMap(){if(MC_MAPKEY===MC_EP)return MC_MAP;MC_MAPKEY=MC_EP;var m=S.mclean&&S.mclean.codes||[];if(!m.length){MC_MAP=null;return null;}
  var one=Object.create(null);m.forEach(function(x){one[x.from]=x.to;});var out=Object.create(null);Object.keys(one).forEach(function(k){var v=one[k],n=0;while(one[v]&&n<20){v=one[v];n++;}if(v!==k)out[k]=v;});
  MC_MAP=Object.keys(out).length?out:null;return MC_MAP;}
function mcChanged(){MC_EP++;MC_MAPKEY=-1;MC_CI_KEY="";}
/* v3.0.19 · you asked to add Customer and Name to the from → to bar. Customer: a customer code in the files → the code it
   should be (a customer written another way in a file, or two codes for one customer). Every Daily FC, Dispatch and sales
   line of the old code then reads as the new one, so it joins that customer and takes its grouping from the customer master.
   Kept as rules (S.mclean.cmap, like the item codes); a chain a→b→c resolves to c and a loop is refused. */
var MC_CMAP=null,MC_CMAPKEY=-1;
function mcCustMap(){if(MC_CMAPKEY===MC_EP)return MC_CMAP;MC_CMAPKEY=MC_EP;var m=S.mclean&&S.mclean.cmap||[];if(!m.length){MC_CMAP=null;return null;}
  var one=Object.create(null);m.forEach(function(x){one[x.from]=x.to;});var out=Object.create(null);Object.keys(one).forEach(function(k){var v=one[k],n=0;while(one[v]&&n<20){v=one[v];n++;}if(v!==k)out[k]=v;});
  MC_CMAP=Object.keys(out).length?out:null;return MC_CMAP;}
function mcAddCust(from,to){from=cmCode(from);to=cmCode(to);if(!from)return "Pick the customer to replace.";if(!to)return "Type the customer code to replace it with.";if(from===to)return "From and to are the same.";
  var m=mcState(),one=Object.create(null);m.cmap.forEach(function(x){if(x.from!==from)one[x.from]=x.to;});var v=to,n=0;while(one[v]&&n<50){v=one[v];n++;}
  if(v===from)return "That would make a loop: “"+to+"” already reads as “"+from+"”.";
  m.cmap=m.cmap.filter(function(x){return x.from!==from;});m.cmap.push({from:from,to:to,by:S.user||"",at:new Date().toISOString()});return "";}
/* customer grouping: the master's columns a fix can set, matched by label so a newer master keeps the fixes */
var MC_GROUP_RE=/customer\s*group|line\s*of\s*business|^area$|^segment$/i; /* beside Channel, Region and Depot (the columns the reports read) */
/* v3.0.17 · you asked for Region beside Channel, to tag a customer to its region and channel: both are always columns
   here, headed "Channel" and "Region" whatever the master calls them. When the master has no such column, the fix is kept
   under "channel" / "region" and goes straight onto the dashboard's Channel / Region of that customer's lines (mwCust,
   below). Region reads as KSA Sales or International Sales, as everywhere in the dashboard (normRegion). */
var MC_VIRT={ch:{i:-1,label:"Channel",virt:"ch",field:"ch"},rg:{i:-2,label:"Region",virt:"rg",field:"rg"}};
function mcGroupCols(){if(!S.cm||!S.cm.attrs)return [];var CC=mwCustCols()||{},first=[CC.ch||MC_VIRT.ch,CC.rg||MC_VIRT.rg,CC.dp].filter(Boolean),seen={};first.forEach(function(a){seen[a.i]=1;});
  return first.concat(S.cm.attrs.filter(function(a){return !seen[a.i]&&MC_GROUP_RE.test(String(a.label).trim());})).slice(0,7);}
/* v3.0.19: the bar's "In" list is the grouping columns, then Customer and Name */
MC_VIRT.cu={i:-3,label:"Customer",virt:"cu"};MC_VIRT.nm={i:-4,label:"Name",virt:"nm"};
function mcBarCols(G){G=G||mcGroupCols();return G.length?G.concat([MC_VIRT.cu,MC_VIRT.nm]):G;}
function mcColName(a){var CC=mwCustCols()||{};if(a.virt)return a.label;if(a===CC.ch)return "Channel";if(a===CC.rg)return "Region";return a.label;}
/* the file's own channel / region of each customer (the most KG), for a column the master does not have */
function mcFileVals(){var o=Object.create(null);function add(code,r,kg){var c=cmCode(code),x=o[c]||(o[c]={ch:{},rg:{}});["ch","rg"].forEach(function(f){var v=mcOrig(r,f);if(v)x[f][v]=(x[f][v]||0)+(kg||1);});}
  S.rows.forEach(function(r){if((r.k==="f"||r.k==="a")&&r.bp&&r.bp!=="(none)")add(r.bp,r,(r.a||0)+(r.f||0));});
  var top=function(m){var b="",n=-1;Object.keys(m).forEach(function(k){if(m[k]>n){n=m[k];b=k;}});return b;};
  Object.keys(o).forEach(function(c){o[c]={ch:top(o[c].ch),rg:top(o[c].rg)};});return o;}
var _mwCustMC=mwCust;mwCust=function(code,CC){var o=_mwCustMC(code,CC),m=S.mclean;if(!m||!m.cust||!code||!CC)return o;var f=m.cust[cmCode(code)];if(!f||!f.v)return o;
  if(!CC.ch&&f.v.channel){o=o||{};o.ch=normChan(f.v.channel);}if(!CC.rg&&f.v.region){o=o||{};o.rg=normRegion(f.v.region,o.ch);}return o;};
/* the fixes as a layer on the customer master: cmItem(code) returns the master's row with the fixes on it, or a row made
   from the fixes for a customer the master does not have — so names, the y_ dimensions, Channel, Region and Depot all
   read them (one place; cached per master and per change) */
var MC_CI={},MC_CI_KEY="";
var _cmItemMC=cmItem;cmItem=function(code){var it=_cmItemMC(code),m=S.mclean;if(!m||!S.cm||!code)return it;var c=cmCode(code),o=(m.cust&&m.cust[c])||null,ns=(m.nsel&&m.nsel[c])||null;if(!o&&!ns)return it;o=o||{v:{}}; /* v4.1.0: a name chosen where the sources disagree (nsel) */
  var key=S.cm.loadedAt+"|"+MC_EP;if(key!==MC_CI_KEY){MC_CI={};MC_CI_KEY=key;}if(MC_CI[c])return MC_CI[c];
  var vals=it?it[2].slice():S.cm.attrs.map(function(){return "";}),idx={};S.cm.attrs.forEach(function(a){idx[String(a.label).trim().toLowerCase()]=a.i;});
  Object.keys(o.v||{}).forEach(function(l){var i=idx[l];if(i!==undefined)vals[i]=o.v[l];});
  var row=[it?it[0]:[c],o.name||(ns&&ns.n)||(it?it[1]:""),vals];row._mc=true;MC_CI[c]=row;return row;};
/* saved with the data, in backups and undo, like the masters */
var _applyLoadedMC=applyLoaded;applyLoaded=function(obj){S.mclean=(obj&&obj.mclean)||null;mcChanged();_applyLoadedMC(obj);};
var _dataPayloadMC=dataPayload;dataPayload=function(){var o=_dataPayloadMC();if(mcHasRules())o.mclean=MC_SCOPED?mcScopedRules():S.mclean;return o;};
/* v3.0.16 (independent audit): a copy for a limited user carries only the rules about their own lines — an item code rule
   whose old code is on their lines (and the rules a chain needs after it), a customer fix for their customers — never the
   rules about customers and items outside their limits (default-deny, as for the stand-up notes). */
var MC_SCOPED=false;
function mcScopedRules(){var m=S.mclean||{},reach=Object.create(null),cu=Object.create(null);
  S.rows.concat(S.sales||[]).forEach(function(r){var a=mcOrig(r,"sku");if(a)reach[a]=1;["bp","cu"].forEach(function(f){var c=mcOrig(r,f);if(c&&c!=="(none)"&&c!=="(unknown)")cu[cmCode(c)]=1;});});
  var codes=[],left=(m.codes||[]).slice(),grew=true;while(grew){grew=false;left=left.filter(function(x){if(!reach[x.from])return true;codes.push(x);reach[x.to]=1;grew=true;return false;});}
  /* v3.0.19: a customer code rule whose old code is on their lines (and the rules a chain needs after it) */
  var cmap=[],lc=(m.cmap||[]).slice(),cr=Object.assign(Object.create(null),cu);grew=true;while(grew){grew=false;lc=lc.filter(function(x){if(!cr[x.from])return true;cmap.push(x);cr[x.to]=1;grew=true;return false;});}
  var cust={};Object.keys(m.cust||{}).forEach(function(c){if(cr[c])cust[c]=m.cust[c];});
  /* v4.1.0: the descriptions and names chosen for their own items and customers only */
  var dsel={},nsel={};Object.keys(m.dsel||{}).forEach(function(c){if(reach[c])dsel[c]=m.dsel[c];});Object.keys(m.nsel||{}).forEach(function(c){if(cr[c])nsel[c]=m.nsel[c];});
  /* v4.5.0: the tray weights of the items on their own lines only */
  var tray={},mine=Object.create(null);S.rows.concat(S.sales||[]).forEach(function(r){if(r.sku)mine[imCode(r.sku)]=1;});Object.keys(m.tray||{}).forEach(function(c){if(mine[c])tray[c]=m.tray[c];});
  return {codes:(m.codes||[]).filter(function(x){return codes.indexOf(x)>=0;}),cust:cust,cmap:(m.cmap||[]).filter(function(x){return cmap.indexOf(x)>=0;}),dsel:dsel,nsel:nsel,tray:tray,spell:(m.spell||[]).slice()};} /* v4.7.0: the spellings learned (a rule per column, no customer in it) */
var _scopedPayloadMC=scopedPayload;scopedPayload=function(sc){MC_SCOPED=true;try{return _scopedPayloadMC(sc);}finally{MC_SCOPED=false;}};
var _snapMC=snapshotForUndo;snapshotForUndo=function(label){_snapMC(label);S.undo.mclean=S.mclean?JSON.parse(JSON.stringify(S.mclean)):null;};
var _undoMC=undoLast;undoLast=function(){var u=S.undo,ok=_undoMC();if(ok&&u&&("mclean" in u)){S.mclean=u.mclean;mcChanged();rebuildIndex();}return ok;};
function mcCommit(action,detail,msg){MC_PRUNED=0;mcChanged();rebuildIndex(); /* v4.6.0: msg, a function giving the message shown once it is saved */
  saveData().then(function(){audit(action,detail);toast(msg?msg():action+" — saved.");}).catch(function(){toast("Saving in this browser failed.",true);});afterDataChange();}
/* ---------- what the data holds ---------- */
function mcOrig(r,f){return r._f&&(f in r._f)?r._f[f]:r[f];}
function mcDataCodes(){var o=Object.create(null);function add(r,src){var c=mcOrig(r,"sku");if(!c||c==="(none)")return;var x=o[c]||(o[c]={code:c,n:0,kg:0,sa:0,desc:"",inIm:false});x.n++;x.kg+=(r.a||0)+(r.f||0);if(src)x.sa++;if(!x.desc)x.desc=r.desc||(S.skuDesc&&S.skuDesc[c])||"";}
  S.rows.forEach(function(r){add(r,false);});(S.sales||[]).forEach(function(r){add(r,true);});
  Object.keys(o).forEach(function(c){o[c].inIm=!!mcImByCode(c);});return o;}
function mcImByCode(code){if(!S.im||typeof IM_IDX==="undefined"||!IM_IDX)return null;var n=IM_IDX.code[imCode(code)];return n===undefined?null:S.im.items[n];}
function mcImCodes(){if(!S.im)return [];var out=[];S.im.items.forEach(function(it){it[0].forEach(function(c){if(!imLossy(c))out.push(c);});});return out;}
function mcItemText(code){var it=mcImByCode(code);if(!it)return "";var IC=mwItemCols()||{},v=it[2],bits=[];
  if(IC.p&&v[IC.p.i])bits.push(v[IC.p.i]);if(IC.s&&v[IC.s.i])bits.push(v[IC.s.i]);if(IC.cp&&isCP(v[IC.cp.i]))bits.push("Consumer Pack");else if(IC.fz&&v[IC.fz.i])bits.push(v[IC.fz.i]);if(IC.g&&v[IC.g.i])bits.push(v[IC.g.i]);
  return bits.join(" · ")||"in the item master";}
function mcAddCode(from,to,note){from=imCode(from);to=imCode(to);var m=mcState();
  if(!from||!to)return "Enter both the code to replace and the new code.";if(from===to)return "The two codes are the same.";
  var one={};m.codes.forEach(function(x){if(x.from!==from)one[x.from]=x.to;});one[from]=to;var v=to,n=0;while(one[v]&&n<25){if(one[v]===from)return "That would make a loop: "+to+" is already replaced by "+from+".";v=one[v];n++;}
  m.codes=m.codes.filter(function(x){return x.from!==from;});m.codes.push({from:from,to:to,note:String(note||"").slice(0,120),by:S.user||"",at:new Date().toISOString()});return "";}
/* ---------- customers in the data, and their issues ---------- */
var MC_BAD=/^(|unassigned|un-assigned|not assigned|check|#n\/a|n\/a|na|-|—|\(blank\)|blank|unknown|\(unknown\)|tbd|0|none|null)$/i;
function mcCustomers(){var o=Object.create(null);function add(code,kg,nm,isSale){if(!code||code==="(none)"||code==="(unknown)")return;var c=cmCode(code),x=o[c]||(o[c]={code:c,n:0,kg:0,sa:0,nm:""});x.n++;if(isSale)x.sa+=kg;else x.kg+=kg;if(!x.nm&&nm)x.nm=nm;} /* v4.6.0: kg = Daily FC + Dispatch, sa = Actual Sales (since v3.0.9 the sales were in both, and every "kg+sa" counted them twice) */
  S.rows.forEach(function(r){if((r.k==="f"||r.k==="a")&&r.bp&&r.bp!=="(none)")add(r.bp,(r.a||0)+(r.f||0),"",false);});
  (S.sales||[]).forEach(function(r){add(r.cu,salesQ(r,"ho")||0,r.cun,true);});
  var G=mcGroupCols(),fx=(S.mclean&&S.mclean.cust)||{},FV=G.some(function(a){return a.virt;})?mcFileVals():null;
  return Object.keys(o).map(function(c){var x=o[c],base=_cmItemMC(c),eff=cmItem(c);x.inCm=!!base;x.fixed=!!fx[c];x.name=(eff&&eff[1])||x.nm||"";x.mname=base?String(base[1]||""):x.nm||"";
    var fv=function(a){return FV&&FV[c]?FV[c][a.field]||"":"";},vv=function(a){var f=fx[c]&&fx[c].v&&fx[c].v[a.label.toLowerCase()];return f!=null?String(f):fv(a);};
    x.vals=G.map(function(a){return a.virt?vv(a):eff?String(eff[2][a.i]||""):"";});x.master=G.map(function(a){return a.virt?fv(a):base?String(base[2][a.i]||""):"";});
    /* an issue: a customer the master does not have (until a grouping is set here); a blank Channel or Customer Group; or an
       explicit "Unassigned", "CHECK", "#N/A" in any grouping column (a blank Depot or Area is common and not flagged) */
    x.issues=[];if(!base){if(!(fx[c]&&fx[c].v&&Object.keys(fx[c].v).length))x.issues.push("not in the customer master");}
    else G.forEach(function(a,j){var v=String(x.vals[j]).trim();if(v?MC_BAD.test(v):(j===0||/customer\s*group/i.test(a.label)))x.issues.push(a.label+": "+(v?"“"+v+"”":"blank"));});
    return x;}).sort(function(a,b){return b.kg+b.sa-(a.kg+a.sa);});}
function mcSetCust(code,label,val){var m=mcState(),c=cmCode(code),o=m.cust[c]||(m.cust[c]={v:{},by:S.user||"",at:""}),l=String(label).trim().toLowerCase(),base=_cmItemMC(c);
  /* v3.0.19: the name (kept as o.name; cmItem reads it, so every page names the customer with it). Back to the master's
     name, or blank, removes it. */
  if(l==="name"){if(m.nsel)delete m.nsel[c];var mn=base?String(base[1]||"").trim():"";val=String(val==null?"":val).trim();if(!val||val===mn)delete o.name;else o.name=val;o.by=S.user||"";o.at=new Date().toISOString();if(!Object.keys(o.v||{}).length&&!o.name)delete m.cust[c];return;}
  var A=S.cm.attrs.filter(function(a){return String(a.label).trim().toLowerCase()===l;})[0];
  var V=!A&&(l==="channel"||l==="region")?(mcFileVals()[c]||{})[l==="channel"?"ch":"rg"]||"":null; /* a column the master does not have: the file's own value */
  var mv=V!=null?V:base&&A?String(base[2][A.i]||""):"";val=String(val==null?"":val).trim();if(V!=null&&!val)val=V;
  if(val===mv||(!base&&!val))delete o.v[l];else o.v[l]=val;o.by=S.user||"";o.at=new Date().toISOString();if(!Object.keys(o.v).length&&!o.name)delete m.cust[c];}
/* ---------- the card ---------- */
function mcCanEdit(){return can("import")&&!S.scope&&!S.sso;}
function mcCodesHtml(){var m=mcState(),D=mcDataCodes(),RM=mcCodeMap()||{},ed=mcCanEdit(),list=Object.keys(D).map(function(c){return D[c];});
  var miss=list.filter(function(x){return !x.inIm&&!RM[x.code];}).sort(function(a,b){return (mmNewU("ic@"+b.code)?1:0)-(mmNewU("ic@"+a.code)?1:0)||b.n-a.n;}),missNew=miss.filter(function(x){return mmNewU("ic@"+x.code);}).length; /* v4.7.0: the new ones first */
  var dl='<datalist id="mcDataCodes">'+list.slice(0,3000).map(function(x){return '<option value="'+esc(x.code)+'">'+esc(x.desc)+'</option>';}).join("")+'</datalist>'+
    '<datalist id="mcImCodes">'+mcImCodes().slice(0,6000).map(function(c){return '<option value="'+esc(c)+'"></option>';}).join("")+'</datalist>';
  var form=ed?'<div class="frow mcl-form"><div class="fld"><label>Item code in the files</label><input id="mcFrom" list="mcDataCodes" placeholder="old code" autocomplete="off"></div>'+
      '<div class="fld"><label>Replace with</label><input id="mcTo" list="mcImCodes" placeholder="new code" autocomplete="off"></div>'+
      '<div class="fld" style="flex:1;min-width:160px"><label>Note (optional)</label><input id="mcNote" maxlength="120" placeholder="why"></div><button class="btn pri" id="mcAdd" type="button">Replace</button></div>'+
      '<div class="vnote" id="mcPrev"></div>'+
      '<details class="mcl-bulk"><summary>Many at once — paste “old code, new code” lines</summary><textarea id="mcBulk" rows="4" placeholder="9101000001234, 9101000005678"></textarea><div><button class="btn" id="mcBulkAdd" type="button">Add these replacements</button></div></details>':
    '<div class="vnote">Your role can see the replacements but not change them.</div>';
  var rules=m.codes.length?'<div class="tblwrap"><table class="mx mcl-tbl"><thead><tr><th>Item code in the files</th><th>Its description</th><th>Replaced with</th><th>Item master says</th><th>Lines</th><th>Note</th><th>By · date</th><th></th></tr></thead><tbody>'+
      m.codes.map(function(x){var d=D[x.from];return '<tr><td style="text-align:left">'+esc(x.from)+'</td><td style="text-align:left">'+esc(d?d.desc:"(not in the files now)")+'</td><td style="text-align:left">'+esc(RM[x.from]||x.to)+(RM[x.from]&&RM[x.from]!==x.to?' <span class="vnote">(via '+esc(x.to)+')</span>':'')+'</td><td style="text-align:left">'+esc(mcItemText(RM[x.from]||x.to)||"not in the item master")+'</td><td>'+fmtKg(d?d.n:0)+'</td><td style="text-align:left">'+esc(x.note||"")+'</td><td style="text-align:left">'+esc([x.by||"",x.at?x.at.slice(0,10):""].filter(Boolean).join(" · "))+'</td><td>'+(ed?'<button class="btn" type="button" data-mcrm="'+esc(x.from)+'">Remove</button>':'')+'</td></tr>';}).join("")+'</tbody></table></div>':
    '<div class="vnote">No item code is replaced yet.</div>';
  var sug=S.im?(miss.length?'<div class="vt mcl-sub"><h4>Codes in the files that the item master does not have ('+fmtKg(miss.length)+(missNew?' · '+fmtKg(missNew)+' new':'')+')</h4></div><div class="tblwrap mcl-scroll"><table class="mx mcl-tbl"><thead><tr><th>Item code</th><th>Description in the files</th><th>Lines</th><th>Daily FC + Dispatch KG</th><th></th></tr></thead><tbody>'+
      miss.slice(0,60).map(function(x){return '<tr><td style="text-align:left">'+esc(x.code)+(mmNewU("ic@"+x.code)?' <span class="pill mm-new">New</span>':'')+'</td><td style="text-align:left">'+esc(x.desc)+'</td><td>'+fmtKg(x.n)+'</td><td>'+fmtKg(x.kg)+'</td><td>'+(ed?'<button class="btn" type="button" data-mcpick="'+esc(x.code)+'">Replace…</button>':'')+'</td></tr>';}).join("")+'</tbody></table></div>'+(miss.length>60?'<div class="vnote">The 60 with the most lines; type any code in the box above.</div>':''):
      '<div class="vnote">Every item code in the files is in the item master.</div>'):'<div class="vnote">Load an item master to see which codes it does not have.</div>';
  return dl+mcConfHtml("d",ed)+'<div class="vt mcl-sub"><h4>Replace an item code</h4></div><div class="vnote">Every line with the old code — workbook and Actual Sales — then reads as the new code, and the item master\'s Product, Category, HO/WR Size and Product group follow the new code. The files keep their own codes; remove a replacement to bring them back.</div>'+form+rules+mcDselHtml(ed)+sug;}
function mcCustHtml(){if(!S.cm)return '<div class="note-box">Load a <b>customer master</b> first (drop it in “Load data”): the grouping fixes are made on top of its Channel, Region, Depot and Customer group columns.</div>';
  var G=mcGroupCols();if(!G.length)return '<div class="note-box">The customer master has no grouping column the tool knows (Channel - Final, Channel Major, Channel Region, Depot, Customer Group, Line of Business, Area).</div>';
  var all=mcCustomers(),ed=mcCanEdit(),q=MC_UI.q.toLowerCase(),f=MC_UI.f;
  var L0=all.filter(function(x){return f==="all"||(f==="fixed"?x.fixed:x.issues.length>0);}).filter(function(x){return !q||(x.code+" "+x.name).toLowerCase().indexOf(q)>=0;}),
    L=L0.filter(function(x){return mcfOk(x,G);}); /* v4.7.2: the filters on the master's columns (86_mczzfilter.js) */
  var nIss=all.filter(function(x){return x.issues.length;}).length,nNot=all.filter(function(x){return !x.inCm;}).length,nFix=all.filter(function(x){return x.fixed;}).length;
  var CCx=mwCustCols()||{},dls=G.map(function(a,j){var vals=a.virt?[]:uniq(S.cm.items.map(function(it){return String(it[2][a.i]||"").trim();}).filter(function(v){return v&&!MC_BAD.test(v);})).sort();
    if(a.virt==="rg"||a===CCx.rg)vals=REGIONS.concat(vals.filter(function(v){return REGIONS.indexOf(v)<0;}));if(a.virt==="ch")vals=uniq(S.rows.map(function(r){return r.ch;}).filter(function(v){return v&&v.charAt(0)!=="(";})).sort();return '<datalist id="mcDl'+j+'">'+vals.slice(0,400).map(function(v){return '<option value="'+esc(v)+'"></option>';}).join("")+'</datalist>';}).join("")+
    '<datalist id="mcDl'+G.length+'">'+S.cm.items.slice(0,3000).map(function(it){return '<option value="'+esc(it[0][0])+'">'+esc(it[1]||"")+'</option>';}).join("")+'</datalist><datalist id="mcDl'+(G.length+1)+'"></datalist>';
  var BC=mcBarCols(G),CUJ=G.length,NMJ=G.length+1;
  var bar='<div class="frow mcl-filter"><div class="fld"><label>Show</label><select id="mcF"><option value="issues"'+(f==="issues"?' selected':'')+'>Customers with an issue ('+fmtKg(nIss)+')</option><option value="fixed"'+(f==="fixed"?' selected':'')+'>Fixed here ('+fmtKg(nFix)+')</option><option value="all"'+(f==="all"?' selected':'')+'>All customers in the data ('+fmtKg(all.length)+')</option></select></div>'+
    '<div class="fld" style="flex:1;min-width:160px"><label>Find</label><input id="mcQ" value="'+esc(MC_UI.q)+'" placeholder="code or name" autocomplete="off"></div></div>';
  /* v3.0.18 · you asked for "from which to (replaced with what)": the bar now reads In [column] · Replace (from) [value] ·
     With (to) [value]. "From" lists the column's current values with how many customers have each (blank and "Unassigned"-type
     values first); picking one replaces it for every customer in the data that has it, at once. "The ticked customers (any
     value)" keeps the old way (fills the ticked rows; Save to keep). Every change is listed under "Changes made here" as
     from → to, with Undo. */
  MC_FROMS=G.map(function(a,j){var n=Object.create(null);all.forEach(function(x){var v=String(x.vals[j]==null?"":x.vals[j]).trim();n[v]=(n[v]||0)+1;});
    return Object.keys(n).map(function(v){return {v:v,n:n[v]};}).sort(function(p,q){var bp=MC_BAD.test(p.v)?0:1,bq=MC_BAD.test(q.v)?0:1;return bp-bq||q.n-p.n||(p.v<q.v?-1:p.v>q.v?1:0);}).slice(0,300);});
  MC_FROMS.push(all.slice().sort(function(p,q){return (p.inCm?1:0)-(q.inCm?1:0)||(q.kg+q.sa)-(p.kg+p.sa);}).slice(0,300).map(function(x){return {v:x.code,n:1,kg:x.kg+x.sa,inCm:x.inCm,lab:x.code+(x.name?" · "+x.name:"")+(x.inCm?"":" · not in the master")};}));
  (function(){var n=Object.create(null);all.forEach(function(x){var v=String(x.name||"").trim();n[v]=(n[v]||0)+1;});MC_FROMS.push(Object.keys(n).map(function(v){return {v:v,n:n[v]};}).sort(function(p,q){return (p.v?1:0)-(q.v?1:0)||q.n-p.n||(p.v<q.v?-1:p.v>q.v?1:0);}).slice(0,300));})();
  var cj=+MC_UI.col||0;if(!(cj>=0&&cj<BC.length))cj=0;
  var bulk=ed?'<div class="frow mcl-bulkset" role="group" aria-label="Replace a grouping value"><div class="fld"><label for="mcBCol">In</label><select id="mcBCol">'+BC.map(function(a,j){return '<option value="'+j+'"'+(j===cj?' selected':'')+'>'+esc(mcColName(a))+'</option>';}).join("")+'</select></div>'+
    '<div class="fld"><label for="mcBFrom">Replace (from)</label><select id="mcBFrom">'+mcFromOpts(cj)+'</select></div>'+
    '<div class="fld"><label for="mcBVal">With (to)</label><input id="mcBVal" list="mcDl'+cj+'" autocomplete="off" placeholder="new value"></div><button class="btn" type="button" id="mcBApply">Set for ticked</button></div>'+
    '<div class="vnote mcl-bprev" id="mcBPrev" aria-live="polite"></div>':'';
  var rows=L.slice(0,MC_UI.n).map(function(x){return '<tr data-mccode="'+esc(x.code)+'">'+(ed?'<td><input type="checkbox" class="mcTick" aria-label="Tick '+esc(x.code)+'"></td>':'')+'<td style="text-align:left">'+esc(x.code)+(x.fixed?' <span class="pill">fixed</span>':'')+'</td><td style="text-align:left">'+(ed?'<input class="mcCell mcl-nm'+(x.name!==x.mname?' mcl-ch':'')+'" data-mcj="'+NMJ+'" list="mcDl'+NMJ+'" value="'+esc(x.name)+'" title="'+esc(x.inCm?"Customer master: "+(x.mname||"blank"):x.mname?"Name in the files: "+x.mname:"Not in the customer master")+'" aria-label="'+esc("Name of "+x.code)+'">':esc(x.name))+'</td><td>'+fmtKg(x.kg+x.sa)+'</td>'+
    '<td style="text-align:left" class="mcl-iss">'+(x.issues.length?esc(x.issues.join("; ")):'—')+'</td>'+
    G.map(function(a,j){var v=x.vals[j],mv=x.master[j],ch=v!==mv;return '<td>'+(ed?'<input class="mcCell'+(ch?' mcl-ch':'')+'" data-mcj="'+j+'" list="mcDl'+j+'" value="'+esc(v)+'" title="'+esc(x.inCm?"Customer master: "+(mv||"blank"):"Not in the customer master")+'" aria-label="'+esc(mcColName(a)+" of "+x.code)+'">':esc(v||"—"))+'</td>';}).join("")+'</tr>';}).join("");
  var tbl=L.length?'<div class="tblwrap mcl-scroll"><table class="mx mcl-tbl mcl-cust"><thead><tr>'+(ed?'<th><input type="checkbox" id="mcTickAll" aria-label="Tick all shown"></th>':'')+'<th style="text-align:left">Customer</th><th style="text-align:left">Name</th><th>KG (Daily FC + Dispatch + Sales)</th><th style="text-align:left">Issue</th>'+G.map(function(a){var nm=mcColName(a);return '<th'+(a.virt||nm!==a.label?' title="'+esc(a.virt?"The customer master has no "+nm+" column: a value set here goes straight onto the dashboard’s "+nm:"Customer master column “"+a.label+"”")+'"':'')+'>'+esc(nm)+'</th>';}).join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
      (L.length>MC_UI.n?'<div><button class="btn" type="button" id="mcMore">Show '+fmtKg(Math.min(40,L.length-MC_UI.n))+' more of '+fmtKg(L.length-MC_UI.n)+'</button></div>':''):
    '<div class="vnote">'+(L0.length&&!L.length?"No customer matches the filters — "+fmtKg(L0.length)+" without them. Clear filters to see them.":f==="issues"?"No customer has a grouping issue.":"No customer matches.")+'</div>';
  var save=ed?'<div class="frow"><button class="btn pri" type="button" id="mcSave">Save the grouping changes</button><span class="vnote" id="mcDirty"></span></div>':'<div class="vnote">Your role can see the grouping but not change it.</div>';
  return dls+'<div class="vnote">'+fmtKg(all.length)+' customers in the data: '+fmtKg(nNot)+' not in the customer master, '+fmtKg(nIss)+' with a blank, “Unassigned” or “CHECK” grouping (or not in the master), '+fmtKg(nFix)+' fixed here. A fix wins over the customer master in every report; clear a cell back to the master\'s value to undo it. Changed cells are marked. Region reads as KSA Sales or International Sales in the dashboard (a value with Export, International or Overseas is International Sales).</div>'+mcConfHtml("n",ed)+'<div class="vt mcl-sub"><h4>Customers and their grouping</h4></div>'+bar+mcfBar(all,"cust",L.length,L0.length)+bulk+tbl+save+mcLogHtml(all,G,ed);}
function mcFromOpts(j){var L=MC_FROMS[j]||[];return '<option value="t">the ticked customers (any value)</option>'+L.map(function(x,k){return '<option value="'+k+'">'+esc(x.lab!=null?x.lab:(x.v?"“"+x.v+"”":"(blank)")+" · "+fmtKg(x.n)+" customer"+(x.n===1?"":"s"))+'</option>';}).join("");}
/* v3.0.19: the lines a customer code rule moved (by the code in the files), and the name the sales file gave it */
function mcMoved(){var o=Object.create(null);function add(c,kg,nm){c=cmCode(c);var x=o[c]||(o[c]={kg:0,nm:""});x.kg+=kg||0;if(!x.nm&&nm)x.nm=nm;}
  S.rows.forEach(function(r){if(r._f&&("bp" in r._f))add(r._f.bp,(r.a||0)+(r.f||0),"");});
  (S.sales||[]).forEach(function(r){if(r._f&&("cu" in r._f))add(r._f.cu,salesQ(r,"ho")||0,("cun" in r._f)?r._f.cun:r.cun);});return o;}
/* every value set here, as from → to: From is the customer master's value (for a column the master does not have, the file's
   own value); To is the value set here, which every report uses */
function mcLogRows(all,G){var cu=(S.mclean&&S.mclean.cust)||{},by=Object.create(null),FV=null,CC=mwCustCols()||{},low=function(t){return String(t).trim().toLowerCase();},out=[];all.forEach(function(x){by[x.code]=x;});
  Object.keys(cu).forEach(function(c){var o=cu[c],base=_cmItemMC(c);Object.keys(o.v||{}).forEach(function(l){
    var a=G.filter(function(g){return low(g.label)===l;})[0],A=S.cm.attrs.filter(function(g){return low(g.label)===l;})[0],from;
    if(A)from=base?String(base[2][A.i]||""):null;else if(l==="channel"||l==="region"){FV=FV||mcFileVals();from=(FV[c]||{})[l==="channel"?"ch":"rg"]||"";}else from=base?"":null;
    if(o.f&&Object.prototype.hasOwnProperty.call(o.f,l)&&o.f[l]!=null&&o.f[l]!=="")from=String(o.f[l]); /* v4.7.0: the value it cleaned, kept with the fix */
    out.push({code:c,name:(by[c]&&by[c].name)||"",col:a?mcColName(a):(A?A.label:l.charAt(0).toUpperCase()+l.slice(1)),label:l,from:from,inM:!!(A&&base&&String(base[2][A.i]==null?"":base[2][A.i]).trim()===String(o.v[l]==null?"":o.v[l]).trim()),to:String(o.v[l]==null?"":o.v[l]),
      rg:!!(a&&(a.virt==="rg"||a===CC.rg))||l==="region",kg:by[c]?by[c].kg+by[c].sa:0,by:o.by||"",at:o.at||""});});
    if(o.name)out.push({code:c,name:o.name,col:"Name",label:"name",from:o.nf!=null&&o.nf!==""?String(o.nf):base?String(base[1]||""):((by[c]&&by[c].nm)||null),to:o.name,inM:!!(base&&String(base[1]||"").trim()===String(o.name).trim()),kg:by[c]?by[c].kg+by[c].sa:0,by:o.by||"",at:o.at||""});});
  /* v4.1.0: a name chosen where the sources disagree: From is the other names found */
  var NC=null;Object.keys((S.mclean&&S.mclean.nsel)||{}).forEach(function(c){var s=S.mclean.nsel[c];if(!s||!s.n)return;if(!NC){NC={};mcNameConflicts().forEach(function(x){NC[x.code]=x;});}var x=NC[c];
    out.push({code:c,name:s.n,col:"Name (chosen)",label:"nsel",from:x?x.v.filter(function(y){return mcNorm(y.text)!==mcNorm(s.n);}).map(function(y){return y.text;}).join(" / "):"",to:s.n,kg:by[c]?by[c].kg+by[c].sa:0,by:s.by||"",at:s.at||""});});
  var MV=null;((S.mclean&&S.mclean.cmap)||[]).forEach(function(x){MV=MV||mcMoved();var mv=MV[x.from]||{kg:0,nm:""};
    out.push({code:x.from,name:mv.nm||"",col:"Customer",label:"cust",from:x.from,to:x.to,toName:custName(x.to),kg:mv.kg,by:x.by||"",at:x.at||""});});
  return out.sort(function(p,q){return (q.at>p.at?1:q.at<p.at?-1:0)||q.kg-p.kg||(p.code<q.code?-1:1);});}
function mcLogHtml(all,G,ed){var R=mcLogRows(all,G),CAP=300;if(!R.length)return '';
  return '<div class="vt mcl-sub"><h4 id="mcLogH">Changes made here — from → to ('+fmtKg(R.length)+')</h4></div><div class="vnote">From is the value you cleaned: the customer master\'s value when you cleaned it (for a column the master does not have, the file\'s own value; for Customer, the code in the files). To is the value set here, which every report uses. Every master and file you load later is read through these changes too (the cleaning memory). Undo takes a change out: the master’s own value is read again.</div>'+
    '<div class="tblwrap mcl-scroll"><table class="mx mcl-tbl mcl-log" id="mcLog" aria-labelledby="mcLogH"><thead><tr><th style="text-align:left">Customer</th><th style="text-align:left">Name</th><th style="text-align:left">Column</th><th style="text-align:left">From</th><th aria-hidden="true"></th><th style="text-align:left">To (replaced with)</th><th>KG</th><th style="text-align:left">By · date</th>'+(ed?'<th><span class="sr">Undo</span></th>':'')+'</tr></thead><tbody>'+
    R.slice(0,CAP).map(function(x){var fr=x.from===null?'<span class="vnote">not in the master</span>':x.from?esc(x.from):'<span class="vnote">blank</span>',rd=x.rg&&x.to?normRegion(x.to):"",
      to=x.to?esc(x.to)+(rd&&rd!==x.to?' <span class="vnote">(reads as '+esc(rd)+')</span>':'')+(x.toName?' <span class="vnote">'+esc(x.toName)+'</span>':'')+(x.inM?' <span class="vnote">(the master has it too; kept in the memory)</span>':''):'<span class="vnote">blank</span>';
      return '<tr data-mclog="'+esc(x.code)+'"><td style="text-align:left">'+esc(x.code)+'</td><td style="text-align:left">'+esc(x.name)+'</td><td style="text-align:left">'+esc(x.col)+'</td><td style="text-align:left">'+fr+'</td><td class="mcl-arr" aria-hidden="true">→</td><td style="text-align:left"><b>'+to+'</b></td><td>'+fmtKg(x.kg)+'</td><td style="text-align:left">'+esc([x.by,x.at?x.at.slice(0,10):""].filter(Boolean).join(" · "))+'</td>'+
        (ed?'<td><button class="btn" type="button" data-mcundo="'+esc(x.code)+'" data-mcl="'+esc(x.label)+'" aria-label="'+esc("Undo "+x.col+" of "+x.code)+'">Undo</button></td>':'')+'</tr>';}).join("")+'</tbody></table></div>'+
    (R.length>CAP?'<div class="vnote">The '+CAP+' most recent changes; “Fixed here” above shows every fixed customer.</div>':'');}
/* ================= v4.1.0 · one description per item code, one name per customer code =================
   You asked: when an item code comes with two different item descriptions, suggest merging them; when one customer (BP)
   code comes with different customer names, suggest and ask which name to read.
   - Item codes: the descriptions of each code in the workbook (Daily FC, Dispatch, CDP, Monthly FC), in Actual Sales and in
     the item master (its first description column; two master rows with the same code count too). A code is listed when it
     has two or more descriptions that differ by more than spaces, capitals or punctuation (mcNorm).
   - Customer codes: the names of each code in the customer master (every row with that code) and in Actual Sales.
   - Pick the one to read (suggested: the master's, or else the one on the most lines), or take the suggestion for all at
     once. Every line of that code then shows it, on every page, in Excel and in the email; the files keep their own text
     (r._f) and that is what is saved. Kept as S.mclean.dsel / nsel, with the data, in backups and in a limited user's copy
     (their own codes only). Undo brings the files' texts back. Nothing is sent anywhere. */
function mcNorm(s){return String(s==null?"":s).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");}
var MC_DC=null,MC_DCK="",MC_NC=null,MC_NCK="";
var MC_SRC={files:"the files",sales:"Actual Sales",im:"item master",cm:"customer master"};
function mcVariants(o,extra){var out=[];Object.keys(o).forEach(function(c){var x=o[c],ks=Object.keys(x.v);if(ks.length<2)return;
    var V=ks.map(function(k){var y=x.v[k],t=Object.keys(y.t).sort(function(a,b){return y.t[b]-y.t[a];})[0];return {text:t,n:y.n,kg:y.kg,src:Object.keys(y.src),m:!!y.src.im||!!y.src.cm,mo:y.mo};})
      .sort(function(a,b){return (b.m?1:0)-(a.m?1:0)||b.n-a.n||(a.mo-b.mo)||(a.text<b.text?-1:1);}); /* the master's first, then the most lines, then the master's row order (the row the dashboard reads now) */
    out.push({code:c,v:V,suggest:V[0].text,kg:V.reduce(function(s,y){return s+y.kg;},0)+((extra&&extra[c])||0)});});
  return out.sort(function(a,b){return b.kg-a.kg||(a.code<b.code?-1:1);});}
var MC_MO=0;
function mcAddV(o,c,d,src,kg){d=String(d==null?"":d).trim();if(!c||!d)return;var k=mcNorm(d);if(!k)return;var x=o[c]||(o[c]={v:Object.create(null)}),y=x.v[k]||(x.v[k]={t:Object.create(null),n:0,kg:0,src:{},mo:1e15});
  if((src==="im"||src==="cm")&&y.mo===1e15)y.mo=++MC_MO;
  y.t[d]=(y.t[d]||0)+1;if(src!=="im"&&src!=="cm")y.n++;y.kg+=kg||0;y.src[src]=1;}
function mcDescConflicts(){var key=MC_EP+"|"+S.rows.length+"|"+(S.sales||[]).length+"|"+(S.im?S.im.loadedAt:"");if(key===MC_DCK&&MC_DC)return MC_DC;
  var o=Object.create(null);S.rows.forEach(function(r){if(r.sku&&r.sku!=="(none)")mcAddV(o,r.sku,mcOrig(r,"desc"),"files",(r.a||0)+(r.f||0));});
  (S.sales||[]).forEach(function(r){if(r.sku&&r.sku!=="(none)")mcAddV(o,r.sku,mcOrig(r,"desc"),"sales",salesQ(r,"ho")||0);});
  if(S.im)S.im.items.forEach(function(it){var d=it[1]&&it[1][0]?imDT(it,0):"";if(d)it[0].forEach(function(c){if(o[c]&&!imLossy(c))mcAddV(o,c,d,"im",0);});});
  MC_DC=mcVariants(o);MC_DCK=key;return MC_DC;}
function mcNameConflicts(){var key=MC_EP+"|"+S.rows.length+"|"+(S.sales||[]).length+"|"+(S.cm?S.cm.loadedAt:"");if(key===MC_NCK&&MC_NC)return MC_NC;
  /* the KG of a customer code: its Daily FC and Dispatch lines in the workbook (they carry no name) plus its Actual Sales lines */
  var o=Object.create(null),inData=Object.create(null),wkg=Object.create(null);S.rows.forEach(function(r){if((r.k==="f"||r.k==="a")&&r.bp&&r.bp!=="(none)"){var c=cmCode(r.bp);inData[c]=1;wkg[c]=(wkg[c]||0)+(r.a||0)+(r.f||0);}});
  (S.sales||[]).forEach(function(r){if(!r.cu||r.cu==="(unknown)")return;var c=cmCode(r.cu);inData[c]=1;mcAddV(o,c,mcOrig(r,"cun"),"sales",salesQ(r,"ho")||0);});
  if(S.cm)S.cm.items.forEach(function(it){if(it[1])it[0].forEach(function(c){if(inData[c])mcAddV(o,c,it[1],"cm",0);});});
  MC_NC=mcVariants(o,wkg);MC_NCK=key;return MC_NC;}
/* what every line reads: code → description, customer code → name (a chosen one, or one typed in the Name cell) */
var MC_SELK=-1,MC_DS=null,MC_NS=null;
function mcSelMaps(){if(MC_SELK===MC_EP)return;MC_SELK=MC_EP;var m=S.mclean||{},d=Object.create(null),n=Object.create(null),hd=false,hn=false;
  Object.keys(m.dsel||{}).forEach(function(c){if(m.dsel[c]&&m.dsel[c].d){d[c]=m.dsel[c].d;hd=true;}});
  Object.keys(m.nsel||{}).forEach(function(c){if(m.nsel[c]&&m.nsel[c].n){n[c]=m.nsel[c].n;hn=true;}});
  Object.keys(m.cust||{}).forEach(function(c){if(m.cust[c]&&m.cust[c].name){n[c]=m.cust[c].name;hn=true;}});
  MC_DS=hd?d:null;MC_NS=hn?n:null;}
function mcDescSel(){mcSelMaps();return MC_DS;}
function mcNameSel(){mcSelMaps();return MC_NS;}
function mcAnyRow(){return !!(mcCodeMap()||mcCustMap()||mcDescSel()||mcNameSel());}
function mcChoose(kind,code,text){var m=mcState(),box=kind==="d"?m.dsel:m.nsel;if(text==null||text===""){delete box[code];return;}
  box[code]=kind==="d"?{d:String(text),by:S.user||"",at:new Date().toISOString()}:{n:String(text),by:S.user||"",at:new Date().toISOString()};
  if(kind==="n"&&m.cust[code]){delete m.cust[code].name;if(!Object.keys(m.cust[code].v||{}).length)delete m.cust[code];}}
function mcVarHtml(x,lines){return x.v.map(function(y){return '<div class="mcl-var"><span>“'+esc(y.text)+'”</span> <span class="vnote">'+(y.n?fmtKg(y.n)+' '+lines+(y.n===1?'':'s')+' · ':'')+esc(y.src.map(function(s){return MC_SRC[s]||s;}).join(", "))+'</span></div>';}).join("");}
function mcPickHtml(kind,x,ed){if(!ed)return '<span class="vnote">'+esc(x.suggest)+' (suggested)</span>';
  return '<div class="mcl-pick"><select data-mcsel="'+kind+'" data-code="'+esc(x.code)+'" aria-label="'+esc((kind==="d"?"Description to read for ":"Name to read for ")+x.code)+'">'+x.v.map(function(y,i){return '<option value="'+i+'">'+esc(y.text+(i===0?" (suggested)":""))+'</option>';}).join("")+'</select>'+
    '<button class="btn" type="button" data-mcuse="'+kind+'" data-code="'+esc(x.code)+'">Use</button></div>';}
function mcConfHtml(kind,ed){var isD=kind==="d",L=isD?mcDescConflicts():mcNameConflicts(),sel=(S.mclean&&(isD?S.mclean.dsel:S.mclean.nsel))||{},open=L.filter(function(x){return !sel[x.code];}),CAP=80;
  var title=isD?"Item codes with more than one description":"Customer codes with more than one name",id=isD?"mcDc":"mcNc";
  var h='<div class="vt mcl-sub"><h4 id="'+id+'H">'+title+' ('+fmtKg(open.length)+' to decide)</h4></div>';
  if(!open.length)return h+'<div class="vnote">'+(L.length?'Every one is decided'+(isD?' — see “Descriptions chosen here” below.':' — see “Changes made here” below.'):(isD?'Every item code reads one description.':'Every customer code reads one name.'))+'</div>';
  h+='<div class="vnote">'+(isD?'The same item code comes with different descriptions in the files, Actual Sales or the item master. Pick the one to read: every line of that code then shows it (the files keep their own text). Suggested: the item master’s description, or else the one on most lines.':
      'The same customer code comes with different names in the customer master or Actual Sales. Pick the name to read: every page then names the customer with it (the files keep their own text). Suggested: the customer master’s name, or else the one on most lines.')+'</div>'+
    (ed?'<div class="frow"><button class="btn" type="button" data-mcall="'+kind+'">Use the suggested '+(isD?'description':'name')+' for all ('+fmtKg(open.length)+')</button></div>':'')+
    '<div class="tblwrap mcl-scroll"><table class="mx mcl-tbl mcl-conf" id="'+id+'" aria-labelledby="'+id+'H"><thead><tr><th style="text-align:left">'+(isD?'Item code':'Customer')+'</th><th style="text-align:left">'+(isD?'Descriptions found':'Names found')+'</th><th>KG</th><th style="text-align:left">Read as</th></tr></thead><tbody>'+
    open.slice(0,CAP).map(function(x){return '<tr data-mcconf="'+esc(x.code)+'"><td style="text-align:left">'+esc(x.code)+'</td><td style="text-align:left">'+mcVarHtml(x,"line")+'</td><td>'+fmtKg(x.kg)+'</td><td style="text-align:left">'+mcPickHtml(kind,x,ed)+'</td></tr>';}).join("")+'</tbody></table></div>'+
    (open.length>CAP?'<div class="vnote">The '+CAP+' with the most KG; “Use the suggested … for all” takes every one.</div>':'');
  return h;}
/* the descriptions chosen, with Undo (the names chosen are in "Changes made here") */
function mcDselHtml(ed){var m=S.mclean||{},L=Object.keys(m.dsel||{});if(!L.length)return '';var C={};mcDescConflicts().forEach(function(x){C[x.code]=x;});
  return '<div class="vt mcl-sub"><h4 id="mcDsH">Descriptions chosen here ('+fmtKg(L.length)+')</h4></div><div class="tblwrap mcl-scroll"><table class="mx mcl-tbl mcl-log" id="mcDs" aria-labelledby="mcDsH"><thead><tr><th style="text-align:left">Item code</th><th style="text-align:left">Other descriptions</th><th aria-hidden="true"></th><th style="text-align:left">Reads as</th><th style="text-align:left">By · date</th>'+(ed?'<th><span class="sr">Undo</span></th>':'')+'</tr></thead><tbody>'+
    L.sort().map(function(c){var s=m.dsel[c],x=C[c],oth=x?x.v.filter(function(y){return mcNorm(y.text)!==mcNorm(s.d);}).map(function(y){return "“"+y.text+"”";}).join(" · "):"";
      return '<tr data-mcds="'+esc(c)+'"><td style="text-align:left">'+esc(c)+'</td><td style="text-align:left">'+esc(oth||"—")+'</td><td class="mcl-arr" aria-hidden="true">→</td><td style="text-align:left"><b>'+esc(s.d)+'</b></td><td style="text-align:left">'+esc([s.by,s.at?s.at.slice(0,10):""].filter(Boolean).join(" · "))+'</td>'+(ed?'<td><button class="btn" type="button" data-mcdun="'+esc(c)+'" aria-label="'+esc("Undo the description of "+c)+'">Undo</button></td>':'')+'</tr>';}).join("")+'</tbody></table></div>';}
function mcConfWire(host){
  host.querySelectorAll("[data-mcuse]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-mcuse"),c=b.getAttribute("data-code"),s=host.querySelector('select[data-mcsel="'+k+'"][data-code="'+(window.CSS&&CSS.escape?CSS.escape(c):c)+'"]'),L=k==="d"?mcDescConflicts():mcNameConflicts(),x=L.filter(function(y){return y.code===c;})[0];if(!x||!s)return;
    var t=x.v[+s.value].text;mcChoose(k,c,t);mcCommit(k==="d"?"Item description chosen":"Customer name chosen",c+" → “"+t+"”");});});
  host.querySelectorAll("[data-mcall]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-mcall"),sel=(S.mclean&&(k==="d"?S.mclean.dsel:S.mclean.nsel))||{},n=0;
    (k==="d"?mcDescConflicts():mcNameConflicts()).forEach(function(x){if(!sel[x.code]){mcChoose(k,x.code,x.suggest);n++;}});
    if(n)mcCommit(k==="d"?"Item descriptions chosen":"Customer names chosen",n+" codes, the suggested one each");});});
  host.querySelectorAll("[data-mcdun]").forEach(function(b){b.addEventListener("click",function(){var c=b.getAttribute("data-mcdun");mcChoose("d",c,null);mcCommit("Item description choice undone",c);});});}
/* v3.0.19 · you asked to download the customer master and the item master as Excel, and to load them too. The downloads
   carry the fixes made here (with the changes from → to on a second sheet); a master loaded back goes through the usual
   review (replace or merge), and a fix the new master already has comes off the list (mcPrune). Made in this browser;
   nothing is sent anywhere. */
var MC_PRUNED=0;
function mcXlBar(){var ed=mcCanEdit(),ex=ed&&can("export");if(!ed)return "";
  return '<div class="frow mcl-xl" role="group" aria-label="The masters in Excel">'+(ex&&S.cm?'<button class="btn" type="button" id="mcXlCm">Download customer master (Excel)</button>':'')+(ex&&S.im?'<button class="btn" type="button" id="mcXlIm">Download item master (Excel)</button>':'')+
    '<button class="btn" type="button" id="mcXlLoad">Load a master from Excel…</button><input type="file" id="mcXlIn" accept=".xlsx,.xlsm,.xls,.csv" hidden></div>'+
    '<div class="vnote mcl-xlnote">'+(ex?'The downloads carry the fixes made here, with the changes from → to on a second sheet. ':'')+'Load a customer or item master back here after changing it in Excel: you choose to replace the master or merge into it. The cleaning memory reads every master you load: a fix the master already has stays in the memory, marked “the master has it too”.'+
    (MC_PRUNED?' <b>The customer master just loaded already has '+fmtKg(MC_PRUNED)+' of the fixes made here; '+(MC_PRUNED===1?"it":"they")+' came off the list.</b>':'')+'</div>';}
function mcSheet(aoa){var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=(aoa[0]||[]).map(function(h,i){var w=String(h).length;for(var r=1;r<Math.min(aoa.length,300);r++){var v=aoa[r][i];w=Math.max(w,String(v==null?"":v).length);}return {wch:Math.min(48,Math.max(10,w+2))};});return ws;}
function mcXlSave(wb,name,what,n){saveBlob(name,new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit(what+" downloaded",fmtKg(n)+" rows");toast(what+" downloaded: "+fmtKg(n)+" rows.");}
function mcToday(){var d=new Date(),z=function(n){return (n<10?"0":"")+n;};return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate());}
/* the customer master with the fixes on it: its own columns (codes, name, every attribute), then the customers fixed here
   that it does not have; Channel / Region columns are added only when fixes were kept for a master without them */
function mcDownloadCm(){if(!mcCanEdit()||!can("export")||!S.cm)return;if(!window.XLSX){toast("Excel export isn't available.",true);return;}
  var cm=S.cm,fx=(S.mclean&&S.mclean.cust)||{},CC=mwCustCols()||{},G=mcGroupCols(),all=mcCustomers(),byc=Object.create(null);all.forEach(function(x){byc[x.code]=x;});
  var nc=Math.max(1,(cm.codeCols||[]).length);cm.items.forEach(function(it){if(it[0].length>nc)nc=it[0].length;});
  var vch=!CC.ch&&Object.keys(fx).some(function(c){return fx[c].v&&fx[c].v.channel;}),vrg=!CC.rg&&Object.keys(fx).some(function(c){return fx[c].v&&fx[c].v.region;});
  var CH=[];for(var i=0;i<nc;i++)CH.push((cm.codeCols&&(cm.codeCols[i]||cm.codeCols[0]))||"Customer Code");
  var H=CH.concat([cm.nameCol||"Customer Name"],cm.attrs.map(function(a){return a.label;}),vch?["Channel"]:[],vrg?["Region"]:[]);
  var pad=function(a){a=a.slice(0,nc);while(a.length<nc)a.push("");return a;},virt=function(f){return (vch?[(f&&f.v&&f.v.channel)||""]:[]).concat(vrg?[(f&&f.v&&f.v.region)||""]:[]);};
  var aoa=[H],seen=Object.create(null);
  var ns=(S.mclean&&S.mclean.nsel)||{},lab={};cm.attrs.forEach(function(a){lab[String(a.label).trim().toLowerCase()]=a.i;});
  cm.items.forEach(function(it){var k=it[0].filter(function(c){return fx[c];})[0],kn=it[0].filter(function(c){return (fx[c]&&fx[c].name)||(ns[c]&&ns[c].n);})[0],vals=it[2].slice();it[0].forEach(function(c){seen[c]=1;});
    if(k)Object.keys(fx[k].v||{}).forEach(function(l){if(lab[l]!==undefined)vals[lab[l]]=fx[k].v[l];});
    var nm=kn?((fx[kn]&&fx[kn].name)||ns[kn].n):it[1]; /* v4.1.0: the name chosen (or typed) on every row of that customer */
    aoa.push(pad(it[0]).concat([nm||""],cm.attrs.map(function(a){var v=vals[a.i];return v==null?"":v;}),virt(k?fx[k]:null)));});
  Object.keys(fx).forEach(function(c){if(seen[c])return;var f=fx[c];if(!(f.v&&Object.keys(f.v).length)&&!f.name)return;var e=cmItem(c),x=byc[c];
    aoa.push(pad([c]).concat([(e&&e[1])||(x&&x.name)||""],cm.attrs.map(function(a){var v=e?e[2][a.i]:"";return v==null?"":v;}),virt(f)));});
  var ch=[["Customer (BP)","Name","Column","From","To (replaced with)","KG","By","Date"]];mcLogRows(all,G).forEach(function(x){ch.push([x.code,x.name,x.col,x.from===null?"(not in the master)":x.from,x.to+(x.toName?" ("+x.toName+")":""),Math.round(x.kg),x.by,x.at?String(x.at).slice(0,10):""]);});
  var nin=[["Customer (BP)","Name in the files","KG (Daily FC + Dispatch + Sales)"]];all.forEach(function(x){if(!x.inCm&&!fx[x.code])nin.push([x.code,x.name,Math.round(x.kg+x.sa)]);});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,mcSheet(aoa),"Customer master");XLSX.utils.book_append_sheet(wb,mcSheet(ch),"Changes (from → to)");if(nin.length>1)XLSX.utils.book_append_sheet(wb,mcSheet(nin),"Not in the master");
  mcXlSave(wb,"Customer_master_"+mcToday()+".xlsx","Customer master",aoa.length-1);}
/* the item master as loaded (codes, descriptions, every attribute), and the item code replacements on a second sheet */
function mcDownloadIm(){if(!mcCanEdit()||!can("export")||!S.im)return;if(!window.XLSX){toast("Excel export isn't available.",true);return;}
  var im=S.im,nc=Math.max(1,(im.codeCols||[]).length),nd=Math.max(1,(im.descCols||[]).length);im.items.forEach(function(it){if(it[0].length>nc)nc=it[0].length;if(it[1].length>nd)nd=it[1].length;});
  var CH=[],DH=[],i;for(i=0;i<nc;i++)CH.push((im.codeCols&&im.codeCols[i])||(i?"Item Code "+(i+1):"Item Code"));for(i=0;i<nd;i++)DH.push((im.descCols&&im.descCols[i])||(i?"Item Description "+(i+1):"Item Description"));
  var pad=function(a,n){a=(a||[]).slice(0,n);while(a.length<n)a.push("");return a;};
  var aoa=[CH.concat(DH,im.attrs.map(function(a){return a.label;}))];im.items.forEach(function(it){aoa.push(pad(it[0],nc).concat(pad(it[1].map(function(d,j){return imDT(it,j);}),nd),im.attrs.map(function(a){var v=it[2][a.i];return v==null?"":v;})));});
  var R=[["Item code in the files","Replace with","Note","By","Date"]];((S.mclean&&S.mclean.codes)||[]).forEach(function(x){R.push([x.from,x.to,x.note||"",x.by||"",x.at?String(x.at).slice(0,10):""]);});
  var DSl=[["Item code","Reads as","Other descriptions","By","Date"]],DC={};mcDescConflicts().forEach(function(x){DC[x.code]=x;});Object.keys((S.mclean&&S.mclean.dsel)||{}).sort().forEach(function(c){var s=S.mclean.dsel[c],x=DC[c];DSl.push([c,s.d,x?x.v.filter(function(y){return mcNorm(y.text)!==mcNorm(s.d);}).map(function(y){return y.text;}).join(" / "):"",s.by||"",s.at?String(s.at).slice(0,10):""]);});
  var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,mcSheet(aoa),"Item master");if(R.length>1)XLSX.utils.book_append_sheet(wb,mcSheet(R),"Item code replacements");if(DSl.length>1)XLSX.utils.book_append_sheet(wb,mcSheet(DSl),"Descriptions chosen");
  mcXlSave(wb,"Item_master_"+mcToday()+".xlsx","Item master",aoa.length-1);}
/* a fix the customer master now has (the same value, or the same name) came off the list when a master was loaded; since
   v4.7.0 the cleaning memory (86_mczmemory.js) keeps it and marks it "the master has it too" */
function mcPrune(){var m=S.mclean;if(!m||!m.cust||!S.cm)return 0;var n=0,idx={};S.cm.attrs.forEach(function(a){idx[String(a.label).trim().toLowerCase()]=a.i;});
  Object.keys(m.cust).forEach(function(c){var o=m.cust[c],base=_cmItemMC(c);if(!base)return;
    Object.keys(o.v||{}).forEach(function(l){var i=idx[l];if(i!==undefined&&String(base[2][i]==null?"":base[2][i]).trim()===String(o.v[l]==null?"":o.v[l]).trim()){delete o.v[l];n++;}});
    if(o.name&&String(base[1]||"").trim()===String(o.name).trim()){delete o.name;n++;}if(!Object.keys(o.v||{}).length&&!o.name)delete m.cust[c];});return n;}
var _cmPrepareMC=cmPrepare;cmPrepare=function(){_cmPrepareMC();var n=mcPrune();if(n){mcChanged();MC_PRUNED=n;try{audit("Customer grouping fixes now in the customer master",n+" taken off the list");}catch(e){}}};
function mcCardHtml(){var m=S.mclean||{codes:[],cust:{}},nh=S.cm&&(S.rows.length||(S.sales||[]).length)?cmhData().issues.length:0,nt=Object.keys(m.tray||{}).length,nc=(m.codes||[]).length+Object.keys(m.dsel||{}).length,nu=Object.keys(m.cust||{}).length+(m.cmap||[]).length+Object.keys(m.nsel||{}).length,
    dd=mcDescConflicts().filter(function(x){return !(m.dsel||{})[x.code];}).length,dn=S.cm?mcNameConflicts().filter(function(x){return !(m.nsel||{})[x.code];}).length:0;
  return mcXlBar()+'<div class="mcl-tabs" role="tablist"><button type="button" role="tab" data-mctab="codes" aria-selected="'+(MC_TAB==="codes")+'" class="'+(MC_TAB==="codes"?"on":"")+'">Item codes'+(nc?' <span class="pill">'+nc+'</span>':'')+(dd?' <span class="pill mcl-todo">'+fmtKg(dd)+' to decide</span>':'')+'</button>'+
    '<button type="button" role="tab" data-mctab="health" aria-selected="'+(MC_TAB==="health")+'" class="'+(MC_TAB==="health"?"on":"")+'">Customer health'+(nh?' <span class="pill mcl-todo">'+fmtKg(nh)+' to look at</span>':'')+'</button>'+
    '<button type="button" role="tab" data-mctab="cust" aria-selected="'+(MC_TAB==="cust")+'" class="'+(MC_TAB==="cust"?"on":"")+'">Customer grouping'+(nu?' <span class="pill">'+nu+'</span>':'')+(dn?' <span class="pill mcl-todo">'+fmtKg(dn)+' to decide</span>':'')+'</button>'+
    '<button type="button" role="tab" data-mctab="tray" aria-selected="'+(MC_TAB==="tray")+'" class="'+(MC_TAB==="tray"?"on":"")+'">Tray weights'+(nt?' <span class="pill">'+nt+'</span>':'')+'</button></div>'+
    '<div class="mcl-body">'+(MC_TAB==="codes"?mcCodesHtml():MC_TAB==="health"?'<div id="cmhTab">'+cmhHtml()+'</div>':MC_TAB==="tray"?'<div id="twTab">'+twHtml()+'</div>':mcCustHtml())+'</div>';}
function mcRedraw(){var b=document.getElementById("mcCard");if(!b)return;b.innerHTML=mcCardHtml();mcWire(b);}
function mcWire(host){
  host.querySelectorAll("[data-mctab]").forEach(function(b){b.addEventListener("click",function(){MC_TAB=b.getAttribute("data-mctab");mcRedraw();});});
  mcConfWire(host);twWire(host);cmhWire(host);
  var xc=host.querySelector("#mcXlCm");if(xc)xc.addEventListener("click",mcDownloadCm);var xi=host.querySelector("#mcXlIm");if(xi)xi.addEventListener("click",mcDownloadIm);
  var xl=host.querySelector("#mcXlLoad"),xin=host.querySelector("#mcXlIn");if(xl&&xin){xl.addEventListener("click",function(){xin.click();});xin.addEventListener("change",function(){if(xin.files.length)handleUpload(xin.files);xin.value="";});}
  var fr=host.querySelector("#mcFrom"),to=host.querySelector("#mcTo"),pv=host.querySelector("#mcPrev");
  function prev(){if(!pv)return;var a=imCode(fr.value),b=imCode(to.value),D=a?mcDataCodes():Object.create(null),bits=[];if(a){var d=D[a];bits.push(d?"“"+a+"” is on "+fmtKg(d.n)+" lines"+(d.desc?" ("+d.desc+")":""):"“"+a+"” is not in the files now");}
    if(b)bits.push(mcItemText(b)?"“"+b+"” in the item master: "+mcItemText(b):"“"+b+"” is not in the item master — its lines would keep the file's attributes");pv.textContent=bits.join(" · ");}
  if(fr){fr.addEventListener("change",prev);to.addEventListener("change",prev);fr.addEventListener("input",prev);to.addEventListener("input",prev);}
  var add=host.querySelector("#mcAdd");if(add)add.addEventListener("click",function(){var e=mcAddCode(fr.value,to.value,host.querySelector("#mcNote").value);if(e){toast(e,true);return;}
    mcCommit("Item code replaced",imCode(fr.value)+" → "+imCode(to.value));});
  var ba=host.querySelector("#mcBulkAdd");if(ba)ba.addEventListener("click",function(){var ok=0,bad=[];String(host.querySelector("#mcBulk").value||"").split(/\r?\n/).forEach(function(l){l=l.trim();if(!l)return;var p=l.split(/\s*[,;\t]\s*|\s+→\s+|\s+->\s+/);if(p.length<2){bad.push(l);return;}var e=mcAddCode(p[0],p[1],p[2]||"");if(e)bad.push(l+" ("+e+")");else ok++;});
    if(bad.length)toast(bad.length+" line(s) not added: "+bad.slice(0,2).join(" | "),true);if(ok)mcCommit("Item codes replaced",ok+" replacements");});
  host.querySelectorAll("[data-mcrm]").forEach(function(b){b.addEventListener("click",function(){var c=b.getAttribute("data-mcrm"),m=mcState();m.codes=m.codes.filter(function(x){return x.from!==c;});mcCommit("Item code replacement removed",c);});});
  host.querySelectorAll("[data-mcpick]").forEach(function(b){b.addEventListener("click",function(){if(fr){fr.value=b.getAttribute("data-mcpick");prev();to.focus();fr.scrollIntoView({block:"center"});}});});
  var F=host.querySelector("#mcF");if(F)F.addEventListener("change",function(){MC_UI.f=F.value;MC_UI.n=40;mcRedraw();});
  var Q=host.querySelector("#mcQ");if(Q){var t=null;Q.addEventListener("input",function(){clearTimeout(t);t=setTimeout(function(){MC_UI.q=Q.value;MC_UI.n=40;mcRedraw();var q2=document.getElementById("mcQ");if(q2){q2.focus();q2.setSelectionRange(q2.value.length,q2.value.length);}},250);});}
  var mo=host.querySelector("#mcMore");if(mo)mo.addEventListener("click",function(){MC_UI.n+=40;mcRedraw();});
  var dirty=function(){var n=host.querySelectorAll(".mcCell.mcl-edit").length,d=host.querySelector("#mcDirty");if(d)d.textContent=n?n+" cell(s) changed — not saved yet":"";};
  host.querySelectorAll(".mcCell").forEach(function(i){var v0=i.value;i.addEventListener("input",function(){i.classList.toggle("mcl-edit",i.value!==v0);dirty();});});
  var ta=host.querySelector("#mcTickAll");if(ta)ta.addEventListener("change",function(){host.querySelectorAll(".mcTick").forEach(function(c){c.checked=ta.checked;});});
  var bc=host.querySelector("#mcBCol"),bf=host.querySelector("#mcBFrom"),bv=host.querySelector("#mcBVal"),bap=host.querySelector("#mcBApply"),bp=host.querySelector("#mcBPrev");
  function bprev(){if(!bc||!bf||!bap||!bp)return;var j=+bc.value,G=mcGroupCols(),a=mcBarCols(G)[j],nm=a?mcColName(a):"",to=String(bv.value||"").trim(),k=bf.value;
    if(a&&a.virt==="cu"){var tc=cmCode(to),tn=tc?custName(tc):"",tl=tc?"“"+tc+"”"+(tn?" ("+tn+")":""):"the code you type",nin=tc&&!_cmItemMC(tc)?" “"+tc+"” is not in the customer master, so those lines keep the file's grouping.":"";
      if(k==="t"){var nc=host.querySelectorAll(".mcTick:checked").length;bap.textContent="Replace for ticked";
        bp.textContent=nc?fmtKg(nc)+" ticked customer"+(nc===1?"":"s")+" will read as "+tl+" in every report: the lines join that customer and take its grouping. This applies at once; undo any of them under “Changes made here”."+nin:"Tick customers in the table, or pick one under Replace (from), then type the customer code it should be.";return;}
      var y=(MC_FROMS[j]||[])[+k];if(!y){bp.textContent="";return;}bap.textContent="Replace";
      bp.textContent="“"+y.v+"” ("+fmtKg(y.kg)+" KG) will read as "+tl+" in every report: its lines join that customer and take its grouping. This applies at once; undo it under “Changes made here”."+nin;return;}
    if(k==="t"){var nt=host.querySelectorAll(".mcTick:checked").length;bap.textContent="Set for ticked";
      bp.textContent=nt?fmtKg(nt)+" ticked customer"+(nt===1?"":"s")+": "+nm+" will read "+(to?"“"+to+"”":"the new value")+" once you press “Save the grouping changes”.":"Tick customers in the table, or pick a value under Replace (from) to change it for every customer that has it.";return;}
    var x=(MC_FROMS[j]||[])[+k];if(!x){bp.textContent="";return;}bap.textContent="Replace for "+fmtKg(x.n);
    bp.textContent=fmtKg(x.n)+" customer"+(x.n===1?" has ":"s have ")+nm+" "+(x.v?"“"+x.v+"”":"blank")+": "+(to?"each will read “"+to+"”":"type the value to replace it with")+". This applies at once, in every report; undo any of them under “Changes made here”.";}
  if(bc)bc.addEventListener("change",function(){MC_UI.col=bc.value;if(bv)bv.setAttribute("list","mcDl"+bc.value);if(bf)bf.innerHTML=mcFromOpts(+bc.value);bprev();});
  if(bf)bf.addEventListener("change",bprev);if(bv)bv.addEventListener("input",bprev);
  host.querySelectorAll(".mcTick,#mcTickAll").forEach(function(c){c.addEventListener("change",bprev);});
  if(bap)bap.addEventListener("click",function(){var j=bc.value,k=bf?bf.value:"t",v=bv.value,n=0,ac=mcBarCols()[+j];
    if(ac&&ac.virt==="cu"){var to0=cmCode(v);if(!to0){toast("Type the customer code to replace it with.",true);bv.focus();return;}
      if(host.querySelector(".mcCell.mcl-edit")){toast("Save or clear the changed cells first.",true);return;}
      var froms=k==="t"?Array.prototype.map.call(host.querySelectorAll("tr[data-mccode]"),function(tr){var t=tr.querySelector(".mcTick");return t&&t.checked?tr.getAttribute("data-mccode"):null;}).filter(Boolean):[((MC_FROMS[+j]||[])[+k]||{}).v].filter(Boolean);
      if(!froms.length){toast(k==="t"?"Tick one or more customers first.":"Pick the customer to replace.",true);return;}
      var bad=[];froms.forEach(function(f){var e=mcAddCust(f,to0);if(e)bad.push(e);else n++;});
      if(!n){toast(bad[0]||"Nothing changed.",true);return;}
      mcCommit("Customer code replaced",froms.slice(0,3).join(", ")+(froms.length>3?" …":"")+" → "+to0+" ("+n+" customer"+(n===1?"":"s")+(bad.length?"; "+bad.length+" not: "+bad[0]:"")+")");return;}
    if(k==="t"){host.querySelectorAll("tr[data-mccode]").forEach(function(tr){var t=tr.querySelector(".mcTick");if(!t||!t.checked)return;var c=tr.querySelector('.mcCell[data-mcj="'+j+'"]');if(c){c.value=v;c.dispatchEvent(new Event("input"));n++;}});
      if(!n)toast("Tick one or more customers first.",true);else toast(n+" customer(s) set — press “Save the grouping changes”.");return;}
    var G=mcGroupCols(),a=mcBarCols(G)[+j],isNm=!!(a&&a.virt==="nm"),x=(MC_FROMS[+j]||[])[+k],to=String(v||"").trim();if(!a||!x)return;
    if(!to){toast("Type the value to replace it with.",true);bv.focus();return;}
    if(to===x.v){toast("From and to are the same.",true);return;}
    if(host.querySelector(".mcCell.mcl-edit")){toast("Save or clear the changed cells first.",true);return;}
    mcCustomers().forEach(function(c){var cur=isNm?String(c.name||"").trim():String(c.vals[+j]==null?"":c.vals[+j]).trim();if(cur===x.v){mcSetCust(c.code,isNm?"name":a.label,to);n++;}});
    if(!n){toast("No customer has that value now.",true);return;}
    if(!isNm)mmLearn(a,[x.v],to); /* v4.7.0: also learned for customers added later: a spelling is read, any other replacement is suggested (never a blank or "Unassigned") */
    mcCommit("Customer grouping replaced",mcColName(a)+": "+(x.v?"“"+x.v+"”":"blank")+" → “"+to+"” on "+n+" customers");});
  bprev();
  host.querySelectorAll("[data-mcundo]").forEach(function(b){b.addEventListener("click",function(){if(host.querySelector(".mcCell.mcl-edit")){toast("Save or clear the changed cells first.",true);return;}
    var c=b.getAttribute("data-mcundo"),l=b.getAttribute("data-mcl"),m=mcState(),o=m.cust[c];
    if(l==="nsel"){if(!m.nsel||!m.nsel[c])return;delete m.nsel[c];mcCommit("Customer name choice undone",c);return;}
    if(l==="cust"){var n0=m.cmap.length;m.cmap=m.cmap.filter(function(x){return x.from!==c;});if(m.cmap.length!==n0)mcCommit("Customer code replacement undone",c);return;}
    if(l==="name"){if(!o||!o.name)return;delete o.name;if(!Object.keys(o.v||{}).length)delete m.cust[c];mcCommit("Customer name change undone",c);return;}
    if(!o||!o.v||!Object.prototype.hasOwnProperty.call(o.v,l))return;
    mmUndone(c,l,o); /* v4.7.0: the rules learned leave this customer alone */delete o.v[l];if(!Object.keys(o.v).length&&!o.name)delete m.cust[c];mcCommit("Customer grouping change undone",c+" · "+l);});});
  var sv=host.querySelector("#mcSave");if(sv)sv.addEventListener("click",function(){var G=mcGroupCols(),n=0,codes={};
    host.querySelectorAll(".mcCell.mcl-edit").forEach(function(i){var tr=i.closest("tr[data-mccode]"),a=mcBarCols(G)[+i.getAttribute("data-mcj")];if(!tr||!a||a.virt==="cu")return;var c=tr.getAttribute("data-mccode");mcSetCust(c,a.virt==="nm"?"name":a.label,i.value);codes[c]=1;n++;});
    if(!n){toast("Nothing changed.",true);return;}mcCommit("Customer grouping fixed",n+" values on "+Object.keys(codes).length+" customers");});}
var _pgDataMC=pgData;pgData=function(el){_pgDataMC(el);try{var grid=el.querySelector(".grid");if(!grid||!S.rows.length&&!(S.sales||[]).length)return;var w=document.createElement("div");
  w.innerHTML=visual(12,"Master cleaning tool — item codes, customer health and grouping, tray weights","",'<div id="mcCard" class="mcl-card">'+mcCardHtml()+'</div>','');var sec=w.firstElementChild;
  var anchor=document.getElementById("mwCard");anchor=anchor&&anchor.closest("section.v");if(anchor&&anchor.nextSibling)grid.insertBefore(sec,anchor.nextSibling);else grid.appendChild(sec);mcWire(sec);}catch(e){console.error(e);}};
if(window.__TEST__)window.__MC={code:function(v){return cmCode(v);},state:function(){return JSON.parse(JSON.stringify(S.mclean||null));},map:function(){return mcCodeMap();},cust:function(){return mcCustomers().map(function(x){return {code:x.code,inCm:x.inCm,fixed:x.fixed,issues:x.issues,vals:x.vals};});},cols:function(){return mcGroupCols().map(function(a){return a.label;});},log:function(){return mcLogRows(mcCustomers(),mcGroupCols()).map(function(x){return {code:x.code,col:x.col,from:x.from,to:x.to,kg:Math.round(x.kg)};});},cmap:function(){return mcCustMap();},pruned:function(){return MC_PRUNED;},barCols:function(){return mcBarCols().map(function(a){return mcColName(a);});},descConf:function(){return mcDescConflicts();},nameConf:function(){return mcNameConflicts();},norm:mcNorm};
