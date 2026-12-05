/* ================= The Compiled Data builder (v2.8.0) =================
   The Compiled Data, built in the dashboard from the files it comes from:
   - CDP and Monthly FC, once a month, from that month's Compiled Data workbook. Its CDP and Monthly FC rows are kept
     as they are; its rows also teach the builder every SKU's product, Frs/Frz, sizes, group and yield, and every
     customer's channel, depot, Channel / Depot and region, so new lines carry the labels the dashboard already uses.
   - Daily FC, every week, from the forecast workbook: sheet "MENA & KSA ORDERS", the "Forecasted KGS" block (columns
     Y–AE, Saturday to Friday). The dates come from the header cells, and each day's KG goes to its own date, whatever
     its month. The same week loaded again replaces it.
   - Dispatch, every day, from the Dispatch Summary: column C "Shipment Dispatched on" gives the date and the time, so
     the midnight rule applies as for any file. The file runs from the 1st of the month, so a load replaces every date
     it covers.
   The files' KG are product weight: Weight = KG, Volume = Weight ÷ Yield (the SKU's yield), as in the Compiled Data.
   A line whose SKU the monthly workbook does not know has no product, size or yield: it is left out and listed, never
   guessed. A customer it does not know takes the channel from the weekly forecast, with the depot blank; both are
   counted. "Build" writes the month in the Compiled Data layout and passes it through parseFile and the import review,
   exactly as a loaded workbook (Add / Replace overlapping dates / Undo); "Download Compiled Data (Excel)" gives the
   file. The builder's store is saved in the dashboard file (encrypted when sign-in is on) and in backups; a limited
   user's copy leaves it out; viewers never see the tool. Nothing leaves the browser.                                 */
var CB_OUT=["S. No","Date","Data","Product","BP","Channel LN","Channel","Depot","ItemCode","Description","Frs/Frz","FP Size","HO Size","YIELD"," Weight "," Volume  ",
  "Sub. Tot Vol","Day","Ho Size Group"," Monthly FC "," Daily FC "," Dispatch ","Week #","Product Type","Sub Group Prd","Channel / Depot","Channel Region"];
var CB_ITEM=["product","frs/frz","fp size","ho size","yield","ho size group","sub group prd","product type","description"]; // what a SKU carries
var CB_CUST=["bp","channel ln","channel","depot","channel / depot","channel region"];                                       // what a customer carries
var CB_UI={month:"",msg:""},CB_KEEP=/^(orvex|lumora)/i; // the products parseFile keeps
function cbStore(){if(!S.cb||typeof S.cb!=="object")S.cb={};var c=S.cb;c.ref=c.ref||{};c.items=c.items||{};c.custs=c.custs||{};c.fc=c.fc||{};c.ds=c.ds||{};c.dmap=c.dmap||{};c.log=c.log||[];return c;}
function cbHas(){var c=S.cb;return !!(c&&(Object.keys(c.ref||{}).length||Object.keys(c.fc||{}).length||Object.keys(c.ds||{}).length));}
function cbLow(x){return x==null?"":String(x).trim().toLowerCase();}
function cbStr(x){return x==null?"":String(x).trim();}
/* a cell as the loader would read it: numbers stay numbers — a size Excel stored as a date (10/20 → 46315) must reach parseFile as
   the number, as it does from the workbook, or the built rows land on another size (v2.8.0 review) */
function cbCell(v){return v==null?"":typeof v==="number"?(isFinite(v)?v:""):cbStr(v);}
/* a SKU as one key whatever the file did to it: 9201000092149, 9201000092149.00 and "9201000092149" are the same */
/* keys from a file never name an object's own machinery: a SKU "__proto__" would write into Object.prototype. Such a SKU is kept
   as "#__proto__" — looked up like any other, placed or listed as not placed, never lost or used as a key */
var CB_BADKEY=/^(__proto__|constructor|prototype)$/;
function cbOwn(o,k){return o&&Object.prototype.hasOwnProperty.call(o,k)?o[k]:undefined;}
function cbSku(v){if(v==null)return "";if(typeof v==="number")return isFinite(v)?String(Math.round(v)):"";var s=String(v).trim().slice(0,60);var m=s.match(/^(\d+)(?:\.0+)?$/);s=m?m[1]:s;return CB_BADKEY.test(s)?"#"+s:s;}
/* a customer by its code: "CXA000001 - Name", "CXA000001" and "cxa000001" are one customer */
function cbCode(v){var s=cbStr(v);if(!s)return "";var m=s.match(/[A-Za-z]{1,6}\d{3,10}/);return (m?m[0]:s.split(/\s+-\s+/)[0].trim()).toUpperCase();}
function cbYield(v){var n=numv(v);if(n>=10&&n<=100)n/=100;return n>0&&n<=1.5?n:0;} // 85 → 85 %; 0.85 as is; 1.5–10 is not a yield
function cbHdr(aoa,test){for(var i=0;i<Math.min(15,aoa.length);i++){var r=(aoa[i]||[]).map(cbLow);if(test(r))return i;}return -1;}
function cbAoa(u8){var wb=u8&&u8._big?u8._big:XLSX.read(u8,{type:"array",dense:true,cellDates:false,cellFormula:false,cellHTML:false,cellText:false}); /* v3.0.6: a very large workbook arrives already read */
  return wb.SheetNames.map(function(n){var ws=wb.Sheets[n];return {name:n,aoa:ws?(ws._aoa||XLSX.utils.sheet_to_json(wsTrimWide(ws),{header:1,raw:true,defval:null,blankrows:false})):[]};});}
function cbVote(map,key,val){if(!key||CB_BADKEY.test(key))return;var m=cbOwn(map,key)||(map[key]=Object.create(null)),k=JSON.stringify(val);m[k]=(m[k]||0)+1;}
function cbBest(m){var b=null,n=-1;Object.keys(m).forEach(function(k){if(m[k]>n){n=m[k];b=k;}});return b?JSON.parse(b):null;}
function cbMonth(iso){return String(iso||"").slice(0,7);}
function cbMonthLabel(m){var d=new Date(m+"-01T00:00:00");return isNaN(d)?m:d.toLocaleDateString("en-US",{month:"short",year:"numeric"});}
function cbDays(m){var d=new Date(m+"-01T00:00:00");return new Date(d.getFullYear(),d.getMonth()+1,0).getDate();}

/* ---------- 1. the monthly Compiled Data: CDP + Monthly FC rows, and the SKU and customer lookups ---------- */
function cbReadMonthly(name,u8){var sheets=cbAoa(u8);sheets.sort(function(a,b){return (cbLow(b.name)==="compiled data")-(cbLow(a.name)==="compiled data");});
  var sh=null,hi=-1;for(var i=0;i<sheets.length&&!sh;i++){var h=cbHdr(sheets[i].aoa,function(r){return r.indexOf("date")>=0&&r.indexOf("data")>=0;});if(h>=0){sh=sheets[i];hi=h;}}
  if(!sh)throw {message:"No sheet with a “Date” and a “Data” header: this is not a Compiled Data workbook."};
  var H=sh.aoa[hi].map(cbLow),col=function(n){return H.indexOf(n);},I={d:col("date"),k:col("data"),sku:col("itemcode"),p:col("product"),v:col("volume"),gm:col("depot group as per dg-plan")};
  var outIdx=CB_OUT.map(function(n){return col(cbLow(n));}),itemIdx=CB_ITEM.map(col),custIdx=CB_CUST.map(col),iv=Object.create(null),cv=Object.create(null),keep={},chk={},dmap={},learnRows=0;
  for(var r=hi+1;r<sh.aoa.length;r++){var row=sh.aoa[r];if(!row)continue;
    /* the "Depot Group as per DG-Plan" map beside the data, read as parseFile reads it: the built sheet carries it, so depots group the same */
    if(I.gm>0){var dk=cbStr(row[I.gm-1]),dg=cbStr(row[I.gm]);if(dk&&dg&&!CB_BADKEY.test(dk.toLowerCase()))dmap[dk.toLowerCase()]=[dk,dg];}
    var kind=MEAS[cbLow(row[I.k])];if(!kind)continue;
    var sku=I.sku>=0?cbSku(row[I.sku]):"";if(sku){cbVote(iv,sku,itemIdx.map(function(c){return c>=0?cbCell(row[c]):"";}));learnRows++;}
    var bp=custIdx[0]>=0?cbStr(row[custIdx[0]]):"";if(bp&&(kind==="f"||kind==="a"))cbVote(cv,cbCode(bp),custIdx.map(function(c){return c>=0?cbCell(row[c]):"";}));
    var iso=toISO(row[I.d]);if(!iso)continue;var mo=cbMonth(iso);
    /* the workbook's own Daily FC and Dispatch per day (Volume, the products that load): the card compares the build with them */
    if(kind==="f"||kind==="a"){if(CB_KEEP.test(cbStr(row[I.p]))){var ck=(chk[mo]=chk[mo]||{}),cd=(ck[iso]=ck[iso]||[0,0]);cd[kind==="f"?0:1]+=numv(row[I.v]);}continue;}
    var o=outIdx.map(function(c){return c>=0&&row[c]!=null?row[c]:"";});o[1]=iso;if(o[8]!=="")o[8]=cbSku(o[8])||o[8]; // one SKU, one key: as the built rows write it
    var K=keep[mo]||(keep[mo]={rows:[],m:0,cdp:0});K.rows.push(o);K[kind]++;}
  /* a monthly workbook gives one month: the month with the most CDP and Monthly FC rows. A few rows of another month (a late
     line, a next-month CDP) never replace that other month in the builder; they are counted and left out */
  var ms=Object.keys(keep).sort(function(a,b){return keep[b].rows.length-keep[a].rows.length||(a<b?1:-1);}),main=ms[0]||"",other=ms.slice(1).map(function(m){return [m,keep[m].rows.length];});
  var items={},custs={};Object.keys(iv).forEach(function(k){items[k]=cbBest(iv[k]);});Object.keys(cv).forEach(function(k){custs[k]=cbBest(cv[k]);});
  return {name:name,sheet:sh.name,month:main,rows:main?keep[main].rows:[],n:main?{m:keep[main].m,cdp:keep[main].cdp}:{m:0,cdp:0},other:other,chk:chk[main]||{},items:items,custs:custs,dmap:dmap,learnRows:learnRows};}

/* ---------- 2. the weekly forecast: Daily FC from "Forecasted KGS", Saturday to Friday ---------- */
function cbReadForecast(name,u8){var sheets=cbAoa(u8),sh=null,hi=-1;
  sheets.sort(function(a,b){return (/mena.*ksa.*order/i.test(b.name))-(/mena.*ksa.*order/i.test(a.name));});
  for(var i=0;i<sheets.length&&!sh;i++){var h=cbHdr(sheets[i].aoa,function(r){return r.indexOf("bp code")>=0&&r.indexOf("sku")>=0;});if(h>=0){sh=sheets[i];hi=h;}}
  if(!sh)throw {message:"No sheet with “BP CODE” and “SKU” headers (the “MENA & KSA ORDERS” sheet) was found."};
  var A=sh.aoa,H=A[hi].map(cbLow),col=function(n){return H.indexOf(n);},fc0=-1;
  for(var r0=0;r0<hi&&fc0<0;r0++)(A[r0]||[]).forEach(function(v,c){if(fc0<0&&/^forecast(ed)?\s*kgs?$/i.test(cbStr(v)))fc0=c;});
  if(fc0<0)fc0=24; // column Y, as the forecast workbook has it
  var dates=[];for(var j=0;j<7;j++)dates.push(toISO(A[hi][fc0+j]));
  var ok=dates.every(Boolean)&&dates.every(function(d,j){return !j||(new Date(d+"T00:00:00")-new Date(dates[j-1]+"T00:00:00"))===86400000;});
  if(!ok)throw {message:"The “Forecasted KGS” columns ("+XLSX.utils.encode_col(fc0)+"–"+XLSX.utils.encode_col(fc0+6)+") need seven consecutive dates in the header row; found: "+dates.map(function(d){return d||"—";}).join(", ")+"."};
  /* weeks run Saturday to Friday, so two weeks never share a day: a week starting on another day would sit beside its neighbours
     and count their common days twice (v2.8.0 review) */
  var d0=new Date(dates[0]+"T00:00:00");if(d0.getDay()!==6)throw {message:"The forecast week starts on "+d0.toLocaleDateString("en-US",{weekday:"long"})+", "+dLabel(dates[0])+". The weekly forecast runs Saturday to Friday, so each week sits next to the others without sharing a day."};
  var I={cat:col("category"),prod:col("product"),route:col("sd route"),ch:col("channel"),bp:col("bp code"),cust:col("customer"),sku:col("sku"),desc:col("description")},lines=[],kg=0,zeroLines=0,negCells=0;
  for(var r=hi+1;r<A.length;r++){var row=A[r];if(!row)continue;var sku=cbSku(row[I.sku]);if(!sku)continue;var q=[],t=0;
    for(j=0;j<7;j++){var v=numv(row[fc0+j]);if(v<0)negCells++;v=v>0?v:0;q.push(v);t+=v;}if(t<=0){zeroLines++;continue;}kg+=t;
    lines.push([cbCode(row[I.bp]),cbStr(row[I.bp]),I.cust>=0?cbStr(row[I.cust]):"",sku,I.desc>=0?cbStr(row[I.desc]):"",I.cat>=0?cbStr(row[I.cat]):"",I.prod>=0?cbStr(row[I.prod]):"",I.ch>=0?cbStr(row[I.ch]):"",I.route>=0?cbStr(row[I.route]):""].concat(q));}
  return {name:name,sheet:sh.name,dates:dates,lines:lines,kg:kg,zeroLines:zeroLines,negCells:negCells,col:XLSX.utils.encode_col(fc0)+"–"+XLSX.utils.encode_col(fc0+6)};}

/* ---------- 3. the daily Dispatch Summary: column C, date and time ---------- */
function cbReadDispatch(name,u8){var sheets=cbAoa(u8),sh=null,hi=-1;
  for(var i=0;i<sheets.length&&!sh;i++){var h=cbHdr(sheets[i].aoa,function(r){return r.some(function(x){return /dispatched on/.test(x);})||(r.some(function(x){return /erp weight/.test(x);})&&r.indexOf("customer code")>=0);});if(h>=0){sh=sheets[i];hi=h;}}
  if(!sh)throw {message:"No sheet with a “Shipment Dispatched on” header (the Dispatch Summary) was found."};
  var A=sh.aoa,H=A[hi].map(cbLow),find=function(re){for(var c=0;c<H.length;c++)if(re.test(H[c]))return c;return -1;};
  var I={dt:find(/^shipment dispatched on$/),pal:find(/^pallet/),ord:find(/^order code$/),mt:find(/^material type$/),cn:find(/^customer name$/),sku:find(/^product code$/),desc:find(/^product name$/),cc:find(/^customer code$/),size:find(/^grade\/?\s*size$/),ser:find(/^order series$/),kg:find(/erp weight/)};if(I.kg<0)I.kg=find(/weight/);
  if(I.dt<0)I.dt=2; // column C
  if(I.kg<0||I.sku<0||I.cc<0)throw {message:"The Dispatch Summary needs “Customer Code”, “Product code” and “ERP Weight(kg)” columns."};
  var by={},n=0,kg=0,bad=0,zero=0,neg=0;
  for(var r=hi+1;r<A.length;r++){var row=A[r];if(!row)continue;var v=numv(row[I.kg]),raw=row[I.dt],iso=toISO(raw),tm=timeMin(raw);
    if(!iso){if(v)bad++;continue;}if(!v){zero++;continue;}if(v<0)neg++; // a return is kept, as the loader keeps a negative Dispatch row
    (by[iso]=by[iso]||[]).push([iso,tm==null?null:tm,cbStr(row[I.pal]),cbStr(row[I.ord]),cbCode(row[I.cc]),I.cn>=0?cbStr(row[I.cn]):"",cbSku(row[I.sku]),I.desc>=0?cbStr(row[I.desc]):"",I.size>=0?cbStr(row[I.size]):"",I.mt>=0?cbStr(row[I.mt]):"",v,I.ser>=0?cbStr(row[I.ser]):""]);n++;kg+=v;}
  var ds=Object.keys(by).sort();return {name:name,sheet:sh.name,by:by,dates:ds,n:n,kg:kg,bad:bad,zero:zero,neg:neg};}

/* ---------- the month, in the Compiled Data layout ---------- */
function cbFcCust(){var m=Object.create(null);Object.keys(cbStore().fc).forEach(function(w){cbStore().fc[w].lines.forEach(function(l){if(l[0]&&l[7]&&!CB_BADKEY.test(l[0])&&!m[l[0]])m[l[0]]={ch:l[7],bp:l[1]+(l[2]?" - "+l[2]:"")};});});return m;}
function cbAssemble(M){var c=cbStore(),rows=[],np=[],st={m:{n:0,kg:0},cdp:{n:0,kg:0},f:{n:0,kg:0},a:{n:0,kg:0},custFb:{n:0,kg:0},custBlank:{n:0,kg:0},other:{n:0,kg:0,names:{}},fcDays:{},dsDays:{},byDay:{}},fcCust=cbFcCust(),sno=0;
  var IX={};CB_OUT.forEach(function(h,i){IX[cbLow(h)]=i;});
  /* the loader keeps Orvex and Lumora only (parseFile): the card counts what will load, and names the rest */
  var tally=function(k,prod,v){if(!CB_KEEP.test(cbStr(prod))){st.other.n++;st.other.kg+=v;st.other.names[cbStr(prod)||"(blank)"]=1;return;}if(st[k]){st[k].n++;st[k].kg+=v;}};
  ((c.ref[M]||{}).rows||[]).forEach(function(o){var x=o.slice();x[0]=++sno;rows.push(x);tally(MEAS[cbLow(x[2])],x[3],numv(x[IX["volume"]]));});
  function line(kind,iso,when,code,bpRaw,name,sku,desc,kgw,extra){var it=cbOwn(c.items,sku),y=it?cbYield(it[4]):0;
    if(!it||!y){np.push([kind,iso,code,sku,desc,kgw,!it?"SKU not in the monthly Compiled Data":"No yield for this SKU in the monthly Compiled Data"]);return;}
    var cu=cbOwn(c.custs,code),o=new Array(CB_OUT.length).fill(""),vol=kgw/y,fb=fcCust[code];
    if(!cu){cu=[fb?fb.bp:(code+(name?" - "+name:"")),fb?fb.ch:"",fb?fb.ch:"","","",""];if(fb){st.custFb.n++;st.custFb.kg+=vol;}else{st.custBlank.n++;st.custBlank.kg+=vol;}}
    o[0]=++sno;o[1]=when;o[2]=kind;o[3]=it[0];o[4]=cu[0];o[5]=cu[1];o[6]=cu[2];o[7]=cu[3];o[8]=sku;o[9]=it[8]||desc;o[10]=it[1];o[11]=it[2];o[12]=it[3];o[13]=it[4];
    o[14]=Math.round(kgw*1000)/1000;o[15]=vol;o[18]=it[5];o[19]=0;o[20]=kind==="Daily FC"?vol:0;o[21]=kind==="Dispatch"?vol:0;o[23]=it[7];o[24]=it[6];o[25]=cu[4];o[26]=cu[5];
    if(extra)o[17]=extra;rows.push(o);tally(kind==="Daily FC"?"f":"a",it[0],vol);
    if(CB_KEEP.test(cbStr(it[0]))){var bd=st.byDay[iso]||(st.byDay[iso]=[0,0]);bd[kind==="Daily FC"?0:1]+=vol;}}
  Object.keys(c.fc).sort().forEach(function(w){var W=c.fc[w];W.lines.forEach(function(l){for(var j=0;j<7;j++){var iso=W.dates[j],q=l[9+j];if(!(q>0)||cbMonth(iso)!==M)continue;st.fcDays[iso]=1;line("Daily FC",iso,iso,l[0],l[1],l[2],l[3],l[4],q);}});});
  Object.keys(c.ds).sort().forEach(function(iso){if(cbMonth(iso)!==M)return;var agg={};
    c.ds[iso].forEach(function(d){var k=[d[1],d[4],d[6],d[3]].join("|"),a=agg[k]||(agg[k]={d:d,kg:0});a.kg+=d[10];}); // the pallets of one shipment of one SKU to one customer, at one time, are one row
    Object.keys(agg).sort().forEach(function(k){var a=agg[k],d=a.d,tm=d[1],when=typeof tm!=="number"?iso:iso+" "+pad(Math.floor(tm/60))+":"+pad(tm%60); /* no time in the file: the date alone, never 00:00 */st.dsDays[iso]=1;line("Dispatch",iso,when,d[4],d[4],d[5],d[6],d[7],a.kg);});});
  return {rows:rows,notPlaced:np,stats:st};}
function cbWorkbook(aoa,sheet){var wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=aoa[0].map(function(h){return {wch:Math.max(10,String(h).trim().length+2)};});XLSX.utils.book_append_sheet(wb,ws,sheet);return wb;}
/* the month as a sheet: the 27 Compiled Data columns, and beside them the "Depot Group as per DG-Plan" map the monthly workbook had,
   which parseFile reads to group depots (Centralia → Central …). Without it the built month would lose the grouping (v2.8.0 review) */
function cbSheet(rows){var c=cbStore(),mp=Object.keys(c.dmap||{}).sort().map(function(k){return c.dmap[k];}),aoa=[CB_OUT.concat(mp.length?["","Depot ","Depot Group as per DG-Plan"]:[])];
  rows.forEach(function(r,i){aoa.push(i<mp.length?r.concat(["",mp[i][0],mp[i][1]]):r);});
  for(var i=rows.length;i<mp.length;i++)aoa.push(new Array(CB_OUT.length).fill("").concat(["",mp[i][0],mp[i][1]]));
  return aoa;}
function cbBytes(wb){return new Uint8Array(XLSX.write(wb,{bookType:"xlsx",type:"array",compression:true}));}
function cbBuild(M){if(!can("import")){toast("Your role can't load data.",true);return;}var Z=cbAssemble(M);if(!Z.rows.length){toast("Nothing to build for "+cbMonthLabel(M)+" yet.",true);return;}
  var name="Compiled Data - built "+cbMonthLabel(M),u8=cbBytes(cbWorkbook(cbSheet(Z.rows),"Compiled Data")),parsed;
  try{parsed=parseFile(name+".xlsx",u8);}catch(e){toast((e&&e.message)||"The built month could not be read.",true);return;}
  parsed.name=name;reviewImports([{file:{name:name+".xlsx",size:u8.length,lastModified:Date.now()},parsed:parsed}],function(){var c=cbStore(),t0=Date.now();if(S.datasets.some(function(d){return d.name===name&&t0-Date.parse(d.loadedAt||0)<120000;})){c.built=c.built||{}; /* loaded now, not cancelled */c.built[M]={at:new Date().toISOString(),by:S.user||"",rows:Z.rows.length};saveData();}});}
function cbDownload(M){if(!can("downloadData")){toast("Your role can't download data.",true);return;}var Z=cbAssemble(M);if(!Z.rows.length){toast("Nothing to build for "+cbMonthLabel(M)+" yet.",true);return;}
  saveBlob("Compiled Data - built "+cbMonthLabel(M)+".xlsx",new Blob([cbBytes(cbWorkbook(cbSheet(Z.rows),"Compiled Data"))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Download built Compiled Data",cbMonthLabel(M));toast("Compiled Data downloaded.");}
function cbDownloadNotPlaced(M){if(!can("downloadData"))return;var Z=cbAssemble(M);if(!Z.notPlaced.length)return;
  saveBlob("Not placed - "+cbMonthLabel(M)+".xlsx",new Blob([cbBytes(cbWorkbook([["Data","Date","Customer code","SKU","Description","KG (weight)","Why"]].concat(Z.notPlaced),"Not placed"))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));}

/* ---------- loading the three inputs ---------- */
function cbRead(file,kind){if(!can("import")){toast("Your role can't load data.",true);return;}
  file.arrayBuffer().then(function(buf){var u8=new Uint8Array(buf),c=cbStore(),who=S.user||"",at=new Date().toISOString(),msg;
    try{
      if(kind==="ref"){var R=cbReadMonthly(file.name,u8);Object.assign(c.items,R.items);Object.assign(c.custs,R.custs);Object.assign(c.dmap,R.dmap);
        if(R.month)c.ref[R.month]={name:file.name,at:at,by:who,rows:R.rows,n:R.n,chk:R.chk};
        msg="Monthly Compiled Data: "+(R.month?cbMonthLabel(R.month)+" — "+fmtKg(R.n.cdp)+" CDP and "+fmtKg(R.n.m)+" Monthly FC rows kept":"no CDP or Monthly FC rows in it")+
          (R.other.length?" ("+R.other.map(function(x){return fmtKg(x[1])+" row(s) of "+cbMonthLabel(x[0]);}).join(", ")+" left out: one month per workbook)":"")+"; "+fmtKg(Object.keys(R.items).length)+" SKUs, "+fmtKg(Object.keys(R.custs).length)+" customers"+(Object.keys(R.dmap).length?" and "+fmtKg(Object.keys(R.dmap).length)+" DG-Plan depot groups":"")+" learned.";
        if(R.month)CB_UI.month=R.month;}
      else if(kind==="fc"){var F=cbReadForecast(file.name,u8),had=!!c.fc[F.dates[0]];c.fc[F.dates[0]]={name:file.name,at:at,by:who,dates:F.dates,lines:F.lines};
        msg="Weekly forecast "+dLabel(F.dates[0])+" – "+dLabel(F.dates[6])+(had?" (replaced)":"")+": "+fmtKg(F.lines.length)+" lines, "+fmtKg(F.kg)+" KG weight from “"+F.sheet+"” "+F.col+
          (F.zeroLines?"; "+fmtKg(F.zeroLines)+" line(s) with no forecast KG skipped":"")+(F.negCells?"; "+fmtKg(F.negCells)+" negative cell(s) left out":"")+".";CB_UI.month=cbMonth(F.dates[6]);}
      else{var D=cbReadDispatch(file.name,u8),had=0,cleared=0;
        /* a load replaces every day from its first date to its last: a pallet moved to another date in a later file is not
           counted on its old date too, and a day of the range with no dispatch in the file is cleared */
        if(D.dates.length){var d1=D.dates[0],d2=D.dates[D.dates.length-1];Object.keys(c.ds).forEach(function(d){if(d>=d1&&d<=d2){if(D.by[d])had++;else cleared++;delete c.ds[d];}});D.dates.forEach(function(d){c.ds[d]=D.by[d];});}
        msg="Dispatch "+(D.dates.length?dLabel(D.dates[0])+" – "+dLabel(D.dates[D.dates.length-1]):"(no dated rows)")+": "+fmtKg(D.n)+" lines, "+fmtKg(D.kg)+" KG weight"+(had?"; "+had+" day(s) replaced":"")+(cleared?"; "+cleared+" day(s) of this range have no dispatch in the file and were cleared":"")+
          (D.neg?"; "+fmtKg(D.neg)+" return row(s) (negative KG) kept":"")+(D.zero?"; "+fmtKg(D.zero)+" row(s) of 0 KG skipped":"")+(D.bad?"; "+D.bad+" row(s) without a readable date skipped":"")+".";if(D.dates.length)CB_UI.month=cbMonth(D.dates[D.dates.length-1]);}
      var gone=cbPrune(c);if(gone.length)msg+=" Kept: the last two months; "+gone.map(cbMonthLabel).join(", ")+" removed from the builder (what is loaded in the dashboard stays).";
      c.log.push({kind:kind,name:file.name,at:at,by:who});if(c.log.length>60)c.log=c.log.slice(-60);
    }catch(e){var em=(e&&e.message)||"";if(!em||/encrypt|password|zip|unsupported|corrupt|end of data|invalid/i.test(em)&&!/Compiled Data|MENA|Dispatch|Forecast/.test(em))em="This file couldn't be read as an Excel workbook (it may be password-protected or damaged). Save it again without a password and load it.";
      CB_UI.msg='<span class="errline">'+esc(em)+'</span>';cbRefresh();return;}
    CB_UI.msg=esc(msg);audit("Builder: load "+({ref:"monthly Compiled Data",fc:"weekly forecast",ds:"dispatch"})[kind],file.name);
    saveData().catch(function(){toast("Saving in this browser failed.",true);});cbRefresh();toast(msg);}).catch(function(){toast("This file couldn't be read.",true);});}
/* the builder keeps the newest month and the one before it: one month of CDP and Monthly FC rows is several MB in the file and
   every backup. Older months leave the builder; what was loaded into the dashboard stays (v2.8.0 review) */
function cbPrune(c){var ms=cbMonths();if(!ms.length)return [];var y=+ms[ms.length-1].slice(0,4),m=+ms[ms.length-1].slice(5,7)-1;if(m<1){m=12;y--;}var cut=y+"-"+pad(m),gone={};
  Object.keys(c.ref).forEach(function(k){if(k<cut){delete c.ref[k];gone[k]=1;}});
  Object.keys(c.fc).forEach(function(w){var e=cbMonth(c.fc[w].dates[6]);if(e<cut){delete c.fc[w];gone[e]=1;}});
  Object.keys(c.ds).forEach(function(d){if(cbMonth(d)<cut){delete c.ds[d];gone[cbMonth(d)]=1;}});
  Object.keys(c.built||{}).forEach(function(k){if(k<cut)delete c.built[k];});return Object.keys(gone).sort();}
function cbRemove(what,key){var c=cbStore();if(!confirm("Remove it from the builder? Data already loaded into the dashboard stays."))return;
  if(what==="ref")delete c.ref[key];else if(what==="fc")delete c.fc[key];else Object.keys(c.ds).forEach(function(d){if(cbMonth(d)===key)delete c.ds[d];});
  audit("Builder: remove",what+" "+key);saveData();cbRefresh();}

/* ---------- the card on the Data page ---------- */
/* the check that settles the KG assumption: the built Daily FC and Dispatch against the monthly workbook's own rows, on the days
   both have. Equal → the files' KG is weight and Volume = Weight ÷ Yield holds; off by about the yield → the files give volume */
function cbCheckLine(R,st){var ck=R&&R.chk;if(!ck)return "";var out=[];
  [[0,"Daily FC"],[1,"Dispatch"]].forEach(function(x){var n=0,b=0,w=0;Object.keys(st.byDay).forEach(function(d){var bk=st.byDay[d][x[0]],wk=ck[d]?ck[d][x[0]]:0;if(bk&&wk){n++;b+=bk;w+=wk;}});
    if(n)out.push([x[1],n,b,w,w?(b-w)/w:0]);});
  if(!out.length)return "";var bad=out.some(function(o){return Math.abs(o[4])>0.02;});
  return '<div class="'+(bad?"warnline":"vnote")+' cb-chk">Check against the monthly Compiled Data, on the days both have: '+out.map(function(o){return esc(o[0])+' built '+fmtKg(o[2])+' KG volume vs '+fmtKg(o[3])+' KG in the workbook over '+o[1]+' day(s) ('+(o[4]>=0?"+":"−")+(Math.abs(o[4])*100).toFixed(1)+' %)';}).join('; ')+
    (bad?'. A gap of about the yield means the files\' KG is not weight: check before loading.':'. ✓ The files\' KG reads as weight.')+'</div>';}
function cbMonths(){var c=cbStore(),m={};Object.keys(c.ref).forEach(function(k){m[k]=1;});Object.keys(c.fc).forEach(function(w){c.fc[w].dates.forEach(function(d){m[cbMonth(d)]=1;});});Object.keys(c.ds).forEach(function(d){m[cbMonth(d)]=1;});return Object.keys(m).sort();}
function cbCard(){var c=cbStore(),months=cbMonths();if(months.indexOf(CB_UI.month)<0)CB_UI.month=months[months.length-1]||"";
  var M=CB_UI.month,Z=M?cbAssemble(M):null,st=Z&&Z.stats,b=function(id,l,cls){return '<button type="button" class="btn'+(cls?" "+cls:"")+'" data-cb="'+id+'">'+l+'</button>';};
  var refs=Object.keys(c.ref).sort().map(function(m){var r=c.ref[m];return '<li><b>'+esc(cbMonthLabel(m))+'</b> · '+fmtKg(r.n.cdp)+' CDP · '+fmtKg(r.n.m)+' Monthly FC rows · '+esc(r.name)+' · '+esc(dLabel(r.at.slice(0,10)))+' <button type="button" class="linkbtn" data-cbrm="ref|'+esc(m)+'" aria-label="Remove the monthly Compiled Data of '+esc(cbMonthLabel(m))+'">Remove</button></li>';}).join("");
  var wks=Object.keys(c.fc).sort().map(function(w){var W=c.fc[w],kg=sum(W.lines,function(l){return sum(l.slice(9,16),function(x){return x;});});return '<li><b>'+esc(dLabel(W.dates[0]))+' – '+esc(dLabel(W.dates[6]))+'</b> · '+fmtKg(W.lines.length)+' lines · '+fmtKg(kg)+' KG weight · '+esc(W.name)+' <button type="button" class="linkbtn" data-cbrm="fc|'+esc(w)+'" aria-label="Remove the forecast week '+esc(dLabel(W.dates[0]))+' to '+esc(dLabel(W.dates[6]))+'">Remove</button></li>';}).join("");
  var dm={};Object.keys(c.ds).forEach(function(d){var m=cbMonth(d),x=dm[m]||(dm[m]={days:[],n:0,kg:0});x.days.push(d);x.n+=c.ds[d].length;x.kg+=sum(c.ds[d],function(l){return l[10];});});
  var dss=Object.keys(dm).sort().map(function(m){var x=dm[m];x.days.sort();return '<li><b>'+esc(cbMonthLabel(m))+'</b> · '+esc(dLabel(x.days[0]))+' – '+esc(dLabel(x.days[x.days.length-1]))+' ('+x.days.length+' days) · '+fmtKg(x.n)+' lines · '+fmtKg(x.kg)+' KG weight <button type="button" class="linkbtn" data-cbrm="ds|'+esc(m)+'" aria-label="Remove the dispatch of '+esc(cbMonthLabel(m))+'">Remove</button></li>';}).join("");
  var step=function(n,t,sub,btn,list,empty){return '<div class="cb-step"><div class="cb-sh"><span class="cb-n">'+n+'</span><div><b>'+t+'</b><small>'+sub+'</small></div>'+btn+'</div>'+(list?'<ul class="cb-list">'+list+'</ul>':'<p class="vnote">'+empty+'</p>')+'</div>';};
  var build=M?'<div class="cb-build"><div class="cb-bh"><label>Month <select id="cbMonth">'+months.map(function(m){return '<option value="'+esc(m)+'"'+(m===M?' selected':'')+'>'+esc(cbMonthLabel(m))+'</option>';}).join("")+'</select></label>'+
      ((c.built||{})[M]?'<small>Last loaded into the dashboard '+esc(dLabel(c.built[M].at.slice(0,10)))+'</small>':'')+'</div>'+
      '<div class="cb-tw" tabindex="0" role="region" aria-label="What the build gives"><table class="mx cb-t"><thead><tr><th style="text-align:left">Measure</th><th>Rows</th><th>Volume KG</th><th style="text-align:left">From</th></tr></thead><tbody>'+
      [["cdp","CDP","the monthly Compiled Data"],["m","Monthly FC","the monthly Compiled Data"],["f","Daily FC","the weekly forecast — "+Object.keys(st.fcDays).length+" of "+cbDays(M)+" days"],["a","Dispatch","the Dispatch Summary — "+Object.keys(st.dsDays).length+" days"+(Object.keys(st.dsDays).length?", to "+dLabel(Object.keys(st.dsDays).sort().pop()):"")]].map(function(x){var s=st[x[0]];
        return '<tr><td style="text-align:left">'+x[1]+'</td><td>'+fmtKg(s.n)+'</td><td>'+fmtKg(s.kg)+'</td><td style="text-align:left">'+esc(s.n?x[2]:x[0]==="cdp"||x[0]==="m"?"not loaded for this month":"none yet")+'</td></tr>';}).join("")+'</tbody></table></div>'+
      cbCheckLine(c.ref[M],st)+
      (Z.notPlaced.length?'<div class="warnline">'+fmtKg(Z.notPlaced.length)+' row(s), '+fmtKg(sum(Z.notPlaced,function(r){return r[5];}))+' KG weight, are not placed: their SKU (or its yield) is not in the monthly Compiled Data, so they are left out. '+(can("downloadData")?b("np","Download the list","ghost sm"):"")+'</div>':'')+
      (st.other.n?'<div class="warnline">'+fmtKg(st.other.n)+' row(s) ('+fmtKg(st.other.kg)+' KG volume) are other products ('+esc(Object.keys(st.other.names).sort().join(", "))+'): the dashboard leaves them out, as when a workbook is loaded.</div>':'')+
      (st.custFb.n?'<div class="warnline">'+fmtKg(st.custFb.n)+' row(s) ('+fmtKg(st.custFb.kg)+' KG volume) are for customers the monthly Compiled Data doesn\'t know: their channel is taken from the weekly forecast, their depot is blank.</div>':'')+
      (st.custBlank.n?'<div class="warnline">'+fmtKg(st.custBlank.n)+' row(s) ('+fmtKg(st.custBlank.kg)+' KG volume) are for customers neither file knows: channel and depot are blank.</div>':'')+
      (!c.ref[M]?'<div class="warnline">No monthly Compiled Data for '+esc(cbMonthLabel(M))+': the month has no CDP or Monthly FC, and new SKUs and customers are looked up in the months loaded before.</div>':'')+
      '<div class="cb-act">'+b("build","Build "+esc(cbMonthLabel(M))+" and load it","pri")+(can("downloadData")?b("dl","Download Compiled Data (Excel)","ghost"):"")+'</div>'+
      '<p class="vnote">The month is written in the Compiled Data layout and loaded through the same review as a workbook: choose Replace overlapping dates to refresh a month already loaded. Weight is the files\' KG and Volume = Weight ÷ the SKU\'s yield, as in the Compiled Data — an assumption until the check against the monthly workbook confirms it on days both have.</p></div>':'';
  return '<div class="cb">'+(CB_UI.msg?'<p class="cb-msg" role="status">'+CB_UI.msg+'</p>':'')+
    step(1,"Monthly Compiled Data — CDP and Monthly FC","Once a month. Its CDP and Monthly FC rows are kept; its rows also give every SKU's product, size and yield and every customer's channel and depot.",b("ref","Load monthly Compiled Data"),refs,"Not loaded yet.")+
    step(2,"Weekly forecast — Daily FC","Every week: sheet “MENA & KSA ORDERS”, Forecasted KGS Saturday to Friday (columns Y–AE). Each day goes to its own date.",b("fc","Load weekly forecast"),wks,"No week loaded yet.")+
    step(3,"Dispatch Summary — Dispatch","Every day, from the 1st of the month: column C gives the date and time. Each load replaces the days it covers.",b("ds","Load dispatch"),dss,"No dispatch loaded yet.")+
    build+'<input type="file" id="cbFile" accept=".xlsx,.xlsm,.xls,.csv" hidden></div>';}
function cbWire(sec){if(sec._cbw)return;sec._cbw=1; // once per section: a refresh replaces the card inside it, never the listeners
  sec.addEventListener("click",function(e){var t=e.target.closest("[data-cb],[data-cbrm]");if(!t)return;var a=t.getAttribute("data-cb"),fi=sec.querySelector("#cbFile");
    if(t.hasAttribute("data-cbrm")){var p=t.getAttribute("data-cbrm").split("|");cbRemove(p[0],p[1]);return;}
    if(a==="ref"||a==="fc"||a==="ds"){sec._cbKind=a;if(fi){fi.value="";fi.click();}}else if(a==="build")cbBuild(CB_UI.month);else if(a==="dl")cbDownload(CB_UI.month);else if(a==="np")cbDownloadNotPlaced(CB_UI.month);});
  sec.addEventListener("change",function(e){if(e.target.id==="cbFile"&&e.target.files[0])cbRead(e.target.files[0],sec._cbKind);else if(e.target.id==="cbMonth"){CB_UI.month=e.target.value;CB_UI.msg="";cbRefresh();}});}
function cbRefresh(){var sec=document.getElementById("cbSec");if(!sec)return;var box=sec.querySelector(".cb"),a=document.activeElement,key=null;
  /* the card is rebuilt: the control that had the keyboard gets it back (Remove hands it to its step's Load button) */
  if(a&&sec.contains(a)){if(a.id&&a.id!=="cbFile")key="#"+a.id;else if(a.getAttribute("data-cb"))key='[data-cb="'+a.getAttribute("data-cb")+'"]';else if(a.getAttribute("data-cbrm"))key='[data-cb="'+a.getAttribute("data-cbrm").split("|")[0]+'"]';}
  if(box){var w=document.createElement("div");w.innerHTML=cbCard();box.replaceWith(w.firstChild);}cbWire(sec);
  if(key){var t=sec.querySelector(key);if(t)try{t.focus();}catch(e){}}}
var _pgDataCB=pgData;pgData=function(el){_pgDataCB(el);try{if(!can("import")||S.scope||S.sso)return;var grid=el.querySelector(".grid");if(!grid)return;var w=document.createElement("div");
  w.innerHTML=visual(12,"Compiled Data builder — CDP and Monthly FC monthly, Daily FC weekly, Dispatch daily","",cbCard(),note("Built in this browser from your own files; nothing is sent anywhere. What the builder keeps is saved in the dashboard file and its backups, and is left out of limited users' copies."));
  var sec=w.firstChild;sec.id="cbSec";grid.insertBefore(sec,grid.children[1]||null);cbWire(sec);}catch(e){console.error(e);}};
/* what comes back from a file is rebuilt, never trusted: plain objects and arrays of the right shape, keys of the right form
   (months, ISO dates, SKUs and codes that are not __proto__ / constructor / prototype), text cut to a sane length */
function cbClean(x){var isA=Array.isArray,obj=function(v){return !!v&&typeof v==="object"&&!isA(v);};if(!obj(x))return null;
  var o={ref:{},items:{},custs:{},fc:{},ds:{},dmap:{},log:[],built:{}},str=function(v){return v==null?"":String(v).slice(0,300);},
    cell=function(v){return v==null?null:typeof v==="number"?(isFinite(v)?v:0):str(v);}, /* null stays null: a dispatch with no time must not come back as 00:00 */row=function(r){return r.slice(0,CB_OUT.length).map(cell);},rows=function(a){return isA(a)?a.filter(isA).map(row):[];},
    each=function(src,re,fn){if(obj(src))Object.keys(src).forEach(function(k){if(!CB_BADKEY.test(k)&&re.test(k))fn(k,src[k]);});},M=/^\d{4}-\d{2}$/,D=/^\d{4}-\d{2}-\d{2}$/;
  each(x.ref,M,function(k,v){if(!obj(v))return;var ck={};each(v.chk,D,function(d,a){if(isA(a))ck[d]=[+a[0]||0,+a[1]||0];});
    o.ref[k]={name:str(v.name),at:str(v.at),by:str(v.by),rows:rows(v.rows),n:{m:obj(v.n)?+v.n.m||0:0,cdp:obj(v.n)?+v.n.cdp||0:0},chk:ck};});
  each(x.dmap,/./,function(k,v){if(isA(v)&&v.length>=2&&v[0]!=null&&v[1]!=null)o.dmap[k]=[str(v[0]),str(v[1])];});
  each(x.items,/./,function(k,v){if(isA(v))o.items[k]=v.slice(0,CB_ITEM.length).map(cell);});
  each(x.custs,/./,function(k,v){if(isA(v))o.custs[k]=v.slice(0,CB_CUST.length).map(cell);});
  each(x.fc,D,function(k,v){if(obj(v)&&isA(v.dates)&&v.dates.length===7&&v.dates.every(function(d){return D.test(d);}))o.fc[k]={name:str(v.name),at:str(v.at),by:str(v.by),dates:v.dates.slice(),lines:rows(v.lines)};});
  each(x.ds,D,function(k,v){o.ds[k]=rows(v);});
  each(x.built,M,function(k,v){if(obj(v))o.built[k]={at:str(v.at),by:str(v.by),rows:+v.rows||0};});
  if(isA(x.log))o.log=x.log.filter(obj).slice(-60).map(function(e){return {kind:str(e.kind),name:str(e.name),at:str(e.at),by:str(e.by)};});
  return o;}
var _applyLoadedCB=applyLoaded;applyLoaded=function(obj){S.cb=obj?cbClean(obj.cb):null;CB_UI.month="";CB_UI.msg="";_applyLoadedCB(obj);};
var _dataPayloadCB=dataPayload;dataPayload=function(){var o=_dataPayloadCB();if(cbHas())o.cb=S.cb;return o;};
/* the copy for hosting behind company sign-in (SSO) is plain text and its users can't use the builder: it never carries the store */
var _writeAppCB=writeApp;writeApp=function(mode){var keep=S.cb;if(mode==="sso")S.cb=null;try{return _writeAppCB.apply(this,arguments);}finally{S.cb=keep;}};
/* the weekly forecast or the Dispatch Summary dropped in the ordinary "Load data" box is neither a sales file nor a customer
   master: the file is refused there with a pointer to the builder's step (v2.8.0 review) */
function cbKindOf(u8){try{var sh=cbAoa(u8);for(var i=0;i<sh.length;i++){var A=sh[i].aoa,h=cbHdr(A,function(r){return r.indexOf("bp code")>=0&&r.indexOf("sku")>=0;});
    if(h>=0&&(/mena.*ksa.*order/i.test(sh[i].name)||A.slice(0,h).some(function(r){return (r||[]).some(function(v){return /^forecast(ed)?\s*kgs?$/i.test(cbStr(v));});})))return "fc";
    if(cbHdr(A,function(r){return r.some(function(x){return /shipment dispatched on/.test(x);});})>=0)return "ds";}}catch(e){}return "";}
var _parseGenericCB=parseGeneric;parseGeneric=function(name,u8){var k=cbKindOf(u8);
  if(k)throw {message:k==="fc"?"This is a weekly forecast (“MENA & KSA ORDERS”). Load it in the Compiled Data builder on the Data page, step 2 — “Load weekly forecast”.":"This is a Dispatch Summary. Load it in the Compiled Data builder on the Data page, step 3 — “Load dispatch”."};
  return _parseGenericCB.apply(this,arguments);};
var _scopedPayloadCB=scopedPayload;scopedPayload=function(sc){var keep=S.cb;S.cb=null;try{return _scopedPayloadCB(sc);}finally{S.cb=keep;}};
