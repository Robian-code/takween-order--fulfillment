/* ================= v3.0.0 · reading a very large Excel workbook =================
   The bundled reader (SheetJS) turns a whole sheet into one text first. A sheet of about a million rows is far past
   what a browser allows for one text, so a workbook over 100 MB came back as "No table with a header row was found".
   For a workbook whose sheets are that large, this reader takes over: it finds the sheet inside the .xlsx (a zip),
   inflates it in pieces with the browser's own DecompressionStream, and reads the rows as they come, so no giant text
   is ever built. Only the sheet that holds the data is read (the sheet named "Compiled Data" first, as parseFile does).
   It returns the same rows SheetJS gives parseFile (numbers, texts, true / false; dates stay serial numbers; empty and
   error cells are null; blank rows are skipped). tests/trend-fixtures.cjs compares the two readers cell by cell.
   An ordinary workbook is not touched: it goes through SheetJS exactly as before. This reader is used only above the
   size limits below, where SheetJS cannot read the sheet at all, so there is nothing to fall back to: when it cannot
   take the file (zip64, an XML dialect with prefixes or single-quoted attributes, a text cell that points outside the
   text table, a browser without DecompressionStream) the file is refused with a message that names the cause and the
   way out (save again from Excel, or as CSV); it never returns rows it is not sure of (independent review, finding 11).
   One known difference from SheetJS, on a cell kind Excel does not write by default: an ISO date-time cell (t="d")
   without a time zone is read as the clock time written, in every browser time zone; SheetJS shifts it by the
   browser's zone. Nothing is sent anywhere. */
var BX_WHY=""; /* why the last bxRead returned nothing: "browser", "shape" or "header" */
var BX_SHEET_MAX=150*1048576,BX_BOOK_MAX=300*1048576;
function bxZip(u8){if(!u8||u8.length<100||u8[0]!==0x50||u8[1]!==0x4b)return null;var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),n=u8.length,i=n-22,lim=Math.max(0,n-65557);
  for(;i>=lim;i--)if(dv.getUint32(i,true)===0x06054b50)break;if(i<lim)return null;
  var cnt=dv.getUint16(i+10,true),p=dv.getUint32(i+16,true),E=Object.create(null),td=new TextDecoder();if(cnt===0xffff||p===0xffffffff)return null;
  for(var k=0;k<cnt;k++){if(p+46>n||dv.getUint32(p,true)!==0x02014b50)return null;var nl=dv.getUint16(p+28,true),cs=dv.getUint32(p+20,true),us=dv.getUint32(p+24,true);if(cs===0xffffffff||us===0xffffffff)return null;
    E[td.decode(u8.subarray(p+46,p+46+nl))]={lo:dv.getUint32(p+42,true),cs:cs,us:us,method:dv.getUint16(p+10,true)};p+=46+nl+dv.getUint16(p+30,true)+dv.getUint16(p+32,true);}
  return E;}
function bxSheetSizes(E){var mx=0,tot=0;Object.keys(E).forEach(function(k){if(/^xl\/worksheets\/[^\/]+\.xml$/i.test(k)){tot+=E[k].us;if(E[k].us>mx)mx=E[k].us;}});return {max:mx,total:tot};}
function bxWanted(f){if(!f||f.error||!/\.xls[xm]$/i.test(f.name||""))return null;var E=bxZip(f.bytes);if(!E)return null;var z=bxSheetSizes(E);return z.max>BX_SHEET_MAX||z.total>BX_BOOK_MAX?{E:E,size:z}:null;}
/* the text of one entry, handed over piece by piece */
function bxText(u8,ent,onText){var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);if(dv.getUint32(ent.lo,true)!==0x04034b50)return Promise.reject(new Error("zip entry"));
  var start=ent.lo+30+dv.getUint16(ent.lo+26,true)+dv.getUint16(ent.lo+28,true),end=start+ent.cs,pos=start,dec=new TextDecoder("utf-8"),STEP=4194304;
  var src=new ReadableStream({pull:function(c){if(pos>=end){c.close();return;}var e=Math.min(end,pos+STEP);c.enqueue(u8.subarray(pos,e));pos=e;}});
  if(ent.method!==0&&ent.method!==8)return Promise.reject(new Error("zip method "+ent.method));
  var rd=(ent.method===8?src.pipeThrough(new DecompressionStream("deflate-raw")):src).getReader();
  function step(){return rd.read().then(function(x){if(x.done){var t=dec.decode();if(t)onText(t);return;}onText(dec.decode(x.value,{stream:true}));return step();});}
  return step();}
function bxAll(u8,ent){var s="";return bxText(u8,ent,function(t){s+=t;}).then(function(){return s;});}
var BX_ENT={"&quot;":'"',"&apos;":"'","&gt;":">","&lt;":"<","&amp;":"&"};
function bxUn(s){if(s.indexOf("&")<0&&s.indexOf("_x")<0)return s;
  return s.replace(/&(?:quot|apos|gt|lt|amp|#x?([\da-fA-F]+));/ig,function(m,c){return BX_ENT[m.toLowerCase()]||String.fromCharCode(parseInt(c,m.indexOf("x")>-1?16:10))||m;}).replace(/_x([\da-fA-F]{4})_/g,function(m,c){return String.fromCharCode(parseInt(c,16));});}
/* the text of a string item: every <t> in it, without the phonetic runs */
function bxSi(x){if(x.indexOf("<rPh")>=0)x=x.replace(/<rPh[\s\S]*?<\/rPh>/g,"");var out="",p=0,a;
  while((a=x.indexOf("<t",p))>=0){var ch=x.charCodeAt(a+2);if(ch!==62&&ch!==32&&ch!==47){p=a+2;continue;}var g=x.indexOf(">",a);if(g<0)break;if(x.charCodeAt(g-1)===47){p=g+1;continue;}var e=x.indexOf("</t>",g);if(e<0)break;out+=x.slice(g+1,e);p=e+4;}
  return bxUn(out);}
function bxShared(u8,ent){var out=[],buf="";if(!ent)return Promise.resolve(out);
  return bxText(u8,ent,function(t){buf+=t;var p=0,a;
    while((a=buf.indexOf("<si",p))>=0){var ch=buf.charCodeAt(a+3);if(ch!==62&&ch!==32&&ch!==47){if(isNaN(ch))break;p=a+3;continue;}
      var g=buf.indexOf(">",a);if(g<0)break;if(buf.charCodeAt(g-1)===47){out.push("");p=g+1;continue;}var e=buf.indexOf("</si>",g);if(e<0)break;out.push(bxSi(buf.slice(g+1,e)));p=e+5;}
    buf=a<0?buf.slice(Math.max(p,buf.length-3)):buf.slice(a);}).then(function(){return out;});}
var BX_EPOCH=Date.UTC(1899,11,30);
/* the cells of one <row>: an array filled up to its last value (null where a cell is empty), or null for a blank row */
function bxRow(x,sst){var p=0,col=-1,row=null,a;
  while((a=x.indexOf("<c",p))>=0){var ch=x.charCodeAt(a+2);if(ch!==32&&ch!==62&&ch!==47){p=a+2;continue;}
    var g=x.indexOf(">",a);if(g<0)break;var self=x.charCodeAt(g-1)===47,at=x.slice(a+2,g),inner="";
    if(self)p=g+1;else{var e=x.indexOf("</c>",g);if(e<0)break;inner=x.slice(g+1,e);p=e+4;}
    var ri=at.indexOf(' r="');if(ri>=0){var c=0,q=ri+4,cc;while((cc=at.charCodeAt(q))>=65&&cc<=90){c=c*26+cc-64;q++;}col=c-1;}else col++;
    if(!inner)continue;var ti=at.indexOf(' t="'),t=ti<0?"n":at.slice(ti+4,at.indexOf('"',ti+4)),v;
    if(t==="inlineStr")v=bxSi(inner);
    else{var vi=inner.indexOf("<v");if(vi<0)continue;var vg=inner.indexOf(">",vi),ve=inner.indexOf("</v>",vg);if(vg<0||ve<0||inner.charCodeAt(vg-1)===47)continue;var raw=inner.slice(vg+1,ve);if(raw===""){if(t!=="str")continue;} /* an empty formula text is "", as SheetJS reads it */
      if(t==="s"){v=sst[parseInt(raw,10)];if(v===undefined)throw new Error("a text cell points outside the workbook's text table");}else if(t==="str")v=bxUn(raw);else if(t==="b")v=raw==="1"||raw==="true";else if(t==="e")continue;
      else if(t==="d"){v=(Date.parse(raw.length<=10?raw+"T00:00:00Z":/Z|[+-]\d\d:?\d\d$/.test(raw)?raw:raw+"Z")-BX_EPOCH)/864e5;if(isNaN(v))v=bxUn(raw);}else{v=parseFloat(raw);if(isNaN(v))continue;}}
    if(!row)row=[];while(row.length<col)row.push(null);row[col]=v;}
  return row;}
function bxSheet(u8,ent,sst,onProgress){var rows=[],buf="",W=0,seen=0;
  return bxText(u8,ent,function(t){buf+=t;var p=0,a;
    while((a=buf.indexOf("<row",p))>=0){var ch=buf.charCodeAt(a+4);if(ch!==32&&ch!==62&&ch!==47){if(isNaN(ch))break;p=a+4;continue;}
      var g=buf.indexOf(">",a);if(g<0)break;if(buf.charCodeAt(g-1)===47){p=g+1;continue;}var e=buf.indexOf("</row>",g);if(e<0)break;
      var rx=buf.slice(g+1,e);if(seen<5&&/<c\b[^>]*=\s*'/.test(rx))throw new Error("the sheet writes its attributes in single quotes");
      var r=bxRow(rx,sst);if(r){rows.push(r);if(r.length>W)W=r.length;}p=e+6;seen++;if(onProgress&&seen%50000===0)onProgress(seen);}
    buf=a<0?buf.slice(Math.max(p,buf.length-4)):buf.slice(a);}).then(function(){for(var i=0;i<rows.length;i++){var r=rows[i];while(r.length<W)r.push(null);}return rows;});}
/* the workbook's sheets, in file order: [{name, path}] */
function bxBook(u8,E){var wbE=E["xl/workbook.xml"],relE=E["xl/_rels/workbook.xml.rels"];if(!wbE||!relE)return Promise.resolve(null);
  return Promise.all([bxAll(u8,wbE),bxAll(u8,relE)]).then(function(x){var rel=Object.create(null),m,re=/<Relationship\b([^>]*)>/g,at=function(s,k){var q=new RegExp('\\b'+k+'="([^"]*)"').exec(s);return q?bxUn(q[1]):"";};
    while((m=re.exec(x[1]))){var tg=at(m[1],"Target");rel[at(m[1],"Id")]=tg.charAt(0)==="/"?tg.slice(1):"xl/"+tg.replace(/^\.\//,"");}
    var out=[],rs=/<sheet\b([^>]*)>/g;while((m=rs.exec(x[0]))){var id=/\br:id="([^"]*)"/.exec(m[1])||/\bid="([^"]*)"/.exec(m[1]),path=id?rel[id[1]]:"";if(path&&E[path])out.push({name:at(m[1],"name"),path:path});}
    return out.length?out:null;});}
/* v3.0.6: the header row of any table (a sales or Meridian file): the first of the first 15 rows with at least 3 texts that
   are not numbers, as parseGeneric finds it. A large workbook with no Compiled Data sheet (e.g. Actual Sales, over 150 MB of
   cells) used to be refused here as "No table with a header row"; it now goes on to the Sales / Meridian column matching. */
function bxGenericHeader(aoa){for(var i=0;i<Math.min(15,aoa.length);i++){var r=aoa[i]||[];if(r.filter(function(x){return typeof x==="string"&&x.trim()&&isNaN(+x);}).length>=3)return i;}return -1;}
/* the workbook as parseFile reads it: {SheetNames:[name], Sheets:{name:{_aoa: rows}}}, or null when this reader cannot take the file */
function bxRead(u8,E,onProgress){BX_WHY="";if(typeof DecompressionStream!=="function"||typeof ReadableStream!=="function"){BX_WHY="browser";return Promise.resolve(null);}E=E||bxZip(u8);if(!E){BX_WHY="shape";return Promise.resolve(null);}
  return bxBook(u8,E).then(function(sheets){if(!sheets){BX_WHY="shape";return null;}var got=0;
    var order=sheets.slice().sort(function(a,b){return (b.name.trim().toLowerCase()==="compiled data")-(a.name.trim().toLowerCase()==="compiled data");}),i=0;
    return bxShared(u8,E["xl/sharedStrings.xml"]).then(function(sst){
      var gen=null; /* v3.0.6: the largest sheet with a header row by the rule parseGeneric uses, kept in case no sheet is a Compiled Data export */
      function wbOf(name,aoa,generic){var wb={SheetNames:[name],Sheets:{},_big:true};if(generic)wb._generic=true;wb.Sheets[name]={_aoa:aoa};return wb;}
      function next(){if(i>=order.length){if(gen)return wbOf(gen.name,gen.aoa,true);BX_WHY=got?"header":"shape";return null;}var sh=order[i++];return bxSheet(u8,E[sh.path],sst,onProgress).then(function(aoa){got+=aoa.length;if(aoa.length&&findHeader(aoa)>=0)return wbOf(sh.name,aoa,false);
        var hi=bxGenericHeader(aoa);if(hi>=0&&(!gen||aoa.length-hi>gen.n))gen={name:sh.name,aoa:aoa,n:aoa.length-hi};return next();});}
      return next();});});}
/* one file through the large reader when it needs it: sets f.bytes._big (the workbook, already read) or f.error.
   v3.0.6: shared by the Data page's drop zone and the Meridian box, so a large Meridian file is read the same way. */
function bxPrepare(f,say){var w=bxWanted(f);if(!w)return Promise.resolve(false);
  var mb=Math.round(w.size.max/1048576),tell=function(n){if(say)say(mb,n);};tell(0);
  var pr;try{pr=bxRead(f.bytes,w.E,tell);}catch(e){pr=Promise.reject(e);}
  return pr.then(function(wb){if(wb){f.bytes._big=wb;return true;}var big="This Excel file is too large for the built-in reader ("+fmtKg(mb)+" MB of cells in one sheet)";
      f.error=BX_WHY==="browser"?big+", and this browser cannot read it piece by piece. Use a current Chrome, Edge, Firefox or Safari, or save the sheet as CSV and load that."
        :BX_WHY==="header"?"No table with a header row was found in this workbook ("+fmtKg(mb)+" MB of cells)."
        :big+", and its inner layout is not the one Excel writes, so it could not be read piece by piece. Open it in Excel and save it again as .xlsx, or save the sheet as CSV and load that.";return true;},
    function(e){console.warn("large Excel reader",e);f.error="This Excel file is too large for the built-in reader ("+fmtKg(mb)+" MB of cells in one sheet), and reading it in pieces failed ("+esc(String(e&&e.message||e).slice(0,80))+"). Save the sheet as CSV and load that.";return true;});}
function bxSay(name){return function(mb,n){syncMsg("Reading <b>"+esc(name)+"</b>: a large Excel sheet ("+fmtKg(mb)+" MB of cells)"+(n?" · "+fmtKg(n)+" rows so far":"")+"…");};}
var _readAllFilesBX=readAllFiles;
readAllFiles=function(fileList){return _readAllFilesBX(fileList).then(function(files){var i=0;
  function next(){if(i>=files.length)return files;var f=files[i++];if(f.error||!bxWanted(f))return next();return bxPrepare(f,bxSay(f.name)).then(next);}
  return next();});};
/* v3.0.6: the Meridian box reads its file itself (96_meridian.js mtRead): a large one goes through the same reader first */
function bxMeridianBytes(name,u8){var f={name:name,bytes:u8};if(!bxWanted(f))return Promise.resolve(u8);
  return bxPrepare(f,bxSay(name)).then(function(){syncMsg("");if(f.error)throw {message:f.error.replace(/<[^>]+>/g,"").replace(/&(amp|lt|gt|quot|#39);/g,function(m,k){return {amp:"&",lt:"<",gt:">",quot:'"',"#39":"'"}[k];})};return f.bytes;});} /* the toast shows text, not markup */
if(window.__TEST__)window.__BX={why:function(){return BX_WHY;},read:function(u8){return bxRead(u8,null,null);},zip:function(u8){var E=bxZip(u8);return E?bxSheetSizes(E):null;},limits:function(a,b){if(a)BX_SHEET_MAX=a;if(b)BX_BOOK_MAX=b;return [BX_SHEET_MAX,BX_BOOK_MAX];}};
