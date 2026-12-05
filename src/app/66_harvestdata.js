/* ================= Harvest data: weekly harvest plan (HP) tables and actual harvest received =================
   Weekly plan, Saturday → Friday, per product and size, in MT (as in the planning sheet):
     HP    = harvest plan, typed or pasted from Excel
     SF    = sales forecast, taken from CDP (or Daily FC) for that day and size, following the slicers except dates
     Floor = previous floor + HP − SF. A week that starts the day after the previous one ends takes that week's
             closing floor as its opening, so consecutive weeks stitch into a month.
     Total: HP, SF, Variance = HP − SF + closing floor (the sheet's formula), % = SF ÷ HP.
   Actual harvest received: the grading report (Date, Pond Code, Lot Name, Product, Size, Pieces, Weight (kg),
   Mean (kg)). Each graded range is merged into the dashboard size that contains it — 1000/1200 and 1200/1400
   both go to 1000g-1400g. Both are stored with the data (encrypted, saved into the file).                        */
S.hvPlan={};S.hvAct=[];S.hv={tab:"kpi",edit:null,draft:null,month:""};
var HV_MEMO={};
var _renderPage7=renderPage;renderPage=function(k){HV_MEMO={};_renderPage7(k);};
function hvPackAct(a){return (a||[]).map(function(r){return [r.p,r.d,r.pond,r.lot,r.s,r.lo,r.hi,r.pcs,r.kg];});}
function hvUnpackAct(a){return (a||[]).map(function(x){return {p:x[0],d:x[1],pond:x[2],lot:x[3],s:x[4],lo:x[5],hi:x[6],pcs:x[7],kg:x[8]};});}
var _applyLoaded7=applyLoaded;applyLoaded=function(obj){S.hvPlan=(obj&&obj.hvPlan)||{};S.hvAct=hvUnpackAct(obj&&obj.hvAct);_applyLoaded7(obj);};
var _dataPayload7=dataPayload;dataPayload=function(){var o=_dataPayload7(),pl={};
  Object.keys(S.hvPlan||{}).forEach(function(p){var P=S.hvPlan[p];if(P&&P.weeks&&P.weeks.length)pl[p]=P;});
  if(Object.keys(pl).length)o.hvPlan=pl;if(S.hvAct&&S.hvAct.length)o.hvAct=hvPackAct(S.hvAct);return o;};
function hvPersist(action,detail){HV_MEMO={};return saveData().then(function(){audit(action,detail||"");}).catch(function(){toast("Saving in this browser failed.",true);});}

/* ---------- dates and sizes ---------- */
function hvAddDays(iso,n){var d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function hvSaturday(iso){var d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+1)%7));return d.toISOString().slice(0,10);}
function hvDayLong(iso){return new Date(iso+"T00:00:00Z").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});}
function hvPlanGet(p){var P=S.hvPlan[p];return P&&P.weeks?P:{sf:"cdp",weeks:[]};}
function hvPlanOf(p){var P=S.hvPlan[p];if(!P||!P.weeks)P=S.hvPlan[p]={sf:"cdp",weeks:[]};return P;}
/* sizes of a product that have a weight range (Mixed has none) */
function hvPlanSizes(p){var mk="sz|"+p;if(HV_MEMO[mk])return HV_MEMO[mk];
  var list=[],seen={};S.rows.forEach(function(r){if(r.p===p&&!seen[r.s]){seen[r.s]=1;list.push(r.s);}});if(!list.length&&p==="Lumora")list=B_SIZES.slice();
  var P=S.hvPlan[p];if(P&&P.weeks)P.weeks.forEach(function(w){Object.keys(w.open||{}).forEach(function(s){list.push(s);});Object.keys(w.days||{}).forEach(function(d){Object.keys((w.days[d]||{}).hp||{}).forEach(function(s){list.push(s);});});});
  list=sortVals("s",uniq(list));var SZ=hvSizes(p,list);return (HV_MEMO[mk]=list.filter(function(s){return SZ[s].mid;}));}
/* the dashboard size whose range holds a graded range: the narrowest one that contains it, else the one holding its midpoint */
function hvMapToSize(lo,hi,SZ,sizes){if(lo==null&&hi==null)return null;if(lo==null)lo=hi;if(hi==null)hi=lo;var best=null,bw=Infinity;
  sizes.forEach(function(s){var z=SZ[s];if(!z||!z.mid)return;if((z.openLo||lo>=z.lo-1e-9)&&(z.openHi||hi<=z.hi+1e-9)){var w=(z.openHi||z.openLo)?1e9+z.w:z.w;if(w<bw){bw=w;best=s;}}});
  if(best)return best;var m=(lo+hi)/2,hold=null,near=null,nd=Infinity;
  sizes.forEach(function(s){var z=SZ[s];if(!z||!z.mid)return;if(!hold&&(z.openLo||m>=z.lo)&&(z.openHi||m<z.hi))hold=s;var d=Math.abs(z.mid-m);if(d<nd){nd=d;near=s;}});
  return hold||near;}
function hvMatchSize(label,sizes,p){var ns=normSize(label,p);if(sizes.indexOf(ns)>=0)return ns;
  var r=hvParse(String(label).replace(/^BM[_\s]*/i,""));if(!r)return null;var SZ=hvSizes(p,sizes);return hvMapToSize(r.lo,r.hi,SZ,sizes);}

/* ---------- the ledger: HP, SF and floor per day and size ---------- */
function hvSfMap(p,src){var mk="sf|"+p+"|"+src;if(HV_MEMO[mk])return HV_MEMO[mk];
  var rows=filterRows(Object.assign({},S.f,{from:"",to:"",p:[p]})),m={};
  rows.forEach(function(r){var v=src==="f"?r.f:r.cdp;if(!v)return;var k=r.d+"|"+r.s;m[k]=(m[k]||0)+v/1000;});return (HV_MEMO[mk]=m);}
function hvLedger(p){var mk="lg|"+p;if(HV_MEMO[mk])return HV_MEMO[mk];
  var P=hvPlanGet(p),sizes=hvPlanSizes(p),sf=hvSfMap(p,P.sf||"cdp"),out=[],prev=null;
  P.weeks.slice().sort(function(a,b){return a.start<b.start?-1:a.start>b.start?1:0;}).forEach(function(w){
    var chained=!!(prev&&hvAddDays(prev.start,7)===w.start),open={},fl={},days=[];
    sizes.forEach(function(s){open[s]=chained?prev.close[s]:(+((w.open||{})[s])||0);fl[s]=open[s];});
    for(var i=0;i<7;i++){var d=hvAddDays(w.start,i),info=(w.days||{})[d]||{},hp={},sv={},floor={},any=false;
      sizes.forEach(function(s){var h=+((info.hp||{})[s])||0;if(h)any=true;hp[s]=h;sv[s]=sf[d+"|"+s]||0;fl[s]+=h-sv[s];floor[s]=fl[s];});
      days.push({d:d,info:info,hp:hp,sf:sv,floor:floor,harvest:any});}
    var x={w:w,start:w.start,chained:chained,open:open,days:days,close:Object.assign({},fl),sizes:sizes};out.push(x);prev=x;});
  return (HV_MEMO[mk]=out);}
function hvTotals(x,sizes){var t={};sizes.forEach(function(s){var hp=0,sf=0;x.days.forEach(function(d){hp+=d.hp[s];sf+=d.sf[s];});t[s]={hp:hp,sf:sf,open:x.open[s],close:x.close[s],vari:hp-sf+x.close[s],pct:hp?sf/hp:null};});return t;}
/* harvest plan KG for a date range: total, by size and by day (null when no HP in the range) */
function hvPlanKg(p,from,to){var mk="pk|"+p+"|"+from+"|"+to;if(HV_MEMO[mk]!==undefined)return HV_MEMO[mk];
  var kg=0,bySize={},byDay={},n=0;hvLedger(p).forEach(function(x){x.days.forEach(function(d){if((from&&d.d<from)||(to&&d.d>to)||!d.harvest)return;n++;
    Object.keys(d.hp).forEach(function(s){var v=d.hp[s]*1000;if(!v)return;kg+=v;bySize[s]=(bySize[s]||0)+v;byDay[d.d]=(byDay[d.d]||0)+v;});});});
  return (HV_MEMO[mk]=n?{kg:kg,bySize:bySize,byDay:byDay,days:n}:null);}
/* actual harvest for a date range, merged into the dashboard sizes */
function hvActStats(p,from,to,SZ,sizes,weight,cfg){var recs=S.hvAct.filter(function(r){return r.p===p&&(!from||r.d>=from)&&(!to||r.d<=to)&&r.kg>0;});if(!recs.length)return null;
  var kg=0,pcs=0,N=0,sx=0,bySize={},byDay={},parts=[],ins=0,a=cfg.abw-cfg.tol,b=cfg.abw+cfg.tol,unm=0;
  recs.forEach(function(r){kg+=r.kg;pcs+=r.pcs||0;byDay[r.d]=(byDay[r.d]||0)+r.kg;
    var s=hvMapToSize(r.lo,r.hi,SZ,sizes);if(s)bySize[s]=(bySize[s]||0)+r.kg;else unm+=r.kg;
    var lo=r.lo!=null?r.lo:r.hi,hi=r.hi!=null?r.hi:r.lo,m=r.pcs>0?r.kg*1000/r.pcs:(lo+hi)/2,w=Math.max(0,hi-lo),wt=weight==="kg"?r.kg:(r.pcs>0?r.pcs:r.kg*1000/m);
    N+=wt;sx+=wt*m;parts.push([wt,m,w]);ins+=r.kg*(w>0?Math.max(0,Math.min(b,hi)-Math.max(a,lo))/w:(m>=a&&m<=b?1:0));});
  var mu=N?sx/N:null,vr=0;parts.forEach(function(x){var d=x[1]-mu;vr+=x[0]*(d*d+x[2]*x[2]/12);});var sd=N?Math.sqrt(vr/N):null;
  // per pond / cage: ABW = weight ÷ pieces of its lots (KG-weighted midpoints when the ABW basis is KG)
  var ponds={},order=[];recs.forEach(function(r){var k=String(r.pond||r.lot||"(no pond)"),q=ponds[k];if(!q){q=ponds[k]={name:k,kg:0,pcs:0,w:0,sx:0,lots:{}};order.push(k);}q.kg+=r.kg;q.pcs+=r.pcs||0;q.lots[r.d+"|"+r.lot]=1;
    var lo=r.lo!=null?r.lo:r.hi,hi=r.hi!=null?r.hi:r.lo,m=r.pcs>0?r.kg*1000/r.pcs:(lo+hi)/2,wt=weight==="kg"?r.kg:(r.pcs>0?r.pcs:r.kg*1000/m);q.w+=wt;q.sx+=wt*m;});
  var byPond=order.map(function(k){var q=ponds[k];return {name:q.name,kg:q.kg,pcs:q.pcs,lots:Object.keys(q.lots).length,abw:q.w?q.sx/q.w:null};}).sort(function(a,b){return b.kg-a.kg;});
  return {kg:kg,pcs:pcs,abw:mu,sd:sd,cv:mu?sd/mu:null,inBand:kg?ins/kg:null,bySize:bySize,byDay:byDay,recs:recs,lots:uniq(recs.map(function(r){return r.d+"|"+r.lot;})).length,unmatchedKg:unm,byPond:byPond};}

/* ---------- Excel paste for a week ----------
   Size rows from the planning sheet: either 7 HP columns, Open floor + 7 HP, or the full layout
   (Open floor, then HP · SF · Floor for each day — SF and floor are recalculated). Cage / ABW rows too. */
function hvNum(c){var s=String(c==null?"":c).replace(/[,\s]/g,"");if(!s||s==="-"||s==="–")return NaN;var neg=/^\(.*\)$/.test(s);s=s.replace(/[()]/g,"");var v=parseFloat(s);return isFinite(v)?(neg?-v:v):NaN;}
function hvParsePaste(text,sizes,p){var res={open:{},hp:[{},{},{},{},{},{},{}],info:[{},{},{},{},{},{},{}],matched:0,unmatched:[]},order=0;
  String(text||"").split(/\r?\n/).forEach(function(line){if(!line.trim())return;var cells=line.split("\t");if(cells.length<2)cells=line.trim().split(/\s{2,}|;|,(?=\s*[-\d(])/);
    var lab=String(cells[0]==null?"":cells[0]).trim(),rest=cells.slice(1);if(lab!==""&&isFinite(hvNum(lab))){rest=cells;lab="";}
    while(rest.length&&String(rest[rest.length-1]).trim()==="")rest.pop();var L=lab.toLowerCase();
    if(/grand total|^total/.test(L))return;
    if(/^cage|^abw/.test(L)){var pos=rest.length>7?[0,3,6,9,12,15,18]:[0,1,2,3,4,5,6]; /* the sheet puts one value per day across HP · SF · Floor */pos.forEach(function(ix,k){var c=String(rest[ix]==null?"":rest[ix]).trim(),v=hvNum(c);if(!c)return;
        hvPasteCageCell(res.info[k],/^cage/.test(L)?"cage":"abw",c);});return;}
    var nums=rest.map(hvNum);if(!nums.some(isFinite))return;
    var s=lab?hvMatchSize(lab,sizes,p):sizes[order];order++;if(!s){res.unmatched.push(lab||"row "+order);return;}res.matched++;
    var n=rest.length,hp;
    if(n>=22){if(isFinite(nums[0]))res.open[s]=nums[0];hp=[0,1,2,3,4,5,6].map(function(k){return nums[1+3*k];});}
    else if(n>=8){if(isFinite(nums[0]))res.open[s]=nums[0];hp=nums.slice(1,8);}else hp=nums.slice(0,7);
    hp.forEach(function(v,k){if(isFinite(v))res.hp[k][s]=(res.hp[k][s]||0)+v;});});
  res.info.forEach(function(i){delete i._ai;});return res;}

/* ---------- actual harvest file (grading report) ---------- */
function hvIsActual(g){var h=((g&&g.headers)||[]).join("|").toLowerCase();return /piece/.test(h)&&/size/.test(h)&&/weight/.test(h)&&/(pond|lot|mean)/.test(h);}
function hvParseActual(g){var H=g.headers.map(function(h){return String(h||"").toLowerCase();}),ix=function(re){for(var i=0;i<H.length;i++)if(re.test(H[i]))return i;return -1;};
  var c={d:ix(/^date/),pond:ix(/pond/),lot:ix(/lot/),prod:ix(/product|item/),s:ix(/^size/),pcs:ix(/piece|pcs|qty/),kg:ix(/weight|kg/),mean:ix(/mean|avg|average/)};
  var recs=[],skip=0,cur={d:null,pond:"",lot:""},prods={};
  g.rows.forEach(function(r){var get=function(k){return c[k]>=0?r[c[k]]:null;},sz=get("s"),txt=r.map(function(x){return x==null?"":String(x);}).join(" ");
    if(c.d>=0&&get("d")!=null&&String(get("d")).trim()!==""){var iso=toISO(get("d"));if(iso)cur.d=iso;else if(/date/i.test(String(get("d"))))return;}
    if(c.pond>=0&&get("pond")!=null&&String(get("pond")).trim()&&!/pond/i.test(String(get("pond"))))cur.pond=String(get("pond")).trim();
    if(c.lot>=0&&get("lot")!=null&&String(get("lot")).trim()&&!/lot name/i.test(String(get("lot")))&&!/total/i.test(String(get("lot"))))cur.lot=String(get("lot")).trim();
    if(sz==null||String(sz).trim()===""||/^size$/i.test(String(sz).trim())||/total/i.test(txt))return;
    var rg=hvParse(sz),kg=hvNum(get("kg")),pcs=hvNum(get("pcs"));if(!rg||!isFinite(kg)||!cur.d){skip++;return;}
    if(rg.lo==null&&rg.hi!=null&&isFinite(pcs)&&pcs>0)rg.lo=Math.min(rg.hi,Math.round(kg*1000/pcs*0.8));
    if(get("prod"))prods[String(get("prod")).trim()]=1;
    recs.push({d:cur.d,pond:cur.pond,lot:cur.lot,s:String(sz).trim(),lo:rg.lo,hi:rg.hi,pcs:isFinite(pcs)?pcs:0,kg:kg});});
  return {recs:recs,skipped:skip,products:Object.keys(prods)};}
function hvReviewActual(g,next,fname){var x=hvParseActual(g);next=next||function(){};
  if(!x.recs.length){modal("Actual harvest — nothing found",'<div class="errline">No graded rows (Size, Pieces, Weight) were found in '+esc(fname||g.name||"this file")+'.</div>',[{label:"OK",pri:true,onClick:function(){next();}}],true);return;}
  var prods=uniq(PRODUCTS.concat(S.rows.map(function(r){return r.p;}))),def=(function(){var a=prods.filter(function(p){return hvProd(p).on;});return a[0]||"Lumora";})();
  var kg=x.recs.reduce(function(a,r){return a+r.kg;},0),pcs=x.recs.reduce(function(a,r){return a+r.pcs;},0),dates=uniq(x.recs.map(function(r){return r.d;})).sort(),lots=uniq(x.recs.map(function(r){return r.d+"|"+r.lot;})).length;
  function mapTable(p){var sizes=hvPlanSizes(p),SZ=hvSizes(p,sizes),m={};x.recs.forEach(function(r){var k=r.s,t=hvMapToSize(r.lo,r.hi,SZ,sizes)||"(no matching size)";m[k]=m[k]||{t:t,kg:0};m[k].kg+=r.kg;});
    return '<div class="tblwrap" style="max-height:34vh"><table class="mx"><thead><tr><th>Graded size</th><th style="text-align:left">Goes to dashboard size</th><th>KG</th></tr></thead><tbody>'+
      Object.keys(m).sort(function(a,b){var ra=hvParse(a)||{},rb=hvParse(b)||{};return (ra.lo||ra.hi||0)-(rb.lo||rb.hi||0);}).map(function(k){return '<tr><td>'+esc(k)+'</td><td style="text-align:left">'+esc(m[k].t)+'</td><td>'+fmtKg(m[k].kg)+'</td></tr>';}).join("")+'</tbody></table></div>';}
  var body='<div class="note-box"><b>'+esc(fname||g.name||"File")+'</b> — '+lots+' lot(s), '+dates.length+' day(s) ('+esc(dLabel(dates[0]))+(dates.length>1?' – '+esc(dLabel(dates[dates.length-1])):'')+'), '+fmtKg(kg)+' KG, '+fmtKg(pcs)+' pieces, ABW '+fmtG(pcs?kg*1000/pcs:null)+'.'+(x.skipped?' '+x.skipped+' row(s) skipped (no size, weight or date).':'')+'</div>'+
    '<div class="frow"><div class="fld"><label>Product</label><select id="haP">'+prods.map(function(p){return '<option'+(p===def?' selected':'')+'>'+esc(p)+'</option>';}).join("")+'</select></div>'+
    '<div class="fld"><label>Load as</label><select id="haM"><option value="add">Add — lots already loaded (same date and lot) are replaced</option><option value="replace">Replace all actual harvest of this product</option></select></div></div>'+
    '<div id="haMap">'+mapTable(def)+'</div><div class="vnote">Graded ranges are merged into the dashboard size that contains them (e.g. 1000/1200 and 1200/1400 → 1000g-1400g). Change the size ranges on Harvest Plan → Size ranges… if a mapping is wrong.</div>';
  var md=modal("Actual harvest received",body,[{label:"Cancel",onClick:function(){next();}},{label:"Load actual harvest",pri:true,onClick:function(back){var p=back.querySelector("#haP").value,mode=back.querySelector("#haM").value;
    var keys={};x.recs.forEach(function(r){keys[r.d+"|"+r.lot]=1;});
    S.hvAct=S.hvAct.filter(function(r){return r.p!==p||(mode==="add"&&!keys[r.d+"|"+r.lot]);}).concat(x.recs.map(function(r){return Object.assign({p:p},r);}));
    hvPersist("Load actual harvest",p+": "+lots+" lot(s), "+Math.round(kg)+" KG").then(function(){toast("Actual harvest loaded: "+lots+" lot(s), "+fmtKg(kg)+" KG.");renderPage(true);next();});}}],false);
  md.el.querySelector("#haP").addEventListener("change",function(e){md.el.querySelector("#haMap").innerHTML=mapTable(e.target.value);});}
/* the Data page upload recognises grading reports */
var _mapGeneric7=mapGeneric;mapGeneric=function(x,next){if(hvIsActual(x.g))return hvReviewActual(x.g,next,x.file&&x.file.name);return _mapGeneric7(x,next);};
function hvUploadActual(files){if(!can("import")){toast("Your role can't load data.",true);return;}
  readAllFiles(files).then(function(fs){var q=fs.slice();(function run(){var f=q.shift();if(!f)return;if(f.error){toast(f.name+": couldn't be read.",true);run();return;}
    try{var g=parseGeneric(f.name,f.bytes);hvReviewActual(g,run,f.name);}catch(e){toast(f.name+": "+((e&&e.message)||"couldn't be parsed."),true);run();}})();});}

/* ---------- Weekly plan tab ---------- */
function fmtMT(v,cls){if(v==null||!isFinite(v))return "";var r=Math.round(v),t=Math.abs(v)<1e-9?"0":(v<0?"("+Math.abs(r)+")":r.toLocaleString("en-US"));
  return '<span title="'+(Math.round(v*100)/100)+' MT"'+(v<-1e-9?' class="neg"':'')+'>'+t+'</span>';}
function hvWeekTable(p,x,edit){var sizes=x.sizes,T=hvTotals(x,sizes),dr=S.hv.draft,w=edit?dr:x.w,inp=function(attr,val,wd){return '<input type="number" step="0.1" '+attr+' value="'+(val==null||val===""?"":val)+'" style="width:'+(wd||58)+'px">';};
  var D=x.days,h='<div class="tblwrap hvwrap"><table class="hvw"><thead>';
  function info(lbl,key){return '<tr class="inf"><th class="lbl">'+lbl+'</th><th></th>'+D.map(function(d){var v=((edit?(w.days[d.d]||{}):d.info)||{})[key];
      return '<td colspan="3" class="'+(key==="note"&&v?"note":"")+'">'+(edit?(key==="note"?'<input type="text" data-inf="note" data-d="'+d.d+'" value="'+esc(v||"")+'" placeholder="e.g. Stocking" style="width:120px">':inp('data-inf="'+key+'" data-d="'+d.d+'"',v,70)):esc(v==null?"":String(v)))+'</td>';}).join("")+'<td colspan="4"></td></tr>';}
  h+=hvCageRows(D,edit,w);
  var mt=D.map(function(d){return sizes.reduce(function(a,s){return a+d.hp[s];},0);}),mtT=mt.reduce(function(a,b){return a+b;},0);
  h+='<tr class="inf"><th class="lbl">MT</th><th></th>'+mt.map(function(v){return '<td colspan="3">'+(v?fmtMT(v):"")+'</td>';}).join("")+'<td colspan="4"><b>'+fmtMT(mtT)+'</b></td></tr>'+info("Note","note");
  h+='<tr class="dh"><th class="lbl">Date</th><th class="fl">Open floor balance</th>'+D.map(function(d,k){return '<th colspan="2">'+esc(hvDayLong(d.d))+'</th><th class="fl">'+(k===6?"Closing floor balance":"Floor balance")+'</th>';}).join("")+'<th colspan="4">Total</th></tr>';
  h+='<tr class="sh"><th class="lbl">Size range</th><th class="fl">FLOOR</th>'+D.map(function(){return '<th class="hp">HP</th><th>SF</th><th class="fl">FLOOR</th>';}).join("")+'<th class="hp">HP</th><th>SF</th><th title="HP − SF + closing floor balance, as in the plan sheet">Variance (MT)</th><th title="SF ÷ HP">%</th></tr></thead><tbody>';
  sizes.forEach(function(s){var t=T[s];h+='<tr><td class="lbl">'+esc(s)+'</td><td class="fl">'+(edit&&!x.chained?inp('data-open="'+esc(s)+'"',(w.open||{})[s]):fmtMT(t.open))+'</td>'+
    D.map(function(d){var hv=edit?((w.days[d.d]||{}).hp||{})[s]:null;return '<td class="hp'+(d.harvest||edit?'':' off')+'">'+(edit?inp('data-hpd="'+d.d+'" data-hps="'+esc(s)+'"',hv):(d.harvest?fmtMT(d.hp[s]):""))+'</td><td>'+fmtMT(d.sf[s])+'</td><td class="fl">'+fmtMT(d.floor[s])+'</td>';}).join("")+
    '<td class="hp">'+fmtMT(t.hp)+'</td><td>'+fmtMT(t.sf)+'</td><td>'+fmtMT(t.vari)+'</td><td>'+fmtPct(t.pct)+'</td></tr>';});
  var tot=function(f){return sizes.reduce(function(a,s){return a+f(s);},0);},thp=tot(function(s){return T[s].hp;}),tsf=tot(function(s){return T[s].sf;}),tcl=tot(function(s){return T[s].close;});
  h+='<tr class="tot"><td class="lbl">Grand total</td><td class="fl">'+fmtMT(tot(function(s){return T[s].open;}))+'</td>'+D.map(function(d){var a=tot(function(s){return d.hp[s];}),b=tot(function(s){return d.sf[s];}),c=tot(function(s){return d.floor[s];});
    return '<td class="hp">'+(d.harvest?fmtMT(a):"-")+'</td><td>'+fmtMT(b)+'</td><td class="fl">'+fmtMT(c)+'</td>';}).join("")+'<td class="hp">'+fmtMT(thp)+'</td><td>'+fmtMT(tsf)+'</td><td>'+fmtMT(thp-tsf+tcl)+'</td><td>'+fmtPct(thp?tsf/thp:null)+'</td></tr></tbody></table></div>';
  var abwW=D.reduce(function(a,d){var m=sizes.reduce(function(q,s){return q+d.hp[s];},0),v=hvDayAbw(d.info);return v&&m?[a[0]+v*m,a[1]+m]:a;},[0,0]);
  return {html:h,thp:thp,tsf:tsf,close:tcl,abw:abwW[1]?abwW[0]/abwW[1]:null};}
function hvMonthTable(p,L,month){var sizes=L.length?L[0].sizes:hvPlanSizes(p),flat=[];L.forEach(function(x){x.days.forEach(function(d){flat.push({x:x,d:d});});});
  var md=flat.filter(function(f){return f.d.d.slice(0,7)===month;});if(!md.length)return emptyBox("No planned weeks in this month.");
  var segs=[],cur=null;md.forEach(function(f){if(!cur||cur.x!==f.x){cur={x:f.x,days:[]};segs.push(cur);}cur.days.push(f.d);});
  var first=md[0].d,last=md[md.length-1].d,open={},close={};sizes.forEach(function(s){open[s]=first.floor[s]-first.hp[s]+first.sf[s];close[s]=last.floor[s];});
  var h='<div class="tblwrap hvwrap"><table class="hvw"><thead><tr class="dh"><th class="lbl">Week</th><th class="fl">Open floor balance</th>'+segs.map(function(g){return '<th colspan="2">'+esc(dLabel(g.days[0].d))+' – '+esc(dLabel(g.days[g.days.length-1].d))+'</th><th class="fl">Floor balance</th>';}).join("")+'<th colspan="4">Month total</th></tr>'+
    '<tr class="sh"><th class="lbl">Size range</th><th class="fl">FLOOR</th>'+segs.map(function(){return '<th class="hp">HP</th><th>SF</th><th class="fl">FLOOR</th>';}).join("")+'<th class="hp">HP</th><th>SF</th><th>Variance (MT)</th><th>%</th></tr></thead><tbody>';
  var colT=segs.map(function(){return {hp:0,sf:0,fl:0};}),G={hp:0,sf:0,op:0,cl:0};
  sizes.forEach(function(s){var HP=0,SF=0;h+='<tr><td class="lbl">'+esc(s)+'</td><td class="fl">'+fmtMT(open[s])+'</td>'+segs.map(function(g,k){var a=0,b=0;g.days.forEach(function(d){a+=d.hp[s];b+=d.sf[s];});HP+=a;SF+=b;var f=g.days[g.days.length-1].floor[s];colT[k].hp+=a;colT[k].sf+=b;colT[k].fl+=f;
      return '<td class="hp">'+fmtMT(a)+'</td><td>'+fmtMT(b)+'</td><td class="fl">'+fmtMT(f)+'</td>';}).join("")+'<td class="hp">'+fmtMT(HP)+'</td><td>'+fmtMT(SF)+'</td><td>'+fmtMT(HP-SF+close[s])+'</td><td>'+fmtPct(HP?SF/HP:null)+'</td></tr>';
    G.hp+=HP;G.sf+=SF;G.op+=open[s];G.cl+=close[s];});
  h+='<tr class="tot"><td class="lbl">Grand total</td><td class="fl">'+fmtMT(G.op)+'</td>'+colT.map(function(c){return '<td class="hp">'+fmtMT(c.hp)+'</td><td>'+fmtMT(c.sf)+'</td><td class="fl">'+fmtMT(c.fl)+'</td>';}).join("")+'<td class="hp">'+fmtMT(G.hp)+'</td><td>'+fmtMT(G.sf)+'</td><td>'+fmtMT(G.hp-G.sf+G.cl)+'</td><td>'+fmtPct(G.hp?G.sf/G.hp:null)+'</td></tr></tbody></table></div>';
  return h+'<div class="vnote">Closing floor balance at the end of the month: <b>'+fmtMT(G.cl)+' MT</b>.</div>';}
function hvPlanTab(el,sl,act){var canEdit=can("import"),h="";
  if(!act.length){el.innerHTML=visual(12,"Weekly harvest plan","",emptyBox("Tick a product under <b>Activate for</b>."),"");return;}
  act.forEach(function(p){var P=hvPlanGet(p),L=hvLedger(p),months=uniq([].concat.apply([],L.map(function(x){return x.days.map(function(d){return d.d.slice(0,7);});}))).sort(),ed=S.hv.edit;
    var top='<div class="frow" data-html2canvas-ignore="true" style="align-items:flex-end"><div class="fld"><label>SF (sales forecast) from</label><select data-hvsf="'+esc(p)+'"'+(canEdit?'':' disabled')+'><option value="cdp"'+(P.sf!=="f"?' selected':'')+'>CDP</option><option value="f"'+(P.sf==="f"?' selected':'')+'>Daily FC</option></select></div>'+
      (canEdit?'<button class="btn" type="button" data-hvweeks="'+esc(p)+'">Upload / paste several weeks…</button><button class="btn pri" type="button" data-hvadd="'+esc(p)+'">+ Add week'+(L.length?" ("+esc(dLabel(hvAddDays(L[L.length-1].start,7)))+")":"")+'</button><div class="fld"><label>or start a week on</label><input type="date" data-hvaddd="'+esc(p)+'"></div>':'')+'</div>';
    h+=visual(12,p+" — weekly harvest plan (Saturday → Friday)",L.length?dLabel(L[0].start)+" – "+dLabel(hvAddDays(L[L.length-1].start,6)):"",top+(L.length?"":emptyBox("No weeks yet."+(canEdit?" Press <b>+ Add week</b>, then type or paste the HP for each size and day.":""))),
      note("HP = harvest plan (MT). SF = "+(P.sf==="f"?"Daily FC":"CDP")+" for that day and size, in MT, following the slicers except dates. Floor = previous floor + HP − SF; a week that follows the previous one takes its closing floor as the opening."));
    L.forEach(function(x){var editing=ed&&ed.p===p&&ed.start===x.start,W=hvWeekTable(p,x,editing);
      var btns='<div class="frow" data-html2canvas-ignore="true" style="margin:0 0 6px">'+(canEdit?(editing?'<button class="btn pri" type="button" data-hvsave>Save week</button><button class="btn" type="button" data-hvpaste>Paste from Excel…</button><button class="btn" type="button" data-hvcancel>Cancel</button>':
        '<button class="btn" type="button" data-hvedit="'+esc(p)+'|'+x.start+'">Edit</button><button class="btn danger" type="button" data-hvdel="'+esc(p)+'|'+x.start+'">Remove week</button>'):'')+'</div>';
      h+=visual(12,"HP "+dLabel(x.start)+" – "+dLabel(hvAddDays(x.start,6)),(x.chained?"Opening floor = previous week's closing":"Opening floor typed")+" · HP "+fmtKg(W.thp)+" MT · SF "+fmtKg(W.tsf)+" MT",btns+W.html,
        note("Closing floor balance "+fmtKg(W.close)+" MT."+(W.abw?" Planned ABW (MT-weighted) "+W.abw.toFixed(2)+" kg.":"")+(editing&&x.chained?" The opening floor comes from the previous week.":"")));});
    if(months.length){var mo=months.indexOf(S.hv.month)>=0?S.hv.month:months[0];
      h+=visual(12,p+" — month view","",'<div class="frow" data-html2canvas-ignore="true"><div class="fld"><label>Month</label><select data-hvmonth>'+months.map(function(m){return '<option value="'+m+'"'+(m===mo?' selected':'')+'>'+esc(new Date(m+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"}))+'</option>';}).join("")+'</select></div></div>'+hvMonthTable(p,L,mo),
        note("The weeks stitched together for the month: days outside the month are left out, the opening floor is the balance the day before the month starts."));}});
  el.innerHTML='<div class="grid">'+h+'</div>';
  el.querySelectorAll("[data-hvsf]").forEach(function(s){s.addEventListener("change",function(){hvPlanOf(s.getAttribute("data-hvsf")).sf=s.value;hvPersist("Harvest plan","SF source "+s.value).then(function(){renderPage(true);});});});
  el.querySelectorAll("[data-hvadd]").forEach(function(b){b.addEventListener("click",function(){var p=b.getAttribute("data-hvadd"),L=hvLedger(p),st=L.length?hvAddDays(L[L.length-1].start,7):hvSaturday(sl.from||new Date().toISOString().slice(0,10));hvAddWeek(p,st);});});
  el.querySelectorAll("[data-hvaddd]").forEach(function(i){i.addEventListener("change",function(){if(i.value)hvAddWeek(i.getAttribute("data-hvaddd"),hvSaturday(i.value));});});
  el.querySelectorAll("[data-hvedit]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-hvedit").split("|"),w=hvPlanGet(k[0]).weeks.filter(function(x){return x.start===k[1];})[0];
    S.hv.edit={p:k[0],start:k[1]};S.hv.draft=JSON.parse(JSON.stringify(w));if(!S.hv.draft.days)S.hv.draft.days={};if(!S.hv.draft.open)S.hv.draft.open={};renderPage(true);});});
  el.querySelectorAll("[data-hvdel]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-hvdel").split("|");if(!confirm("Remove the week starting "+dLabel(k[1])+"?"))return;
    var P=hvPlanOf(k[0]);P.weeks=P.weeks.filter(function(x){return x.start!==k[1];});hvPersist("Harvest plan","removed week "+k[1]).then(function(){renderPage(true);});});});
  var dr=S.hv.draft;if(S.hv.edit&&dr){
    el.querySelectorAll("[data-hpd]").forEach(function(i){i.addEventListener("input",function(){var d=i.getAttribute("data-hpd"),s=i.getAttribute("data-hps"),day=dr.days[d]||(dr.days[d]={});day.hp=day.hp||{};var v=parseFloat(i.value);if(isFinite(v))day.hp[s]=v;else delete day.hp[s];});});
    el.querySelectorAll("[data-inf]").forEach(function(i){i.addEventListener("input",function(){var d=i.getAttribute("data-d"),k=i.getAttribute("data-inf"),day=dr.days[d]||(dr.days[d]={});var v=k==="note"||k==="cage"?i.value.trim():parseFloat(i.value);if(v===""||v==null||(typeof v==="number"&&!isFinite(v)))delete day[k];else day[k]=v;});});
    hvWireCageRows(el,dr);
    el.querySelectorAll("[data-open]").forEach(function(i){i.addEventListener("input",function(){var v=parseFloat(i.value);if(isFinite(v))dr.open[i.getAttribute("data-open")]=v;else delete dr.open[i.getAttribute("data-open")];});});
    var sv=el.querySelector("[data-hvsave]");if(sv)sv.addEventListener("click",function(){var e=S.hv.edit,P=hvPlanOf(e.p);Object.keys(dr.days).forEach(function(d){var x=dr.days[d];if(x.hp&&!Object.keys(x.hp).length)delete x.hp;if(!Object.keys(x).length)delete dr.days[d];});
      P.weeks=P.weeks.map(function(w){return w.start===e.start?dr:w;});S.hv.edit=null;S.hv.draft=null;hvPersist("Harvest plan","saved week "+e.start).then(function(){toast("Week saved.");renderPage(true);});});
    var cc=el.querySelector("[data-hvcancel]");if(cc)cc.addEventListener("click",function(){S.hv.edit=null;S.hv.draft=null;renderPage(true);});
    var ps=el.querySelector("[data-hvpaste]");if(ps)ps.addEventListener("click",function(){var e=S.hv.edit,sizes=hvPlanSizes(e.p);
      modal("Paste the week from Excel",'<div class="vnote" style="margin-top:0">Copy the size rows of the week from your planning sheet and paste them here. Accepted: <b>7 HP columns</b> (Saturday → Friday), <b>Open floor + 7 HP</b>, or the <b>full layout</b> (Open floor, then HP · SF · Floor for each day — SF and floor are recalculated from '+(hvPlanGet(e.p).sf==="f"?"Daily FC":"CDP")+'). Include the size label in the first column, or paste the rows in this order: '+esc(sizes.join(", "))+'. Cage and ABW rows are read too — several Cage / ABW rows, or “316 / 204” in one cell, give several cages on the same day.</div><textarea id="hvPasteT" rows="10" style="width:100%;font-family:monospace;font-size:12px"></textarea><div class="errline" id="hvPasteE"></div>',
        [{label:"Cancel"},{label:"Use these numbers",pri:true,onClick:function(back){var r=hvParsePaste(back.querySelector("#hvPasteT").value,sizes,e.p);
          if(!r.matched){back.querySelector("#hvPasteE").textContent="No size rows with numbers were recognised.";return false;}
          for(var k=0;k<7;k++){var d=hvAddDays(e.start,k),day=dr.days[d]||(dr.days[d]={});if(Object.keys(r.hp[k]).length)day.hp=r.hp[k];if(r.info[k].cages){delete day.cage;delete day.abw;}Object.assign(day,r.info[k]);}
          if(Object.keys(r.open).length)dr.open=Object.assign(dr.open||{},r.open);toast(r.matched+" size row(s) read"+(r.unmatched.length?"; not matched: "+r.unmatched.join(", "):"")+". Check, then Save week.");renderPage(true);}}],false);});}
  el.querySelectorAll("[data-hvmonth]").forEach(function(s){s.addEventListener("change",function(){S.hv.month=s.value;renderPage(true);});});
  el.querySelectorAll("[data-hvweeks]").forEach(function(b){b.addEventListener("click",function(){hvMultiWeek(b.getAttribute("data-hvweeks"),sl);});});}
function hvAddWeek(p,start){var P=hvPlanOf(p);if(P.weeks.some(function(w){return w.start===start;})){toast("That week is already in the plan.",true);return;}
  P.weeks.push({start:start,open:{},days:{}});P.weeks.sort(function(a,b){return a.start<b.start?-1:1;});S.hv.edit={p:p,start:start};S.hv.draft={start:start,open:{},days:{}};
  hvPersist("Harvest plan","added week "+start).then(function(){renderPage(true);});}

/* ---------- Actual harvest tab ---------- */
function hvActualTab(el,sl,act){var canEdit=can("import"),h="";
  var up=canEdit?'<div class="frow" data-html2canvas-ignore="true"><label class="btn pri" style="cursor:pointer">Upload grading report (CSV / Excel)<input type="file" id="hvActIn" accept=".csv,.txt,.xlsx,.xls,.xlsm" multiple style="display:none"></label><span class="vnote" style="margin:0">Date, Pond Code, Lot Name, Product, Size, Pieces, Weight (kg), Mean (kg) — the report layout with a block per lot works as it is. It can also be dropped on the Data page.</span></div>':'';
  h+=visual(12,"Actual harvest received","",up+(S.hvAct.length?"":emptyBox("No actual harvest loaded yet.")),note("Each graded range is merged into the dashboard size that contains it (1000/1200 + 1200/1400 → 1000g-1400g). ABW = weight ÷ pieces."));
  act.forEach(function(p){var recs=S.hvAct.filter(function(r){return r.p===p;});if(!recs.length)return;var sizes=hvPlanSizes(p),SZ=hvSizes(p,sizes),lots={};
    recs.forEach(function(r){var k=r.d+"|"+r.lot;var L=lots[k]||(lots[k]={d:r.d,pond:r.pond,lot:r.lot,kg:0,pcs:0,by:{}});L.kg+=r.kg;L.pcs+=r.pcs;var s=hvMapToSize(r.lo,r.hi,SZ,sizes)||"(none)";L.by[s]=(L.by[s]||0)+r.kg;});
    var K=Object.keys(lots).sort(),inR=recs.filter(function(r){return r.d>=sl.from&&r.d<=sl.to;}),st=hvActStats(p,"","",SZ,sizes,hvCfg().weight,hvProd(p));
    var t='<div class="tblwrap"><table class="mx"><thead><tr><th>Date</th><th style="text-align:left">Pond</th><th style="text-align:left">Lot</th><th>Pieces</th><th>Weight KG</th><th>ABW</th>'+sizes.map(function(s){return '<th>'+esc(s)+'</th>';}).join("")+(canEdit?'<th></th>':'')+'</tr></thead><tbody>'+
      K.map(function(k){var L=lots[k];return '<tr><td>'+esc(dLabel(L.d))+'</td><td style="text-align:left">'+esc(L.pond)+'</td><td style="text-align:left">'+esc(L.lot)+'</td><td>'+fmtKg(L.pcs)+'</td><td>'+fmtKg(L.kg)+'</td><td>'+fmtG(L.pcs?L.kg*1000/L.pcs:null)+'</td>'+sizes.map(function(s){return '<td>'+(L.by[s]?fmtKg(L.by[s]):"")+'</td>';}).join("")+(canEdit?'<td><button class="btn" type="button" data-hvrm="'+esc(p+"|"+k)+'" title="Remove this lot">×</button></td>':'')+'</tr>';}).join("")+
      '<tr class="tot"><td>Total</td><td></td><td>'+K.length+' lot(s)</td><td>'+fmtKg(st.pcs)+'</td><td>'+fmtKg(st.kg)+'</td><td>'+fmtG(st.pcs?st.kg*1000/st.pcs:null)+'</td>'+sizes.map(function(s){return '<td>'+(st.bySize[s]?fmtKg(st.bySize[s]):"")+'</td>';}).join("")+(canEdit?'<td></td>':'')+'</tr></tbody></table></div>';
    h+=visual(12,p+" — actual harvest by lot and size",dLabel(recs.reduce(function(a,r){return r.d<a?r.d:a;},"9"))+" – "+dLabel(recs.reduce(function(a,r){return r.d>a?r.d:a;},"")),
      (canEdit?'<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:6px"><button class="btn danger" type="button" data-hvrmall="'+esc(p)+'">Remove all actual harvest of '+esc(p)+'</button></div>':'')+t,
      note(inR.length+" of "+recs.length+" graded rows fall in the selected dates and are used on the KPI tab. CV of all lots "+fmtPct(st.cv,1)+"."));});
  el.innerHTML='<div class="grid">'+h+'</div>';
  var fi=document.getElementById("hvActIn");if(fi)fi.addEventListener("change",function(){hvUploadActual(fi.files);fi.value="";});
  el.querySelectorAll("[data-hvrm]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-hvrm").split("|");S.hvAct=S.hvAct.filter(function(r){return !(r.p===k[0]&&r.d===k[1]&&r.lot===k.slice(2).join("|"));});hvPersist("Remove actual harvest",k.join(" ")).then(function(){renderPage(true);});});});
  el.querySelectorAll("[data-hvrmall]").forEach(function(b){b.addEventListener("click",function(){var p=b.getAttribute("data-hvrmall");if(!confirm("Remove all actual harvest of "+p+"?"))return;S.hvAct=S.hvAct.filter(function(r){return r.p!==p;});hvPersist("Remove actual harvest",p+" (all)").then(function(){renderPage(true);});});});}
