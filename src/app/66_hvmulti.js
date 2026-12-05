/* ================= Harvest plan: several cages a day, and several weeks at once =================
   · A harvest day can now hold several harvests — each with its own cage, ABW (kg) and, if known, MT. The day's ABW is
     the MT-weighted ABW of its cages (or their average when no MT is given). Older weeks with one cage and one ABW keep
     working and become the first cage when edited. The paste reads several Cage / ABW rows, or “316 / 204” in one cell.
   · Upload / paste several weeks: a whole planning sheet (or one sheet per week in an Excel file) is split into weeks —
     each block takes its date from the block, otherwise the next Saturday after the previous one.
   · KPIs tab: the cages planned in the HP tables for the selected dates can be copied into the harvest tool's cages.
   · Dune: a cage board — one card per planned cage with its MT, ABW against the acceptance range and the matching pond
     in the actual harvest.                                                                                            */
function hvDayCages(info){info=info||{};var L=Array.isArray(info.cages)?info.cages:null;
  if(L)return L.filter(function(g){return g&&((g.cage!=null&&String(g.cage).trim()!=="")||isFinite(+g.abw)&&+g.abw>0||isFinite(+g.mt)&&+g.mt>0);}).map(function(g){return {cage:String(g.cage==null?"":g.cage).trim(),abw:isFinite(+g.abw)&&+g.abw>0?+g.abw:null,mt:isFinite(+g.mt)&&+g.mt>0?+g.mt:null};});
  if((info.cage!=null&&String(info.cage).trim()!=="")||+info.abw>0)return [{cage:String(info.cage==null?"":info.cage).trim(),abw:+info.abw>0?+info.abw:null,mt:null}];return [];}
function hvDayAbw(info){var L=hvDayCages(info).filter(function(g){return g.abw>0;});if(!L.length)return null;
  if(L.every(function(g){return g.mt>0;})){var m=sum(L,function(g){return g.mt;});return sum(L,function(g){return g.mt*g.abw;})/m;}return sum(L,function(g){return g.abw;})/L.length;}
/* one Cage or ABW cell of a paste: several values split on “/ , ; & + and” (ABW keeps decimal commas) */
function hvPasteCageCell(info,kind,c){var L=info.cages||(info.cages=[]);
  if(kind==="cage"){var parts=c.split(/\s*[\/,;&+]\s*|\s+and\s+/i).map(function(x){return x.trim();}).filter(Boolean);
    if(!parts.some(function(x){return /\d/.test(x);})){info.note=c;if(!L.length)delete info.cages;return;}
    parts.forEach(function(x){var free=L.filter(function(g){return g.cage==null||g.cage==="";})[0];if(free)free.cage=x;else L.push({cage:x});});return;}
  var vs=c.split(/\s*[\/;&+]\s*|\s+and\s+/i).map(hvNum).filter(function(v){return isFinite(v)&&v>0;}),ai=info._ai||0;
  vs.forEach(function(v){if(L[ai])L[ai].abw=v;else L.push({cage:"",abw:v});ai++;});info._ai=ai;if(!L.length)delete info.cages;}
/* the Cage / ABW rows of the week table: read-only lists, or an editor with one line per harvest */
function hvCageRows(D,edit,w){
  if(!edit){var anyMt=D.some(function(d){return hvDayCages(d.info).some(function(g){return g.mt>0;});});
    var row=function(lbl,f){return '<tr class="inf"><th class="lbl">'+lbl+'</th><th></th>'+D.map(function(d){var L=hvDayCages(d.info);return '<td colspan="3">'+f(L,d)+'</td>';}).join("")+'<td colspan="4"></td></tr>';};
    return row("Cage",function(L){return L.map(function(g){return '<span class="hvcg-c">'+esc(g.cage||"—")+'</span>';}).join(" ");})+
      row("ABW (kg)",function(L,d){var a=hvDayAbw(d.info);return L.map(function(g){return g.abw==null?"—":String(g.abw);}).join(" · ")+(L.length>1&&a?' <b title="Day ABW: MT-weighted when every cage has MT, else the average">→ '+a.toFixed(2)+'</b>':"");})+
      (anyMt?row("Cage MT",function(L){return L.map(function(g){return g.mt==null?"—":fmtMT(g.mt);}).join(" · ");}):"");}
  return '<tr class="inf"><th class="lbl">Cages<br><span class="vnote" style="margin:0">cage · ABW kg · MT</span></th><th></th>'+D.map(function(d){var day=w.days[d.d]||{},L=Array.isArray(day.cages)?day.cages:hvDayCages(day);if(!L.length)L=[{cage:"",abw:null,mt:null}]; // blank lines stay visible while editing
    return '<td colspan="3" class="hvcg-ed">'+L.map(function(g,i){return '<div class="hvcg-line"><input type="text" data-cg-d="'+d.d+'" data-cg-i="'+i+'" data-cg-k="cage" value="'+esc(g.cage||"")+'" placeholder="Cage" maxlength="20">'+
      '<input type="number" step="0.01" min="0" data-cg-d="'+d.d+'" data-cg-i="'+i+'" data-cg-k="abw" value="'+(g.abw==null?"":g.abw)+'" placeholder="ABW">'+
      '<input type="number" step="0.1" min="0" data-cg-d="'+d.d+'" data-cg-i="'+i+'" data-cg-k="mt" value="'+(g.mt==null?"":g.mt)+'" placeholder="MT">'+
      (L.length>1?'<button type="button" class="btn hvcg-x" data-cgdel="'+d.d+'|'+i+'" title="Remove this harvest">×</button>':'')+'</div>';}).join("")+
      '<button type="button" class="btn hvcg-add" data-cgadd="'+d.d+'">+ cage</button></td>';}).join("")+'<td colspan="4"></td></tr>';}
function hvWireCageRows(el,dr){
  function list(d){var day=dr.days[d]||(dr.days[d]={});if(!Array.isArray(day.cages)){day.cages=hvDayCages(day);delete day.cage;delete day.abw;}if(!day.cages.length)day.cages.push({cage:"",abw:null,mt:null});return day.cages;}
  el.querySelectorAll("[data-cg-d]").forEach(function(i){i.addEventListener("input",function(){var L=list(i.getAttribute("data-cg-d")),g=L[+i.getAttribute("data-cg-i")]||(L[+i.getAttribute("data-cg-i")]={}),k=i.getAttribute("data-cg-k");
    if(k==="cage")g.cage=i.value.trim();else{var v=parseFloat(i.value);g[k]=isFinite(v)&&v>0?v:null;}});});
  el.querySelectorAll("[data-cgadd]").forEach(function(b){b.addEventListener("click",function(){list(b.getAttribute("data-cgadd")).push({cage:"",abw:null,mt:null});renderPage(true);});});
  el.querySelectorAll("[data-cgdel]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-cgdel").split("|"),L=list(k[0]);L.splice(+k[1],1);renderPage(true);});});}
/* clean a saved day: drop empty cage lines, and the list when nothing is left */
var _hvPersistCG=hvPersist;hvPersist=function(action,detail){Object.keys(S.hvPlan||{}).forEach(function(p){(S.hvPlan[p].weeks||[]).forEach(function(w){Object.keys(w.days||{}).forEach(function(d){var day=w.days[d];
  if(Array.isArray(day.cages)){day.cages=hvDayCages(day);if(!day.cages.length)delete day.cages;}if(!Object.keys(day).length)delete w.days[d];});});});return _hvPersistCG(action,detail);};

/* ---------- several weeks at once ---------- */
var HV_MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
function hvFindDate(s){s=String(s||"");var m,p=function(y,mo,d){y=+y;if(y<100)y+=2000;var dt=new Date(Date.UTC(y,mo-1,+d));return isNaN(dt)||dt.getUTCMonth()!==mo-1?null:dt.toISOString().slice(0,10);};
  if((m=/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s)))return p(m[1],+m[2],m[3]);
  if((m=/\b(\d{1,2})[-\s\/.](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[-\s\/.,]*(\d{2,4})\b/i.exec(s)))return p(m[3],HV_MON[m[2].toLowerCase()],m[1]);
  if((m=/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(s)))return p(m[3],HV_MON[m[1].toLowerCase()],m[2]);
  if((m=/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(s)))return p(m[3],+m[2],m[1]); // day first, as in the planning sheets
  return null;}
/* split a pasted sheet into week blocks: a new block starts at a header, Cage, date or "Week" line after size rows */
function hvSplitWeeks(text,sizes,p){var lines=String(text||"").split(/\r?\n/),blocks=[],cur=null;
  function start(){cur={lines:[],date:null,sized:false};blocks.push(cur);}start();
  lines.forEach(function(line){if(!line.trim())return;var cells=line.split("\t"),lab=String(cells[0]||"").trim(),L=lab.toLowerCase(),nums=cells.slice(1).map(hvNum).some(isFinite);
    var isSize=!!(lab&&hvMatchSize(lab,sizes,p))&&nums,isHead=/ho size range|size range|^sizes?$|^week\b|^wk\s*#?\s*\d+|^cage\b/.test(L),dt=isSize?null:hvFindDate(line);
    if(cur.sized&&(isHead||dt))start();
    if(dt&&!cur.date)cur.date=dt;if(isSize||(!lab&&nums))cur.sized=true;
    if(isSize||/^cage|^abw|^note/.test(L)||(!lab&&nums))cur.lines.push(line);});
  return blocks.filter(function(b){return b.sized;});}
function hvReadWeekFiles(files){return Promise.all(Array.prototype.map.call(files||[],function(f){return new Promise(function(res){var r=new FileReader();
  r.onload=function(){try{if(/\.(csv|txt)$/i.test(f.name)){res(String(r.result).replace(/,/g,"\t"));return;}
    var wb=XLSX.read(new Uint8Array(r.result),{type:"array",cellDates:true,dateNF:"yyyy-mm-dd"});
    res(wb.SheetNames.map(function(n){return "Week\t"+n+"\n"+XLSX.utils.sheet_to_csv(wb.Sheets[n],{FS:"\t",RS:"\n",blankrows:false,dateNF:"yyyy-mm-dd"});}).join("\n"));}catch(e){res("");}};
  if(/\.(csv|txt)$/i.test(f.name))r.readAsText(f);else r.readAsArrayBuffer(f);});})).then(function(t){return t.join("\n");});}
function hvWeeksFrom(text,p,first){var sizes=hvPlanSizes(p),B=hvSplitWeeks(text,sizes,p),prev=null;
  return B.map(function(b){var st=b.date?hvSaturday(b.date):prev?hvAddDays(prev,7):first;prev=st;var r=hvParsePaste(b.lines.join("\n"),sizes,p),days={},hp=0,cg=0,hd=0;
    for(var k=0;k<7;k++){var d=hvAddDays(st,k),day={};if(Object.keys(r.hp[k]).length){day.hp=r.hp[k];hp+=sum(Object.keys(r.hp[k]),function(s){return r.hp[k][s];});if(sum(Object.keys(r.hp[k]),function(s){return r.hp[k][s];})>0)hd++;}
      Object.assign(day,r.info[k]);cg+=hvDayCages(day).length;if(Object.keys(day).length)days[d]=day;}
    return {start:st,dated:!!b.date,open:r.open,days:days,matched:r.matched,unmatched:r.unmatched,hp:hp,cages:cg,hdays:hd};}).filter(function(w){return w.matched;});}
function hvMultiWeek(p,sl){var L=hvLedger(p),first=L.length?hvAddDays(L[L.length-1].start,7):hvSaturday(sl.from||new Date().toISOString().slice(0,10)),found=[];
  modal("Upload or paste several weeks — "+p,'<div class="vnote" style="margin-top:0">Paste the planning sheet with several weeks one under the other, or choose an Excel file (one sheet per week, or the weeks stacked on one sheet). Each week is a block of size rows with its Cage / ABW rows; a date in the block (e.g. Saturday, September 5, 2026 or 05-Sep-26) sets its week, otherwise weeks follow on from the first one.</div>'+
    '<div class="frow"><div class="fld"><label>Excel / CSV file(s)</label><input type="file" id="hvWkF" accept=".xlsx,.xls,.xlsm,.csv,.txt" multiple></div><div class="fld"><label>First week starts (when no date)</label><input type="date" id="hvWkS" value="'+first+'"></div>'+
    '<label class="chk" style="align-self:flex-end"><input type="checkbox" id="hvWkR"> replace weeks that already exist</label></div><textarea id="hvWkT" rows="9" style="width:100%;font-family:monospace;font-size:12px" placeholder="…or paste here"></textarea>'+
    '<div class="frow"><button type="button" class="btn" id="hvWkRead">Read the weeks</button></div><div id="hvWkP"></div><div class="errline" id="hvWkE"></div>',
    [{label:"Cancel"},{label:"Add these weeks",pri:true,onClick:function(back,close){if(!found.length){back.querySelector("#hvWkE").textContent="Read the weeks first.";return false;}
      var P=hvPlanOf(p),rp=back.querySelector("#hvWkR").checked,add=0,skip=0,rep=0;
      found.forEach(function(w){var ex=P.weeks.filter(function(x){return x.start===w.start;})[0],nw={start:w.start,open:w.open||{},days:w.days};if(ex&&!rp){skip++;return;}if(ex){P.weeks=P.weeks.map(function(x){return x.start===w.start?nw:x;});rep++;}else{P.weeks.push(nw);add++;}});
      P.weeks.sort(function(a,b){return a.start<b.start?-1:1;});close();
      hvPersist("Harvest plan","uploaded "+(add+rep)+" week(s)").then(function(){toast(add+" week(s) added"+(rep?", "+rep+" replaced":"")+(skip?", "+skip+" already there (tick replace to overwrite)":"")+".");renderPage(true);});return false;}}],false);
  var back=document.querySelector("#modalRoot .modal");if(!back)return;
  back.querySelector("#hvWkRead").addEventListener("click",function(){var fi=back.querySelector("#hvWkF");hvReadWeekFiles(fi.files).then(function(ft){var txt=(ft?ft+"\n":"")+back.querySelector("#hvWkT").value;
    found=hvWeeksFrom(txt,p,hvSaturday(back.querySelector("#hvWkS").value||first));var ex={};hvPlanGet(p).weeks.forEach(function(w){ex[w.start]=1;});
    back.querySelector("#hvWkE").textContent=found.length?"":"No week with size rows was recognised.";
    back.querySelector("#hvWkP").innerHTML=found.length?'<div class="tblwrap" style="max-height:260px"><table class="mx"><thead><tr><th style="text-align:left">Week (Sat – Fri)</th><th>From</th><th>Size rows</th><th>HP MT</th><th>Harvest days</th><th>Cages</th><th></th></tr></thead><tbody>'+
      found.map(function(w){return '<tr><td style="text-align:left">'+esc(dLabel(w.start)+" – "+dLabel(hvAddDays(w.start,6)))+'</td><td>'+(w.dated?"date in sheet":"follows on")+'</td><td>'+w.matched+'</td><td>'+fmtMT(w.hp)+'</td><td>'+w.hdays+'</td><td>'+w.cages+'</td><td>'+(ex[w.start]?'<span class="vnote" style="margin:0">already in the plan</span>':'')+'</td></tr>';}).join("")+'</tbody></table></div>':"";});});}

/* ---------- KPIs tab: the HP-table cages for the selected dates, and copying them into the harvest tool ---------- */
function hvPlanCages(p,from,to){var by={},order=[];hvLedger(p).forEach(function(x){x.days.forEach(function(d){if((from&&d.d<from)||(to&&d.d>to))return;var L=hvDayCages(d.info),dm=x.sizes.reduce(function(a,s){return a+d.hp[s];},0);if(!L.length)return;
  var known=sum(L,function(g){return g.mt||0;}),nmt=L.filter(function(g){return !(g.mt>0);}).length;
  L.forEach(function(g){var k=g.cage||"(no cage)",q=by[k];if(!q){q=by[k]={cage:k,mt:0,aw:0,am:0,days:{},abws:[]};order.push(k);}var mt=g.mt>0?g.mt:nmt?Math.max(0,dm-known)/nmt:0;q.mt+=mt;q.days[d.d]=1;
    if(g.abw>0){q.abws.push(g.abw);q.aw+=g.abw*(mt||1);q.am+=(mt||1);}});});});
  return order.map(function(k){var q=by[k];return {cage:q.cage,mt:q.mt,abw:q.am?q.aw/q.am:null,days:Object.keys(q.days).sort(),n:q.abws.length};});}
var _hvSectionCG=hvSection;hvSection=function(x,i,sl){var h=_hvSectionCG(x,i,sl),P=hvPlanCages(x.p,sl.from,sl.to).filter(function(g){return g.abw>0;});if(!P.length)return h;
  var c=x.cfg.base||x.cfg,canTry=true,bar='<div class="span12 hvcg-note" style="grid-column:1/-1" data-html2canvas-ignore="true"><span>The HP tables plan <b>'+P.length+' cage'+(P.length===1?"":"s")+'</b> in these dates ('+esc(P.map(function(g){return g.cage+" "+g.abw.toFixed(2)+" kg";}).join(" · "))+').</span>'+
    (canTry?' <button type="button" class="btn" data-hvusecg="'+esc(x.p)+'">Use them as the harvest tool’s cages</button>':'')+'</div>';
  var am=isAbyss()?hvCageBoard(x,P,sl):"";
  return h.replace('<div class="span12" style="grid-column:1/-1">',bar+'<div class="span12" style="grid-column:1/-1">')+am;};
function hvUseCages(p,sl){var c=hvProd(p),P=hvPlanCages(p,sl.from,sl.to).filter(function(g){return g.abw>0;});if(!P.length)return;
  c.multi=true;c.volMode="period";c.cages=P.map(function(g){return {name:g.cage,abw:Math.round(g.abw*1000),kg:Math.round((g.mt||0)*1000)||1000,cv:c.cv};});hvSave(true);toast(P.length+" cage(s) copied into the harvest tool — check them, then Apply to keep.");renderPage(true);}
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-hvusecg]");if(b){e.preventDefault();hvUseCages(b.getAttribute("data-hvusecg"),slice());}});
/* Dune: one card per planned cage — MT, ABW against the acceptance range, and the matching pond in the actual harvest */
function hvCageBoard(x,P,sl){var c=x.cfg.base||x.cfg,lo=c.abw-c.tol,hi=c.abw+c.tol,ponds=(x.act&&x.act.byPond)||[];
  var card=function(g){var g1=g.abw*1000,st=g1<lo?"below":g1>hi?"above":"in",dig=String(g.cage).replace(/\D/g,""),pd=dig?ponds.filter(function(q){return String(q.name).replace(/\D/g,"").slice(-dig.length)===dig;})[0]:null;
    return '<div class="hvcb '+st+'"><div class="hvcb-h"><b>'+esc(g.cage)+'</b><span class="hvcb-s">'+(st==="in"?"in range":st==="below"?"below range":"above range")+'</span></div>'+
      '<div class="hvcb-v"><div><span>ABW</span><b>'+fmtG(g1)+'</b></div><div><span>Planned</span><b>'+(Math.round(g.mt*10)/10).toLocaleString("en-US")+' MT</b></div><div><span>Days</span><b>'+g.days.length+'</b></div></div>'+
      '<div class="hvcb-f">'+(pd?'Actual: pond '+esc(pd.name)+' · '+fmtKg(pd.kg)+' KG · ABW '+fmtG(pd.abw):'No graded pond matches this cage yet')+'</div></div>';};
  return visual(12,"Cage board — planned harvests by cage",metaFor(sl),'<div class="hvcb-grid">'+P.map(card).join("")+'</div>',note("Each card is a cage planned in the HP tables for these dates. Range = harvest ABW "+fmtG(c.abw)+" ± "+c.tol+" g. A pond in the actual harvest is matched when its code ends with the cage number."));}
