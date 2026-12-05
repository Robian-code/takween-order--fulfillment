/* ================= Fulfilment deck — export: PDF, PowerPoint, Excel, slide PNG =================
   Every slide is drawn from its 1600 × 900 layout at 1920 × 1080: the capture clone drops the on-screen scaling
   (.h2c .dk-scaler), so the picture is the same whether the deck is on the page, on a phone or presenting.
   · PDF — one 16:9 page per slide (JPEG pictures), written here byte by byte; no library, nothing uploaded.
   · PowerPoint (.pptx) — one picture per slide on a 16:9 slide, zipped with the bundled zip writer (XLSX.CFB).
   · Excel (.xlsx) — a Contents sheet, then one sheet per slide with the figures behind it; on-time rates are live
     formulas (on time in full KG ÷ ordered KG) where the table has both columns.
   · This slide (PNG).
   All of them follow the slides picked in Slides… and their order.                                              */
var DK_META=null; /* another page's export (the Committee) names its own PDF / PowerPoint and slides */
function dkFinish(sl){CHARTS.forEach(function(c){if(sl.contains(c.canvas)){try{c.stop();c.update("none");}catch(e){}}});
  sl.querySelectorAll(".dk-ring .arc").forEach(function(a){a.style.transition="none";a.style.strokeDashoffset=a.getAttribute("data-off");});}
function dkCapture(sl){dkFinish(sl);return html2canvas(sl,{scale:1920/DK_W,backgroundColor:bgc(),width:DK_W,height:DK_H,windowWidth:Math.max(DK_W+100,window.innerWidth),windowHeight:Math.max(DK_H+100,window.innerHeight),
  onclone:function(doc){var dk=doc.querySelector(".dk"),st=doc.querySelector(".dk-stage"),sc=doc.querySelector(".dk-scaler");if(dk)dk.classList.remove("dk-fs","dk-idle");if(st){st.classList.remove("flow");st.style.height=DK_H+"px";}if(sc)sc.style.transform="none";}});}
/* show each picked slide at the fixed layout, capture it, then put the deck back as it was */
function dkRenderAll(el,cb){var n=DK.slides.length,start=DK.i,out=[];DK.exporting=true;DK.fixed=true;dkFit(el);
  var done=function(ok){DK.exporting=false;DK.fixed=false;dkFit(el);dkShow(el,start,0);if(ok)cb(out);};
  (function next(i){if(i>=n){done(true);return;}dkShow(el,i,0);var sl=el.querySelector('[data-dks="'+i+'"]');
    setTimeout(function(){dkCapture(sl).then(function(cv){out.push(cv);next(i+1);}).catch(function(){toast("Couldn't capture slide "+(i+1)+".",true);done(false);});},90);})(0);}
function dkFileBase(){return "Order_Fulfillment_deck_"+(DK.X?DK.X.asOf:"");}
function dkExport(el,kind){if(!can("export"))return;var n=DK.slides.length;
  if(kind==="xlsx"){if(!window.XLSX){toast("Excel export isn’t available.",true);return;}var b=dkXlsxBlob();saveBlob(dkFileBase()+".xlsx",b);audit("Download","Fulfilment deck figures (.xlsx), "+n+" slides");toast("Excel downloaded — "+n+" slide sheets.");return;}
  if(!window.html2canvas){toast("Capture isn’t available in this build.",true);return;}
  if(kind==="png"){var sl=el.querySelector('[data-dks="'+DK.i+'"]');DK.fixed=true;dkFit(el);toast("Capturing the slide…");
    setTimeout(function(){dkCapture(sl).then(function(cv){DK.fixed=false;dkFit(el);return toBlob(cv);}).then(function(b){saveBlob(dkFileBase()+"_slide_"+(DK.i+1)+".png",b);audit("Screenshot","Fulfilment deck slide "+(DK.i+1));toast("Slide downloaded.");}).catch(function(){DK.fixed=false;dkFit(el);toast("Couldn't capture the slide.",true);});},moOK()?700:60);return;}
  toast("Building the deck — "+n+" slides…");
  dkRenderAll(el,function(cvs){if(kind==="pdf"){saveBlob(dkFileBase()+".pdf",dkPdfBlob(cvs.map(function(cv){return {jpg:dkB64(cv.toDataURL("image/jpeg",0.92)),w:cv.width,h:cv.height};})));audit("Download","Fulfilment deck (.pdf), "+n+" slides");toast("PDF downloaded ("+n+" slides).");}
    else{saveBlob(dkFileBase()+".pptx",dkPptxBlob(cvs.map(function(cv){return {png:cv.toDataURL("image/png"),w:cv.width,h:cv.height};})));audit("Download","Fulfilment deck (.pptx), "+n+" slides");toast("PowerPoint downloaded ("+n+" slides).");}});}
/* PDF: catalog, pages, and per slide a page, its content stream and a JPEG image (DCTDecode) */
function dkPdfBlob(pages){var enc=new TextEncoder(),chunks=[],len=0,off=[],W=960,H=540;
  function add(x){var b=typeof x==="string"?enc.encode(x):x;chunks.push(b);len+=b.length;}
  function obj(n,body){off[n]=len;add(n+" 0 obj\n");body();add("\nendobj\n");}
  add("%PDF-1.4\n");add(new Uint8Array([37,226,227,207,211,10]));var N=pages.length;
  obj(1,function(){add("<< /Type /Catalog /Pages 2 0 R >>");});
  obj(2,function(){add("<< /Type /Pages /Count "+N+" /Kids ["+pages.map(function(_,i){return (4+i*3)+" 0 R";}).join(" ")+"] >>");});
  obj(3,function(){add("<< /Title ("+(DK_META?DK_META.title:"Fulfilment deck "+(DK.X?DK.X.asOf:""))+") /Producer (Order Fulfillment dashboard) >>");});
  pages.forEach(function(p,i){var pg=4+i*3,ct=pg+1,im=pg+2,cs="q "+W+" 0 0 "+H+" 0 0 cm /Im"+i+" Do Q";
    obj(pg,function(){add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+W+" "+H+"] /Resources << /XObject << /Im"+i+" "+im+" 0 R >> >> /Contents "+ct+" 0 R >>");});
    obj(ct,function(){add("<< /Length "+cs.length+" >>\nstream\n"+cs+"\nendstream");});
    obj(im,function(){add("<< /Type /XObject /Subtype /Image /Width "+p.w+" /Height "+p.h+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpg.length+" >>\nstream\n");add(p.jpg);add("\nendstream");});});
  var total=4+N*3,xref=len;add("xref\n0 "+total+"\n0000000000 65535 f \n");for(var k=1;k<total;k++)add(String(off[k]).padStart(10,"0")+" 00000 n \n");
  add("trailer\n<< /Size "+total+" /Root 1 0 R /Info 3 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(chunks,{type:"application/pdf"});}
/* Excel: one sheet per slide; {f,v} cells become formulas ({r} = the row), "%" headers get a percent format */
var DK_SHEET={standup:"Daily stand-up",council:"The council",fullsh:"Orvex full picture",fullba:"Lumora full picture",shq:"Orvex fresh quality",shfz:"Orvex frozen",bsize:"Lumora sizes",title:"Summary",heat:"Calendar",daily:"Day to day",day:"The day",mtd:"MTD bridge",week:"Week by week",pc:"Product and category",channel:"By channel",depot:"By depot",size:"Sizes that missed",sku:"SKUs that missed",subst:"Substitutions",late:"Late dispatch",notfc:"Floor balance - off-forecast",cust:"Customers",act:"Main failures"};
function dkSheetName(s,used){var b=String(s).replace(/[\[\]\*\?\/\\:]/g," ").slice(0,31).trim(),n=b,i=2;while(used[n.toLowerCase()]){n=b.slice(0,28)+" "+i++;}used[n.toLowerCase()]=1;return n;}
function dkWs(title,tables){var ws={},r=0,maxc=1,w=[],enc=XLSX.utils.encode_cell;
  function put(R,C,cell,len){ws[enc({r:R,c:C})]=cell;if(C+1>maxc)maxc=C+1;w[C]=Math.max(w[C]||8,Math.min(60,len||String(cell.v).length+2));}
  put(0,0,{t:"s",v:title},12);r=2;
  tables.forEach(function(tb){if(tb.name){put(r,0,{t:"s",v:tb.name},12);r++;}var pc=tb.head.map(function(h){return /%/.test(h);});
    tb.head.forEach(function(h,c){put(r,c,{t:"s",v:h});});r++;
    tb.rows.forEach(function(row){row.forEach(function(v,c){if(v==null||v==="")return;var cell;
      if(typeof v==="object"){if(v.v===""||v.v==null)cell={t:"s",v:"",f:v.f.replace(/\{r\}/g,String(r+1))};else cell={t:"n",v:v.v,f:v.f.replace(/\{r\}/g,String(r+1))};}
      else if(typeof v==="number")cell={t:"n",v:v};else cell={t:"s",v:String(v)};
      if(cell.t==="n")cell.z=pc[c]?"0.0%":"#,##0";put(r,c,cell,cell.t==="n"?12:undefined);});r++;});r++;});
  ws["!ref"]=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(0,r-1),c:maxc-1}});ws["!cols"]=w.map(function(x){return {wch:x||10};});return ws;}
function dkXlsxBlob(){var X=DK.X,wb=XLSX.utils.book_new(),used={contents:1},toc=[["Fulfilment deck — "+X.month],["As of",dLong(X.asOf)],["Filters",(typeof filtersText==="function"&&filtersText())||"None"],["Late dispatch","sent 1–"+X.R.win+" days after the Daily FC day"],[],["Slide","Title","Sheet"]];
  DK.slides.forEach(function(s,i){if(!s.data)return;var nm=dkSheetName((i+1)+" "+(DK_SHEET[s.key]||s.label),used);toc.push([i+1,s.title,nm]);XLSX.utils.book_append_sheet(wb,dkWs(s.title,s.data()),nm);});
  var c=XLSX.utils.aoa_to_sheet(toc);c["!cols"]=[{wch:14},{wch:96},{wch:34}];wb.SheetNames.unshift("Contents");wb.Sheets.Contents=c;
  wb.Workbook={CalcPr:{fullCalcOnLoad:true}};
  return new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}
/* PowerPoint: 16:9, one picture per slide */
function dkB64(d){var s=atob(d.split(",")[1]),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
function dkPptxFiles(shots){var W=12192000,H=6858000,X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',P='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',
  RL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PK='http://schemas.openxmlformats.org/package/2006/relationships',f={};
  var spTree='<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  f["[Content_Types].xml"]=X+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>'+
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'+
    shots.map(function(_,i){return '<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';}).join("")+'</Types>';
  f["_rels/.rels"]=X+'<Relationships xmlns="'+PK+'"><Relationship Id="rId1" Type="'+RL+'/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
  f["docProps/core.xml"]=X+'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+esc(DK_META?DK_META.title:"Fulfilment deck "+(DK.X?DK.X.asOf:""))+'</dc:title><dc:creator>Order Fulfillment dashboard</dc:creator></cp:coreProperties>';
  f["ppt/presentation.xml"]=X+'<p:presentation '+P+' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+shots.map(function(_,i){return '<p:sldId id="'+(256+i)+'" r:id="rId'+(i+3)+'"/>';}).join("")+'</p:sldIdLst><p:sldSz cx="'+W+'" cy="'+H+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  f["ppt/_rels/presentation.xml.rels"]=X+'<Relationships xmlns="'+PK+'"><Relationship Id="rId1" Type="'+RL+'/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="'+RL+'/theme" Target="theme/theme1.xml"/>'+shots.map(function(_,i){return '<Relationship Id="rId'+(i+3)+'" Type="'+RL+'/slide" Target="slides/slide'+(i+1)+'.xml"/>';}).join("")+'</Relationships>';
  f["ppt/slideMasters/slideMaster1.xml"]=X+'<p:sldMaster '+P+'>'+spTree+'</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
  f["ppt/slideMasters/_rels/slideMaster1.xml.rels"]=X+'<Relationships xmlns="'+PK+'"><Relationship Id="rId1" Type="'+RL+'/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="'+RL+'/theme" Target="../theme/theme1.xml"/></Relationships>';
  f["ppt/slideLayouts/slideLayout1.xml"]=X+'<p:sldLayout '+P+' type="blank" preserve="1">'+spTree.replace("<p:cSld>",'<p:cSld name="Blank">')+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  f["ppt/slideLayouts/_rels/slideLayout1.xml.rels"]=X+'<Relationships xmlns="'+PK+'"><Relationship Id="rId1" Type="'+RL+'/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>';
  var clr=function(n,v){return '<a:'+n+'><a:srgbClr val="'+v+'"/></a:'+n+'>';},font='<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>',fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',ln='<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>';
  f["ppt/theme/theme1.xml"]=X+'<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Takween"><a:themeElements><a:clrScheme name="Takween"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>'+clr("dk2","1F3864")+clr("lt2","E7E6E6")+clr("accent1","1F3864")+clr("accent2","00827C")+clr("accent3","C9A24A")+clr("accent4","A63A2B")+clr("accent5","7A5BB0")+clr("accent6","6FA35A")+clr("hlink","0563C1")+clr("folHlink","954F72")+'</a:clrScheme>'+
    '<a:fontScheme name="Takween"><a:majorFont>'+font+'</a:majorFont><a:minorFont>'+font+'</a:minorFont></a:fontScheme><a:fmtScheme name="Takween"><a:fillStyleLst>'+fill+fill+fill+'</a:fillStyleLst><a:lnStyleLst>'+ln+ln+ln+'</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>'+fill+fill+fill+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  shots.forEach(function(s,i){var k=i+1,ar=s.w/s.h,cx=W,cy=Math.round(W/ar);if(cy>H){cy=H;cx=Math.round(H*ar);}var ox=Math.round((W-cx)/2),oy=Math.round((H-cy)/2);
    f["ppt/slides/slide"+k+".xml"]=X+'<p:sld '+P+'>'+spTree+'<p:pic><p:nvPicPr><p:cNvPr id="2" name="Slide '+k+'" descr="'+esc(DK_META?DK_META.slides[i]||"":DK.slides[i]?DK.slides[i].title:"")+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="'+ox+'" y="'+oy+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    f["ppt/slides/_rels/slide"+k+".xml.rels"]=X+'<Relationships xmlns="'+PK+'"><Relationship Id="rId1" Type="'+RL+'/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="'+RL+'/image" Target="../media/image'+k+'.png"/></Relationships>';
    f["ppt/media/image"+k+".png"]=dkB64(s.png);});
  return f;}
function dkPptxBlob(shots){var f=dkPptxFiles(shots),cfb=XLSX.CFB.utils.cfb_new();Object.keys(f).forEach(function(p){var c=f[p];XLSX.CFB.utils.cfb_add(cfb,"/"+p,typeof c==="string"?new TextEncoder().encode(c):c);});
  var out=XLSX.CFB.write(cfb,{type:"array",fileType:"zip"});return new Blob([out],{type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"});}

