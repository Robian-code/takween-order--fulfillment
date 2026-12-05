/* ================= Excel for one chart or table — the data, its formulas and a native Excel chart =================
   An Excel icon on every chart and table (next to the camera). The workbook holds:
     · “Chart” — the numbers the chart reads (one row per category, one column per series), with formulas where a series
       is computed from others (a ratio, a difference, a share, a running share) — found by checking that the formula gives
       back every number shown — and a Total row (SUM). Beside it a native Excel chart (bar, line, area, combo with a
       second axis, stacked, horizontal, pie, doughnut or scatter) whose series point at those cells, so editing a cell
       updates the chart.
     · one sheet per table in the visual, numbers as numbers, with formulas for computed columns and SUMs for total rows
       when they reproduce the figures shown;
     · “About” — page, filters, dates and version.
   Built in this browser: SheetJS writes the sheets, the chart parts are added to the file here. Nothing leaves the computer. */
var CX_NS='xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
function cxEsc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function cxHex(c){c=String(c||"").trim();var m=/^#([0-9a-f]{6})$/i.exec(c);if(m)return m[1].toUpperCase();m=/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);if(m)return (m[1]+m[1]+m[2]+m[2]+m[3]+m[3]).toUpperCase();
  m=/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);if(m)return [m[1],m[2],m[3]].map(function(x){return ("0"+(+x).toString(16)).slice(-2);}).join("").toUpperCase();return null;}
function cxCol(i){var s="";i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
function cxSheetName(n,used){var b=String(n||"Sheet").replace(/\//g,"-").replace(/[\\\?\*\[\]:]/g," ").replace(/\s+/g," ").trim().slice(0,28)||"Sheet",s=b,k=2;while(used[s.toLowerCase()])s=b.slice(0,25)+" "+(k++);used[s.toLowerCase()]=1;return s;}
function cxRef(sheet){return "'"+String(sheet).replace(/'/g,"''")+"'";}
/* ---------- formulas: a column is written as a formula only when the formula gives back every number shown ---------- */
function cxDetect(cols){var base=cols.map(function(c,i){return i;}).filter(function(i){return cols[i].num;}),out={};
  function rows(i){return cols[i].vals.map(function(v,r){return r;}).filter(function(r){return cols[i].vals[r]!=null&&isFinite(cols[i].vals[r]);});}
  function close(t,f,mode){if(f==null||!isFinite(f))return false;var e=Math.abs(t-f);return mode==="pct100"?e<=0.051+Math.abs(f)*0.002:mode==="diff"?e<=1.01+Math.abs(f)*0.001:e<=Math.max(0.00051,Math.abs(f)*0.005);}
  function test(t,fn,mode){var R=rows(t);if(R.length<2)return false;for(var k=0;k<R.length;k++){var r=R[k];if(!close(cols[t].vals[r],fn(r),mode))return false;}return true;}
  // only measure-like columns (shares, rates, ratios, %, gaps) are taken as computed — a volume column is never “explained” by them
  var derivedName=function(n){return !cxAdditive(n,[1])||/−|–|\bminus\b|\bgap\b|variance|\bdiff|deviation|\bvs\b/i.test(n);};
  base.forEach(function(t){if(out[t]||!derivedName(cols[t].name))return;var cand=base.filter(function(i){return i!==t&&!out[i];}),ratioOk=!cxAdditive(cols[t].name,[1]);
    for(var x=0;x<cand.length&&!out[t];x++){var a=cand[x],A=cols[a].vals,tot=0;A.forEach(function(v){if(v!=null&&isFinite(v))tot+=v;});
      var run=[],s=0;A.forEach(function(v,r){s+=(v!=null&&isFinite(v))?v:0;run[r]=s;});
      if(!ratioOk){for(var y0=0;y0<cand.length;y0++){var b0=cand[y0];if(b0===a)continue;var B0=cols[b0].vals;if(test(t,function(r){return A[r]!=null&&B0[r]!=null?A[r]-B0[r]:null;},"diff")&&cols[t].vals.some(function(v){return v!=null&&Math.abs(v)>0;})){out[t]={k:"sub",a:a,b:b0};break;}}continue;}
      if(tot&&test(t,function(r){return run[r]/tot;},"ratio")){out[t]={k:"cum",a:a,m:1};break;}
      if(tot&&test(t,function(r){return run[r]/tot*100;},"pct100")){out[t]={k:"cum",a:a,m:100};break;}
      for(var y=0;y<cand.length;y++){var b=cand[y];if(b===a)continue;var B=cols[b].vals;
        var ok=function(r){return A[r]!=null&&B[r]!=null&&isFinite(A[r])&&isFinite(B[r]);};
        if(test(t,function(r){return ok(r)&&B[r]?A[r]/B[r]:null;},"ratio")){out[t]={k:"div",a:a,b:b,m:1};break;}
        if(test(t,function(r){return ok(r)&&B[r]?A[r]/B[r]*100:null;},"pct100")){out[t]={k:"div",a:a,b:b,m:100};break;}
        if(test(t,function(r){return ok(r)&&B[r]?(A[r]-B[r])/B[r]:null;},"ratio")){out[t]={k:"rel",a:a,b:b,m:1};break;}
        if(test(t,function(r){return ok(r)?A[r]-B[r]:null;},"diff")&&cols[t].vals.some(function(v){return v!=null&&Math.abs(v)>0;})){out[t]={k:"sub",a:a,b:b};break;}}}});
  return out;}
function cxFormula(F,colLetter,r1,rowNo,first,last){var A=colLetter(F.a),B=F.b!=null?colLetter(F.b):null;
  if(F.k==="div")return "IF("+B+rowNo+"=0,\"\","+A+rowNo+"/"+B+rowNo+(F.m===100?"*100":"")+")";
  if(F.k==="rel")return "IF("+B+rowNo+"=0,\"\",("+A+rowNo+"-"+B+rowNo+")/"+B+rowNo+")";
  if(F.k==="sub")return A+rowNo+"-"+B+rowNo;
  if(F.k==="cum")return "SUM($"+A+"$"+first+":"+A+rowNo+")/SUM($"+A+"$"+first+":$"+A+"$"+last+")"+(F.m===100?"*100":"");return null;}
function cxAdditive(name,vals){return !/%|attain|fulfil|accuracy|\bcv\b|share|abw|rate|bias|ratio|cumulative|index|score|\bmean\b|average|avg/i.test(name)&&vals.filter(function(v){return v!=null;}).length>0;}
/* ---------- the chart model, read from a Chart.js chart ---------- */
function cxModel(ch,title){var cfg=ch.config,type=cfg.type,o=ch.options||{},horiz=o.indexAxis==="y",sc=o.scales||{},stacked=!!((sc.x&&sc.x.stacked)||(sc.y&&sc.y.stacked));
  var labels=(ch.data.labels||[]).map(function(l){return Array.isArray(l)?l.join(" "):String(l==null?"":l);}),series=[],pie=type==="pie"||type==="doughnut"||type==="polarArea",scatter=type==="scatter"||type==="bubble";
  (ch.data.datasets||[]).forEach(function(ds,i){if(!ch.isDatasetVisible(i))return;var t=ds.type||type,col=cxHex(typeof ds.borderColor==="string"?ds.borderColor:Array.isArray(ds.borderColor)?ds.borderColor[0]:null)||cxHex(typeof ds.backgroundColor==="string"?ds.backgroundColor:Array.isArray(ds.backgroundColor)?ds.backgroundColor[0]:null);
    var fillCol=cxHex(typeof ds.backgroundColor==="string"?ds.backgroundColor:Array.isArray(ds.backgroundColor)?ds.backgroundColor[0]:null)||col;
    var ax=ds.yAxisID&&ds.yAxisID!=="y"&&ch.scales[ds.yAxisID]&&ch.scales[ds.yAxisID].position==="right"?2:ds.xAxisID&&ds.xAxisID!=="x"&&horiz?2:1;
    var name=String(ds.label||("Series "+(i+1)));
    if(scatter||t==="scatter"||t==="bubble"){series.push({name:name,kind:"scatter",xs:ds.data.map(function(p){return p&&isFinite(+p.x)?+p.x:null;}),values:ds.data.map(function(p){return p&&isFinite(+p.y)?+p.y:null;}),pl:ds.data.map(function(p){return p&&p.l!=null?String(p.l):"";}),color:col,axis:1});return;}
    var D=ds.data.map(function(v){return v==null?null:v;});
    if(D.some(function(v){return Array.isArray(v);})){series.push({name:name+" (base)",kind:"bar",values:D.map(function(v){return Array.isArray(v)?Math.min(+v[0],+v[1]):null;}),base:true,axis:ax});
      series.push({name:name,kind:"bar",values:D.map(function(v){return Array.isArray(v)?Math.abs(+v[1]-+v[0]):v==null?null:+v;}),color:fillCol,colors:Array.isArray(ds.backgroundColor)?ds.backgroundColor.map(cxHex):null,axis:ax});stacked=true;return;}
    var vals=D.map(function(v){return v!=null&&typeof v==="object"?(isFinite(+v.y)?+v.y:null):(v==null||!isFinite(+v)?null:+v);});
    var kind=pie?"pie":t==="line"?(ds.fill&&ds.fill!=="false"?"area":"line"):"bar";series.push({name:name,kind:kind,values:vals,color:kind==="bar"?fillCol:col,colors:Array.isArray(ds.backgroundColor)?ds.backgroundColor.map(cxHex):null,axis:ax});});
  return {title:title||"",type:type,pie:pie,donut:type==="doughnut",scatter:scatter,horiz:horiz,stacked:stacked,labels:labels,series:series};}
/* ---------- chart XML ---------- */
function cxStrRef(ref,vals){return '<c:strRef><c:f>'+cxEsc(ref)+'</c:f><c:strCache><c:ptCount val="'+vals.length+'"/>'+vals.map(function(v,i){return '<c:pt idx="'+i+'"><c:v>'+cxEsc(v)+'</c:v></c:pt>';}).join("")+'</c:strCache></c:strRef>';}
function cxNumRef(ref,vals){return '<c:numRef><c:f>'+cxEsc(ref)+'</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="'+vals.length+'"/>'+vals.map(function(v,i){return v==null||!isFinite(v)?"":'<c:pt idx="'+i+'"><c:v>'+(+v)+'</c:v></c:pt>';}).join("")+'</c:numCache></c:numRef>';}
function cxFill(hex,line,kind){if(!hex)return "";return kind==="line"||kind==="scatter"?'<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="'+hex+'"/></a:solidFill></a:ln></c:spPr>':
  '<c:spPr><a:solidFill><a:srgbClr val="'+hex+'"'+(kind==="area"?'><a:alpha val="45000"/></a:srgbClr>':'/>')+'</a:solidFill>'+(line?'<a:ln><a:solidFill><a:srgbClr val="'+hex+'"/></a:solidFill></a:ln>':'')+'</c:spPr>';}
function cxChartXml(M,sheet,firstRow){var n=M.labels.length,last=firstRow+n-1,S=cxRef(sheet),catRef=S+"!$A$"+firstRow+":$A$"+last,idx=0;
  function ser(s,colIdx,kind){var L=cxCol(colIdx),i=idx++,valRef=S+"!$"+L+"$"+firstRow+":$"+L+"$"+last,tx='<c:tx>'+cxStrRef(S+"!$"+L+"$"+(firstRow-1),[s.name])+'</c:tx>';
    var sp=s.base?'<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>':cxFill(s.color,false,kind);
    var dpt=(!s.base&&s.colors&&kind==="bar"&&s.colors.some(function(c){return c&&c!==s.colors[0];}))||kind==="pie"?(s.colors||[]).map(function(c,k){return c?'<c:dPt><c:idx val="'+k+'"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="'+c+'"/></a:solidFill></c:spPr></c:dPt>':"";}).join(""):"";
    if(kind==="pie")dpt=dpt.replace(/<c:invertIfNegative val="0"\/>/g,"");else dpt=dpt.replace(/<c:bubble3D val="0"\/>/g,"");
    var mk=kind==="line"?'<c:marker><c:symbol val="circle"/><c:size val="5"/>'+(s.color?'<c:spPr><a:solidFill><a:srgbClr val="'+s.color+'"/></a:solidFill></c:spPr>':'')+'</c:marker>':"";
    return '<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/>'+tx+sp+(kind==="bar"?'<c:invertIfNegative val="0"/>':'')+mk+dpt+'<c:cat>'+cxStrRef(catRef,M.labels)+'</c:cat><c:val>'+cxNumRef(valRef,s.values)+'</c:val>'+(kind==="line"?'<c:smooth val="0"/>':'')+'</c:ser>';}
  function axes(ids,second){var c=ids[0],v=ids[1],pos=M.horiz?(second?"t":"b"):"b",vpos=M.horiz?(second?"b":"l"):(second?"r":"l");
    return '<c:catAx><c:axId val="'+c+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="'+(second?1:0)+'"/><c:axPos val="'+(M.horiz?"l":pos)+'"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="'+v+'"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>'+
      '<c:valAx><c:axId val="'+v+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="'+(M.horiz?"b":vpos)+'"/>'+(second?'':'<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>')+'<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="'+c+'"/><c:crosses val="'+(second?"max":"autoZero")+'"/><c:crossBetween val="between"/></c:valAx>';}
  var plot="",cols=M.series.map(function(s,i){return i+1;});
  if(M.pie){var s0=M.series[0];if(!s0.colors)s0.colors=M.labels.map(function(_,k){return null;});plot=(M.donut?'<c:doughnutChart><c:varyColors val="1"/>':'<c:pieChart><c:varyColors val="1"/>')+ser(s0,1,"pie")+(M.donut?'<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>':'<c:firstSliceAng val="0"/></c:pieChart>');}
  else if(M.scatter){var X=[];plot='<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>'+M.series.map(function(s,k){var cx=1+2*k,xL=cxCol(cx),yL=cxCol(cx+1),i=idx++;
      return '<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx>'+cxStrRef(S+"!$"+yL+"$"+(firstRow-1),[s.name])+'</c:tx><c:spPr><a:ln w="19050"><a:noFill/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/>'+(s.color?'<c:spPr><a:solidFill><a:srgbClr val="'+s.color+'"/></a:solidFill></c:spPr>':'')+'</c:marker>'+
        '<c:xVal>'+cxNumRef(S+"!$"+xL+"$"+firstRow+":$"+xL+"$"+(firstRow+s.xs.length-1),s.xs)+'</c:xVal><c:yVal>'+cxNumRef(S+"!$"+yL+"$"+firstRow+":$"+yL+"$"+(firstRow+s.values.length-1),s.values)+'</c:yVal><c:smooth val="0"/></c:ser>';}).join("")+'<c:axId val="2001"/><c:axId val="2002"/></c:scatterChart>'+
      '<c:valAx><c:axId val="2001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="2002"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx><c:valAx><c:axId val="2002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="2001"/><c:crosses val="autoZero"/><c:crossBetween val="midCat"/></c:valAx>';}
  else{var groups=[["bar",1],["area",1],["line",1],["bar",2],["area",2],["line",2]],used2=false,parts=[];
    groups.forEach(function(g){var list=M.series.map(function(s,i){return {s:s,col:cols[i]};}).filter(function(x){return x.s.kind===g[0]&&x.s.axis===g[1];});if(!list.length)return;if(g[1]===2)used2=true;var ids=g[1]===2?[1003,1004]:[1001,1002],ax='<c:axId val="'+ids[0]+'"/><c:axId val="'+ids[1]+'"/>';
      if(g[0]==="bar")parts.push('<c:barChart><c:barDir val="'+(M.horiz?"bar":"col")+'"/><c:grouping val="'+(M.stacked?"stacked":"clustered")+'"/><c:varyColors val="0"/>'+list.map(function(x){return ser(x.s,x.col,"bar");}).join("")+'<c:gapWidth val="60"/>'+(M.stacked?'<c:overlap val="100"/>':'')+ax+'</c:barChart>');
      else if(g[0]==="area")parts.push('<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>'+list.map(function(x){return ser(x.s,x.col,"area");}).join("")+ax+'</c:areaChart>');
      else parts.push('<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>'+list.map(function(x){return ser(x.s,x.col,"line");}).join("")+'<c:marker val="1"/>'+ax+'</c:lineChart>');});
    plot=parts.join("")+axes([1001,1002],false)+(used2?axes([1003,1004],true):"");}
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace '+CX_NS+'><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1300" b="1"/><a:t>'+cxEsc(M.title)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>'+plot+'</c:plotArea>'+
    '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>';}
function cxDrawingXml(col0,rows){return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>'+col0+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>'+(col0+11)+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+Math.max(22,Math.min(rows+4,40))+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'+
  '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>';}
/* the data sheet for one chart: header row 1, categories from row 2, formulas for computed series, Total row */
function cxChartSheet(M){var ws={},n=M.labels.length,first=2,last=first+n-1,maxC=0;
  function put(r,c,cell){ws[cxCol(c)+r]=cell;if(c>maxC)maxC=c;}
  if(M.scatter){M.series.forEach(function(s,k){var cx=1+2*k;put(1,cx,{t:"s",v:s.name+" — x"});put(1,cx+1,{t:"s",v:s.name});s.xs.forEach(function(x,r){if(x!=null)put(first+r,cx,{t:"n",v:x});if(s.values[r]!=null)put(first+r,cx+1,{t:"n",v:s.values[r]});if(s.pl[r])put(first+r,0,{t:"s",v:s.pl[r]});});});
    put(1,0,{t:"s",v:"Point"});ws["!ref"]="A1:"+cxCol(maxC)+(first+Math.max.apply(null,M.series.map(function(s){return s.xs.length;}))-1);return {ws:ws,first:first,cols:maxC+1};}
  put(1,0,{t:"s",v:"Category"});M.labels.forEach(function(l,r){put(first+r,0,{t:"s",v:l});});
  var pctChart=!cxAdditive(M.title,[1]),cols=M.series.map(function(s){return {name:pctChart?s.name+" %":s.name,vals:s.values,num:!s.base};}),F=cxDetect(cols),L=function(i){return cxCol(i+1);};
  M.series.forEach(function(s,i){var c=i+1,fmt=F[i]&&F[i].k!=="sub"&&F[i].m===1?"0.0%":Math.max.apply(null,s.values.map(function(v){return v==null?0:Math.abs(v);}))>=1000?"#,##0":"0.0";put(1,c,{t:"s",v:s.name});
    s.values.forEach(function(v,r){var row=first+r;if(F[i]){var fv=v;if(fv==null){var Fa=M.series[F[i].a].values[r],Fb=F[i].b!=null?M.series[F[i].b].values[r]:null;fv=F[i].k==="sub"&&Fa!=null&&Fb!=null?Fa-Fb:null;}put(row,c,fv==null?{t:"s",v:"",f:cxFormula(F[i],L,first,row,first,last)}:{t:"n",v:fv,f:cxFormula(F[i],L,first,row,first,last),z:fmt});}else if(v!=null)put(row,c,{t:"n",v:v,z:fmt});});});
  var tr=last+2;put(tr,0,{t:"s",v:"Total"});
  var tot=function(i){return M.series[i].values.reduce(function(a,v){return a+(v||0);},0);};
  M.series.forEach(function(s,i){var c=i+1;if(F[i]&&F[i].k!=="cum"){var f=cxFormula(F[i],L,first,tr,first,last),A=tot(F[i].a),B=F[i].b!=null?tot(F[i].b):0,v=F[i].k==="sub"?A-B:!B?0:F[i].k==="rel"?(A-B)/B:A/B*(F[i].m||1);put(tr,c,{t:"n",v:v,f:f,z:F[i].k!=="sub"&&F[i].m===1?"0.0%":"0.0"});}
    else if(!F[i]&&!s.base&&cxAdditive(s.name+" "+M.title,s.values))put(tr,c,{t:"n",v:s.values.reduce(function(a,v){return a+(v||0);},0),f:"SUM("+cxCol(c)+first+":"+cxCol(c)+last+")",z:"#,##0"});});
  ws["!ref"]="A1:"+cxCol(maxC)+tr;ws["!cols"]=[{wch:24}].concat(M.series.map(function(s){return {wch:Math.max(12,s.name.length+2)};}));
  return {ws:ws,first:first,cols:maxC+1,formulas:Object.keys(F).length};}
/* ---------- a table, numbers as numbers, computed columns and total rows as formulas when they reproduce what is shown ---------- */
function cxNum(s){s=String(s==null?"":s).replace(/ /g," ").trim();if(!s||s==="—"||s==="-"||s==="–")return null;var neg=/^\(.*\)$/.test(s),m=/^\(?\s*([+−-]?[\d,]*\.?\d+)\s*(%|pp|KG|kg|MT|g|K|M)?\s*\)?$/.exec(s);if(!m)return undefined;
  var v=parseFloat(m[1].replace(/,/g,"").replace("−","-"));if(m[2]==="K")v*=1e3;if(m[2]==="M")v*=1e6;if(neg)v=-Math.abs(v);return {v:m[2]==="%"?v/100:v,pct:m[2]==="%"};}
function cxTable(t){var head=t.tHead?t.tHead.rows[t.tHead.rows.length-1]:t.rows[0],H=[];Array.prototype.forEach.call(head.cells,function(c){var span=+c.colSpan||1;for(var k=0;k<span;k++)H.push(c.textContent.trim()+(span>1?" "+(k+1):""));});
  var body=Array.prototype.filter.call(t.rows,function(r){return r.parentNode!==t.tHead&&r!==head;}),rows=body.map(function(r){var out=[];Array.prototype.forEach.call(r.cells,function(c){var span=+c.colSpan||1;var inp=c.querySelector("input,select");var txt=inp?inp.value:c.textContent.trim();out.push(txt);for(var k=1;k<span;k++)out.push("");});return {cells:out,tot:r.classList.contains("tot")||/^(grand\s+)?totals?\b|total\s*\(/i.test(out[0]||"")};});
  var nC=Math.max(H.length,Math.max.apply(null,rows.map(function(r){return r.cells.length;}).concat([0]))),parsed=rows.map(function(r){return r.cells.map(cxNum);});
  var cols=[];for(var c=0;c<nC;c++){var vals=rows.map(function(r,i){return r.tot?null:(parsed[i][c]&&parsed[i][c]!==undefined?parsed[i][c].v:null);}),numeric=rows.filter(function(r,i){return !r.tot&&parsed[i][c]!==null;}).every(function(r){var i=rows.indexOf(r);return parsed[i][c]!==undefined;})&&vals.some(function(v){return v!=null;});
    cols.push({name:H[c]||("Column "+(c+1)),vals:vals,num:numeric,pct:rows.some(function(r,i){return parsed[i][c]&&parsed[i][c].pct;})});}
  var F=cxDetect(cols),ws={},maxR=1,bodyRows=[];H.forEach(function(h,c){ws[cxCol(c)+1]={t:"s",v:h};});
  var segStart=2;rows.forEach(function(r,i){var R=i+2;maxR=R;if(r.tot){r.cells.forEach(function(txt,c){var p=parsed[i][c],L=cxCol(c);if(!cols[c].num||p==null||p===undefined){if(txt)ws[L+R]={t:"s",v:txt};return;}
        var above=bodyRows.filter(function(x){return x>=segStart;}),sum=above.reduce(function(a,x){var v=cols[c].vals[x-2];return a+(v||0);},0),z=cols[c].pct?"0.0%":Math.abs(p.v)>=1000?"#,##0":"General";
        if(F[c]&&F[c].k!=="cum"){ws[L+R]={t:"n",v:p.v,f:cxFormula(F[c],cxCol,2,R,2,R),z:F[c].k!=="sub"&&F[c].m===1?"0.0%":z};return;}
        if(above.length>1&&cxAdditive(cols[c].name,cols[c].vals)&&Math.abs(sum-p.v)<=Math.max(1.01,Math.abs(p.v)*0.005))ws[L+R]={t:"n",v:p.v,f:"SUM("+L+above[0]+":"+L+above[above.length-1]+")",z:z};else ws[L+R]={t:"n",v:p.v,z:z};});segStart=R+1;return;}
    bodyRows.push(R);r.cells.forEach(function(txt,c){var p=parsed[i][c],L=cxCol(c);if(p&&p!==undefined&&cols[c].num){var z=p.pct?"0.0%":Math.abs(p.v)>=1000?"#,##0":"General";ws[L+R]=F[c]?{t:"n",v:p.v,f:cxFormula(F[c],cxCol,2,R,bodyRows[0]||2,rows.length+1),z:F[c].k!=="sub"&&F[c].m===1?"0.0%":z}:{t:"n",v:p.v,z:z};}else if(txt)ws[L+R]={t:"s",v:txt};});});
  ws["!ref"]="A1:"+cxCol(Math.max(0,nC-1))+maxR;ws["!cols"]=H.map(function(h){return {wch:Math.max(10,Math.min(40,h.length+2))};});return {ws:ws,formulas:Object.keys(F).length};}
/* ---------- the workbook ---------- */
function cxWorkbook(title,charts,tables,about){var wb=XLSX.utils.book_new(),used={},chartSheets=[];
  charts.forEach(function(M,k){var nm=cxSheetName(charts.length>1?"Chart "+(k+1):"Chart",used),S=cxChartSheet(M);XLSX.utils.book_append_sheet(wb,S.ws,nm);chartSheets.push({name:nm,idx:wb.SheetNames.length,M:M,S:S});});
  tables.forEach(function(t,k){var T=cxTable(t);XLSX.utils.book_append_sheet(wb,T.ws,cxSheetName(tables.length>1?"Table "+(k+1):"Table",used));});
  var ab=XLSX.utils.aoa_to_sheet([["Exhibit",title]].concat(about||[]).concat([[],["Chart","A native Excel chart beside the numbers it reads; change a number and the chart follows."],["Formulas","Computed columns (ratios, differences, shares, running shares) and Total rows are formulas where they reproduce the dashboard's figures."]]));ab["!cols"]=[{wch:16},{wch:90}];
  XLSX.utils.book_append_sheet(wb,ab,cxSheetName("About",used));
  var u8=XLSX.write(wb,{type:"array",bookType:"xlsx",compression:true});if(!chartSheets.length)return new Uint8Array(u8);
  var cfb=XLSX.CFB.read(new Uint8Array(u8),{type:"array"}),enc=new TextEncoder(),dec=new TextDecoder();
  function get(p){var e=XLSX.CFB.find(cfb,"/"+p);return e?dec.decode(e.content):null;}
  function set(p,s){var e=XLSX.CFB.find(cfb,"/"+p);if(e){e.content=enc.encode(s);e.size=e.content.length;}else XLSX.CFB.utils.cfb_add(cfb,p,enc.encode(s));}
  var ct=get("[Content_Types].xml");
  chartSheets.forEach(function(cs,k){var n=k+1,sp="xl/worksheets/sheet"+cs.idx+".xml",xml=get(sp);if(!xml)return;
    xml=xml.replace(/<\/worksheet>\s*$/,'<drawing r:id="rIdCx'+n+'"/></worksheet>');if(!/xmlns:r=/.test(xml.slice(0,600)))xml=xml.replace("<worksheet ",'<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');set(sp,xml);
    var rp="xl/worksheets/_rels/sheet"+cs.idx+".xml.rels",rels=get(rp)||'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    set(rp,rels.replace("</Relationships>",'<Relationship Id="rIdCx'+n+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing'+n+'.xml"/></Relationships>'));
    set("xl/drawings/drawing"+n+".xml",cxDrawingXml(cs.S.cols+1,cs.M.labels.length));
    set("xl/drawings/_rels/drawing"+n+".xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart'+n+'.xml"/></Relationships>');
    set("xl/charts/chart"+n+".xml",cxChartXml(cs.M,cs.name,cs.S.first));
    ct=ct.replace("</Types>",'<Override PartName="/xl/drawings/drawing'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>');});
  set("[Content_Types].xml",ct);
  var wx=get("xl/workbook.xml");if(wx&&!/<calcPr/.test(wx))set("xl/workbook.xml",wx.replace("</workbook>",'<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>')); // Excel recalculates every formula when the file opens
  return XLSX.CFB.write(cfb,{type:"array",fileType:"zip"});}
/* ---------- from a visual on the page ---------- */
function cxVisual(host){var h=host.querySelector(".vt h3,.cc-head h3,h3,h4"),title=(h?h.textContent:"Exhibit").trim(),charts=[];
  host.querySelectorAll("canvas").forEach(function(cv){var ch=window.Chart&&Chart.getChart(cv);if(ch&&ch.data&&(ch.data.datasets||[]).length)charts.push(cxModel(ch,title));});
  var tables=Array.prototype.filter.call(host.querySelectorAll("table"),function(t){return t.rows.length>1&&!t.closest(".modal");});return {title:title,charts:charts,tables:tables};}
function cxAbout(){var sl=slice(),f=[];DIM_ORDER.forEach(function(d){if(S.f[d]&&S.f[d].length)f.push(d+": "+S.f[d].join(", "));});
  return [["Page",((document.querySelector('#tabs [data-page="'+S.page+'"]')||{}).textContent||S.page).trim()],["Dates",sl.from+" to "+sl.to],["Filters",f.join(" · ")||"none"],["Dashboard version",APP_BUILD],["Exported",new Date().toLocaleString()]];}
function cxExport(host){if(!can("export")){toast("Your role can't export.",true);return;}var V=cxVisual(host);if(!V.charts.length&&!V.tables.length){toast("Nothing to export in this visual.",true);return;}
  try{var bytes=cxWorkbook(V.title,V.charts,V.tables,cxAbout()),nm=V.title.replace(/[^A-Za-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,60)||"Exhibit";
    saveBlob(nm+".xlsx",new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));audit("Export chart","“"+V.title+"”"+(V.charts.length?" with chart":"")+(V.tables.length?" + "+V.tables.length+" table(s)":""));
    toast("Excel file downloaded"+(V.charts.length?" — chart, data and formulas":"")+".");}catch(e){console.error(e);toast("Couldn't build the Excel file.",true);}}
var CX_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/></svg>';
function cxMark(){var page=document.getElementById("page");if(!page||["data","admin","guide"].indexOf(S.page)>=0||!can("export"))return;
  page.querySelectorAll("section.v > .vt, .cc-mid > .cc-card > .cc-head, .cc-actw > .cc-head, .cc-tk > .cc-head").forEach(function(vt){if(vt.querySelector(".vxl"))return;var host=vt.closest("section.v,.cc-card");if(!host||!host.querySelector("canvas,table"))return;
    var b=document.createElement("button");b.type="button";b.className="vshot vxl";b.setAttribute("data-html2canvas-ignore","true");var t=((vt.querySelector("h3,h4")||{}).textContent||"this visual").trim();b.title="Excel of “"+t+"” — data, formulas and the chart";b.setAttribute("aria-label",b.title);b.innerHTML=CX_ICON;
    var slot=vt.querySelector(":scope > span:last-child");if(slot&&slot!==vt.firstElementChild)slot.appendChild(b);else vt.appendChild(b);
    b.addEventListener("click",function(e){e.stopPropagation();cxExport(host);});});}
var _renderPageCX=renderPage;renderPage=function(k){_renderPageCX(k);try{cxMark();}catch(e){}};
