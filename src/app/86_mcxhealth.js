/* ================= v4.6.0 · Customer health — the customer master cleaning tool, enhanced =================
   You asked for an enhanced customer master cleaning tool on top of your concept (grouping fixes, Region, Replace
   from → to, Customer and Name, the masters in Excel, one name per code). This tab does not add another table to fill
   in: it reads the master and the files, finds what is wrong, ranks it by the KG it moves in the reports, and puts a
   suggested fix beside each finding, with the evidence. One click applies a fix through the same rules the Customer
   grouping tab writes (S.mclean.cust, cmap, nsel), so every fix shows in "Changes made here" and can be undone there.
   - Health: the share of the KG (Daily FC + Dispatch + Actual Sales) that sits on customers with a clean master record,
     the bar split by kind of finding, and what the share becomes after the suggested fixes.
   - Seven checks: not in the master (a code typed wrong, or the same name under another code); blank / "Unassigned" /
     "CHECK" grouping; the same customer twice in the master; spelling variants of one grouping value; the master and
     the customer's own lines disagree on the channel; region and channel disagree; two names for one code.
   - A suggestion is "sure" or "check": sure ones can be applied all at once, a check is always one by one.
   - Open a customer: its master record, what its lines say, the fixes made here, and its findings, on one card.
   Nothing is sent anywhere; the master is not changed, the fixes sit on top of it as before. */
var CMH={lane:"all",q:"",n:25,key:"",D:null,I:Object.create(null)};
var CMH_LANES=[
  {k:"missing",t:"Not in the customer master",c:"#D55E00"},
  {k:"blank",t:"Blank or “Unassigned” grouping",c:"#E69F00"},
  {k:"dupe",t:"Same customer twice",c:"#CC79A7"},
  {k:"spell",t:"Spelling variants",c:"#0072B2"},
  {k:"clash",t:"Master and lines disagree",c:"#56B4E9"},
  {k:"region",t:"Region and channel disagree",c:"#8C7F68"},
  {k:"name",t:"Two names for one code",c:"#7A5BB0"}];
function cmhLane(k){for(var i=0;i<CMH_LANES.length;i++)if(CMH_LANES[i].k===k)return CMH_LANES[i];return CMH_LANES[0];}
/* ---------- matching ---------- */
/* a name as a key: case, spaces, punctuation and the legal suffixes do not count ("Al Noor Co." = "AL NOOR") */
var CMH_LEGAL=/\b(co|company|est|establishment|llc|l l c|ltd|limited|inc|corp|wll|w l l|the)\b/g;
function cmhNameKey(s){s=String(s||"").normalize("NFKC").toLowerCase().replace(/&/g," and ").replace(/[^\p{L}\p{N}]+/gu," ").replace(CMH_LEGAL," ").replace(/\s+/g," ").trim();return s.length>=4?s:"";}
function cmhValKey(s){return String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");}
/* edits between two short texts, a swap of two letters counting one ("Modren" → "Modern"); stops early past max */
function cmhDist(a,b,max){if(a===b)return 0;var la=a.length,lb=b.length;if(Math.abs(la-lb)>max)return max+1;var d=[],i,j;for(i=0;i<=la;i++)d[i]=[i];for(j=0;j<=lb;j++)d[0][j]=j;
  for(i=1;i<=la;i++){var mn=1e9;for(j=1;j<=lb;j++){var v=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,d[i-2][j-2]+1);d[i][j]=v;if(v<mn)mn=v;}if(mn>max)return max+1;}
  return d[la][lb];}
/* two spellings of one value: the same letters (case, spaces, punctuation aside), or one letter off in a word of 7 or
   more — never when they differ in a digit ("Area 1" and "Area 2" are two areas) */
function cmhTypo(a,b){if(a===b)return false;if(a.length===b.length){var i=0;while(i<a.length&&a[i]===b[i])i++;return i<a.length-1&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2);}
  if(Math.abs(a.length-b.length)!==1)return false;var L=a.length>b.length?a:b,Sh=a.length>b.length?b:a;for(var k=0;k<L.length;k++){if(L.slice(0,k)+L.slice(k+1)===Sh)return true;}return false;}
function cmhHow(v,c){if(v===c)return "same";if(v.trim()!==v||/\s{2,}/.test(v))return v.replace(/\s+/g," ").trim()===c?"extra spaces":"spaces and spelling";if(v.toLowerCase()===c.toLowerCase())return "capitals";if(cmhValKey(v)===cmhValKey(c))return "punctuation";return "spelling";}
function cmhSameVal(a,b){var x=cmhValKey(a),y=cmhValKey(b);if(!x||!y)return false;if(x===y)return true;if(Math.min(x.length,y.length)<7)return false;
  if(x.replace(/\D/g,"")!==y.replace(/\D/g,""))return false;return cmhDist(x,y,1)<=1;}
/* ---------- what the files say about each customer: KG by channel, region and depot as the file wrote them ---------- */
function cmhFile(){var o=Object.create(null);function x(c){return o[c]||(o[c]={kg:0,f:0,a:0,ch:{},rg:{},dp:{},mo:{}});}
  S.rows.forEach(function(r){if((r.k!=="f"&&r.k!=="a")||!r.bp||r.bp==="(none)")return;var c=cmCode(r.bp),y=x(c),kg=(r.a||0)+(r.f||0);y.kg+=kg;if(r.k==="f")y.f+=r.f||0;else y.a+=r.a||0;
    var ch=mcOrig(r,"ch"),rg=mcOrig(r,"rg"),dp=mcOrig(r,"dp");if(ch)y.ch[ch]=(y.ch[ch]||0)+kg;if(rg)y.rg[rg]=(y.rg[rg]||0)+kg;if(dp)y.dp[dp]=(y.dp[dp]||0)+kg;if(r.d)y.mo[r.d.slice(0,7)]=1;});
  return o;}
function cmhTop(m){var b="",n=-1,t=0;Object.keys(m||{}).forEach(function(k){t+=m[k];if(m[k]>n){n=m[k];b=k;}});return {v:b,share:t?n/t:0,kg:n,tot:t};}
/* the master's own spelling of a value the reports read (Channel "Dining FS" → "Venue Dining FS" as most rows write it) */
function cmhVocab(a){var o=Object.create(null);if(!a||a.virt||!S.cm)return o;S.cm.items.forEach(function(it){var v=String(it[2][a.i]||"").trim();if(v&&!MC_BAD.test(v))o[v]=(o[v]||0)+1;});return o;}
function cmhToMaster(a,want,norm){if(!a||a.virt)return want;var V=cmhVocab(a),best="",n=-1;Object.keys(V).forEach(function(v){if(norm(v)===want&&V[v]>n){n=V[v];best=v;}});return best||want;}
var CMH_UNK=/^(\(blank\)|\(unknown\)|unassigned|export)$/i; /* a file channel that says nothing about the customer */
/* ---------- the findings ---------- */
function cmhSkips(){return (S.mclean&&S.mclean.chskip)||{};}
function cmhData(){var key=MC_EP+"|"+S.rows.length+"|"+(S.sales||[]).length+"|"+(S.cm?S.cm.loadedAt:"")+"|"+Object.keys(cmhSkips()).length;if(key===CMH.key&&CMH.D)return CMH.D;
  var D={total:0,cust:[],by:Object.create(null),issues:[],ok:!!S.cm},G=mcGroupCols();CMH.key=key;CMH.D=D;CMH.I=Object.create(null);if(!S.cm||!G.length)return D;
  var all=mcCustomers(),F=cmhFile(),CC=mwCustCols()||{},sk=cmhSkips(),jCh=0,jRg=1,aCh=G[0],aRg=G[1];
  all.forEach(function(x){D.by[x.code]=x;D.total+=x.kg+x.sa;x.open=[];});D.cust=all;
  var masterBy=Object.create(null),nameIdx=Object.create(null);S.cm.items.forEach(function(it){it[0].forEach(function(c){masterBy[c]=it;});var k=cmhNameKey(it[1]);if(k)(nameIdx[k]||(nameIdx[k]=[])).push(it);});
  var cityA=S.cm.attrs.filter(function(a){return /^(city\d*|area)$/i.test(String(a.label).trim());})[0];
  function add(o){o.key=o.lane+":"+o.id;if(sk[o.key])return;o.kg=o.kg||0;D.issues.push(o);CMH.I[o.key]=o;(o.codes||[o.code]).forEach(function(c){if(D.by[c])D.by[c].open.push(o);});}
  /* a peer's value: what most master customers with the same channel have in this column (3 or more, 60 % or more) */
  var peerCache=Object.create(null);function peer(a,chVal){if(aCh.virt||!chVal)return null;var k=a.i+"|"+chVal;if(k in peerCache)return peerCache[k];var n=Object.create(null),t=0;
    S.cm.items.forEach(function(it){var c=it[0][0],eff=cmItem(c)||it;if(String(eff[2][aCh.i]||"").trim()!==chVal)return;var v=String(eff[2][a.i]||"").trim();if(!v||MC_BAD.test(v))return;n[v]=(n[v]||0)+1;t++;});
    var tp=cmhTop(n);return (peerCache[k]=tp.v&&t>=3&&tp.share>=0.6?{v:tp.v,n:n[tp.v],t:t}:null);}
  function fileFix(x){var f=F[x.code],out=[];if(!f)return out;var ch=cmhTop(f.ch),rg=cmhTop(f.rg);
    if(!aCh.virt&&ch.v&&!CMH_UNK.test(ch.v)&&ch.share>=0.6)out.push({a:aCh,j:jCh,v:cmhToMaster(aCh,ch.v,normChan),why:"its lines say "+ch.v+" on "+Math.round(ch.share*100)+" % of their KG"});
    if(aRg&&!aRg.virt&&rg.v&&rg.share>=0.6)out.push({a:aRg,j:jRg,v:cmhToMaster(aRg,rg.v,function(v){return normRegion(v,ch.v);}),why:"its lines read "+rg.v});
    return out;}
  function setFix(code,list){return function(){list.forEach(function(s){mcSetCust(code,s.a.label,s.v);});};}
  function fixText(list){return list.map(function(s){return mcColName(s.a)+" → "+s.v;}).join(" · ");}
  /* 1 · not in the customer master */
  var mcodes=Object.keys(masterBy);
  all.forEach(function(x){if(x.inCm||x.fixed)return;var cand=null,why="";
    if(x.code.length>=6){var hits=mcodes.filter(function(m){return Math.abs(m.length-x.code.length)<=1&&cmhTypo(m,x.code);});if(hits.length===1){cand=hits[0];why=hits[0].length===x.code.length?"two neighbouring characters of "+cand+" swapped":"one character of "+cand+(cand.length>x.code.length?" missing":" too many");}}
    if(!cand&&x.nm){var L=nameIdx[cmhNameKey(x.nm)];if(L&&L.length===1){cand=L[0][0][0];why="Actual Sales names it “"+x.nm+"”, the master's name of "+cand;}}
    if(cand){add({lane:"missing",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:true,prob:"Not in the customer master",ev:"Looks like "+cand+" ("+(custName(cand)||"no name")+"): "+why+".",
      fix:"Read "+x.code+" as "+cand,apply:function(){return mcAddCust(x.code,cand);}});return;}
    var ff=fileFix(x),pg=ff.length&&ff[0].j===jCh?G.slice(2).map(function(a,k){if(a.virt||!/customer\s*group/i.test(a.label))return null;var p=peer(a,ff[0].v);return p?{a:a,j:k+2,v:p.v,why:p.n+" of "+p.t+" "+ff[0].v+" customers"}:null;}).filter(Boolean):[];
    var list=ff.concat(pg);
    add({lane:"missing",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:false,prob:"Not in the customer master",
      ev:list.length?"No code or name in the master matches. From the data: "+list.map(function(s){return s.why;}).join("; ")+".":"No code or name in the master matches, and its lines carry no channel.",
      fix:list.length?fixText(list):"",apply:list.length?setFix(x.code,list):null});});
  /* 2 · blank, "Unassigned" or "CHECK" grouping */
  all.forEach(function(x){if(!x.inCm)return;var bad=[];G.forEach(function(a,j){var v=String(x.vals[j]==null?"":x.vals[j]).trim();if(v?MC_BAD.test(v):(j===0||/customer\s*group/i.test(a.label)))bad.push({a:a,j:j,v:v});});if(!bad.length)return;
    var ff=fileFix(x),list=[],miss=[],chNow=String(x.vals[jCh]||"").trim();
    bad.forEach(function(b){var s=ff.filter(function(f){return f.j===b.j;})[0];
      if(!s&&b.j!==jCh&&b.j!==jRg){var chv=MC_BAD.test(chNow)||!chNow?(ff[0]&&ff[0].j===jCh?ff[0].v:""):chNow;var p=chv?peer(b.a,chv):null;if(p)s={a:b.a,j:b.j,v:p.v,why:p.n+" of "+p.t+" "+chv+" customers have "+p.v};}
      if(s)list.push(s);else miss.push(mcColName(b.a));});
    add({lane:"blank",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:!miss.length&&list.length>0,
      prob:bad.map(function(b){return mcColName(b.a)+" "+(b.v?"“"+b.v+"”":"blank");}).join(", "),
      ev:(list.length?list.map(function(s){return s.why;}).join("; ")+".":"")+(miss.length?" No suggestion for "+miss.join(", ")+": set it by hand.":""),
      fix:fixText(list),apply:list.length?setFix(x.code,list):null});});
  /* 3 · the same customer twice in the master (same name; a different city makes it a check: branches?) */
  Object.keys(nameIdx).forEach(function(k){var L=nameIdx[k];if(L.length<2)return;
    var kgOf=function(c){return D.by[c]?D.by[c].kg+D.by[c].sa:0;},rowKg=function(it){return it[0].reduce(function(s,c){return s+kgOf(c);},0);},main=function(it){return it[0].filter(function(c){return D.by[c];}).sort(function(a,b){return kgOf(b)-kgOf(a);})[0]||it[0][it[0].length>1?1:0];};
    if(!L.some(function(it){return rowKg(it)>0;}))return;var rows=L.slice().sort(function(a,b){return rowKg(b)-rowKg(a);}),keep=main(rows[0]),codes=rows.map(main),rest=codes.slice(1),CMm=mcCustMap()||{};
    if(rest.every(function(c){return CMm[c]===keep;}))return; /* already read as one customer */
    var cities=cityA?uniq(rows.map(function(it){return String(it[2][cityA.i]||"").trim();}).filter(Boolean)):[],same=cities.length<=1;
    add({lane:"dupe",id:codes.join("+"),code:keep,codes:codes,name:L[0][1],kg:codes.reduce(function(s,c){return s+kgOf(c);},0),sure:same,
      prob:"Same customer twice: "+codes.join(" and "),
      ev:codes.map(function(c){var it=masterBy[c];return c+" “"+it[1]+"”"+(cityA?" · "+(String(it[2][cityA.i]||"").trim()||"no "+cityA.label.toLowerCase()):"")+" · "+fmtKg(kgOf(c))+" KG";}).join(" | ")+(same?"":". Different "+(cityA?String(cityA.label).trim():"place")+": branches, or one customer?"),
      fix:rest.map(function(c){return "Read "+c+" as "+keep;}).join(" · "),apply:function(){var e="";rest.forEach(function(c){e=e||mcAddCust(c,keep);});return e;}});});
  /* 4 · spelling variants of one grouping value (only where a customer in the files carries one) */
  G.forEach(function(a,j){if(a.virt)return;var V=cmhVocab(a),keys=Object.keys(V),data=Object.create(null);
    all.forEach(function(x){var v=String(x.vals[j]==null?"":x.vals[j]).trim();if(v&&!MC_BAD.test(v)){(data[v]||(data[v]=[])).push(x);if(!(v in V))V[v]=0;}});keys=Object.keys(V);
    var reads=j===jCh?normChan:j===jRg?function(v){return normRegion(v,"");}:(a===CC.dp?normDep:null),par=keys.map(function(v,i){return i;});
    function root(i){while(par[i]!==i)i=par[i]=par[par[i]];return i;}
    for(var p=0;p<keys.length;p++)for(var q=p+1;q<keys.length;q++){if(!cmhSameVal(keys[p],keys[q]))continue;if(reads&&reads(keys[p])===reads(keys[q]))continue;par[root(p)]=root(q);}
    var cl=Object.create(null);keys.forEach(function(v,i){(cl[root(i)]||(cl[root(i)]=[])).push(v);});
    Object.keys(cl).forEach(function(r){var vs=cl[r];if(vs.length<2)return;var kgv=function(v){return (data[v]||[]).reduce(function(s,x){return s+x.kg+x.sa;},0);};
      vs.sort(function(x,y){return V[y]-V[x]||kgv(y)-kgv(x)||(x<y?-1:1);});var canon=vs[0],who=[];vs.slice(1).forEach(function(v){(data[v]||[]).forEach(function(x){who.push(x);});});if(!who.length)return;
      add({lane:"spell",id:a.i+":"+cmhValKey(canon),code:who[0].code,codes:who.map(function(x){return x.code;}),name:"",col:mcColName(a),kg:who.reduce(function(s,x){return s+x.kg+x.sa;},0),sure:true,
        prob:mcColName(a)+" written "+vs.length+" ways",ev:vs.map(function(v,i){return "“"+v.trim()+"”"+(i?" ("+cmhHow(v,canon)+")":"")+" "+V[v]+" in the master"+(data[v]?", "+data[v].length+" in the files":"");}).join(" · ")+". Each spelling is its own value in the slicers.",
        fix:mcColName(a)+" → “"+canon+"” for "+who.length+" customer"+(who.length>1?"s":""),apply:function(){mmLearn(a,vs.slice(1),canon,"spell");who.forEach(function(x){mcSetCust(x.code,a.label,canon);});}});});});
  /* 5 · the master and the customer's own lines disagree on the channel (the master wins in the reports; is it out of date?) */
  if(!aCh.virt)all.forEach(function(x){if(!x.inCm)return;var f=F[x.code];if(!f)return;var t=cmhTop(f.ch),m=String(x.vals[jCh]||"").trim();if(!m||MC_BAD.test(m)||!t.v||CMH_UNK.test(t.v)||t.share<0.8)return;
    if(normChan(m)===t.v)return;var to=cmhToMaster(aCh,t.v,normChan);
    add({lane:"clash",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:false,prob:"Channel: the master says "+m+", its lines say "+t.v,
      ev:t.v+" on "+Math.round(t.share*100)+" % of its "+fmtKg(t.tot)+" KG of Daily FC and Dispatch. The reports read the master's "+normChan(m)+".",fix:mcColName(aCh)+" → "+to,apply:function(){mcSetCust(x.code,aCh.label,to);}});});
  /* 6 · region and channel disagree (Export read as KSA Sales, or International Sales on a KSA channel) */
  if(aRg)all.forEach(function(x){var ch=normChan(String(x.vals[jCh]||"")),rv=String(x.vals[jRg]||"").trim();if(!rv||MC_BAD.test(rv))return;var rg=normRegion(rv,ch);
    if(ch==="Export"&&rg==="KSA Sales"){var to=cmhToMaster(aRg,"International Sales",function(v){return normRegion(v,"Export");});
      add({lane:"region",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:true,prob:"Export customer read as KSA Sales",ev:"Channel "+x.vals[jCh]+", "+mcColName(aRg)+" “"+rv+"”: its KG counts in KSA Sales.",fix:mcColName(aRg)+" → "+to,apply:function(){mcSetCust(x.code,aRg.label,to);}});}
    else if(rg==="International Sales"&&ch&&ch!=="Export"&&!CMH_UNK.test(ch)){var to2=cmhToMaster(aRg,"KSA Sales",function(v){return normRegion(v,ch);});
      add({lane:"region",id:x.code,code:x.code,name:x.name,kg:x.kg+x.sa,sure:false,prob:"International Sales on a KSA channel ("+ch+")",ev:mcColName(aRg)+" “"+rv+"” with channel "+x.vals[jCh]+".",fix:mcColName(aRg)+" → "+to2,apply:function(){mcSetCust(x.code,aRg.label,to2);}});}});
  /* 7 · two names for one code (v4.1.0's list, with its suggestion) */
  var ns=(S.mclean&&S.mclean.nsel)||{};mcNameConflicts().forEach(function(c){if(ns[c.code]||!D.by[c.code])return;
    add({lane:"name",id:c.code,code:c.code,name:c.suggest,kg:c.kg,sure:true,prob:"Two names for one code",ev:c.v.map(function(y){return "“"+y.text+"” ("+y.src.map(function(s){return MC_SRC[s]||s;}).join(", ")+")";}).join(" · "),
      fix:"Read the name “"+c.suggest+"”",apply:function(){mcChoose("n",c.code,c.suggest);}});});
  /* the health: KG on customers with no open finding; and after the sure fixes */
  var clean=0,after=0,seg=Object.create(null);all.forEach(function(x){var kg=x.kg+x.sa;if(!x.open.length){clean+=kg;after+=kg;return;}
    if(x.open.every(function(o){return o.sure&&o.apply;}))after+=kg;var first=CMH_LANES.filter(function(l){return x.open.some(function(o){return o.lane===l.k;});})[0];seg[first.k]=(seg[first.k]||0)+kg;});
  D.clean=clean;D.after=after;D.seg=seg;D.issues.sort(function(a,b){return b.kg-a.kg||(a.key<b.key?-1:1);});return D;}
function cmhPct(v,t){return t?(Math.round(v/t*1000)/10).toFixed(1)+" %":"—";}
/* ---------- the tab ---------- */
function cmhHtml(){if(!S.cm)return '<div class="note-box">Load a <b>customer master</b> first (drop it in “Load data”): the health is read from it and from the files.</div>';
  if(!mcGroupCols().length)return '<div class="note-box">The customer master has no grouping column the tool knows (Channel - Final, Channel Major, Channel Region, Depot, Customer Group, Line of Business, Area).</div>';
  var D=cmhData(),ed=mcCanEdit();if(!D.cust.length)return '<div class="note-box">Load the Compiled Data or an Actual Sales file: the health is measured on the customers in your files.</div>';
  var nNew=D.issues.filter(mmIsNew).length;if(CMH.lane==="new"&&!nNew)CMH.lane="all"; /* v4.7.0: what came with the files loaded since "Mark all as seen" */
  var lanes=CMH_LANES.map(function(l){var L=D.issues.filter(function(o){return o.lane===l.k;});return {l:l,n:L.length,kg:L.reduce(function(s,o){return s+o.kg;},0)};});
  var bar=CMH_LANES.filter(function(l){return D.seg[l.k];}).map(function(l){return '<i style="flex:'+D.seg[l.k]+';background:'+l.c+'" title="'+esc(l.t+": "+fmtKg(D.seg[l.k])+" KG")+'"></i>';}).join("");
  var head='<div class="cmh-head"><div><div class="cmh-score">'+cmhPct(D.clean,D.total)+'</div><div class="cmh-cap">of the KG sits on customers with a clean master record</div></div>'+
    '<div><div class="cmh-bar" role="img" aria-label="'+esc("Clean "+cmhPct(D.clean,D.total)+"; "+CMH_LANES.filter(function(l){return D.seg[l.k];}).map(function(l){return l.t+" "+cmhPct(D.seg[l.k],D.total);}).join("; "))+'"><i style="flex:'+D.clean+';background:var(--good)" title="Clean: '+fmtKg(D.clean)+' KG"></i>'+bar+'</div>'+
    '<div class="cmh-proj">'+fmtKg(D.cust.length)+' customers · '+fmtKg(D.total)+' KG (Daily FC + Dispatch + Actual Sales) · '+(D.after>D.clean?'<b>'+cmhPct(D.after,D.total)+'</b> after the sure fixes below':'every finding below needs a look')+'</div></div></div>';
  var chips='<div class="cmh-lanes" role="group" aria-label="Show findings of one kind"><button type="button" class="cmh-lane'+(CMH.lane==="all"?" on":"")+'" data-cmhl="all">All findings <b>'+fmtKg(D.issues.length)+'</b></button>'+(nNew?'<button type="button" class="cmh-lane mm-lane'+(CMH.lane==="new"?" on":"")+'" data-cmhl="new"><span class="pill mm-new">New</span> since your last cleaning <b>'+fmtKg(nNew)+'</b></button>':'')+
    lanes.map(function(x){return '<button type="button" class="cmh-lane'+(CMH.lane===x.l.k?" on":"")+'" data-cmhl="'+x.l.k+'"'+(x.n?'':' disabled')+'><span class="cmh-dot" style="background:'+x.l.c+'"></span>'+esc(x.l.t)+' <b>'+fmtKg(x.n)+'</b>'+(x.kg?'<span class="k">'+fmtKg(x.kg)+' KG</span>':'')+'</button>';}).join("")+'</div>';
  var q=CMH.q.toLowerCase(),L0=D.issues.filter(function(o){return mmLaneOk(o)&&(!q||((o.codes||[o.code]).join(" ")+" "+(o.name||"")+" "+o.prob).toLowerCase().indexOf(q)>=0);}),L=L0.filter(function(o){return mcfIss(o,D);}); /* v4.7.2: the filters on the master's columns */
  var sure=L.filter(function(o){return o.sure&&o.apply;}),sureKg=sure.reduce(function(s,o){return s+o.kg;},0);
  var ctl='<div class="frow cmh-ctl"><div class="fld" style="flex:1;min-width:180px"><label for="cmhQ">Find</label><input id="cmhQ" type="search" value="'+esc(CMH.q)+'" placeholder="code, name or finding" autocomplete="off"></div>'+
    (ed&&sure.length?'<button class="btn pri" type="button" id="cmhAll">Apply the '+fmtKg(sure.length)+' sure fix'+(sure.length>1?'es':'')+' shown · '+fmtKg(sureKg)+' KG</button>':'')+'</div>';
  var rows=L.slice(0,CMH.n).map(function(o){var l=cmhLane(o.lane);return '<tr data-cmhk="'+esc(o.key)+'"><td class="cmh-who"><span class="cmh-dot" style="background:'+l.c+'" title="'+esc(l.t)+'"></span><div><button type="button" class="cmh-link" data-cmho="'+esc(o.code)+'">'+esc(o.codes&&o.lane!=="spell"?o.codes.join(" + "):o.code)+'</button>'+(o.name?'<div class="cmh-nm">'+esc(o.name)+'</div>':(o.lane==="spell"?'<div class="cmh-nm">'+fmtKg(o.codes.length)+' customer'+(o.codes.length>1?'s':'')+'</div>':''))+'</div></td>'+
      '<td><div class="cmh-prob">'+(mmIsNew(o)?'<span class="pill mm-new">New</span> ':'')+esc(o.prob)+'</div><div class="cmh-ev">'+esc(o.ev)+'</div></td>'+
      '<td>'+(o.fix?'<div class="cmh-fix">'+esc(o.fix)+'</div><div class="cmh-conf">'+(o.sure?'<span class="cmh-sure">sure</span>':'<span class="cmh-chk">check</span>')+'</div>':'<span class="vnote" style="margin:0">Set it by hand</span>')+'</td>'+
      '<td class="cmh-kg">'+fmtKg(o.kg)+'</td>'+
      '<td class="cmh-act">'+(ed?(o.apply?'<button class="btn'+(o.sure?' pri':'')+'" type="button" data-cmha="'+esc(o.key)+'">Apply</button>':'<button class="btn" type="button" data-cmho="'+esc(o.code)+'">Fix by hand</button>')+'<button class="btn" type="button" data-cmhs="'+esc(o.key)+'">'+(o.lane==="memo"?"Keep my cleaning":o.lane==="clash"||o.lane==="dupe"&&!o.sure?"Keep as is":"Not this")+'</button>':'')+'</td></tr>';}).join("");
  var tbl=L.length?'<div class="tblwrap"><table class="mx cmh-q"><thead><tr><th style="text-align:left">Customer</th><th style="text-align:left">Finding and evidence</th><th style="text-align:left">Suggested fix</th><th>KG</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      (L.length>CMH.n?'<div><button class="btn" type="button" id="cmhMore">Show '+fmtKg(Math.min(25,L.length-CMH.n))+' more of '+fmtKg(L.length-CMH.n)+'</button></div>':''):
    '<div class="note-box">'+(D.issues.length?"No finding matches.":"No finding: every customer in the files has a clean master record.")+'</div>';
  var sk=Object.keys(cmhSkips()).length;
  return head+chips+mcfBar(D.cust,"health",L.length,L0.length)+ctl+tbl+'<div class="vnote">Sure: the evidence points one way. Check: look before applying. A fix is written on top of the customer master, as in Customer grouping, where every change is listed with Undo. “Not this” and “Keep as is” hide a finding'+(sk?' ('+fmtKg(sk)+' hidden · <button type="button" class="cmh-link" id="cmhUnskip">show them again</button>)':'')+'.'+(ed?'':' Your role can see the health but not change it.')+'</div>';}
/* ---------- one customer on one card ---------- */
function cmhCard(code){var D=cmhData(),x=D.by[code],base=_cmItemMC(code),eff=cmItem(code),F=cmhFile()[code],ed=mcCanEdit();
  var attrs=S.cm.attrs.slice(0,24),mrow=attrs.map(function(a){var b=base?String(base[2][a.i]||""):"",e=eff?String(eff[2][a.i]||""):"",ch=b!==e;return '<tr><td>'+esc(a.label)+'</td><td>'+(b?esc(b):'<span class="vnote" style="margin:0">—</span>')+'</td><td'+(ch?' class="cmh-chg"':'')+'>'+(e?esc(e):'<span class="vnote" style="margin:0">—</span>')+'</td></tr>';}).join("");
  var tp=function(m,n){var t=0;Object.keys(m||{}).forEach(function(k){t+=m[k];});return Object.keys(m||{}).sort(function(a,b){return m[b]-m[a];}).slice(0,n).map(function(k){return esc(k)+' <span class="vnote" style="margin:0">'+(t?Math.round(m[k]/t*100):0)+' %</span>';}).join("<br>")||"—";};
  var names=[];if(base&&base[1])names.push("“"+base[1]+"” (customer master)");(S.sales||[]).forEach(function(r){if(cmCode(r.cu)===code){var n=mcOrig(r,"cun");if(n&&names.indexOf("“"+n+"” (Actual Sales)")<0)names.push("“"+n+"” (Actual Sales)");}});
  var lines='<dl class="cmh-dl"><dt>Daily FC</dt><dd>'+fmtKg(F?F.f:0)+' KG</dd><dt>Dispatch</dt><dd>'+fmtKg(F?F.a:0)+' KG</dd><dt>Actual Sales</dt><dd>'+fmtKg(x?x.sa:0)+' KG</dd><dt>Months</dt><dd>'+(F?Object.keys(F.mo).sort().join(", "):"—")+'</dd>'+
    '<dt>Channel in its lines</dt><dd>'+tp(F&&F.ch,3)+'</dd><dt>Region in its lines</dt><dd>'+tp(F&&F.rg,2)+'</dd><dt>Depots</dt><dd>'+tp(F&&F.dp,3)+'</dd><dt>Names seen</dt><dd>'+(names.map(esc).join("<br>")||"—")+'</dd></dl>';
  var log=mcLogRows(mcCustomers(),mcGroupCols()).filter(function(r){return r.code===code||r.to===code;}),logH=log.length?'<ul class="cmh-log">'+log.map(function(r){return '<li><b>'+esc(r.col)+'</b>: '+esc(r.from==null?"(none)":r.from||"(blank)")+' → '+esc(r.to||"(blank)")+(r.by?' <span class="vnote" style="margin:0">'+esc(r.by)+'</span>':'')+'</li>';}).join("")+'</ul>':'<div class="vnote">No fix made here yet.</div>';
  var open=x?x.open:[],oh=open.length?open.map(function(o){return '<div class="cmh-oi"><span class="cmh-dot" style="background:'+cmhLane(o.lane).c+'"></span><div><b>'+esc(o.prob)+'</b><div class="cmh-ev">'+esc(o.ev)+'</div>'+(o.fix?'<div class="cmh-fix">'+esc(o.fix)+'</div>':'')+'</div>'+(ed&&o.apply?'<button class="btn'+(o.sure?' pri':'')+'" type="button" data-cmha="'+esc(o.key)+'">Apply</button>':'')+'</div>';}).join(""):'<div class="vnote">No open finding: this customer’s record is clean.</div>';
  return '<div class="cmh-card"><section><h4>Customer master'+(base?'':' <span class="pill">not in it</span>')+'</h4><table class="mx cmh-mt"><thead><tr><th style="text-align:left">Column</th><th style="text-align:left">In the master</th><th style="text-align:left">Read now</th></tr></thead><tbody>'+mrow+'</tbody></table></section>'+
    '<section><h4>Its lines in the files</h4>'+lines+'</section><section><h4>Findings</h4>'+oh+'<h4 style="margin-top:14px">Fixes made here</h4>'+logH+'</section></div>';}
function cmhOpen(code){var x=cmhData().by[code],m=modal(code+(x&&x.name?" · "+x.name:""),cmhCard(code),[{label:"Show in Customer grouping",onClick:function(){MC_TAB="cust";MC_UI.f="all";MC_UI.q=code;mcRedraw();}},{label:"Close",pri:true}]);
  m.el.querySelector(".modal").classList.add("cmh-modal");m.el.querySelectorAll("[data-cmha]").forEach(function(b){b.addEventListener("click",function(){m.close();cmhApply([b.getAttribute("data-cmha")]);});});}
/* ---------- doing it ---------- */
function cmhApply(keys){if(!mcCanEdit())return;var D=cmhData(),before=D.clean/D.total,n=0,err=[];keys.forEach(function(k){var o=CMH.I[k];if(!o||!o.apply)return;var e=o.apply();if(e)err.push((o.code||"")+": "+e);else n++;});
  if(err.length)toast(err.slice(0,2).join(" | "),true);if(!n)return;
  mcCommit("Customer health",n+" fix"+(n>1?"es":"")+" applied",function(){var D2=cmhData();return "Applied "+n+" fix"+(n>1?"es":"")+" — health "+(Math.round(before*1000)/10).toFixed(1)+" % → "+cmhPct(D2.clean,D2.total)+". Saved.";});}
function cmhSkip(key){var m=mcState();if(!m.chskip)m.chskip={};m.chskip[key]={by:S.user||"",at:new Date().toISOString()};mcCommit("Customer health","finding hidden: "+key);}
function cmhWire(host){var tab=host.querySelector("#cmhTab");if(!tab)return;
  tab.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-cmhl")){CMH.lane=b.getAttribute("data-cmhl");CMH.n=25;mcRedraw();return;}
    if(b.hasAttribute("data-cmho")){cmhOpen(b.getAttribute("data-cmho"));return;}
    if(b.hasAttribute("data-cmha")){cmhApply([b.getAttribute("data-cmha")]);return;}
    if(b.hasAttribute("data-cmhs")){cmhSkip(b.getAttribute("data-cmhs"));return;}
    if(b.id==="cmhMore"){CMH.n+=25;mcRedraw();return;}
    if(b.id==="cmhUnskip"){var m=mcState();m.chskip={};mcCommit("Customer health","hidden findings shown again");return;}
    if(b.id==="cmhAll"){var D=cmhData(),q=CMH.q.toLowerCase(),L=D.issues.filter(function(o){return o.sure&&o.apply&&mmLaneOk(o)&&mcfIss(o,D)&&(!q||((o.codes||[o.code]).join(" ")+" "+(o.name||"")+" "+o.prob).toLowerCase().indexOf(q)>=0);});
      modal("Apply "+L.length+" sure fix"+(L.length>1?"es":""),'<p>These fixes are written on top of the customer master and every report reads them. Each one is listed in Customer grouping → “Changes made here”, with Undo.</p><ul class="cmh-list">'+L.slice(0,12).map(function(o){return '<li><b>'+esc(o.fix)+'</b> <span class="vnote" style="margin:0">'+esc(o.code)+' · '+fmtKg(o.kg)+' KG</span></li>';}).join("")+(L.length>12?'<li class="vnote">… and '+(L.length-12)+' more</li>':'')+'</ul>',
        [{label:"Cancel"},{label:"Apply "+L.length,pri:true,onClick:function(){cmhApply(L.map(function(o){return o.key;}));}}],true);return;}});
  tab.addEventListener("input",function(e){if(e.target.id==="cmhQ"){CMH.q=e.target.value;clearTimeout(CMH.t);CMH.t=setTimeout(function(){mcRedraw();var i=document.getElementById("cmhQ");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},250);}});}
if(window.__TEST__)window.__CMH={data:function(){var D=cmhData();return {total:D.total,clean:D.clean,after:D.after,seg:D.seg,issues:D.issues.map(function(o){return {key:o.key,lane:o.lane,code:o.code,codes:o.codes,kg:o.kg,sure:o.sure,fix:o.fix,prob:o.prob};})};},apply:cmhApply,open:cmhOpen,ui:CMH,changed:function(){mcChanged();rebuildIndex();},dist:cmhDist,same:cmhSameVal,nameKey:cmhNameKey};
