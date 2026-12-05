/* ================= v4.7.0 · Cleaning memory — what you cleaned stays clean, and only the new is highlighted =================
   You asked: whatever was cleaned in the item master and the customer master replaces what was there before and the clean
   data is used; a backup is taken with every new cleaning; when new data is added, the same cleaning (the memory) cleans
   it, and only the new missing cleanings are highlighted.
   - The memory is kept for good. Until v4.6.2 a grouping fix came off the list as soon as a loaded customer master had the
     same value, so the next export with the old value brought the old value back and it had to be cleaned again. Every
     fix now stays, with the value it cleaned ("from"), and every master loaded is read through it. When a newly loaded
     master changes a cleaned value to a third value (not the old one), Customer health asks which to keep ("Changed in
     the master after your cleaning"); the reports read your cleaning until you choose.
   - Learned: a spelling fix (Customer health) or "replace this value in this column" (Customer grouping) is also kept as a
     rule for its column. A spelling (the same value written another way) is read for every customer that arrives later
     written the same way. Any other replacement ("Retail" → "Venue Dining FS") is a decision, never applied on its own: a
     customer that arrives later with the old value gets a sure suggestion, "Replaced this way before", one click away.
     Blanks and "Unassigned" / "CHECK" are never learned; a customer whose change you undo is left out of the rule.
   - A backup after every cleaning change: kept in this browser a moment later (cleaning changes share one place, so the
     backups of the loads before them stay), and a backup file when you leave the cleaning tab, if "download a backup
     after each load" is on.
   - New only: every Customer health finding, and every item code the item master lacks, is stamped with the load that
     first showed it. What came with the files loaded since you last pressed "Mark all as seen" carries a "New" tag;
     Customer health can show only those, and the Data page's "Masters & cleaning" tab counts them.
   The masters are not rewritten: the cleaning sits on top of them and every page, Excel file, master export and backup
   reads it, so Undo still brings a value back. Nothing is sent anywhere.                                                   */
var MM={dirty:false,bkAt:"",rec:null,N:null};
function mmHas(o,k){return !!o&&typeof o==="object"&&Object.prototype.hasOwnProperty.call(o,k);}
function mmT(v){return String(v==null?"":v).trim();}
var MM_RESERVED=/^(__proto__|constructor|prototype)$/;
function mmState(){var m=mcState();if(!Array.isArray(m.spell))m.spell=[];if(!m.seen||typeof m.seen!=="object"||Array.isArray(m.seen))m.seen={};
  if(typeof m.ld!=="number"||!isFinite(m.ld)){m.ld=0;m.base=0;}if(typeof m.base!=="number"||!isFinite(m.base))m.base=0;return m;}
function mmAttr(l){if(!S.cm||!S.cm.attrs)return null;l=String(l).trim().toLowerCase();return S.cm.attrs.filter(function(a){return String(a.label).trim().toLowerCase()===l;})[0]||null;}
var MM_MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function mmWhen(iso){var d=iso?new Date(iso):null;if(!d||isNaN(d))return "";return d.getDate()+" "+MM_MON[d.getMonth()]+", "+("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2);}

/* ---------- 1 · every fix keeps the value it cleaned ("from") ---------- */
function mmRaw(c,l){var A=mmAttr(l);if(!A)return undefined; /* a column the master does not have (Channel or Region from the files) */
  var base=_cmItemMC(c);return base?mmT(base[2][A.i]):null;}
var _mcSetCustMM=mcSetCust;mcSetCust=function(code,label,val){var c=cmCode(code),l=String(label).trim().toLowerCase(),raw,o0=S.mclean&&S.mclean.cust&&S.mclean.cust[c],pf=o0&&o0.f&&mmHas(o0.f,l)?o0.f[l]:undefined;
  if(l==="name"){var b=_cmItemMC(c);raw=b?mmT(b[1]):null;}else raw=mmRaw(c,l);
  _mcSetCustMM(code,label,val);if(MM_RESERVED.test(l))return;var o=S.mclean&&S.mclean.cust&&S.mclean.cust[c];
  if(pf!==undefined&&pf!==null&&!(o&&mmHas(o.v,l)))mmExempt(c,l,pf); /* a change taken back: the rules learned leave this customer alone */
  if(!o)return;
  if(l==="name"){if(o.name)o.nf=raw;else delete o.nf;delete o.mvn;return;}
  if(raw===undefined)return;
  if(mmHas(o.v,l)){if(!o.f)o.f={};o.f[l]=raw;if(o.mv)delete o.mv[l];}else{if(o.f)delete o.f[l];if(o.mv)delete o.mv[l];}};
/* f / mv only beside a fix that still exists (Undo and "back to the master's value" take the fix away) */
function mmNorm(){var m=S.mclean;if(!m||!m.cust)return;Object.keys(m.cust).forEach(function(c){var o=m.cust[c];if(!o)return;
  if(o.f)Object.keys(o.f).forEach(function(l){if(!mmHas(o.v,l)&&o.f[l]!=null)mmExempt(c,l,o.f[l]);});
  ["f","mv"].forEach(function(k){if(!o[k])return;Object.keys(o[k]).forEach(function(l){if(!mmHas(o.v,l))delete o[k][l];});if(!Object.keys(o[k]).length)delete o[k];});
  if(!o.name){delete o.nf;delete o.mvn;}});}

/* ---------- 2 · the memory is kept: a master loaded is read through it, no fix is dropped any more ---------- */
mcPrune=function(){var m=S.mclean;if(!m||!m.cust||!S.cm)return 0;var idx=Object.create(null),st={fix:0,clean:0,inM:0,chg:0};
  S.cm.attrs.forEach(function(a){idx[String(a.label).trim().toLowerCase()]=a.i;});
  Object.keys(m.cust).forEach(function(c){var o=m.cust[c];if(!o)return;var base=_cmItemMC(c);
    Object.keys(o.v||{}).forEach(function(l){if(!(l in idx)||MM_RESERVED.test(l))return;var raw=base?mmT(base[2][idx[l]]):null,to=mmT(o.v[l]);st.fix++;if(!o.f)o.f={};
      if(!mmHas(o.f,l))o.f[l]=raw===to?"":raw; /* a fix made before v4.7.0: the master's value now is the value it cleaned */
      if(raw===to){st.inM++;if(o.mv)delete o.mv[l];return;}
      var fr=o.f[l]==null?null:mmT(o.f[l]);
      if(raw===null||raw===fr||MC_BAD.test(raw)){st.clean++;if(o.mv)delete o.mv[l];return;} /* the old value (or a blank, "Unassigned", "CHECK") again: cleaned */
      if(!o.mv)o.mv={};o.mv[l]=raw;st.chg++;}); /* a third value: the master changed it on purpose? Customer health asks */
    if(o.name){var rn=base?mmT(base[1]):null,nm=mmT(o.name);st.fix++;if(!mmHas(o,"nf"))o.nf=rn===nm?"":rn;
      if(rn===nm){st.inM++;delete o.mvn;}else if(rn&&rn!==mmT(o.nf)){o.mvn=rn;st.chg++;}else{st.clean++;delete o.mvn;}}}); /* v4.7.2: a name too */
  mmNorm();MM.rec=st;return 0;};

/* ---------- 3 · learned spellings: a rule for the column, read for every customer, now and later ---------- */
function mmExempt(c,l,from){var m=S.mclean;if(!m||!Array.isArray(m.spell))return;from=mmT(from);m.spell.forEach(function(r){if(r&&r.l===l&&r.from===from){if(!Array.isArray(r.x))r.x=[];if(r.x.indexOf(c)<0)r.x.push(c);}});}
/* the undo in "Changes made here" takes the fix away before it is saved: the customer is left out of the rules first */
function mmUndone(c,l,o){if(!o)return;var fr=o.f&&mmHas(o.f,l)?o.f[l]:mmRaw(c,l);if(fr!=null)mmExempt(c,l,fr);}
function mmLearn(a,froms,to,kind){if(!a||a.virt||!S.cm||!mcCanEdit())return 0;var A=S.cm.attrs.filter(function(x){return x.i===a.i;})[0];if(!A)return 0;
  var l=String(A.label).trim().toLowerCase();to=mmT(to);if(!to||MC_BAD.test(to)||MM_RESERVED.test(l))return 0;var m=mmState(),n=0;
  (froms||[]).forEach(function(f){f=mmT(f);if(!f||MC_BAD.test(f)||f===to)return;
    m.spell=m.spell.filter(function(r){return !(r.l===l&&(r.from===f||r.from===to));}); /* the newer rule wins; no rule back to the value just cleaned */
    m.spell.push({l:l,from:f,to:to,k:kind||(cmhSameVal(f,to)?"spell":"repl"),x:[],by:S.user||"",at:new Date().toISOString()});n++;});return n;}
var MM_RI=null,MM_RIK="",MM_CI=Object.create(null),MM_CIK="";
function mmRules(){var m=S.mclean;if(!m||!Array.isArray(m.spell)||!m.spell.length||!S.cm||!S.cm.attrs)return null;var k=S.cm.loadedAt+"|"+MC_EP+"|"+m.spell.length;if(k===MM_RIK)return MM_RI;MM_RIK=k;
  var idx=Object.create(null);S.cm.attrs.forEach(function(a){idx[String(a.label).trim().toLowerCase()]=a.i;});
  MM_RI=m.spell.filter(function(r){return r&&r.k!=="repl"&&(r.l in idx)&&typeof r.from==="string"&&typeof r.to==="string";}).map(function(r){var x=Object.create(null);(Array.isArray(r.x)?r.x:[]).forEach(function(c){x[c]=1;});return {i:idx[r.l],from:r.from,to:r.to,x:x};});if(!MM_RI.length)MM_RI=null;return MM_RI;} /* only spellings are read on their own */
var _cmItemMM=cmItem;cmItem=function(code){var it=_cmItemMM(code);if(!it)return it;var R=mmRules();if(!R)return it;
  var k=MM_RIK;if(k!==MM_CIK){MM_CI=Object.create(null);MM_CIK=k;}var c=cmCode(code);if(c in MM_CI)return MM_CI[c]||it;
  var vals=null;R.forEach(function(r){if(r.x[c])return;var v=mmT((vals||it[2])[r.i]);if(v===r.from){if(!vals)vals=it[2].slice();vals[r.i]=r.to;}}); /* in the order learned: a → b, then b → c reads c */
  var out=null;if(vals){out=it.slice();out[2]=vals;if(it._mc)out._mc=true;}MM_CI[c]=out;return out||it;};

/* ---------- 4 · "Changed in the master after your cleaning" (Customer health) ---------- */
CMH_LANES.push({k:"memo",t:"Changed in the master after your cleaning",c:"#5B6770"},{k:"learn",t:"Replaced this way before",c:"#882255"});
function mmMemo(D){var m=S.mclean;if(!m||!m.cust)return;var sk=cmhSkips(),n=0;
  Object.keys(m.cust).forEach(function(c){var o=m.cust[c];if(!o)return;n+=mmMemoName(D,c,o,sk);if(!o.mv)return;Object.keys(o.mv).forEach(function(l){if(!mmHas(o.v,l))return;var A=mmAttr(l);if(!A)return;
    var raw=mmT(o.mv[l]),to=mmT(o.v[l]),fr=o.f&&mmHas(o.f,l)?o.f[l]:null,id=c+":"+A.i+":"+cmhValKey(raw),key="memo:"+id;if(sk[key])return;var x=D.by[c],col=mcColName(A);
    var it={lane:"memo",id:id,key:key,code:c,name:x?x.name:(custName(c)||""),kg:x?x.kg+x.sa:0,sure:false,prob:col+": the master changed it after your cleaning",
      ev:"The master now says “"+raw+"”. You cleaned "+(fr==null?"it (the customer was not in the master then)":fr?"“"+fr+"”":"a blank")+" to “"+to+"”; the reports read your cleaning until you choose.",
      fix:"Take the master’s “"+raw+"”",apply:function(){mcSetCust(c,A.label,raw);}};
    D.issues.push(it);CMH.I[key]=it;if(x)x.open.push(it);n++;});});return n;}
/* v4.7.2 · a customer name the master changed to another name after you named the customer here */
function mmMemoName(D,c,o,sk){if(!o.mvn||!o.name)return 0;var rn=mmT(o.mvn),id=c+":name:"+cmhValKey(rn),key="memo:"+id;if(sk[key])return 0;var x=D.by[c];
  var it={lane:"memo",id:id,key:key,code:c,name:o.name,kg:x?x.kg+x.sa:0,sure:false,prob:"Name: the master changed it after your cleaning",
    ev:"The master now names it “"+rn+"”. You named it “"+o.name+"”"+(o.nf?" (the master had “"+o.nf+"”)":"")+"; every page reads your name until you choose.",
    fix:"Take the master’s name “"+rn+"”",apply:function(){mcSetCust(c,"name",rn);}};
  D.issues.push(it);CMH.I[key]=it;if(x)x.open.push(it);return 1;}
/* a replacement learned (not a spelling): a sure suggestion for a customer that came later with the old value */
function mmLearned(D){var m=S.mclean;if(!m||!Array.isArray(m.spell))return 0;var R=m.spell.filter(function(r){return r&&r.k==="repl";});if(!R.length)return 0;
  var G=mcGroupCols(),sk=cmhSkips(),fx=m.cust||{},n=0;
  R.forEach(function(r){var j=-1;G.forEach(function(a,k){if(!a.virt&&String(a.label).trim().toLowerCase()===r.l)j=k;});if(j<0)return;var A=G[j],ex=Array.isArray(r.x)?r.x:[],col=mcColName(A);
    D.cust.forEach(function(x){if(!x.inCm||ex.indexOf(x.code)>=0||mmT(x.vals[j])!==r.from)return;if(fx[x.code]&&fx[x.code].v&&mmHas(fx[x.code].v,r.l))return;
      var id=x.code+":"+A.i+":"+cmhValKey(r.from),key="learn:"+id;if(sk[key])return;
      var it={lane:"learn",id:id,key:key,code:x.code,name:x.name,kg:x.kg+x.sa,sure:true,prob:col+" “"+r.from+"”: you replaced it before",
        ev:"You replaced “"+r.from+"” with “"+r.to+"” in "+col+(r.at?" on "+mmWhen(r.at):"")+(r.by?" ("+r.by+")":"")+"; this customer came later, written the same way.",
        fix:col+" → “"+r.to+"”",apply:function(){mcSetCust(x.code,A.label,r.to);}};
      D.issues.push(it);CMH.I[key]=it;x.open.push(it);n++;});});return n;}

/* ---------- 5 · new since you last marked them seen ---------- */
function mmSig(){return [(S.datasets||[]).map(function(d){return d.id;}).join(","),S.rows.length,(S.sales||[]).length,S.cm?S.cm.loadedAt||"":"",S.im?S.im.loadedAt||"":""].join("|");}
/* a load is seen as a change of what is loaded (files, rows, the masters' load time), whatever the order of saving and drawing.
   Files loaded after you cleaned something start a new batch: what was open before them is no longer new. Files loaded one
   after another with no cleaning between them (a month's data, then its customer master) are one batch. Before anything
   has been cleaned there is no "last cleaning": nothing is tagged New and Customer health opens on all its findings. */
function mmTick(){if(!mcCanEdit())return null;var m=mmState(),s=mmSig();if(typeof m.sig!=="string")m.sig=s;
  else if(m.sig!==s){m.sig=s;var had=mcHasRules();if(m.cl){m.base=m.ld;m.baseAt=new Date().toISOString();m.cl=0;}m.ld++;if(!had)m.base=m.ld;else CMH.lane="new";}return m;}
function mmUnits(o){return (o.codes&&o.codes.length?o.codes:[o.code]).map(function(c){return o.key+"@"+c;});} /* one per customer: a spelling met again on a new customer is new */
function mmStamp(units){var m=mmTick();if(!m)return;units.forEach(function(u){if(!mmHas(m.seen,u))m.seen[u]=m.ld;});}
function mmStampIssues(L){if(!mcCanEdit())return;var u=[];L.forEach(function(o){u.push.apply(u,mmUnits(o));});mmStamp(u);}
function mmNewU(u){var m=S.mclean;return !!(m&&mmHas(m.seen,u)&&typeof m.seen[u]==="number"&&m.seen[u]>(m.base||0));}
function mmIsNew(o){return mmUnits(o).some(mmNewU);}
function mmLaneOk(o){return CMH.lane==="all"||(CMH.lane==="new"?mmIsNew(o):o.lane===CMH.lane);}
function mmItemMiss(){if(!S.im)return [];var D=mcDataCodes(),RM=mcCodeMap()||{};return Object.keys(D).filter(function(c){return !D[c].inIm&&!RM[c];});}
var _cmhDataMM=cmhData;cmhData=function(){var D=_cmhDataMM();if(!D||!D.ok)return D;if(!D._mm){D._mm=1;try{if(mmMemo(D)+mmLearned(D))D.issues.sort(function(a,b){return b.kg-a.kg||(a.key<b.key?-1:1);});}catch(e){console.error(e);}}try{mmStampIssues(D.issues);}catch(e){console.error(e);}return D;};
function mmCounts(){var N={cust:0,items:0,total:0},has=S.rows.length||(S.sales||[]).length;MM.N=N;if(!mcCanEdit()||!has)return N;
  if(S.cm&&mcGroupCols().length)N.cust=cmhData().issues.filter(mmIsNew).length;
  if(S.im){var L=mmItemMiss();mmStamp(L.map(function(c){return "ic@"+c;}));N.items=L.filter(function(c){return mmNewU("ic@"+c);}).length;}
  N.total=N.cust+N.items;return N;}
function mmNewTotal(){return MM.N?MM.N.total:0;}
function mmSeenAll(){if(!mcCanEdit())return;var m=mmState();mmCounts();m.base=m.ld;m.baseAt=new Date().toISOString();
  var keep=Object.create(null),has=S.rows.length||(S.sales||[]).length;if(has&&S.cm&&mcGroupCols().length)cmhData().issues.forEach(function(o){mmUnits(o).forEach(function(u){keep[u]=1;});});
  if(has)mmItemMiss().forEach(function(c){keep["ic@"+c]=1;});var ns={};Object.keys(m.seen).forEach(function(u){if(keep[u])ns[u]=m.seen[u];});m.seen=ns; /* only what is open now is remembered */
  CMH.lane="all";mcCommit("Cleaning","new findings marked as seen",function(){return "Marked as seen. From now on only what the next files bring is tagged New. Saved.";});}

/* ---------- 6 · a backup with every cleaning change ---------- */
var _mcCommitMM=mcCommit;mcCommit=function(action,detail,msg){MM.dirty=true;mmNorm();if(mcCanEdit())mmState().cl=1;return _mcCommitMM(action,detail,msg);};
var _bkRunMM=bkRun;bkRun=function(reason,opts){return _bkRunMM(reason,opts).then(function(pl){if(pl){MM.bkAt=pl.exportedAt;if(opts&&opts.download)MM.dirty=false;}return pl;});};
/* leaving the cleaning tab (another Data tab, or another page) after a change downloads one backup file */
function mmLeave(){if(!MM.dirty)return;MM.dirty=false;if(bkAuto()&&can("downloadData"))bkRun("after cleaning",{download:true});}
var MM_PG=null,_renderPageMM=renderPage;renderPage=function(){var was=MM_PG,r=_renderPageMM.apply(this,arguments);MM_PG=S.page;if(MM.dirty&&was==="data"&&S.page!=="data")mmLeave();return r;};
document.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest(".dt-tabs [data-dt]"):null;if(!b||!MM.dirty)return;var k=b.getAttribute("data-dt");if(k!=="masters"&&k!=="all")mmLeave();},true);
var _applyLoadedMM=applyLoaded;applyLoaded=function(obj){_applyLoadedMM(obj);MM.dirty=false;MM.N=null;MM.rec=null;};

/* ---------- 7 · the memory on the cleaning card ---------- */
function mmStripHtml(){if(!mcCanEdit()||(!S.cm&&!S.im))return "";var m=S.mclean||{},N=mmCounts(),R=MM.rec;
  var nCu=Object.keys(m.cust||{}).length+(m.cmap||[]).length+Object.keys(m.nsel||{}).length,nSp=(m.spell||[]).filter(function(r){return r.k!=="repl";}).length,nRp=(m.spell||[]).length-nSp,nCo=(m.codes||[]).length,nDs=Object.keys(m.dsel||{}).length,nSk=Object.keys(m.chskip||{}).length,nTr=Object.keys(m.tray||{}).length;
  var pl=function(n,a,b){return fmtKg(n)+" "+(n===1?a:b);},bits=[];
  if(nCu)bits.push(pl(nCu,"customer fix","customer fixes"));if(nSp)bits.push(pl(nSp,"spelling","spellings")+" learned");if(nRp)bits.push(pl(nRp,"replacement","replacements")+" learned");if(nCo)bits.push(pl(nCo,"item code replaced","item codes replaced"));
  if(nDs)bits.push(pl(nDs,"item description chosen","item descriptions chosen"));if(nTr)bits.push(pl(nTr,"tray weight","tray weights"));if(nSk)bits.push(pl(nSk,"finding left as it is","findings left as they are"));
  var mem='<div class="mm-h"><b>Cleaning memory</b> · '+(bits.length?bits.join(" · ")+'. Kept and applied to every file and master you add, so what you cleaned stays clean.':'nothing cleaned yet. Every fix made here is remembered and applied to the files and masters you add later.')+'</div>';
  var rec=R&&R.fix?'<div class="mm-l">In the customer master as loaded the memory cleans <b>'+pl(R.clean,"value","values")+'</b>'+(R.inM?'; the master itself now has '+fmtKg(R.inM):'')+(R.chg?'; <b>'+fmtKg(R.chg)+'</b> changed in the master after your cleaning (Customer health asks which to keep)':'')+'.</div>':'';
  var nw=N.total?'<div class="mm-l mm-newl"><span class="pill mm-new">New</span> <b>'+fmtKg(N.total)+' to clean</b> came with the files loaded '+(m.baseAt?'after your last cleaning ('+esc(mmWhen(m.baseAt))+')':'before your first cleaning')+': '+
      [N.cust?fmtKg(N.cust)+' in Customer health':'',N.items?pl(N.items,"item code","item codes")+' the item master lacks':''].filter(Boolean).join(' · ')+'. <span class="mm-btns"><button class="btn pri" type="button" id="mmShowNew">Show the new</button><button class="btn" type="button" id="mmSeen">Mark all as seen</button></span></div>':
    ((m.ld||0)>(m.base||0)||m.baseAt?'<div class="mm-l">Nothing new to clean in the files loaded'+(m.baseAt?' after your last cleaning ('+esc(mmWhen(m.baseAt))+')':'')+'.</div>':'');
  var sp=nSp+nRp?'<details class="mm-sp"><summary>Learned ('+fmtKg(nSp+nRp)+') — spellings are read for customers added later; replacements are suggested for them</summary><ul>'+m.spell.map(function(r,i){var A=mmAttr(r.l);
      return '<li><span>'+esc(A?mcColName(A):r.l)+': “'+esc(r.from)+'” → “'+esc(r.to)+'” <span class="vnote" style="margin:0">'+(r.k==="repl"?"replacement, suggested":"spelling, read")+(r.by?' · '+esc(r.by):'')+'</span></span><button class="btn" type="button" data-mmf="'+i+'" title="Customers already fixed stay fixed; customers added later are no longer cleaned with it">Forget</button></li>';}).join("")+'</ul></details>':'';
  var bk='<div class="vnote mm-bk">Each cleaning change is kept in a backup in this browser a moment later'+(bkAuto()&&can("downloadData")?', and a backup file is downloaded when you leave this tab':'')+'.'+(MM.bkAt?' Last backup: '+esc(mmWhen(MM.bkAt))+'.':'')+'</div>';
  return '<div class="mm-strip" id="mmStrip" role="region" aria-label="Cleaning memory">'+mem+rec+nw+sp+bk+'</div>';}
var _mcCardHtmlMM=mcCardHtml;mcCardHtml=function(){var s="";try{s=mmStripHtml();}catch(e){console.error(e);}return s+_mcCardHtmlMM();};
var _mcWireMM=mcWire;mcWire=function(host){_mcWireMM(host);var s=host.querySelector("#mmStrip");if(!s)return;
  s.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
    if(b.id==="mmShowNew"){var N=MM.N||{};if(N.cust){MC_TAB="health";CMH.lane="new";CMH.n=25;}else MC_TAB="codes";mcRedraw();var t=document.querySelector("#mcCard .mcl-tabs");if(t)t.scrollIntoView({block:"start"});return;}
    if(b.id==="mmSeen"){mmSeenAll();return;}
    if(b.hasAttribute("data-mmf")){var m=mmState(),i=+b.getAttribute("data-mmf"),r=m.spell[i];if(!r)return;m.spell.splice(i,1);mcCommit("Cleaning","learned rule forgotten: “"+r.from+"” → “"+r.to+"”");}});};
if(window.__TEST__)window.__MM={state:function(){var m=S.mclean||{};return JSON.parse(JSON.stringify({spell:m.spell||[],ld:m.ld,base:m.base,baseAt:m.baseAt||"",seen:Object.keys(m.seen||{}).length,cust:m.cust||{}}));},
  counts:function(){return mmCounts();},rec:function(){return MM.rec;},dirty:function(){return MM.dirty;},bkAt:function(){return MM.bkAt;},isNew:function(k){var o=CMH.I[k];return o?mmIsNew(o):null;},seenAll:mmSeenAll,leave:mmLeave,
  eff:function(code,label){var it=cmItem(code),A=mmAttr(label);return it&&A?mmT(it[2][A.i]):null;},raw:function(code,label){var r=mmRaw(cmCode(code),label);return r===undefined?"(no column)":r;},miss:function(){return mmItemMiss();},
  newCodes:function(){return mmItemMiss().filter(function(c){return mmNewU("ic@"+c);});}};
