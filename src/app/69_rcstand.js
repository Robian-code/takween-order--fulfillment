/* ================= Fulfillment 360° — the daily stand-up (45 seconds) and the orders that missed =================
   For the daily meeting, at the top of the 360° page (and as a slide in the deck):
   · The script, filled in from the data for "yesterday" — the latest day with a Daily FC up to the end of the dates:
       "Yesterday, we hit [X]% fulfillment on sales dispatches, leaving a [Y]% fulfillment delta due to [top reason]. Today,
        my priority is [recovery action] and coordinating with [team] to keep today's schedule on track. [Blockers],
        though I need a quick sync with [name / team] right after this call."
     X = that day's Fulfillment (the KPI, v1.28 — one meaning of "fulfillment" across the dashboard); Y = 100 − X, the
     Fulfillment delta, with its shortfall (KG, orders) and oversupply, split MECE in the panel at the top of the page;
     the top reason is the largest reason codes of that shortfall; the priority is the recovery action for it. Every field can be changed;
     Copy puts the text on the clipboard; Save keeps it for that day.
   · Top 10 orders on the Daily FC not on time in full (the order view, the OTIF gap) — the day or the month to date, by
     volume (OTIF gap KG) or by % (lowest on time in full first), in the 360° groups: quality change, size change, category
     change, dispatch delay, short, nothing dispatched. Each order takes an action, an owner and a status; orders can be added by hand.
   Storage: Editors and Admins save into the dashboard data (encrypted, saved into the file);
   other users keep their notes in this browser. Not part of a limited user's copy.                                   */
var SU_GRP=[["quality","Quality change",["quality"]],["size","Size change",["size"]],["cat","Category change",["cat"]],["late","Dispatch delay",["late"]],["short","Short (part not sent)",["short"]],["none","Nothing dispatched",["none"]]];
var SU_REASON={quality:"quality changes at grading (the size was there in another grade)",size:"size variation between harvest / grading and the sizes ordered",cat:"fresh / frozen swaps when stock was short",late:"late dispatch — transport and loading delays",short:"short picks against stock allocation",none:"stock-outs — orders not dispatched at all"};
var SU_PRIORITY={quality:"checking grade allocation before loading and re-sending the right grade",size:"aligning grading with the sizes ordered and agreeing substitutions before dispatch",cat:"confirming fresh / frozen with the customers before loading",late:"loading yesterday's delayed orders first as top-priority loads",short:"clearing yesterday's short orders as top-priority loads",none:"clearing the backlogged orders as top-priority loads"};
var SU_STATUS=[["open","Open"],["doing","In progress"],["done","Done"]];
/* reason codes — why an order missed, in the words used on the floor; each family gets its own list, suggested from
   the 360° group, and can be changed per order (the change is saved with the actions) */
var SU_RC=[["transport","Transport"],["notavail","Not available"],["qc","Awaiting QC release"],["notprod","Not yet produced"],["qualchg","Quality change"],["sizechg","Size change"],["catchg","Category change"],["notdisp","Backlog / Not dispatched"],["dispdelay","Delay in dispatch (timing)"],["other","Other"]];
var SU_RC_FAM=[["fz","Frozen",["transport","notavail","qc","notprod","other"]],["cp","Consumer Pack",["transport","notavail","qc","notprod","other"]],["fs","Fresh orvex",["qualchg","notdisp","dispdelay","other"]],["fo","Fresh lumora",["dispdelay","notdisp","sizechg","transport","notavail","other"]]];
var SU_RC_PRI={transport:"rebooking transport and loading the delayed frozen orders first",notavail:"confirming stock and allocating the balance before loading",qc:"chasing the QC release of the held stock",notprod:"agreeing the production plan for the orders not yet produced",qualchg:"checking grade allocation before loading and re-sending the right grade",sizechg:"aligning grading with the sizes ordered and agreeing substitutions before dispatch",catchg:"confirming fresh / frozen with the customers before loading",notdisp:"clearing the backlogged orders as top-priority loads",dispdelay:"loading yesterday's delayed orders first as top-priority loads",other:"clearing the backlogged orders as top-priority loads"};
/* custom reason codes — added by hand when the list has no fit; kept with the stand-up notes ({k:"c…", n:name}) */
var _suCodes=null;function suCodes(){if(!_suCodes){var st=suStore();_suCodes=(st&&st.codes)||[];}return _suCodes;}
function suCodeName(k,codes){var c=(codes||suCodes()).filter(function(x){return x.k===k;})[0];return c?c.n:"";}
function suRcName(k){var x=SU_RC.filter(function(r){return r[0]===k;})[0];return x?x[1]:suCodeName(k);}
function suRcPri(k){return SU_RC_PRI[k]||(suRcName(k)?"clearing the orders held up by "+suRcName(k).toLowerCase()+" first":"clearing the backlogged orders as top-priority loads");}
/* a new custom code, or the existing one with the same name (built-in or custom, any case) */
function suRcFind(st,name){name=String(name||"").replace(/\s+/g," ").trim().slice(0,60);if(!name)return "";var l=name.toLowerCase(),b=SU_RC.filter(function(r){return r[1].toLowerCase()===l;})[0];if(b)return b[0];
  st.codes=st.codes||[];var c=st.codes.filter(function(x){return x.n.toLowerCase()===l;})[0];if(c)return c.k;if(st.codes.length>=100)return "";
  var k="c"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);st.codes.push({k:k,n:name});_suCodes=null;return k;}
function suRcFam(o){return o.c==="Fresh"?(o.p==="Orvex"?"fs":"fo"):o.c==="Consumer Pack"?"cp":"fz";}
function suRcFamName(f){return (SU_RC_FAM.filter(function(x){return x[0]===f;})[0]||["","—"])[1];}
function suRcDef(o){var f=suRcFam(o),g=o.grp;if(f==="fz"||f==="cp")return g==="late"?"transport":"notavail";
  if(f==="fs")return g==="quality"||g==="size"?"qualchg":g==="late"?"dispdelay":"notdisp";
  return g==="late"?"dispdelay":g==="size"||g==="quality"?"sizechg":g==="cat"?"notavail":"notdisp";}
function suRcOk(k,codes){return typeof k==="string"&&(SU_RC.some(function(r){return r[0]===k;})||(codes||suCodes()).some(function(x){return x.k===k;}))?k:"";}
function suRc(o,notes){var n=(notes||{})[o.key]||{},k=suRcOk(n.rc)||(o.manual?suRcOk(o.rc):"");return {k:k||suRcDef(o),sug:!k};}
/* the delta by reason code: every order not fulfilled in the dates, by family and code, in KG and % */
function suRcSum(rows,notes,fc){var by={};rows.forEach(function(o){if(!(o.miss>0))return;var f=suRcFam(o),r=suRc(o,notes),k=f+"|"+r.k,x=by[k];if(!x)x=by[k]={fam:f,k:r.k,kg:0,n:0};x.kg+=o.miss;x.n++;});
  var L=Object.keys(by).map(function(k){return by[k];}),tot=sum(L,function(x){return x.kg;});L.forEach(function(x){x.pct=fc?x.kg/fc:null;x.share=tot?x.kg/tot:null;});
  L.sort(function(a,b){return b.kg-a.kg;});return L;}
function suRcText(L){return L.slice(0,2).map(function(x){return suRcName(x.k).toLowerCase()+" on "+suRcFamName(x.fam).toLowerCase()+" ("+fmtKg(x.kg)+" KG, "+fmtPct(x.pct,1)+")";}).join(" and ");}
function suCanEdit(){return can("import")&&!S.scope;} // can() already keeps everyone but Admins out under the read-only lock
/* restore-safe: whatever a file or this browser holds is rebuilt field by field — known keys only, strings and numbers
   only, no __proto__ / constructor / prototype, bounded sizes — so a tampered file cannot crash the page or pollute */
var SU_BAD=/^(__proto__|constructor|prototype)$/;
function suStr(v,n){return v==null?"":String(v).slice(0,n||300);}
function suNum(v){var x=+v;return isFinite(x)&&x>=0&&x<=1e9?x:0;}
function suClean(o){var out={days:{},manual:[],notes:{},codes:[]};if(!o||typeof o!=="object")return out;
  if(Array.isArray(o.codes))o.codes.slice(0,1000).forEach(function(c){if(out.codes.length>=100||!c||typeof c!=="object"||typeof c.k!=="string"||typeof c.n!=="string")return;var k=suStr(c.k,32).replace(/[^\w-]/g,""),n=suStr(c.n,60).replace(/\s+/g," ").trim();
    if(!/^c\w/.test(k)||SU_BAD.test(k)||!n||out.codes.some(function(x){return x.k===k||x.n.toLowerCase()===n.toLowerCase();})||SU_RC.some(function(r){return r[1].toLowerCase()===n.toLowerCase();}))return;out.codes.push({k:k,n:n});});
  if(o.days&&typeof o.days==="object")Object.keys(o.days).slice(0,2000).forEach(function(k){var d=o.days[k];if(SU_BAD.test(k)||!/^\d{4}-\d\d-\d\d$/.test(k)||!d||typeof d!=="object")return;out.days[k]={reason:suStr(d.reason),priority:suStr(d.priority),team:suStr(d.team,120),sync:suStr(d.sync,120),blockers:suStr(d.blockers),at:suStr(d.at,40),by:suStr(d.by,80)};});
  if(Array.isArray(o.manual))o.manual.slice(0,2000).forEach(function(m){if(!m||typeof m!=="object"||!/^\d{4}-\d\d-\d\d$/.test(String(m.d||"")))return;var g=SU_GRP.some(function(x){return x[0]===m.grp;})?m.grp:"";
    out.manual.push({id:suStr(m.id,40).replace(/[^\w-]/g,"")||("M"+out.manual.length),d:String(m.d),cust:suStr(m.cust,160),p:suStr(m.p,40),c:suStr(m.c,40),s:suStr(m.s,40),fp:suStr(m.fp,40),sku:suStr(m.sku,40),ord:suNum(m.ord),ful:suNum(m.ful),grp:g,note:suStr(m.note),rc:suRcOk(m.rc,out.codes),by:suStr(m.by,80),at:suStr(m.at,40)});});
  if(o.notes&&typeof o.notes==="object")Object.keys(o.notes).slice(0,20000).forEach(function(k){var n=o.notes[k];if(SU_BAD.test(k)||k.length>400||!n||typeof n!=="object")return;out.notes[k]={action:suStr(n.action),owner:suStr(n.owner,80),status:SU_STATUS.some(function(x){return x[0]===n.status;})?n.status:"open",rc:suRcOk(n.rc,out.codes)};if(n.sub&&typeof SU_SUB!=="undefined"&&SU_SUB.some(function(x){return x[0]===n.sub;}))out.notes[k].sub=n.sub; /* v2.0: an off-forecast line's sub-code */});
  return out;}
function suState(){if(!S.standup||typeof S.standup!=="object"||!S.standup.days||!Array.isArray(S.standup.manual)||!S.standup.notes||!Array.isArray(S.standup.codes))S.standup=suClean(S.standup);return S.standup;}
/* where this user's notes live: the dashboard data for editors. Everyone who cannot write the file — a Viewer, an Editor
   under the read-only lock or with a scoped copy — reads the file's notes and codes with this browser's own on top, and this
   browser keeps only what differs from the file plus what it removed ("gone"). So a code the Admin saves in the file reaches
   every Viewer, and the Admin's management preview shows the same reason codes a Viewer sees (v1.29.1).                    */
function suHas(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
function suOver(a,b){var r={};Object.keys(a||{}).forEach(function(k){r[k]=a[k];});if(b&&typeof b==="object"&&!Array.isArray(b))Object.keys(b).forEach(function(k){if(!SU_BAD.test(k))r[k]=b[k];});return r;}
var _suM=null; // the merged view, kept until the file data or this browser's copy changes
function suStore(){if(suCanEdit())return suState();var F=suState(),raw=null;try{raw=localStorage.getItem("of_standup");}catch(e){}
  if(_suM&&_suM.F===F&&_suM.raw===raw)return _suM.st;
  var o=null;try{o=raw?JSON.parse(raw):null;}catch(e){}if(!o||typeof o!=="object"||Array.isArray(o))o={};
  var g=o.gone&&typeof o.gone==="object"?o.gone:{},gl=function(a){return Array.isArray(a)?a.slice(0,20000).filter(function(x){return typeof x==="string"&&x.length<=400&&!SU_BAD.test(x);}):[];},
    lm=Array.isArray(o.manual)?o.manual.slice(0,2000):[],lid={},gm=gl(g.manual),gc=gl(g.codes),own=Array.isArray(o.codes)?o.codes.slice(0,100):[],to={},
    fk=function(c){var n=c&&typeof c.n==="string"?c.n.replace(/\s+/g," ").trim().toLowerCase():"",f=n&&F.codes.filter(function(x){return x.n.toLowerCase()===n;})[0];return f&&f.k!==c.k?f.k:"";};
  lm.forEach(function(m){if(m&&typeof m.id==="string")lid[m.id]=1;});
  own=own.filter(function(c){var k=fk(c);if(k&&typeof c.k==="string")to[c.k]=k;return !k;}); // an own code named like one in the file is that code
  var rk=function(x){return x&&typeof x==="object"&&typeof x.rc==="string"&&suHas(to,x.rc)?Object.assign({},x,{rc:to[x.rc]}):x;},ln={};
  if(o.notes&&typeof o.notes==="object")Object.keys(o.notes).forEach(function(k){if(!SU_BAD.test(k))ln[k]=rk(o.notes[k]);});
  var st=suClean({codes:F.codes.filter(function(c){return gc.indexOf(c.k)<0;}).concat(own),days:suOver(F.days,o.days),notes:suOver(F.notes,ln),
      manual:F.manual.filter(function(m){return gm.indexOf(m.id)<0&&!suHas(lid,m.id);}).concat(lm.map(rk))});
  gl(g.days).forEach(function(k){delete st.days[k];});gl(g.notes).forEach(function(k){delete st.notes[k];});
  _suM={F:F,raw:raw,st:st};return st;}
/* what this browser keeps for a user who cannot write the file: what differs from the file, and what was removed from it —
   both sides in suClean's shape (the panel builds notes in its own key order, and an editor's save keeps them as built),
   so a note nobody changed is never a difference */
function suDiff(st,F){st=suClean(st);F=suClean(F);var same=function(a,b){return JSON.stringify(a)===JSON.stringify(b);},o={days:{},notes:{},manual:[],codes:[],gone:{days:[],notes:[],manual:[],codes:[]}};
  ["days","notes"].forEach(function(t){Object.keys(st[t]).forEach(function(k){if(!suHas(F[t],k)||!same(st[t][k],F[t][k]))o[t][k]=st[t][k];});Object.keys(F[t]).forEach(function(k){if(!suHas(st[t],k))o.gone[t].push(k);});});
  st.manual.forEach(function(m){var f=F.manual.filter(function(x){return x.id===m.id;})[0];if(!f||!same(f,m))o.manual.push(m);});F.manual.forEach(function(m){if(!st.manual.some(function(x){return x.id===m.id;}))o.gone.manual.push(m.id);});
  st.codes.forEach(function(c){if(!F.codes.some(function(x){return x.k===c.k&&x.n===c.n;}))o.codes.push(c);});F.codes.forEach(function(c){if(!st.codes.some(function(x){return x.k===c.k;}))o.gone.codes.push(c.k);});
  return o;}
var SU_T=null;function suSave(st,msg){_suCodes=null;_suM=null;if(suCanEdit()){S.standup=st;clearTimeout(SU_T);SU_T=setTimeout(function(){saveData().then(function(){if(msg)toast(msg);}).catch(function(){toast("Saving in this browser failed.",true);});},250);}else{lsSet("of_standup",suDiff(st,suState()));if(msg)toast(msg+" (kept in this browser)");}}
var _applyLoadedSU=applyLoaded;applyLoaded=function(obj){_suCodes=null;_suM=null;S.standup=suClean(obj&&obj.standup);return _applyLoadedSU(obj);};
var _dataPayloadSU=dataPayload;dataPayload=function(){var o=_dataPayloadSU(),s=suState();if(Object.keys(s.days).length||s.manual.length||Object.keys(s.notes).length||s.codes.length)o.standup=s;return o;};
var _scopedPayloadSU=scopedPayload;scopedPayload=function(sc){var keep=S.standup;S.standup=null;try{return _scopedPayloadSU(sc);}finally{S.standup=keep;}};

/* ---------- numbers ---------- */
function suKey(f){return [f.d,f.bp,f.p,f.c,f.s,f.q||"",f.sku].join("|");}
function suGroupOf(cause){var g=SU_GRP.filter(function(x){return x[2].indexOf(cause)>=0;})[0];return g?g[0]:"";}
function suOrders(lines){return lines.map(function(f){var ok=0,by={};f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")ok+=a.kg;else{var g=suGroupOf(a.cause);if(g)by[g]=(by[g]||0)+a.kg;}});
    var main=Object.keys(by).sort(function(a,b){return by[b]-by[a];})[0]||"",ma=main?f.al.filter(function(a){return suGroupOf(a.cause)===main;}).sort(function(a,b){return b.kg-a.kg;})[0]:null;
    return {key:suKey(f),d:f.d,bp:f.bp,cust:rcCustName(f.bp),p:f.p,c:f.c,s:f.s,fp:f.fp||"",q:f.q||"",sku:f.sku,ord:f.f,ful:ok,miss:Math.max(0,f.f-ok),pct:f.f?ok/f.f:null,grp:main,by:by,what:ma?rcWhat(f,ma):"",manual:false};})
  .filter(function(o){return o.miss>0.5;});}
function suManualRows(st,from,to){var fp=(S.f&&S.f.p)||[],fc=(S.f&&S.f.c)||[];return (st.manual||[]).filter(function(m){return m.d>=from&&m.d<=to&&(!fp.length||fp.indexOf(m.p)>=0)&&(!fc.length||fc.indexOf(m.c)>=0);}).map(function(m){var ord=+m.ord||0,ful=Math.min(ord,+m.ful||0);return {key:"m|"+m.id,id:m.id,d:m.d,bp:"",cust:m.cust||"",p:m.p||"",c:m.c||"",s:m.s||"",fp:m.fp||"",q:"",sku:m.sku||"",ord:ord,ful:ful,miss:Math.max(0,ord-ful),pct:ord?ful/ord:null,grp:m.grp||"",rc:m.rc||"",by:{},what:m.note||"added by hand",manual:true};});}
function suTop(rows,sort,grp){var L=rows.filter(function(o){return !grp||o.grp===grp;});L.sort(sort==="pct"?function(a,b){return (a.pct-b.pct)||(b.miss-a.miss);}:function(a,b){return b.miss-a.miss;});return L;}
function suDay(sl){var X=dkData(sl);if(!X)return null;var T=X.today,L=T.lines,orders=suOrders(L),failKg=sum(orders,function(o){return o.miss;}),g={};orders.forEach(function(o){Object.keys(o.by).forEach(function(k){g[k]=(g[k]||0)+o.by[k];});});
  var top=Object.keys(g).sort(function(a,b){return g[b]-g[a];})[0]||"",dsl={from:X.asOf,to:X.asOf,rows:filterRows(Object.assign({},S.f,{from:X.asOf,to:X.asOf}))},K=dsl.rows.length?fdCalc(dsl):null;
  if(K&&(!K.F||K.fulfil==null))K=null;var kS=K?fdShown(K):null,kO={};if(K)K.atoms.forEach(function(a){if(a.side==="short"&&a.ok)kO[a.ok]=1;});
  return {X:X,d:X.asOf,otif:T.otif,f:T.f,orders:orders,failKg:failKg,nFail:orders.length,nAll:L.length,g:g,top:top,kpi:K,kShown:kS,kOrders:Object.keys(kO).length};}
/* the day's reason codes of the Fulfillment delta's shortfall (each order's own code, as in the panel), largest first */
function suKpiRc(D){var K=D.kpi;if(!K)return [];return K.rc.filter(function(x){return x.side==="short"&&x.k!=="ushort";}).map(function(x){return {fam:x.fam,k:x.k,kg:x.kg,n:x.n,pct:K.F?x.kg/K.F:null};}).sort(function(a,b){return b.kg-a.kg;});}
function suScript(D,v){var K=D.kpi,X=K?K.fulfil:D.otif,Y=X==null?null:1-X,yd=fmtPct(X,0),fd=fmtPct(Y,0),k=D.kShown,
    why=K?fmtKg(k.shKg)+" KG short on "+D.kOrders+" order"+(D.kOrders===1?"":"s")+(k.ovKg>0?", "+fmtKg(k.ovKg)+" KG over":""):D.nFail+" order"+(D.nFail===1?"":"s")+", "+fmtKg(D.failKg)+" KG";
  return "Yesterday, we hit "+yd+" fulfillment on sales dispatches, leaving a "+fd+" fulfillment delta ("+why+") due to "+(v.reason||"—")+". Today, my priority is "+(v.priority||"—")+" and coordinating with "+(v.team||"[team / department]")+" to keep today's schedule on track. "+(v.blockers||"No major blockers")+", though I need a quick sync with "+(v.sync||"[name / team]")+" right after this call.";}
/* the management angle (94_persp.js): what happened on the day, in plain sentences — no priority, no "my", no ask */
function suSummary(D){var K=D.kpi,k=D.kShown,L=suKpiRc(D),dl=dLong(D.d);
  if(!K)return "On "+dl+", "+fmtPct(D.otif,1)+" of the Daily FC went out on time and in full; the OTIF gap was "+fmtPct(D.otif==null?null:1-D.otif,1)+" ("+D.nFail+" order"+(D.nFail===1?"":"s")+", "+fmtKg(D.failKg)+" KG).";
  return "On "+dl+", fulfillment was "+fmtPct(K.fulfil,1)+". The "+fmtPct(1-K.fulfil,1)+" fulfillment delta is "+fdN(k.sh)+" shortfall ("+fmtKg(k.shKg)+" KG on "+D.kOrders+" order"+(D.kOrders===1?"":"s")+") and "+fdN(k.ov)+" oversupply ("+fmtKg(k.ovKg)+" KG), of the Daily FC."+(fdWarnText(K)?" "+fdWarnText(K):"")+
    (L.length?" The largest reason codes of the shortfall: "+suRcText(L)+".":"")+" On time in full: "+fmtPct(D.otif,1)+" of the Daily FC.";}
var SU_NOEL={addEventListener:function(){}}; // a control the management angle does not draw
function suDefaults(D,st){var L=D.kpi?suKpiRc(D):D.top?suRcSum(D.orders.concat(suManualRows(st||{},D.d,D.d)),(st||{}).notes,D.f):[];
  return {reason:L.length?suRcText(L):D.kpi&&D.kpi.over>0.5?"oversupply — dispatch above the Daily FC ("+fmtKg(D.kShown.ovKg)+" KG)":D.top&&!D.kpi?SU_REASON[D.top]:"no failures yesterday",priority:L.length?suRcPri(L[0].k):D.top?SU_PRIORITY[D.top]:"keeping today's loads on schedule",team:"",sync:"",blockers:"No major blockers"};}
function suValues(D,st){var d=suDefaults(D,st),s=(st.days||{})[D.d]||{};return {reason:s.reason!=null?s.reason:d.reason,priority:s.priority!=null?s.priority:d.priority,team:s.team||"",sync:s.sync||"",blockers:s.blockers!=null?s.blockers:d.blockers,saved:!!s.at,at:s.at||"",by:s.by||""};}

/* ---------- the panel on the 360° page ---------- */
function suPanel(el,before){var grid=el.querySelector(".grid");if(!grid||!S.rows.length)return;var sl=slice(),D=suDay(sl);if(!D)return;var st=suStore(),v=suValues(D,st),dl=dLabel(D.d),ed=suCanEdit(),A=pvA();
  var scope=lsGet("of_su_scope","day"),sort=lsGet("of_su_sort","kg"),grp=lsGet("of_su_grp","");
  var from=scope==="day"?D.d:D.X.ms,to=D.d,base=scope==="day"?D.orders:suOrders(D.X.R.lines),rows=base.concat(suManualRows(st,from,to)),cnt={};rows.forEach(function(o){if(o.grp)cnt[o.grp]=(cnt[o.grp]||0)+1;});
  var top0=suTop(rows,sort,grp),top=top0.slice(0,10).concat(top0.slice(10).filter(function(o){return /^m\|/.test(o.key);})),notes=st.notes||{}; /* v4.6.2: an order added by hand was saved but not listed when it was not among the ten largest misses */
  var cust=suCodes(),suRcSel=function(o,notes){var r=suRc(o,notes),f=suRcFam(o),fam=SU_RC_FAM.filter(function(x){return x[0]===f;})[0],own=fam[2],rest=SU_RC.map(function(x){return x[0];}).filter(function(k){return own.indexOf(k)<0;}),opt=function(k){return '<option value="'+k+'"'+(k===r.k?" selected":"")+'>'+esc(suRcName(k))+'</option>';};
    return '<select class="su-in su-rc'+(r.sug?" su-sug":"")+'" data-sun="rc" data-def="'+esc(suRcDef(o))+'" data-cur="'+esc(r.k)+'" title="'+(r.sug?"Suggested from the group — pick to change":"Set by hand")+'"><optgroup label="'+esc(fam[1])+'">'+own.map(opt).join("")+'</optgroup><optgroup label="Other codes">'+rest.map(opt).join("")+'</optgroup>'+(cust.length?'<optgroup label="Custom codes">'+cust.map(function(c){return '<option value="'+esc(c.k)+'"'+(c.k===r.k?" selected":"")+'>'+esc(c.n)+'</option>';}).join("")+'</optgroup>':'')+'<option value="__new">+ Add a custom code…</option></select>';};
  var fld=function(k,label,ph,val,wide){return '<label class="su-f'+(wide?' su-w':'')+'"><span>'+esc(label)+'</span><input type="text" data-suf="'+k+'" value="'+esc(val||"")+'" placeholder="'+esc(ph)+'"></label>';};
  var T1=D.kpi?suKpiRc(D)[0]:suRcSum(D.orders.concat(suManualRows(st,D.d,D.d)),notes,D.f)[0],K=D.kpi,kS=D.kShown;
  var sheet='<div class="su-sheet">'+(K?'<div><b>'+fmtPct(K.fulfil,1)+'</b><span>[X] fulfillment — the KPI, '+esc(dl)+' · on time in full '+fmtPct(D.otif,1)+'</span></div><div><b class="ra-neg">'+fmtPct(1-K.fulfil,1)+'</b><span>[Y] fulfillment delta — shortfall '+fmtKg(kS.shKg)+' KG on '+D.kOrders+' orders · oversupply '+fmtKg(kS.ovKg)+' KG</span></div>'
      :'<div><b>'+fmtPct(D.otif,1)+'</b><span>[X] on time in full, '+esc(dl)+'</span></div><div><b class="ra-neg">'+fmtPct(D.otif==null?null:1-D.otif,1)+'</b><span>[Y] OTIF gap — '+D.nFail+' of '+D.nAll+' orders, '+fmtKg(D.failKg)+' KG</span></div>')+
    '<div><b>'+esc(T1?suRcName(T1.k):"—")+'</b><span>Top reason code'+(T1?" — "+esc(suRcFamName(T1.fam).toLowerCase())+", "+fmtKg(T1.kg)+" KG, "+fmtPct(T1.pct,1)+" of the day":"")+'</span></div>'+(A?'<div><b>'+(T1?"Recovery":"On track")+'</b><span>Today’s priority — '+esc(T1?suRcPri(T1.k):"keep today's loads on schedule")+'</span></div>':'<div><b>'+fmtPct(D.otif,1)+'</b><span>On time in full — the order view below, '+esc(dl)+'</span></div>')+'</div>';
  var html=!A?'<div class="su-script su-sum" id="suText">'+esc(suSummary(D))+'</div>'+sheet:'<div class="su-script" id="suText">'+esc(suScript(D,v))+'</div>'+sheet+
    '<div class="su-fields" data-html2canvas-ignore="true">'+fld("reason","Top reason (one headline cause)","e.g. late truck arrivals",v.reason,true)+fld("priority","Today’s priority (recovery action)","e.g. reprioritising those loads",v.priority,true)+
      fld("team","Coordinating with (team / department)","e.g. Dispatch and Transport",v.team)+fld("sync","Quick sync with (name / team)","e.g. Planning",v.sync)+fld("blockers","Blockers","No major blockers",v.blockers)+'</div>'+
    '<div class="frow su-act" data-html2canvas-ignore="true"><button type="button" class="btn pri" id="suCopy">Copy the update</button><button type="button" class="btn" id="suSave">Save for '+esc(dl)+'</button><button type="button" class="btn ghost" id="suReset">Back to the suggested text</button><span class="vnote" style="margin:0">'+(v.saved?"Saved "+esc(v.at.slice(0,16).replace("T"," "))+(v.by?" by "+esc(v.by):""):"Not saved yet")+(ed?"":" · kept in this browser")+'</span></div>';
  var fcKg=(scope==="day"?D.f:D.X.R.f)+sum(rows.filter(function(o){return o.manual;}),function(o){return o.ord;}),nLines=(scope==="day"?D.nAll:D.X.R.lines.length)+rows.filter(function(o){return o.manual;}).length;
  var notKg=sum(rows,function(o){return o.miss;}),fulKg=Math.max(0,fcKg-notKg),sel=suTop(rows,sort,grp),selKg=sum(sel,function(o){return o.miss;}),topKg=sum(top,function(o){return o.miss;}),gName=grp?SU_GRP.filter(function(x){return x[0]===grp;})[0][1]:"",RCs=suRcSum(sel,notes,fcKg)[0];
  var win='<div class="su-win" id="suWin"><div class="su-wk"><span>Daily FC — ordered</span><b>'+fmtKg(fcKg)+' KG</b><i>'+fmtKg(nLines)+' order lines · '+esc(scope==="day"?dl:"month to date")+'</i></div>'+
    '<div class="su-wk"><span>Fulfilled on time, in full</span><b>'+fmtKg(fulKg)+' KG</b><i>'+dkCf(fcKg?fulKg/fcKg:null)+' of the Daily FC</i></div>'+
    '<div class="su-wk su-wbad"><span>Not on time in full (OTIF gap)</span><b>'+fmtKg(notKg)+' KG</b><i>'+fmtPct(fcKg?notKg/fcKg:null,1)+' of the Daily FC · '+fmtKg(rows.length)+' orders</i></div>'+
    (grp?'<div class="su-wk su-wsel"><span>'+esc(gName)+'</span><b>'+fmtKg(selKg)+' KG</b><i>'+fmtPct(fcKg?selKg/fcKg:null,1)+' of the Daily FC · '+fmtPct(notKg?selKg/notKg:null,0)+' of the OTIF gap · '+fmtKg(sel.length)+' orders</i></div>'
      :'<div class="su-wk su-wsel"><span>Top 10 shown below</span><b>'+fmtKg(topKg)+' KG</b><i>'+fmtPct(notKg?topKg/notKg:null,0)+' of the OTIF gap · '+fmtPct(fcKg?topKg/fcKg:null,1)+' of the Daily FC</i></div>')+
    '<div class="su-wk"><span>Top reason code'+(grp?" — "+esc(gName.toLowerCase()):"")+'</span><b>'+esc(RCs?suRcName(RCs.k):"—")+'</b><i>'+(RCs?fmtKg(RCs.kg)+" KG · "+fmtPct(RCs.pct,1)+" of the Daily FC · "+esc(suRcFamName(RCs.fam).toLowerCase()):"nothing missed")+'</i></div>'+
    '<div class="su-wf">Follows the slicers: '+esc(filtersText())+'</div></div>';
  var grpSeg=[["","All ("+rows.length+")"]].concat(SU_GRP.filter(function(x){return cnt[x[0]];}).map(function(x){return [x[0],x[1]+" ("+cnt[x[0]]+")"];}));
  var tbl=win+'<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin-bottom:8px">'+anSeg("suscope",[["day",dl],["mtd","Month to date"]],scope)+anSeg("susort",[["kg","By volume (OTIF gap KG)"],["pct","By % on time in full"]],sort)+'</div>'+
    '<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:8px">'+anSeg("sugrp",grpSeg,grp)+'</div>'+
    '<div class="tblwrap"><table class="mx su-top'+(scope==="day"?' su-day':'')+'"><thead><tr><th>#</th><th class="su-date">Date</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>HO/WR Size</th><th>FP size</th><th>Ordered KG</th><th>On time in full KG</th><th>On time in full %</th><th>OTIF gap KG</th><th style="text-align:left">Group</th><th style="text-align:left">Reason code</th><th style="text-align:left">What happened</th>'+(A?'<th style="text-align:left">Action</th><th style="text-align:left">Owner</th><th>Status</th>':'')+'</tr></thead><tbody>'+
    (top.length?top.map(function(o,i){var n=notes[o.key]||{},g=SU_GRP.filter(function(x){return x[0]===o.grp;})[0];
      return '<tr data-suk="'+esc(o.key)+'"'+(o.manual?' class="su-man"':'')+'><td>'+(i+1)+'</td><td class="su-date">'+esc(dLabel(o.d))+'</td><td style="text-align:left">'+esc(o.cust)+(o.manual?' <span class="su-badge">manual</span>':'')+'</td><td style="text-align:left">'+esc(o.p)+'</td><td style="text-align:left">'+esc(o.c)+'</td><td>'+esc(o.s)+'</td><td>'+esc(o.fp||"—")+'</td><td>'+fmtKg(o.ord)+'</td><td>'+fmtKg(o.ful)+'</td><td>'+dkCf(o.pct)+'</td><td><b>'+fmtKg(o.miss)+'</b></td>'+
        '<td style="text-align:left">'+(g?'<span class="rc-dot '+(o.grp==="short"||o.grp==="none"?"bad":"warn")+'"></span>'+esc(g[1]):"—")+'</td><td style="text-align:left">'+(A?suRcSel(o,notes):esc(suRcName(suRc(o,notes).k)))+'</td><td style="text-align:left" class="dk-small su-what">'+esc(o.what)+'</td>'+(A?
        '<td style="text-align:left"><input type="text" class="su-in" data-sun="action" value="'+esc(n.action||"")+'" placeholder="Action"></td><td style="text-align:left"><input type="text" class="su-in su-own" data-sun="owner" value="'+esc(n.owner||"")+'" placeholder="Owner"></td>'+
        '<td><select class="su-in" data-sun="status">'+SU_STATUS.map(function(s){return '<option value="'+s[0]+'"'+((n.status||"open")===s[0]?' selected':'')+'>'+s[1]+'</option>';}).join("")+'</select>'+(o.manual?' <button type="button" class="btn ghost su-del" data-sudel="'+esc(o.id)+'" title="Delete this manual order" aria-label="Delete this manual order">✕</button>':'')+'</td>':'')+'</tr>';}).join(""):'<tr><td colspan="'+(A?17:14)+'" style="text-align:center">Every order in '+(scope==="day"?esc(dl):"the month")+' was fulfilled on time and in full.</td></tr>')+'</tbody></table></div>'+
    (A?'<div class="frow su-act" data-html2canvas-ignore="true"><button type="button" class="btn" id="suAddBtn">+ Add an order manually</button><button type="button" class="btn pri" id="suSaveAll">Save actions</button><span class="vnote" style="margin:0">'+(ed?"Saved into the dashboard data with the next file save.":"Kept in this browser.")+'</span></div>'+
    '<div class="su-add" id="suAdd" hidden data-html2canvas-ignore="true"><div class="su-fields">'+
      ['<label class="su-f"><span>Date</span><input type="date" data-sua="d" value="'+D.d+'"></label>','<label class="su-f su-w"><span>Customer</span><input type="text" data-sua="cust" placeholder="Name or code"></label>',
       '<label class="su-f"><span>Product</span><select data-sua="p">'+prodsAll().map(function(p){return '<option>'+esc(p)+'</option>';}).join("")+'</select></label>','<label class="su-f"><span>Category</span><select data-sua="c">'+CATEGORIES.map(function(c){return '<option>'+esc(c)+'</option>';}).join("")+'</select></label>',
       '<label class="su-f"><span>HO/WR Size</span><input type="text" data-sua="s" placeholder="e.g. 30/40"></label>','<label class="su-f"><span>FP size</span><input type="text" data-sua="fp"></label>','<label class="su-f"><span>SKU</span><input type="text" data-sua="sku"></label>',
       '<label class="su-f"><span>Ordered KG</span><input type="number" min="0" step="any" data-sua="ord"></label>','<label class="su-f"><span>Fulfilled KG</span><input type="number" min="0" step="any" data-sua="ful" value="0"></label>',
       '<label class="su-f"><span>Group</span><select data-sua="grp">'+SU_GRP.map(function(x){return '<option value="'+x[0]+'">'+esc(x[1])+'</option>';}).join("")+'</select></label>','<label class="su-f"><span>Reason code</span><select data-sua="rc"><option value="">Suggested from the group</option>'+SU_RC.map(function(x){return '<option value="'+x[0]+'">'+esc(x[1])+'</option>';}).join("")+cust.map(function(c){return '<option value="'+esc(c.k)+'">'+esc(c.n)+'</option>';}).join("")+'</select></label>','<label class="su-f"><span>…or a new custom code</span><input type="text" data-sua="rcnew" maxlength="60" placeholder="e.g. Truck breakdown"></label>','<label class="su-f su-w"><span>What happened</span><input type="text" data-sua="note" placeholder="e.g. truck arrived late"></label>',
       '<label class="su-f su-w"><span>Action</span><input type="text" data-sua="action"></label>','<label class="su-f"><span>Owner</span><input type="text" data-sua="owner"></label>'].join("")+
    '</div><div class="frow su-act"><button type="button" class="btn pri" id="suAddSave">Save this order</button><button type="button" class="btn ghost" id="suAddCancel">Cancel</button></div></div>':'');
  var RC=suRcSum(rows,notes,fcKg),rcTot=sum(RC,function(x){return x.kg;}),rcMax=RC.length?RC[0].kg:0;
  // the same codes in the Fulfillment delta (v1.29): each code's share of the KPI's shortfall for the same scope, rounded inside
  // the shortfall so the column adds up to the KG the update speaks of; a code only the KPI has gets its own row
  var KS=scope==="day"?D.kpi:(function(){var sl2={from:D.X.ms,to:D.d,rows:filterRows(Object.assign({},S.f,{from:D.X.ms,to:D.d}))},k=sl2.rows.length?fdCalc(sl2):null;return k&&k.F&&k.fulfil!=null?k:null;})(),
    kx=KS?fdShown(KS):null,kr=KS?fdRcShown(KS,kx):null,kBy={};
  if(KS)KS.rc.forEach(function(x,i){if(x.side!=="short")return;var key=(x.fam||"")+"|"+x.k;kBy[key]=(kBy[key]||0)+kr.kg[i];});
  RC.forEach(function(x){x.kpi=kBy[x.fam+"|"+x.k]||0;delete kBy[x.fam+"|"+x.k];});
  Object.keys(kBy).forEach(function(key){if(kBy[key]<0.5)return;var p=key.split("|");RC.push({fam:p[0],k:p[1],kg:0,n:0,pct:0,share:0,kpi:kBy[key],only:true});});
  var rcTbl=RC.length?'<div class="tblwrap"><table class="mx su-rcsum"><thead><tr><th style="text-align:left">Family</th><th style="text-align:left">Reason code</th><th>Orders</th><th>OTIF gap KG</th><th>% of the Daily FC</th><th>Share of the OTIF gap</th><th title="The same code’s share of the Fulfillment delta’s shortfall (the KPI) — the figure the update speaks to">Fulfillment delta KG</th><th style="text-align:left;min-width:140px"></th></tr></thead><tbody>'+
    RC.map(function(x){return '<tr'+(x.only?' class="su-konly"':'')+'><td style="text-align:left">'+esc(x.fam?suRcFamName(x.fam):"—")+'</td><td style="text-align:left"><b>'+esc(x.k==="ushort"?"Unexplained shortfall":suRcName(x.k))+'</b></td><td>'+(x.only?"—":x.n)+'</td><td>'+(x.only?"—":fmtKg(x.kg))+'</td><td>'+(x.only?"—":fmtPct(x.pct,1))+'</td><td>'+(x.only?"—":fmtPct(x.share,0))+'</td><td>'+(KS?fmtKg(x.kpi):"—")+'</td><td style="text-align:left"><span class="su-bar" style="width:'+(rcMax&&!x.only?Math.max(2,Math.round(x.kg/rcMax*100)):0)+'%"></span></td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left" colspan="2">OTIF gap · Fulfillment delta shortfall</td><td>'+sum(RC,function(x){return x.n;})+'</td><td>'+fmtKg(rcTot)+'</td><td>'+fmtPct(fcKg?rcTot/fcKg:null,1)+'</td><td>100%</td><td>'+(KS?fmtKg(kx.shKg):"—")+'</td><td></td></tr></tbody></table></div>'+(KS&&kx.ovKg>0?'<p class="vnote" style="margin:4px 0 0">The Fulfillment delta also holds '+fmtKg(kx.ovKg)+' KG of oversupply, which has no order and no stand-up code (see the delta panel).</p>':''):emptyBox("No OTIF gap — every order was fulfilled on time and in full.");
  if(cust.length&&A)rcTbl+='<div class="su-codes" data-html2canvas-ignore="true"><span>Custom codes:</span>'+cust.map(function(c){return '<span class="su-chip">'+esc(c.n)+(ed||!S.protected?'<button type="button" data-surcdel="'+esc(c.k)+'" title="Remove this custom code" aria-label="Remove '+esc(c.n)+'">✕</button>':'')+'</span>';}).join("")+'</div>';
  var w=document.createElement("div");
  w.innerHTML=visual(12,pv("Daily stand-up — the 45-second update for ","Daily summary — ")+dLong(D.d),"",html,note(!A?"The day in figures: Fulfillment (the KPI) and its delta — shortfall plus oversupply, split MECE in the panel at the top of this page — with the largest reason codes of the shortfall, and on time in full. The order list and the reason codes below are the order view: every order not on time in full (the OTIF gap).":"Filled in from the data: [X] is "+dl+"’s Fulfillment (the KPI), [Y] its delta, 100 % − X — shortfall plus oversupply, split MECE in the panel at the top of this page; the top reason and today’s priority come from the largest reason codes of that shortfall. The order list and the reason codes below are the order view: every order not on time in full (the OTIF gap). Change any field — the text follows — then Copy it or Save it for that day."))+
    visual(12,"Top 10 orders on the Daily FC not on time in full — "+(scope==="day"?dl:"month to date")+(grp?" · "+SU_GRP.filter(function(x){return x[0]===grp;})[0][1]:""),"",tbl,note("On time in full = sent as ordered on the day; the rest of the order is its OTIF gap and takes its largest 360° group."+pv(" Write the action, owner and status, or add an order by hand; Save actions keeps them.","")))+
    visual(12,"OTIF gap by reason code — "+(scope==="day"?dl:"month to date"),"",rcTbl,note("Every order not on time in full in "+(scope==="day"?dl:"the month to date")+" (not only the top 10), by its reason code: frozen — transport, not available, awaiting QC release, not yet produced; fresh orvex — quality change, backlog / not dispatched, delay in dispatch. The code is suggested from the 360° group"+pv("; change it in the top 10 and it moves here.",", or set by hand in the order list.")));
  /* v3.0.1: the panel's own parts are marked, so its buttons redraw only them (suRedraw) */
  Array.prototype.forEach.call(w.children,function(c){c.setAttribute("data-su-part","1");});
  if(before!==undefined){while(w.firstChild)grid.insertBefore(w.firstChild,before);}else while(w.lastChild)grid.insertBefore(w.lastChild,grid.firstChild);
  el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});
  // the script follows the fields
  var cur=function(){var o={};el.querySelectorAll("[data-suf]").forEach(function(i){o[i.getAttribute("data-suf")]=i.value.trim();});return o;};
  var txt=el.querySelector("#suText");el.querySelectorAll("[data-suf]").forEach(function(i){i.addEventListener("input",function(){txt.textContent=suScript(D,cur());});});
  (el.querySelector("#suCopy")||SU_NOEL).addEventListener("click",function(){copyText(txt.textContent);audit("Copy","Daily stand-up "+D.d);});
  (el.querySelector("#suSave")||SU_NOEL).addEventListener("click",function(){var s=suStore(),o=cur();o.at=new Date().toISOString();o.by=S.user||"";s.days[D.d]=o;suSave(s,"Stand-up saved for "+dl+".");audit("Save","Daily stand-up "+D.d);renderPage(true);});
  (el.querySelector("#suReset")||SU_NOEL).addEventListener("click",function(){var s=suStore();delete s.days[D.d];suSave(s,"Back to the suggested text.");renderPage(true);});
  [["suscope","of_su_scope"],["susort","of_su_sort"],["sugrp","of_su_grp"]].forEach(function(p){el.querySelectorAll("[data-anseg="+p[0]+"]").forEach(function(b){b.addEventListener("click",function(){lsSet(p[1],b.getAttribute("data-v"));suRedraw(el,p[0],b.getAttribute("data-v"));});});});
  var collect=function(){var s=suStore();el.querySelectorAll("table.su-top tbody tr[data-suk]").forEach(function(tr){var k=tr.getAttribute("data-suk"),n={};tr.querySelectorAll("[data-sun]").forEach(function(i){n[i.getAttribute("data-sun")]=i.value.trim();});
    var rs=tr.querySelector('[data-sun="rc"]'),df=rs?rs.getAttribute("data-def"):"",e=s.notes[k];if(rs&&n.rc===df)delete n.rc;
    if(e&&(e.action||"")===(n.action||"")&&(e.owner||"")===(n.owner||"")&&(e.status||"open")===(n.status||"open")&&((e.rc||df)===(n.rc||df)))return; // a row nobody changed stays as it was
    if(n.action||n.owner||n.rc||(n.status&&n.status!=="open"))s.notes[k]=n;else delete s.notes[k];});return s;};
  el.querySelectorAll("table.su-top [data-sun]").forEach(function(i){i.addEventListener("change",function(){
    if(i.getAttribute("data-sun")==="rc"&&i.value==="__new"){var key=i.closest("tr").getAttribute("data-suk");i.value=i.getAttribute("data-cur");
      modal("Add a custom reason code",'<div class="fld"><label>Reason code (when the list has no fit)</label><input id="suRcNew" type="text" maxlength="60" placeholder="e.g. Truck breakdown"></div><div class="vnote">It joins the list for every order, the delta by reason code, the stand-up and the deck. Remove it any time under the delta table.</div>',
        [{label:"Cancel"},{label:"Add code",pri:true,onClick:function(back){var nm=back.querySelector("#suRcNew").value.trim();if(!nm){toast("Type the reason code.",true);return false;}
          var s=collect(),k=suRcFind(s,nm);if(!k){toast("Up to 100 custom codes — remove one first.",true);return false;}s.notes[key]=Object.assign({action:"",owner:"",status:"open"},s.notes[key]||{},{rc:k});
          suSave(s,"Reason code “"+nm+"” added.");audit("Add","Custom reason code "+nm);renderPage(true);}}],true);
      setTimeout(function(){var f=document.getElementById("suRcNew");if(f)f.focus();},30);return;}
    suSave(collect());if(i.getAttribute("data-sun")==="rc")renderPage(true);});});
  el.querySelectorAll("[data-surcdel]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-surcdel"),nm=suCodeName(k);
    modal("Remove the custom code",'<p>Remove “'+esc(nm)+'”? Orders that carry it go back to the suggested code.</p>',[{label:"Cancel"},{label:"Remove",danger:true,onClick:function(){var s=collect();s.codes=(s.codes||[]).filter(function(c){return c.k!==k;});
      Object.keys(s.notes).forEach(function(q){var n=s.notes[q];if(n.rc===k){delete n.rc;if(!n.action&&!n.owner&&(!n.status||n.status==="open"))delete s.notes[q];}});s.manual.forEach(function(m){if(m.rc===k)m.rc="";});
      suSave(s,"Custom code removed.");audit("Remove","Custom reason code "+nm);renderPage(true);}}],true);});});
  (el.querySelector("#suSaveAll")||SU_NOEL).addEventListener("click",function(){suSave(collect(),"Actions saved.");audit("Save","Daily stand-up actions");});
  el.querySelectorAll("[data-sudel]").forEach(function(b){b.addEventListener("click",function(){var s=suStore(),id=b.getAttribute("data-sudel");s.manual=s.manual.filter(function(m){return m.id!==id;});delete s.notes["m|"+id];suSave(s,"Manual order deleted.");renderPage(true);});});
  var add=el.querySelector("#suAdd")||{hidden:true,querySelector:function(){return null;},querySelectorAll:function(){return [];}};(el.querySelector("#suAddBtn")||SU_NOEL).addEventListener("click",function(){add.hidden=!add.hidden;if(!add.hidden){var f=add.querySelector('[data-sua="cust"]');if(f)f.focus();}});
  (el.querySelector("#suAddCancel")||SU_NOEL).addEventListener("click",function(){add.hidden=true;});
  (el.querySelector("#suAddSave")||SU_NOEL).addEventListener("click",function(){var m={};add.querySelectorAll("[data-sua]").forEach(function(i){m[i.getAttribute("data-sua")]=i.value.trim();});
    if(!m.cust||!(+m.ord>0)||!(+m.ord<=1e9)||!/^\d{4}-\d\d-\d\d$/.test(m.d)){toast("Enter the date, the customer and the ordered KG (up to 1,000,000,000).",true);return;}
    var s=collect();m.id="M"+Date.now().toString(36);m.ord=suNum(m.ord);m.ful=Math.min(m.ord,suNum(m.ful));m.rc=m.rcnew?suRcFind(s,m.rcnew):suRcOk(m.rc,s.codes);delete m.rcnew;m.by=S.user||"";m.at=new Date().toISOString();var n={action:m.action||"",owner:m.owner||"",status:"open"};delete m.action;delete m.owner;
    s.manual.push(m);if(n.action||n.owner)s.notes["m|"+m.id]=n;suSave(s,"Order added.");audit("Add","Daily stand-up manual order "+m.cust);renderPage(true);});}
/* v3.0.1: the day / month-to-date, sort and group buttons change only the stand-up's own three visuals, so only those are
   drawn again, in place; the rest of the 360° page (about 10,000 elements on a month) stays as it is. Unsaved text in the
   top-10 rows is not lost by this either way: the order rows are drawn again from what is saved, as before. */
function suRedraw(el,seg,v){var grid=el.querySelector(".grid"),parts=grid?grid.querySelectorAll(":scope > [data-su-part]"):[];
  if(!parts.length){renderPage(true);return;}
  var before=parts[parts.length-1].nextSibling;Array.prototype.forEach.call(parts,function(n){n.remove();});
  try{suPanel(el,before);}catch(e){console.error(e);renderPage(true);return;}
  pagePartDone(el);var nb=el.querySelector('[data-anseg="'+seg+'"][data-v="'+(v||"")+'"]');if(nb)try{nb.focus({preventScroll:true});}catch(e){}}
var _pgRcaSU=pgRca;pgRca=function(el){_suCodes=null;_pgRcaSU(el);if(lsGet("of_rc_view","lines")!=="deck"){try{suPanel(el);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;

/* ---------- the stand-up slide in the deck (right after the title) ---------- */
function dkSlideStandup(X){var D=suDay({to:X.asOf}),st=suStore(),v=D?suValues(D,st):null,dl=dLabel(X.asOf),rows=D?D.orders.concat(suManualRows(st,X.asOf,X.asOf)):[],top=suTop(rows,"kg","").slice(0,10),notes=st.notes||{},A=pvA(); // the deck follows the angle on screen
  return {key:"standup",label:pv("Daily stand-up — 45-second update","Daily summary"),def:true,title:pv("Daily stand-up — ","Daily summary — ")+dLong(X.asOf),
    html:function(){if(!D)return emptyBox("No Daily FC.");return '<div class="su-script su-big">'+esc(A?suScript(D,v):suSummary(D))+'</div>'+
      dkTbl(["#","Customer","Product","Category","HO/WR Size","Ordered","On time in full","OTIF %","OTIF gap","Group","Reason code"].concat(A?["Action","Owner"]:[]),top.map(function(o,i){var n=notes[o.key]||{},g=SU_GRP.filter(function(x){return x[0]===o.grp;})[0];
        return '<tr><td>'+(i+1)+'</td><td style="text-align:left">'+esc(dkCut(o.cust,34))+'</td><td style="text-align:left">'+esc(o.p)+'</td><td style="text-align:left">'+esc(o.c)+'</td><td>'+esc(o.s)+'</td><td>'+fmtKg(o.ord)+'</td><td>'+fmtKg(o.ful)+'</td><td>'+dkCf(o.pct)+'</td><td><b>'+fmtKg(o.miss)+'</b></td><td style="text-align:left">'+(g?esc(g[1]):"—")+'</td><td style="text-align:left" class="dk-small">'+esc(suRcName(suRc(o,notes).k))+'</td>'+
          (A?'<td style="text-align:left" class="dk-small">'+esc(n.action||"")+'</td><td style="text-align:left" class="dk-small">'+esc(n.owner||"")+'</td>':'')+'</tr>';}));},
    data:function(){if(!D)return [];return [{name:pv("The 45-second update","The daily summary"),head:[pv("Update","Summary")],rows:[[A?suScript(D,v):suSummary(D)]]},{name:"Top 10 orders on the Daily FC not on time in full — "+dl,head:["#","Date","Customer","Product","Category","HO/WR Size","FP size","Ordered KG","On time in full KG","On time in full %","OTIF gap KG","Group","Reason code","What happened"].concat(A?["Action","Owner","Status"]:[]),
      rows:top.map(function(o,i){var n=notes[o.key]||{},g=SU_GRP.filter(function(x){return x[0]===o.grp;})[0];return [i+1,o.d,o.cust,o.p,o.c,o.s,o.fp,o.ord,o.ful,o.pct==null?"":o.pct,o.miss,g?g[1]:"",suRcName(suRc(o,notes).k),o.what].concat(A?[n.action||"",n.owner||"",(SU_STATUS.filter(function(x){return x[0]===(n.status||"open");})[0]||["",""])[1]]:[]);})}];}};}
var _dkSlidesSU=dkSlides;dkSlides=function(X){var L=_dkSlidesSU(X);try{L.unshift(dkSlideStandup(X));}catch(e){console.error(e);}L.sort(function(a,b){return DK_ORDER.indexOf(a.key)-DK_ORDER.indexOf(b.key);});return L;};
DK_ORDER.splice(1,0,"standup");
