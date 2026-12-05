/* ================= Customer master — customer names and attributes for the BP codes =================
   Like the item master: a customer master (LN Customer / Meridian Code, Customer Name, RSM, ASM, Sales Rep.,
   Area, City, Customer Group, Line of Business, …) is looked up for every row by its customer code (BP).
   - Names replace codes wherever customers are named: insights, Customers page, the BP slicer, tables,
     Analyze and the email builder ("Name (code)").
   - Chosen columns become dimensions (y_…): optional slicers, Analyze splits and Excel sheets.
   Only Daily FC and Dispatch rows carry a customer, so CDP and Monthly FC rows show "(no customer)".     */
var CM_NONE="(not in customer master)",CM_NOCUST="(no customer)";
function cmColKind(h){var n=imNorm(h);
  if(!n)return "skip";
  if(/^(sl|s#|s\.?no\.?|sr\.?no\.?|serial(no)?|#)\.?$/.test(n))return "skip";
  if(/withoutblank|^itemcode/.test(n))return "skip";
  if(/^lncustomer(code)?$|^customer(code|no\.?|number|id|#)$|^cust(omer)?code$|^bp(code)?$|^businesspartner(code)?$|^meridian(code)?$/.test(n))return "code";
  if(/^customer(account|acct)(no\.?|number|code|#)?$|^account(no\.?|number|code|#)$|^soldto(party)?(code|no\.?|number)?$/.test(n.replace(/[-_()]/g,"")))return "code"; /* v4.6.1: "Customer Account", "Account No.", "Sold-to (Party)" */
  if(/^customername$|^bpname$|^businesspartnername$|^customer$|^name$/.test(n))return "name";
  return "attr";}
/* v4.6.1 · the column kinds in context: a file with both "Customer" and "Customer Name" (or "Name") has its codes under
   "Customer" — read alone, "Customer" is taken as the name, and the codes were then looked up in another column */
function cmKinds(H){var kinds=H.map(cmColKind),names=[];kinds.forEach(function(k,i){if(k==="name")names.push(i);});
  if(names.length>=2)names.forEach(function(i){if(imNorm(H[i])==="customer")kinds[i]="code";});return kinds;}
/* v4.6.1 · a customer master is told by its content, not by a word in a header: until v4.6.0 one column named "Date", or
   any header with "invoice" in it ("Invoice-to BP", as an LN export has), sent a master to the Sales column dialog. A sales
   file has a date and a quantity column and the same customer on many rows; a master has one row per customer. */
var CM_DATE_H=/^(date|invoicedate|postingdate|documentdate|salesdate|transactiondate)$/,CM_MEAS_H=/qty|quantity|weight|^kg|kgs?$|volume|amount|^value$|netsales|grosssales|^sales$|price/;
function mstSalesLike(H,rows,codeIdx){var n=H.map(imNorm),hasDate=n.some(function(h){return CM_DATE_H.test(h);}),hasMeas=n.some(function(h){return CM_MEAS_H.test(h);}),txt=n.join("|");
  if(/monthbudget/.test(txt)||(n.indexOf("date")>=0&&n.indexOf("data")>=0))return true; /* a budget, or a Compiled Data sheet */
  if(hasDate&&hasMeas)return true;
  if(rows&&rows.length>=20&&codeIdx>=0){var seen=Object.create(null),k=0,dup=0,L=Math.min(rows.length,3000);for(var i=0;i<L;i++){var c=rows[i]&&rows[i][codeIdx];if(c==null||c==="")continue;c=String(c).trim();k++;if(seen[c])dup++;else seen[c]=1;}
    if(k>=20&&dup/k>0.5)return true;} /* most codes repeated: lines of transactions, not a list of customers */
  return false;}
function isCustomerMaster(g){var H=(g&&g.headers)||[],kinds=cmKinds(H),txt=imNorm(H.join("|")),ci=kinds.indexOf("code");
  return ci>=0&&(kinds.indexOf("name")>=0||/customer/.test(txt))&&!mstSalesLike(H,g&&g.rows,ci);}
function cmCode(v){if(v==null)return "";if(typeof v==="number")return isFinite(v)?(Number.isInteger(v)?v.toFixed(0):String(v)):"";
  var s=String(v).trim().replace(/^'+/,"");if(/^\d+(\.0+)?$/.test(s))return s.replace(/\.0+$/,"");return s.toUpperCase();}
function cmVal(v,h){var s=imVal(v,h);return /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NULL!|NUM!)$/i.test(s)?"":s;}
function cmKeyFor(label,used){var k="y_"+String(label).toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,24);if(k==="y_")k="y_attr";var b=k,i=2;while(used[k])k=b+"_"+(i++);used[k]=1;return k;}
var CM_PREF=["rsm","channel manager (rsm)","asm","sales rep.","sales rep","area","customer group","line of business","city1","city","sub group 1","business partner type","group for target","territory"];
function cmBuild(g,prevAttrs,force){
  var H=g.headers,kinds=cmKinds(H);
  /* v4.7.2 · the code column you picked in the review is the first key (the lookup key shown); the other code columns
     found still match, so no customer is lost */
  if(force&&force.code>=0&&force.code<H.length)kinds=kinds.map(function(k,i){return i===force.code?"code":k;});
  var codeCols=[],nameCol=-1,attrCols=[],noCode=0,seenC=Object.create(null),dupC=0;
  kinds.forEach(function(k,i){if(k==="code")codeCols.push(i);else if(k==="name"&&nameCol<0)nameCol=i;else if(k==="attr")attrCols.push(i);});
  if(force&&codeCols.indexOf(force.code)>0){codeCols.splice(codeCols.indexOf(force.code),1);codeCols.unshift(force.code);}
  var items=[];g.rows.forEach(function(r){var codes=codeCols.map(function(i){return cmCode(r[i]);}).filter(Boolean);if(!codes.length){noCode++;return;}if(seenC[codes[0]])dupC++;else seenC[codes[0]]=1;
    items.push([codes,nameCol>=0?cmVal(r[nameCol],H[nameCol]):"",attrCols.map(function(i){return cmVal(r[i],H[i]);})]);});
  var used=Object.create(null),prev=Object.create(null);(prevAttrs||[]).forEach(function(a){prev[a.label.toLowerCase()]=a;});
  var attrs=attrCols.map(function(ci,ai){var label=String(H[ci]).trim(),dist=uniq(items.map(function(it){return it[2][ai];}).filter(Boolean)).length,p=prev[label.toLowerCase()];
    return {i:ai,label:label,key:cmKeyFor(label,used),distinct:dist,use:p?p.use:false,slicer:p?p.slicer:false};});
  if(!prevAttrs){var rank=function(a){var x=CM_PREF.indexOf(a.label.toLowerCase());return x<0?99:x;},cand=attrs.filter(function(a){return a.distinct>=1&&a.distinct<=80;});
    var pref=cand.filter(function(a){return rank(a)<99;}).sort(function(a,b){return rank(a)-rank(b);});
    (pref.length?pref:cand).slice(0,8).forEach(function(a){a.use=true;});
    attrs.filter(function(a){return a.use;}).sort(function(a,b){return rank(a)-rank(b);}).slice(0,2).forEach(function(a){a.slicer=true;});}
  return {name:g.name,sheet:g.sheet,loadedAt:new Date().toISOString(),by:S.user||"",codeCols:codeCols.map(function(i){return H[i];}),codeIdx:codeCols.length?codeCols[0]:-1,nameCol:nameCol>=0?H[nameCol]:"",attrs:attrs,items:items,_read:{rows:g.rows.length,noCode:noCode,dup:dupC}};}
function cmMerge(cur,nw){var map=Object.create(null),attrs=cur.attrs.slice(),used=Object.create(null);attrs.forEach(function(a){used[a.key]=1;map[a.label.toLowerCase()]=a.i;});
  var idx=nw.attrs.map(function(a){var k=a.label.toLowerCase();if(map[k]===undefined){var na={i:attrs.length,label:a.label,key:cmKeyFor(a.label,used),distinct:a.distinct,use:a.use,slicer:false};attrs.push(na);map[k]=na.i;}return map[k];});
  var items=cur.items.map(function(it){return [it[0].slice(),it[1],it[2].slice()];}),by=Object.create(null);items.forEach(function(it,n){it[0].forEach(function(c){if(by[c]===undefined)by[c]=n;});}); /* v4.6.1: the first row, as cmIndex reads it */
  var seenM=Object.create(null);nw.items.forEach(function(it){if(seenM[it[0][0]])return;seenM[it[0][0]]=1;var n=it[0].map(function(c){return by[c];}).filter(function(x){return x!==undefined;})[0],vals=[];attrs.forEach(function(a,j){vals[j]="";});it[2].forEach(function(v,j){vals[idx[j]]=v;});
    if(n===undefined){items.push([it[0],it[1],vals]);it[0].forEach(function(c){by[c]=items.length-1;});}
    else{var t=items[n];if(it[1])t[1]=it[1];vals.forEach(function(v,j){if(v)t[2][j]=v;});it[0].forEach(function(c){if(t[0].indexOf(c)<0)t[0].push(c);});}});
  var out=Object.assign({},cur,{attrs:attrs,items:items,loadedAt:new Date().toISOString(),name:cur.name+" + "+nw.name,nameCol:cur.nameCol||nw.nameCol});delete out._read;return out;}
var CM_IDX=null,CM_STATS=null;
function cmIndex(){CM_IDX=null;if(!S.cm)return;var c=Object.create(null);S.cm.items.forEach(function(it,n){it[0].forEach(function(x){if(c[x]===undefined)c[x]=n;});});CM_IDX=c;}
function cmUsed(){return S.cm?S.cm.attrs.filter(function(a){return a.use;}):[];}
function cmAttr(key){return cmUsed().filter(function(a){return a.key===key;})[0]||null;}
function cmItem(code){if(!CM_IDX||!code)return null;var n=CM_IDX[cmCode(code)];return n===undefined?null:S.cm.items[n];}
/* names: custName(code) → "ABC Trading" or "", custLabel(code) → "ABC Trading (CXA000424)" or the code */
function custName(code){var it=cmItem(code);return it&&it[1]?it[1]:"";}
function custLabel(code){var n=custName(code);return n?n+" ("+code+")":String(code==null?"":code);}
function custShort(code,max){var n=custName(code)||String(code==null?"":code);max=max||26;return n.length>max?n.slice(0,max-1)+"…":n;}
function cmRegister(){
  Object.keys(DIMS).forEach(function(k){if(k.indexOf("y_")===0)delete DIMS[k];});
  for(var i=DIM_ORDER.length-1;i>=0;i--)if(DIM_ORDER[i].indexOf("y_")===0)DIM_ORDER.splice(i,1);
  cmUsed().forEach(function(a){DIMS[a.key]=a.label;DIM_ORDER.push(a.key);});
  Object.keys(S.f).forEach(function(k){if(k.indexOf("y_")===0&&!DIMS[k])delete S.f[k];});cmUsed().forEach(function(a){if(!S.f[a.key])S.f[a.key]=[];});
  var bar=document.getElementById("slicebar"),chips=document.getElementById("chips");
  if(bar){Array.prototype.forEach.call(bar.querySelectorAll(".sl.cmsl"),function(n){n.remove();});
    cmUsed().filter(function(a){return a.slicer;}).forEach(function(a){var d=document.createElement("div");d.className="sl cmsl";d.title="From the customer master";
      d.innerHTML='<label>'+esc(a.label)+'</label><div class="dd" data-dim="'+esc(a.key)+'"></div>';bar.insertBefore(d,chips);});}}
function cmAnnotate(){var A=cmUsed(),st={codes:{},hit:{},miss:{},kgMiss:0,kg:0};
  if(!S.cm){S.rows.forEach(function(r){Object.keys(r).forEach(function(k){if(k.indexOf("y_")===0)delete r[k];});});CM_STATS=null;return;}
  S.rows.forEach(function(r){var has=r.bp&&r.bp!=="(none)",it=has?cmItem(r.bp):null;
    A.forEach(function(a){r[a.key]=!has?CM_NOCUST:(it?(it[2][a.i]||"(blank)"):CM_NONE);});
    if(has&&(r.k==="a"||r.k==="f")){var kg=(r.f||0)+(r.a||0);st.kg+=kg;st.codes[r.bp]=1;if(it)st.hit[r.bp]=1;else{st.kgMiss+=kg;st.miss[r.bp]=(st.miss[r.bp]||0)+kg;}}});
  CM_STATS=st;_cache={};}
function cmPrepare(){cmIndex();cmRegister();}

/* hooks — the same places the item master uses */
var _rebuildIndexC=rebuildIndex;rebuildIndex=function(){_rebuildIndexC();cmAnnotate();};
var _applyLoadedC=applyLoaded;applyLoaded=function(obj){S.cm=(obj&&obj.cm)||null;cmPrepare();_applyLoadedC(obj);};
var _dataPayloadC=dataPayload;dataPayload=function(){var o=_dataPayloadC();if(S.cm)o.cm=S.cm;return o;};
var _blankFiltersC=blankFilters;blankFilters=function(){var f=_blankFiltersC();cmUsed().forEach(function(a){f[a.key]=[];});return f;};
var _snapC=snapshotForUndo;snapshotForUndo=function(label){_snapC(label);S.undo.cm=S.cm;};
var _undoC=undoLast;undoLast=function(){var u=S.undo,ok=_undoC();if(ok&&u&&("cm" in u)){S.cm=u.cm;cmPrepare();rebuildIndex();}return ok;};
var _orderForC=orderFor;orderFor=function(dim){if(dim&&dim.indexOf("y_")===0)return function(x){return /^\(/.test(x)?999:0;};return _orderForC(dim);};
var _optLabelC=optLabel;optLabel=function(dim,v){if(dim==="bp"){var n=custName(v);if(n)return v+" – "+n;}return _optLabelC(dim,v);};
var _isItemMasterC=isItemMaster;isItemMaster=function(g){return isCustomerMaster(g)?false:_isItemMasterC(g);};
var _mapGenericC=mapGeneric;mapGeneric=function(x,next){if(isCustomerMaster(x.g))return reviewCustomerMaster(x,next);return _mapGenericC(x,next);};
/* insights: name the customer */
var _insightsC=insights;insights=function(sl){var out=_insightsC(sl);if(!S.cm)return out;
  out.forEach(function(w){var bp=w.f&&w.f.bp&&w.f.bp[0];if(!bp)return;var n=custName(bp);if(n)w.html=w.html.replace(esc(bp),esc(n)+' <span style="opacity:.7">('+esc(bp)+')</span>');});return out;};
/* Customers page: names on the chart axes and a name column in the table (labels stay codes, so clicks still filter) */
// set before the chart is drawn: names widen the axis, and changing it afterwards left bars short of their values
var _mkCM=mk;mk=function(id,cfg,target){if(S.cm&&(id==="uTop"||id==="uShort"||id==="uPar")&&cfg&&cfg.options){var o=cfg.options,ax=o.indexAxis==="y"?"y":"x";o.scales=o.scales||{};var sc=o.scales[ax]=o.scales[ax]||{};sc.ticks=sc.ticks||{};
    sc.ticks.callback=function(v){return custShort(this.getLabelForValue(v),ax==="y"?28:14);};o.plugins=o.plugins||{};var tt=o.plugins.tooltip=o.plugins.tooltip||{};tt.callbacks=tt.callbacks||{};tt.callbacks.title=function(items){return items.length?custLabel(items[0].label):"";};}
  return _mkCM(id,cfg,target);};
var _tableCompC=tableComp;tableComp=function(host,id,cols,rows,opts){
  if(S.cm&&cols.some(function(c){return c.key==="bp";})&&!cols.some(function(c){return c.key==="cname";})){var i=cols.findIndex(function(c){return c.key==="bp";});
    cols=cols.slice(0,i+1).concat([{key:"cname",label:"Customer name",search:1}]).concat(cols.slice(i+1));rows=rows.map(function(r){return Object.assign({cname:custName(r.bp)},r);});}
  return _tableCompC(host,id,cols,rows,opts);};
/* Analyze and Excel: customer attributes as dimensions */
var _anDimsC=anDims;anDims=function(){return _anDimsC().concat(cmUsed().map(function(a){return [a.key,a.label];}));};
var _extraSheetsC=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsC(wb,sl,byDims,add);if(!S.cm)return;
  var names={};wb.SheetNames.forEach(function(n){names[n]=1;});
  cmUsed().forEach(function(a){var n=("By "+a.label).replace(/[\\\/\?\*\[\]:]/g," ").slice(0,31),b=n,i=2;while(names[n])n=b.slice(0,28)+" "+(i++);names[n]=1;byDims(n,["p",a.key],["Product",a.label]);});
  var gc=groupBy(sl.rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&(r.k==="a"||r.k==="f");}),["bp"]).sort(function(x,y){return y.m.a-x.m.a;});
  add("Customers (named)",[["Customer (BP)","Customer name"].concat(cmUsed().map(function(a){return a.label;})).concat(["Daily FC KG","Dispatch KG","Attainment","Fulfillment","Shortfall KG"])].concat(gc.map(function(g){var it=cmItem(g.bp);
    return [g.bp,it?it[1]:""].concat(cmUsed().map(function(a){return it?(it[2][a.i]||""):"";})).concat([Math.round(g.m.f),Math.round(g.m.a),g.m.attain==null?"":Math.round(g.m.attain*1000)/1000,g.m.fulfil==null?"":Math.round(g.m.fulfil*1000)/1000,Math.round(g.m.short)]);})),[]);};

/* ---------- review dialog ---------- */
function cmAttrTable(model,editable){
  return '<div class="tblwrap" style="max-height:320px"><table class="mx"><thead><tr><th>Column</th><th>Use</th><th>Slicer</th><th>Distinct values</th><th style="text-align:left">Examples</th></tr></thead><tbody>'+
    model.attrs.map(function(a){var ex=uniq(model.items.map(function(it){return it[2][a.i];}).filter(Boolean)).slice(0,4).join(" · ");
      return '<tr><td style="text-align:left"><b>'+esc(a.label)+'</b></td><td><input type="checkbox" data-cmuse="'+a.i+'"'+(a.use?' checked':'')+(editable?'':' disabled')+'></td><td><input type="checkbox" data-cmsl="'+a.i+'"'+(a.slicer?' checked':'')+(editable?'':' disabled')+'></td><td>'+a.distinct+'</td><td style="text-align:left;white-space:normal">'+esc(ex)+'</td></tr>';}).join("")+'</tbody></table></div>';}
function cmReadAttrTable(back,model){model.attrs.forEach(function(a){var u=back.querySelector('[data-cmuse="'+a.i+'"]'),s=back.querySelector('[data-cmsl="'+a.i+'"]');if(u)a.use=u.checked;if(s)a.slicer=s.checked&&a.use;});}
function cmPreview(model){var c=Object.create(null);model.items.forEach(function(it){it[0].forEach(function(x){c[x]=1;});});var codes={},hit=0,kg=0,kgM=0;
  S.rows.forEach(function(r){if(!r.bp||r.bp==="(none)"||(r.k!=="a"&&r.k!=="f"))return;codes[r.bp]=1;var v=(r.f||0)+(r.a||0);kg+=v;if(!c[cmCode(r.bp)])kgM+=v;});
  var K=Object.keys(codes);K.forEach(function(k){if(c[cmCode(k)])hit++;});return {codes:K.length,hit:hit,kg:kg,kgMiss:kgM};}
/* v4.6.1 · what a new master changes, against the current one: new customers, changed, unchanged; and what Replace would
   drop. Shown before anything is saved. */
function cmDiff(cur,nw){var by=Object.create(null),o={nw:0,chg:0,same:0,drop:0,dropData:0,dropKg:0};if(!cur)return null;
  cur.items.forEach(function(it){it[0].forEach(function(c){if(!by[c])by[c]=it;});});var lab=Object.create(null);cur.attrs.forEach(function(a){lab[a.label.toLowerCase()]=a.i;});var hit=Object.create(null);
  var seenN=Object.create(null);nw.items.forEach(function(it){if(seenN[it[0][0]])return;seenN[it[0][0]]=1;var old=null;it[0].forEach(function(c){if(!old&&by[c])old=by[c];});if(!old){o.nw++;return;}old[0].forEach(function(c){hit[c]=1;});
    var diff=(it[1]&&it[1]!==old[1]);nw.attrs.forEach(function(a,j){var oi=lab[a.label.toLowerCase()],v=it[2][j];if(v&&(oi===undefined||String(old[2][oi]||"")!==v))diff=true;});if(diff)o.chg++;else o.same++;});
  var inData=Object.create(null),kg=Object.create(null);S.rows.forEach(function(r){if((r.k==="a"||r.k==="f")&&r.bp&&r.bp!=="(none)"){var c=cmCode(r.bp);inData[c]=1;kg[c]=(kg[c]||0)+(r.a||0)+(r.f||0);}});
  cur.items.forEach(function(it){if(it[0].some(function(c){return hit[c];}))return;o.drop++;var d=it[0].filter(function(c){return inData[c];});if(d.length){o.dropData++;d.forEach(function(c){o.dropKg+=kg[c]||0;});}});
  return o;}
function cmPvLine(p,after){return 'Against the loaded data'+(after?', after this':'')+': <b>'+fmtKg(p.hit)+' of '+fmtKg(p.codes)+' customer codes</b> found'+(p.codes>p.hit?'; '+fmtKg(p.codes-p.hit)+' not found ('+fmtShort(p.kgMiss)+' KG of Daily FC + Dispatch) — shown as “'+CM_NONE+'”':'')+'.';}
function reviewCustomerMaster(x,next,force){var reopen=false,model=cmBuild(x.g,S.cm?S.cm.attrs:null,force),pv=S.rows.length?cmPreview(model):null,rd=model._read||{},cmp=S.cm?cmDiff(S.cm,model):null;
  if(!model.codeCols.length||!model.items.length){modal("Not loaded — "+x.g.name,'<div class="warnline">'+(model.codeCols.length?'No row of this file has a customer code in '+esc(model.codeCols.join(", "))+'.':'No customer code column was found. The code column can be named LN Customer, Customer Code, Customer No., Customer Account, BP Code, Business Partner or Meridian Code.')+' Nothing was changed.</div>',[{label:"Close"}],true,next);return;}
  var defMerge=!!(S.cm&&model.items.length<S.cm.items.length),pvM=pv&&S.cm?cmPreview(cmMerge(S.cm,model)):null;
  var body='<div class="filecard"><h4>'+esc(x.file.name)+'</h4><div class="meta">Customer master · sheet “'+esc(model.sheet||"")+'” · '+fmtKg(model.items.length-(rd.dup||0))+' customers · lookup key: '+'<select data-cmcode aria-label="The customer code column" title="The column that holds the customer code (the one your data’s BP codes are matched on)">'+x.g.headers.map(function(h,i){return '<option value="'+i+'"'+(i===model.codeIdx?' selected':'')+'>'+esc(String(h==null?"":h).trim()||("Column "+(i+1)))+'</option>';}).join("")+'</select>'+(model.codeCols.length>1?' <span class="vnote" style="margin:0">(also '+esc(model.codeCols.slice(1).join(", "))+')</span>':'')+(model.nameCol?' · name: <b>'+esc(model.nameCol)+'</b>':' · <span style="color:var(--warn)">no “Customer Name” column found</span>')+'</div>'+
    ((rd.noCode||rd.dup)?'<div class="warnline">'+(rd.noCode?fmtKg(rd.noCode)+' row'+(rd.noCode>1?'s have':' has')+' no customer code and '+(rd.noCode>1?'are':'is')+' skipped. ':'')+(rd.dup?fmtKg(rd.dup)+' customer code'+(rd.dup>1?'s appear':' appears')+' on more than one row: the first row is read.':'')+'</div>':'')+
    (cmp?'<div class="vnote">Compared with the current customer master ('+fmtKg(S.cm.items.length)+' customers): <b>'+fmtKg(cmp.nw)+' new</b>, '+fmtKg(cmp.chg)+' changed, '+fmtKg(cmp.same)+' unchanged.'+(cmp.drop?'<div class="warnline" data-cmdrop style="margin-top:4px">Replace would remove '+fmtKg(cmp.drop)+' customer'+(cmp.drop>1?'s':'')+' that this file does not have'+(cmp.dropData?', '+fmtKg(cmp.dropData)+' of them in your data ('+fmtShort(cmp.dropKg)+' KG of Daily FC + Dispatch)':'')+'.</div>':'')+'</div>':'')+
    (pv?'<div class="vnote" data-cmpv>'+cmPvLine(defMerge&&pvM?pvM:pv,!!S.cm)+'</div>':'<div class="vnote">No dispatch data is loaded yet — customers will be looked up when you load it.</div>')+
    '<div class="vnote" style="margin-top:8px">Customer names replace the codes in insights, the Customers page, the Customer (BP) slicer and the email. Choose which columns to use as customer attributes and which also get a slicer.</div>'+cmAttrTable(model,true)+
    (S.cm?'<div class="opts"><div class="fld"><label>What to do</label><select data-cmact><option value="replace"'+(defMerge?'':' selected')+'>Replace the current customer master</option><option value="merge"'+(defMerge?' selected':'')+'>Merge: update matching customers, add new ones (keeps the others)</option></select></div></div>':'')+'</div>';
  var md=modal("Customer master — names and attributes",body,[{label:"Skip"},{label:"Load customer master",pri:true,onClick:function(back){cmReadAttrTable(back,model);var act=back.querySelector("[data-cmact]");act=act?act.value:"replace";
    snapshotForUndo("customer master");S.cm=act==="merge"&&S.cm?cmMerge(S.cm,model):model;delete S.cm._read;cmPrepare();rebuildIndex();
    var what=cmp?(act==="merge"?(cmp.nw||cmp.chg?"merged — "+fmtKg(cmp.nw)+" new, "+fmtKg(cmp.chg)+" changed":"merged — nothing new or changed in this file"):"replaced — "+fmtKg(cmp.nw)+" new"+(cmp.drop?", "+fmtKg(cmp.drop)+" removed":"")):"loaded";
    saveData().then(function(){audit("Customer master",model.name+" → "+act+" ("+model.items.length+" customers)");toast("Customer master "+what+": "+fmtKg(S.cm.items.length)+" customers, "+cmUsed().length+" attributes. Saved.");}).catch(function(){toast("Customer master "+what+", but saving in this browser failed — it is lost when the page is closed.",true);});
    afterDataChange();}}],false,function(){if(!reopen&&next)next();});
  var cc=md.el.querySelector("[data-cmcode]");if(cc)cc.addEventListener("change",function(){reopen=true;md.close();reviewCustomerMaster(x,next,{code:+cc.value});}); /* v4.7.2: read again with the column picked */
  var sl=md.el.querySelector("[data-cmact]"),pl=md.el.querySelector("[data-cmpv]");if(sl&&pl&&pvM)sl.addEventListener("change",function(){pl.innerHTML=cmPvLine(sl.value==="merge"?pvM:pv,true);});}

/* ---------- Data page card ---------- */
var _pgDataC=pgData;pgData=function(el){_pgDataC(el);var grid=el.querySelector(".grid");if(!grid)return;var st=CM_STATS,h;
  if(!S.cm)h='<div class="note-box">No customer master loaded. Upload a CSV/Excel with <b>LN Customer</b> (or Customer Code / Meridian Code), <b>Customer Name</b> and columns such as RSM, ASM, Sales Rep., Area, City or Customer Group in the box above. Customer names then replace the codes in insights, the Customers page, the slicer and the email, and the columns you choose can be sliced like Channel.</div>';
  else{var nC=st?Object.keys(st.codes).length:0,nH=st?Object.keys(st.hit).length:0,miss=st?Object.keys(st.miss).map(function(k){return {bp:k,kg:st.miss[k]};}).sort(function(a,b){return b.kg-a.kg;}):[];
    h='<div class="vnote" style="margin-top:0"><b>'+esc(S.cm.name)+'</b> · '+fmtKg(S.cm.items.length)+' customers · loaded '+esc(new Date(S.cm.loadedAt).toLocaleString())+(S.cm.by?" by "+esc(S.cm.by):"")+' · key '+esc(S.cm.codeCols.join(", "))+(S.cm.nameCol?' · name '+esc(S.cm.nameCol):'')+'</div>'+
      (nC?'<div class="watch"><div class="w b"><span class="dot"></span><span><b>Customers found</b> — '+fmtKg(nH)+' of '+fmtKg(nC)+' customer codes in the data ('+fmtPct(nH/nC,1)+')</span></div>'+
        (miss.length?'<div class="w r"><span class="dot"></span><span><b>Not in the customer master</b> — '+miss.length+' codes, '+fmtShort(st.kgMiss)+' KG (Daily FC + Dispatch); largest '+esc(miss.slice(0,3).map(function(m){return m.bp;}).join(", "))+'.</span></div>':'')+'</div>':'')+
      '<div style="margin-top:10px">'+cmAttrTable(S.cm,can("import"))+'</div>'+
      (can("import")?'<div class="frow" style="margin-top:10px"><button class="btn pri" id="cmSave" type="button">Save attribute choices</button>'+(can("remove")?'<button class="btn danger" id="cmDel" type="button">Remove customer master</button>':'')+(miss.length?'<button class="btn" id="cmMiss" type="button">Download unmatched customers (CSV)</button>':'')+'</div>':'');
    S._cmMiss=miss;}
  var sec=document.createElement("div");sec.innerHTML=visual(12,"Customer master (names and attributes)","",h,"");grid.insertBefore(sec.firstChild,grid.children[3]||null);
  var sv=document.getElementById("cmSave");if(sv)sv.addEventListener("click",function(){cmReadAttrTable(grid,S.cm);cmPrepare();rebuildIndex();saveData().then(function(){audit("Customer master","attributes changed");toast("Customer attribute choices saved.");});afterDataChange();});
  var dl=document.getElementById("cmDel");if(dl)dl.addEventListener("click",function(){if(!confirm("Remove the customer master? Names, customer slicers and sheets will disappear (undo is available)."))return;snapshotForUndo("remove customer master");
    cmUsed().forEach(function(a){delete S.f[a.key];});S.cm=null;cmPrepare();rebuildIndex();persist("Remove customer master","");});
  var ms=document.getElementById("cmMiss");if(ms)ms.addEventListener("click",function(){var L=["Customer (BP),KG (Daily FC + Dispatch)"].concat(S._cmMiss.map(function(m){return csvCell(String(m.bp))+","+Math.round(m.kg);}));
    saveBlob("Customers_not_in_customer_master.csv",new Blob(["﻿"+L.join("\r\n")],{type:"text/csv"}));});};
