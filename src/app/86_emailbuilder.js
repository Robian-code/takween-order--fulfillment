/* ================= Email Draft Builder =================
   Replaces the Email report dialog. Tick what goes in (presets or custom), see an editable preview with a word
   counter, then download a Word (.docx) built in the browser, open a draft in Outlook (.eml with inline views) or
   copy it. Every number comes from agg() on the current filters up to the last day with actuals, so the Formulas
   page and the slicers flow straight in. House style: products in fixed order Orvex (HO) then Lumora (WR),
   KG with separators, shortages in brackets, headline % to 1 decimal, bullet % whole, missing data skipped.     */
var EB_PAGES=[["overview","Overview"],["summary","Overall Summary"],["channel","Channel & Region"],["trend","Trend"],["forecast","Forecast quality"],["sales","Sales Executive"],["size","Size"],["depot","Depot"],["customers","Customers"],["skus","SKUs"]];
var EB_HL=[["hl_disp","Dispatch"],["hl_split","Orvex HO + Lumora WR split"],["hl_cdp","CDP"],["hl_dfc","Daily FC"],["hl_mfc","Monthly FC"],["hl_att","Attainment"],["hl_ful","Fulfillment"],["hl_acc","FC accuracy"],["hl_cov","Dispatch ÷ CDP"],["hl_bias","Bias (Daily FC vs CDP)"],["hl_short","Shortfall"],["hl_over","Oversupply"],["hl_lead","Lead shortfall channel"],["hl_proj","Run-rate month-end projection (% of CDP)"]];
var EB_PM=[["att","Attainment"],["ful","Fulfillment"],["acc","FC accuracy"],["cov","Monthly Fulfillment (Dispatch ÷ CDP)"],["bias","Bias"],["short","Shortfall"],["over","Oversupply"]];
var EB_PS=[["metrics","Metrics line"],["volume","Volume — largest size + on-target sizes"],["drops","Drops — weak sizes"],["channels","Channels — call-outs"],["category","Category line"]];
var EB_NOTES=[["n_meridian","Trade / Imports — Other Species (Meridian Direct)"],["n_fc","Forecast note"],["n_watch","To watch — customers / anomalies"],["n_early","Early-month caveat"],["n_data","Data note"],["n_sales","Sales line"],["n_focus","Focus points (month-end)"]];
var EB_TABLES=[["t_ksa","KSA summary"],["t_channel","Channel performance"],["t_size","Size performance"],["t_salesch","Sales by major channel"]];
var EB_PRESETS=[["short","Short daily"],["fc","Daily with forecast"],["month","Month-end"],["custom","Custom"]];
function ebKey(){return "of_eb_"+(S.protected&&S.user?String(S.user).toLowerCase():"local");}
function ebState(){var st=lsGet(ebKey(),null)||{};if(!st.sel)st.sel=ebPreset("short");if(!st.preset)st.preset="short";if(st.sig==null)st.sig="Ayoub";if(!st.saved)st.saved={};return st;}
function ebPreset(name,ctx){var s={subject:1,greet:1,headline:1,closing:1};
  ["hl_disp","hl_split","hl_cdp","hl_dfc","hl_att","hl_ful","hl_acc","hl_cov","hl_bias","hl_short","hl_lead","hl_proj"].forEach(function(k){s[k]=1;});
  prodsAll().forEach(function(p){s["P_"+p]=1;s[p+"_metrics"]=1;["att","ful","acc","short"].forEach(function(m){s[p+"_m_"+m]=1;});s[p+"_volume"]=1;s[p+"_drops"]=1;s[p+"_channels"]=1;});
  s.n_watch=1;s.v_overview=1;s.v_summary=1;s.v_channel=1;
  if(name==="fc"||name==="month"){s.n_fc=1;s.v_trend=1;s.v_forecast=1;}
  if(name==="month"){EB_HL.forEach(function(h){s[h[0]]=1;});prodsAll().forEach(function(p){EB_PM.forEach(function(m){s[p+"_m_"+m[0]]=1;});s[p+"_category"]=1;});
    s.n_data=1;s.n_focus=1;s.v_size=1;s.t_ksa=1;s.t_channel=1;s.t_size=1;if(S.sales.length){s.n_sales=1;s.t_salesch=1;s.v_sales=1;}}
  if(ctx&&ctx.actDays.length<=5)s.n_early=1;
  if(S.mt&&S.mt.rows&&S.mt.rows.length)s.n_meridian=1; /* v2.13: the Meridian direct section, in every preset once Meridian sales are loaded */
  return s;}

/* ---------- v2.13: Trade / Imports — Other Species (Meridian Direct) ----------
   One section model per draft (res.meridian), so the preview, the copy (HTML and text), the .eml and the .docx all carry the
   same figures and date. Rows that count: the email's own window (its start to the chosen end date, or else the report month's last day — v3.0.4; until v3.0.3 it stopped at the TAKWEEN as-of day), the slicers a Meridian row
   carries (product, channel, customer, category, item source — as mtSlice), the Meridian eligibility (mtRows: Source, overlap
   with the workbook, unit, re-import refused, credits netted), and never Orvex or Lumora (they keep their own sections).
   Slicers a Meridian row cannot be checked on make the section "not available": SKU always; region, depot, size and product
   group only while a row imported before v3.0.3 is loaded (from v3.0.3 each row carries them). v3.0.3: each species also
   lists its size groups. The as-of date is the latest invoice date among the rows that count —
   not today, the import, or the email's end. Dates are calendar strings (toISO) and are formatted without any Date/timezone
   conversion, so 6 November never shows as 5 or 7. Units: the import keeps KG rows only; a total is shown only for one unit. */
var EB_MT_TITLE="Trade / Imports — Other Species (Meridian Direct)",EB_MT_NONE="No Meridian direct sales for the selected period.",EB_MT_NA="Meridian Sales reporting date unavailable";
var EB_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
function ebLongDate(iso){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso==null?"":iso));if(!m)return null;var y=+m[1],mo=+m[2],d=+m[3];
  if(mo<1||mo>12||d<1||d>new Date(Date.UTC(y,mo,0)).getUTCDate())return null;return d+" "+EB_MONTHS[mo-1]+" "+y;}
function ebMeridian(ctx){var f=S.f||{},out={title:EB_MT_TITLE,state:"none",species:[],total:null,unit:"KG",asOf:null,asOfText:null,undated:0,rows:[],na:""};
  if(!ctx||!S.mt||!S.mt.rows||!S.mt.rows.length)return out;
  /* v3.0.3: rows imported from v3.0.3 on carry the depot, size group, product group and channel region, so those slicers apply
     to them; a SKU slicer still cannot (the Meridian item codes are not Ledgra's), nor can the others while any row was imported earlier */
  /* v3.0.10: as the dashboard does (mtSlice): a region, depot, size or product group slicer keeps the Meridian rows that carry
     it and leaves out the rows imported before v3.0.3, which carry none — counted for the builder's warnings. Earlier the
     whole section said "not available" as soon as one such row existed, while the dashboard showed the figures. */
  var lack=f.sku&&f.sku.length?["SKU"]:[];
  if(lack.length){out.state="na";out.na=lack.join(", ");return out;}
  var on2=["rg","dp","s","g"].filter(function(k){return f[k]&&f[k].length;});
  out.preV3=0;out.preV3dims=on2.map(function(k){return {rg:"region",dp:"depot",s:"size",g:"product group"}[k];});
  if((f.srcg&&f.srcg.length&&f.srcg.indexOf("Trade/Imports")<0)||(f.xs&&f.xs.length&&f.xs.indexOf("Trade/Imports")<0))return out; /* as mtSlice: the proxy is Trade/Imports */
  /* v3.0.4: the Meridian rows run to the end the person chose, or else to the end of the report's month — not to Ledgra's
     last dispatch day: Meridian reports on its own days (its own "updated as of" date), so Meridian lines invoiced after
     Ledgra's last day of the month are not dropped */
  var inS=function(L,v){return !L||!L.length||L.indexOf(v)>=0;},from=ctx.from||"",to=S.f.to||(ctx.asOf?ctx.asOf.slice(0,8)+pad(daysInMonth(ctx.asOf)):""),day=function(d){return !!ebLongDate(d);};
  var R=mtRows().filter(function(r){return inS(f.p,r.p)&&inS(f.ch,r.ch)&&inS(f.bp,r.bp)&&inS(f.c,r.c)&&mtIn(f.dp,r,"dp")&&mtIn(f.s,r,"s")&&mtIn(f.g,r,"g")&&mtIn(f.rg,r,"rg")&&r.p!=="Orvex"&&r.p!=="Lumora";});
  if(on2.length)out.preV3=mtRows().filter(function(r){return !r.x3&&r.ok&&r.p!=="Orvex"&&r.p!=="Lumora"&&inS(f.p,r.p)&&inS(f.ch,r.ch)&&inS(f.bp,r.bp)&&inS(f.c,r.c)&&
    (day(r.d)?(!from||r.d>=from)&&(!to||r.d<=to):/^\d{4}-\d{2}$/.test(r.ym||"")&&(!from||r.ym>=from.slice(0,7))&&(!to||r.ym<=to.slice(0,7)));}).length; /* the older lines in the window the slicer leaves out */
  out.undated=R.filter(function(r){return r.why==="date"||(r.ok&&!day(r.d)&&!/^\d{4}-\d{2}$/.test(r.ym||""));}).length; /* left out of the figures and the date */
  var daily=R.filter(function(r){return r.ok&&day(r.d)&&(!from||r.d>=from)&&(!to||r.d<=to);}),
    monthly=R.filter(function(r){return r.ok&&!day(r.d)&&/^\d{4}-\d{2}$/.test(r.ym||"")&&(!from||r.ym>=from.slice(0,7))&&(!to||r.ym<=to.slice(0,7));}); /* a source with month-only dates: figures, no day */
  /* v3.0.4: what is in the window but not counted, by product and reason, for the builder's warnings */
  var nc=Object.create(null);R.forEach(function(r){if(r.ok||r.why==="date"||!day(r.d)||(from&&r.d<from)||(to&&r.d>to))return;var k=r.p+"|"+r.why,x=nc[k]||(nc[k]={p:r.p,why:r.why,n:0,kg:0});x.n++;x.kg+=r.kg||0;});
  out.notCounted=Object.keys(nc).map(function(k){return nc[k];}).sort(function(a,b){return b.n-a.n||(a.p<b.p?-1:1);});out.to=to;
  var C=daily.concat(monthly);if(!C.length)return out;
  var G=Object.create(null),units=Object.create(null);C.forEach(function(r){var g=G[r.p]||(G[r.p]={p:r.p,kg:0,n:0,src:mtProdSrc(r.p),sz:Object.create(null)});g.kg+=r.kg;g.n++;units[r.unit||"KG"]=1;
    var sg=r.x3?mtDim(r,"s"):null;if(sg!=null&&sg!=="(blank)")g.sz[sg]=(g.sz[sg]||0)+r.kg;}); /* v3.0.3: each species by size group (the file's HO Size Range) */
  Object.keys(G).forEach(function(k){var g=G[k];g.sizes=sortVals("s",Object.keys(g.sz)).map(function(s){return {s:s,kg:g.sz[s]};});delete g.sz;});
  out.species=Object.keys(G).map(function(k){return G[k];}).sort(function(a,b){return b.kg-a.kg||(a.p<b.p?-1:1);});
  out.unit=Object.keys(units).length===1?Object.keys(units)[0]:null;out.total=out.unit?out.species.reduce(function(a,x){return a+x.kg;},0):null;
  out.asOf=monthly.length?null:daily.reduce(function(a,r){return r.d>a?r.d:a;},"")||null;out.asOfText=monthly.length?EB_MT_NA:ebLongDate(out.asOf);
  out.rows=C.map(function(r){return {p:r.p,d:r.d||r.ym,kg:r.kg,h:r.h};});out.state="ok";return out;}
function ebMeridianBlocks(MT){var B=[{t:"h",runs:[{text:EB_MT_TITLE,b:true}]}];
  if(MT.state==="na"){B.push(ebP("Meridian direct sales are not available with a "+MT.na+" filter: the Meridian rows do not carry "+MT.na+"."));return B;}
  if(MT.state!=="ok"){B.push(ebP(EB_MT_NONE));return B;}
  B.push({t:"p",runs:[{text:"Since these species are dispatched directly from Meridian, the figures below are taken directly from Meridian Sales data received from the Sales Business Analyst team, updated as of "},{text:MT.asOfText,b:true},{text:"."}]});
  MT.species.forEach(function(x){B.push(ebLi(x.p,fmtKg(x.kg)+" "+(MT.unit||"KG")+" actual Meridian sales"));
    if(x.sizes&&x.sizes.length)B.push(ebLi(x.p+" by size group",x.sizes.map(function(z){return z.s+" "+fmtKg(z.kg)+" "+(MT.unit||"KG");}).join(" · ")));});
  if(MT.total!=null&&MT.species.length>1)B.push(ebLi("Total",fmtKg(MT.total)+" "+MT.unit));
  if(MT.species.some(function(x){return x.kg>0;}))B.push({t:"p",runs:[{text:"Modeled 1:1 — not an operational KPI: ",b:true,i:true},{text:"Daily and Monthly Fulfillment are 100.0% for each species above with sales above zero, by the dashboard’s 1:1 reporting proxy (CDP = Daily FC = Dispatch = the sales KG), not transaction-verified. They are not part of the figures above this section.",i:true}]});
  return B;}

/* ---------- context and formatting ---------- */
function ebCtx(){var ad=actualDates().filter(function(d){return (!S.f.from||d>=S.f.from)&&(!S.f.to||d<=S.f.to);}),asOf=ad.length?ad[ad.length-1]:null;if(!asOf)return null;
  var rows=filterRows(Object.assign({},S.f,{to:asOf})),from=S.f.from&&S.f.from.slice(0,7)===asOf.slice(0,7)?S.f.from:(S.f.from||allDates()[0]);
  var sl={rows:rows,dates:uniq(rows.map(function(r){return r.d;})).sort(),from:from,to:asOf,actualTo:asOf};
  var actDays=uniq(rows.filter(function(r){return r.k==="a"||r.k==="f";}).map(function(r){return r.d;})).sort();
  return {asOf:asOf,rows:rows,sl:sl,from:from,tot:agg(rows),prods:prodsIn(rows),actDays:actDays,
    regs:uniq(rows.map(function(r){return r.rg;})).filter(function(x){return x&&x.charAt(0)!=="(";})};}
function ebMonth(iso){return new Date(iso+"T00:00:00").toLocaleDateString("en-GB",{month:"long"});}
function ebMon(iso){return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+iso.slice(5,7)-1];}
function ebDay(iso){return +iso.slice(8,10)+" "+ebMonth(iso);}
function KGt(x){return fmtKg(x)+" KG";}
function SHt(x){return "("+fmtKg(Math.abs(x))+") KG";}
function P1(x){return fmtPct(x,1);}
function P0(x){return fmtPct(x,0);}
function ebBias(b,d){return (Math.abs(b)*100).toFixed(d==null?1:d)+"% "+(b>=0?"above":"below")+" CDP";}
function ebPts(now,was){return rateChg(now,was);} // both rates and the relative change (v1.32)
function ebWords(n){return ["zero","one","two","three","four","five","six","seven","eight","nine","ten"][n]||String(n);}
function ebCap(s){return s?s.charAt(0).toUpperCase()+s.slice(1):s;}
function ebShortProd(p){if(volBasis()==="fp")return p;return p==="Orvex"?"Orvex HO":p==="Lumora"?"Lumora WR":p;}
/* v4.6.2 · with the Volume on FP weight every KG in the email is FP weight: the products are not called HO / WR, and the
   subject and the opening line say FP weight (the email said "Orvex HO … Lumora WR" over FP weight figures) */
function ebProdName(p){return volBasis()==="fp"?p+" (FP weight)":productName(p);}
function ebScope(regs){return regs.length===1?(regs[0]==="KSA Sales"?"KSA":regs[0]==="International Sales"?"International":regs[0]):"total";}
function ebRegionLabel(regs){return regs.length===1?regs[0]:"All regions";}
function ebLead(rows,prods){var by={};prods.forEach(function(p){groupBy(rows.filter(function(r){return r.p===p;}),["ch"]).forEach(function(g){by[g.ch]=(by[g.ch]||0)+g.m.short;});});
  var k=Object.keys(by).filter(function(c){return by[c]<-0.5;}).sort(function(a,b){return by[a]-by[b];})[0];return k?{ch:k,short:by[k]}:null;}

/* ---------- the text (blocks of runs; **bold** markers) ---------- */
function ebRuns(s){var out=[];String(s).split("**").forEach(function(part,i){if(part)out.push({text:part,b:i%2===1});});return out;}
function ebP(s){return {t:"p",runs:ebRuns(s)};}
function ebLi(label,s){return {t:"li",runs:[{text:label+": ",b:true}].concat(ebRuns(s))};}
function ebGenerate(sel,ctx){ctx=ctx||ebCtx();var res={subject:"",blocks:[],warnings:[],views:[],tables:[],ctx:ctx};if(!ctx){res.blocks.push(ebP("No dispatch or Daily FC in the current filters."));return res;}
  var t=ctx.tot,rows=ctx.rows,prods=ctx.prods,asOf=ctx.asOf,month=ebMonth(asOf),B=bands();
  var d1=ctx.from&&ctx.from.slice(0,7)===asOf.slice(0,7)?+ctx.from.slice(8,10):1;
  res.subject="Order Fulfillment — "+month+" MTD ("+d1+"–"+(+asOf.slice(8,10))+" "+ebMon(asOf)+"), "+ebRegionLabel(ctx.regs)+(volBasis()==="fp"?" · FP weight":"");
  var W=ebChecks(ctx,sel);res.warnings=W;
  if(sel.greet)res.blocks.push(ebP("Dear Team,"));
  if(sel.headline){var pa={};prods.forEach(function(p){pa[p]=sum(rows.filter(function(r){return r.p===p;}),function(r){return r.a;});});
    var s1=month+" MTD as of "+ebDay(asOf)+(volBasis()==="fp"?" (volume in FP weight)":""),ag=[];
    if(sel.hl_cdp&&t.cdp)ag.push("a CDP of "+KGt(t.cdp));if(sel.hl_dfc&&t.f)ag.push("a Daily FC of "+KGt(t.f));if(sel.hl_mfc&&t.m)ag.push("a Monthly FC of "+KGt(t.m));
    if(sel.hl_disp){s1+=" shows "+ebScope(ctx.regs)+" dispatch of **"+KGt(t.a)+"**"+(sel.hl_split&&prods.length>1?" ("+prods.map(function(p){return ebShortProd(p)+": "+KGt(pa[p]);}).join(" + ")+")":"")+(ag.length?" against "+joinAnd(ag):"");}
    else if(ag.length)s1+=" has "+joinAnd(ag);
    var met=[];if(sel.hl_att&&t.attain!=null)met.push(P1(t.attain)+" attainment");if(sel.hl_ful&&t.fulfil!=null)met.push(P1(t.fulfil)+" fulfillment");if(sel.hl_acc&&t.fcacc!=null)met.push(P1(t.fcacc)+" FC accuracy");
    if(met.length)s1+=(sel.hl_disp||ag.length?" — ":" shows ")+"**"+joinAnd(met)+"**";
    var s2=[],lead=ebLead(rows,prods);
    if(sel.hl_cov&&t.cov!=null)s2.push("Dispatch stands at "+P1(t.cov)+" of CDP");
    if(sel.hl_bias&&t.bias!=null)s2.push((s2.length?"with ":"")+"Daily FC "+ebBias(t.bias,1));
    if(sel.hl_short&&t.short<-0.5)s2.push((s2.length?"leaving ":"")+"a shortfall of "+SHt(t.short)+(sel.hl_lead&&lead?" — led by "+lead.ch+" at "+SHt(lead.short):""));
    else if(sel.hl_lead&&lead)s2.push("the largest channel shortfall is "+lead.ch+" at "+SHt(lead.short));
    if(sel.hl_over&&t.over>0.5)s2.push((s2.length?"and ":"")+"oversupply of "+KGt(t.over));
    var txt=s1+"."+(s2.length?" "+ebCap(s2.join(", "))+".":"");
    if(sel.hl_proj){var pj=monthProjection(ctx.sl),T=pj&&pj.filter(function(x){return x.p==="Total";})[0];
      if(T&&T.proj)txt+=" At the current run-rate, the month projects to about "+fmtShort(T.proj)+" KG"+(T.cdp?", "+Math.round(T.proj/T.cdp*100)+"% of CDP":"")+".";}
    res.blocks.push(ebP(txt));}
  if(sel.cmp&&sel.cmpDate&&sel.cmpDate<asOf){var r2=filterRows(Object.assign({},S.f,{to:sel.cmpDate}));if(r2.length){var a2=agg(r2),cp=[];
      if(t.attain!=null&&a2.attain!=null)cp.push("attainment "+ebPts(t.attain,a2.attain));if(t.fulfil!=null&&a2.fulfil!=null)cp.push("fulfillment "+ebPts(t.fulfil,a2.fulfil));if(t.fcacc!=null&&a2.fcacc!=null)cp.push("FC accuracy "+ebPts(t.fcacc,a2.fcacc));
      if(cp.length)res.blocks.push(ebP("Compared with "+ebDay(sel.cmpDate)+": "+joinAnd(cp)+"."));}}
  prods.forEach(function(p){if(!sel["P_"+p])return;var pr=rows.filter(function(r){return r.p===p;}),m=agg(pr),items=[];
    if(sel[p+"_metrics"]){var ms=[];
      if(sel[p+"_m_att"]&&m.attain!=null)ms.push("Attainment "+P0(m.attain));if(sel[p+"_m_ful"]&&m.fulfil!=null)ms.push("fulfillment "+P0(m.fulfil));if(sel[p+"_m_acc"]&&m.fcacc!=null)ms.push("FC accuracy "+P0(m.fcacc));
      if(sel[p+"_m_cov"]&&m.cov!=null)ms.push("monthly fulfillment (Dispatch ÷ CDP) "+P0(m.cov));if(sel[p+"_m_bias"]&&m.bias!=null)ms.push("Daily FC "+ebBias(m.bias,0));
      var tail=[];if(sel[p+"_m_short"])tail.push("shortfall "+(m.short<-0.5?SHt(m.short):"0 KG"));if(sel[p+"_m_over"]&&m.over>0.5)tail.push("oversupply "+KGt(m.over));
      if(ms.length||tail.length)items.push(ebLi("Metrics",ebCap(ms.join(", "))+(ms.length&&tail.length?"; ":"")+(ms.length?tail.join(", "):ebCap(tail.join(", ")))+"."));}
    var sz=groupBy(pr,["s"]);
    if(sel[p+"_volume"]){var byA=sz.filter(function(g){return g.m.a>0;}).sort(function(a,b){return b.m.a-a.m.a;});
      if(byA.length){var top=byA[0],good=byA.slice(1).filter(function(g){return g.m.fulfil!=null&&g.m.fulfil>=B.good;}).slice(0,3),v=top.s+" leads at "+KGt(top.m.a)+(top.m.fulfil!=null?" ("+P0(top.m.fulfil)+")":"");
        if(top.m.fulfil!=null&&top.m.fulfil<B.warn&&top.m.short<-0.5)v+=" but at "+P0(top.m.fulfil)+" carries the largest size gap ("+fmtShort(-top.m.short)+" KG)";
        if(good.length)v+="; "+joinAnd(good.map(function(g){return g.s+" ("+P0(g.m.fulfil)+")";}))+" on track";items.push(ebLi("Volume",v+"."));}}
    if(sel[p+"_drops"]){var drops=sz.filter(function(g){return g.m.f>=0.01*m.f&&g.m.f>0&&g.m.fulfil!=null&&g.m.fulfil<B.warn;}).sort(function(a,b){return a.m.fulfil-b.m.fulfil;}).slice(0,3),dp=[];
      if(drops.length){var big=drops.slice().sort(function(a,b){return a.m.short-b.m.short;})[0];dp.push(joinAnd(drops.map(function(g){return g.s+" at "+P0(g.m.fulfil)+(g===big&&g.m.short<-0.5?" (gap "+fmtShort(-g.m.short)+" KG)":"");})));}
      sz.filter(function(g){return g.m.f>0&&g.m.a>1.5*g.m.f&&g.m.a>=0.005*(m.a||1);}).sort(function(a,b){return (b.m.a-b.m.f)-(a.m.a-a.m.f);}).slice(0,1).forEach(function(g){dp.push(g.s+" was over-dispatched ("+KGt(g.m.a)+" against a Daily FC of "+KGt(g.m.f)+")");});
      sz.filter(function(g){return g.m.cdp>0&&g.m.a===0;}).slice(0,2).forEach(function(g){dp.push(g.s+" had CDP but no dispatch");});
      if(dp.length)items.push(ebLi("Drops",ebCap(dp.join("; "))+"."));}
    if(sel[p+"_channels"]){var ch=groupBy(pr,["ch"]),cand=[];
      var ws=ch.filter(function(g){return g.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;})[0];
      if(ws)cand.push({ch:ws.ch,imp:-ws.m.short,t:ws.ch+" has the largest shortfall at "+SHt(ws.m.short)+(ws.m.fulfil!=null?" with "+P1(ws.m.fulfil)+" fulfillment":"")});
      var wa=ch.filter(function(g){return g.m.cdp>0&&g.m.f>0&&g.m.fcacc!=null;}).sort(function(a,b){return a.m.fcacc-b.m.fcacc;})[0];
      if(wa&&wa.m.fcacc<0.5)cand.push({ch:wa.ch,imp:Math.abs(wa.m.f-wa.m.cdp),t:wa.ch+" FC accuracy is "+P0(wa.m.fcacc).replace("-","−")+" (Daily FC "+ebBias(wa.m.bias,0)+")"});
      ch.filter(function(g){return g.m.attain!=null&&g.m.attain>1.3&&g.m.fulfil!=null&&g.m.fulfil<0.5;}).forEach(function(g){cand.push({ch:g.ch,imp:g.m.over,t:g.ch+" dispatched "+P0(g.m.attain)+" of Daily FC but fulfillment is "+P0(g.m.fulfil)+" — dispatch does not match the forecast by size"});});
      ch.filter(function(g){return g.m.fulfil!=null&&g.m.fulfil<0.25&&g.m.f>=0.03*(m.f||1);}).forEach(function(g){cand.push({ch:g.ch,imp:g.m.f-g.m.a,t:g.ch+" dispatched "+KGt(g.m.a)+" against a Daily FC of "+KGt(g.m.f)+" ("+P1(g.m.fulfil)+" fulfillment)"});});
      cand.sort(function(a,b){return b.imp-a.imp;});var used={},pick=[];cand.forEach(function(c){if(pick.length<2&&!used[c.ch]){used[c.ch]=1;pick.push(c.t);}});
      if(pick.length)items.push(ebLi("Channels",pick.join("; ")+"."));}
    if(sel[p+"_category"]){var cg=groupBy(pr,["c"]).filter(function(g){return g.m.fulfil!=null;}).sort(function(a,b){return b.m.fulfil-a.m.fulfil;});
      if(cg.length)items.push(ebLi("Category",cg.length===1?cg[0].c+" at "+P0(cg[0].m.fulfil)+" fulfillment.":cg[0].c+" strongest at "+P0(cg[0].m.fulfil)+", then "+joinAnd(cg.slice(1).map(function(g){return g.c+" ("+P0(g.m.fulfil)+")";}))+"."));}
    if(items.length){res.blocks.push({t:"h",runs:[{text:ebProdName(p),b:true}]});res.blocks=res.blocks.concat(items);}});
  if(sel.n_fc){var fn=ebForecastNote(rows);if(fn)res.blocks.push({t:"p",runs:[{text:"Forecast note: ",b:true}].concat(ebRuns(fn))});}
  if(sel.n_watch){var wt=ebToWatch(ctx);if(wt)res.blocks.push({t:"p",runs:[{text:"To watch: ",b:true}].concat(ebRuns(wt))});}
  if(sel.n_early&&ctx.actDays.length<=5){var ds=dailySeries(ctx.sl),gap=null;ds.act.forEach(function(d){var x=ds.by[d];if(x.f>0&&(!gap||x.f-x.a>gap.f-gap.a))gap={d:d,a:x.a,f:x.f};});
    res.blocks.push({t:"p",runs:[{text:"Early month: ",b:true}].concat(ebRuns("only "+ebWords(ctx.actDays.length)+" day"+(ctx.actDays.length===1?"":"s")+" of actuals so far, so the rates can still move a lot"+(gap?" — "+ebDay(gap.d)+" dispatched "+fmtShort(gap.a)+" KG against a Daily FC of "+fmtShort(gap.f)+" KG":"")+"."))});}
  if(sel.n_data){var dn=W.filter(function(w){return w.note;}).map(function(w){return w.note;});if(dn.length)res.blocks.push({t:"p",runs:[{text:"Data note: ",b:true}].concat(ebRuns(dn.join(" ")))});}
  if(sel.n_sales&&S.sales.length){var sv=salesView(),srows=sv.sales.filter(function(r){return r.d<=asOf;}),sa=sagg(srows,S.settings.salesUnit);
    if(sa.q)res.blocks.push({t:"p",runs:[{text:"Sales: ",b:true}].concat(ebRuns(KGt(sa.q)+" sold"+(sa.hasV?" ("+fmtKg(sa.v)+" "+(S.settings.currency||"SAR")+")":"")+(t.a?", "+P0(sa.q/t.a)+" of the KG dispatched":"")+"."))});}
  if(sel.n_meridian&&S.mt&&S.mt.rows&&S.mt.rows.length){res.meridian=ebMeridian(ctx);ebMeridianBlocks(res.meridian).forEach(function(b){res.blocks.push(b);});
    if(res.meridian.preV3)res.warnings.push({lvl:"a",text:fmtKg(res.meridian.preV3)+" Meridian line"+(res.meridian.preV3===1?" was":"s were")+" imported before v3.0.3 and carr"+(res.meridian.preV3===1?"ies":"y")+" no "+res.meridian.preV3dims.join(", ")+", so the "+res.meridian.preV3dims.join(", ")+" filter leaves "+(res.meridian.preV3===1?"it":"them")+" out of the Meridian section, as on the dashboard. Load the Meridian file again on the Data page to count "+(res.meridian.preV3===1?"it":"them")+"."});
    (res.meridian.notCounted||[]).forEach(function(x){res.warnings.push({lvl:"a",text:x.p+": "+x.n+" Meridian line"+(x.n===1?" is":"s are")+" not in the Meridian section ("+fmtKg(x.kg)+" KG) — "+MT_WHY[x.why]+"."+(x.why==="takween"||x.why==="nosrc"?" If it is sold from the Meridian application, tick “Count it” for "+x.p+" in the Meridian box on the Data page.":"")});}); /* v3.0.4 */
    if(res.meridian.undated)res.warnings.push({lvl:"a",text:res.meridian.undated+" Meridian row"+(res.meridian.undated===1?" has":"s have")+" a missing or invalid invoice date and "+(res.meridian.undated===1?"is":"are")+" left out of the Meridian section and its as-of date."});}
  if(sel.n_focus){var fp=ebFocus(ctx);if(fp.length){res.blocks.push({t:"p",runs:[{text:"Focus points for next month:",b:true}]});fp.forEach(function(x){res.blocks.push({t:"oli",runs:ebRuns(x)});});}}
  EB_PAGES.forEach(function(v){if(sel["v_"+v[0]]&&(v[0]!=="sales"||S.sales.length))res.views.push({page:v[0],title:v[1]});});
  if(sel.closing){if(res.views.length)res.blocks.push(ebP("Dashboard views are below."));res.blocks.push(ebP("Regards,"));if(sel.sig)res.blocks.push({t:"p",runs:[{text:sel.sig,b:true}]});}
  res.tables=ebTables(sel,ctx);
  return res;}
function ebForecastNote(rows){var G=groupBy(rows,["p","c","s"]).filter(function(g){return g.m.cdp>0||g.m.f>0;}),tf=sum(rows,function(r){return r.f;})||1;
  var below=G.filter(function(g){return g.m.f-g.m.cdp<-0.01*tf;}).sort(function(a,b){return (a.m.f-a.m.cdp)-(b.m.f-b.m.cdp);}),above=G.filter(function(g){return g.m.f-g.m.cdp>0.01*tf;}).sort(function(a,b){return (b.m.f-b.m.cdp)-(a.m.f-a.m.cdp);}),parts=[];
  if(below.length){var b0=below[0],same=below.filter(function(g){return g.p===b0.p&&g.c===b0.c;}).slice(0,2);
    parts.push(b0.p+" "+b0.c+" Daily FC runs well below CDP ("+same.map(function(g){return g.s+" at −"+fmtKg(g.m.cdp-g.m.f)+" KG";}).join("; ")+")");}
  if(above.length){var a0=above[0],sa=above.filter(function(g){return g.p===a0.p&&g.c===a0.c;}).slice(0,2);
    parts.push((parts.length?"while ":"")+a0.p+" "+a0.c+" runs well above ("+sa.map(function(g){return g.s+(g.m.cdp?" +"+Math.round((g.m.f-g.m.cdp)/g.m.cdp*100)+"%":" +"+fmtKg(g.m.f)+" KG with no CDP");}).join("; ")+")");}
  var odd=G.filter(function(g){return fcOff(g.m)>2&&g.m.cdp>=0.005*tf;}).sort(function(a,b){return fcOff(b.m)-fcOff(a.m);})[0];
  var s=parts.length?ebCap(parts.join(", "))+".":"";if(odd)s+=(s?" ":"")+odd.p+" "+odd.c+" "+odd.s+" has FC accuracy of "+P0(odd.m.fcacc)+" — the Daily FC is "+P0(fcOff(odd.m))+" off CDP, worth checking the Daily FC entries.";
  return s;}
function ebToWatch(ctx){var rows=ctx.rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&(r.k==="a"||r.k==="f");}),n=ctx.actDays.length,out=[];if(!n)return "";
  var G=groupBy(rows,["bp"]).map(function(g){var dF={},dS={};groupBy(g.rows,["d"]).forEach(function(x){if(x.m.f>0){dF[x.d]=1;if(x.m.a<0.9*x.m.f)dS[x.d]=1;}});return {bp:g.bp,m:g.m,nF:Object.keys(dF).length,nS:Object.keys(dS).length};});
  var zero=G.filter(function(x){return x.nF>=n&&x.m.a===0&&x.m.f>0;}).sort(function(a,b){return b.m.f-a.m.f;}).slice(0,2);
  if(zero.length)out.push((zero.length>1?"customers ":"customer ")+joinAnd(zero.map(function(x){return custLabel(x.bp);}))+(zero.length>1?" are":" is")+" still at 0% fulfillment after "+ebWords(n)+" day"+(n===1?"":"s")+" ("+zero.map(function(x){return "("+fmtKg(x.m.f)+")";}).join(" and ")+" KG)");
  else{var shortAll=G.filter(function(x){return x.nF>=Math.max(3,n)&&x.nS>=x.nF&&x.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;}).slice(0,2);
    if(shortAll.length)out.push((shortAll.length>1?"customers ":"customer ")+joinAnd(shortAll.map(function(x){return custLabel(x.bp)+" ("+SHt(x.m.short)+", "+P0(x.m.fulfil)+" fulfillment)";}))+(shortAll.length>1?" have":" has")+" been short on every day so far");}
  var bA=sum(ctx.rows.filter(function(r){return r.dp==="(blank)";}),function(r){return r.a;});if(ctx.tot.a&&bA/ctx.tot.a>0.2)out.push(P0(bA/ctx.tot.a)+" of dispatch ("+fmtShort(bA)+" KG) has no depot");
  return out.length?ebCap(out.join("; "))+".":"";}
function ebChecks(ctx,sel){var W=[],t=ctx.tot,rows=ctx.rows;
  var ps={a:0,f:0,cdp:0};ctx.prods.forEach(function(p){var m=agg(rows.filter(function(r){return r.p===p;}));ps.a+=m.a;ps.f+=m.f;ps.cdp+=m.cdp;});
  var diff=Math.max(Math.abs(ps.a-t.a),Math.abs(ps.f-t.f),Math.abs(ps.cdp-t.cdp));
  if(diff>1)W.push({lvl:"r",text:"Products don’t add up to the headline totals ("+fmtKg(diff)+" KG difference) — check the filters before sending.",note:"Product figures differ from the totals by "+fmtKg(diff)+" KG."});
  var later=S.f.to&&S.f.to>ctx.asOf||filterRows(S.f).some(function(r){return r.d>ctx.asOf;});
  var nViews=EB_PAGES.filter(function(v){return sel["v_"+v[0]];}).length;
  if(later&&nViews)W.push({lvl:"a",text:"Attached views cover the full date range (to "+ebDay(S.f.to||allDates().slice(-1)[0])+"); the email counts to "+ebDay(ctx.asOf)+", the last day with actuals."});
  var noCh=sum(rows.filter(function(r){return r.ch==="(blank)"||r.ch==="Unassigned";}),function(r){return r.f;});
  if(noCh>0.5)W.push({lvl:"a",text:fmtKg(noCh)+" KG of Daily FC has no channel (“(blank)” / “Unassigned”) — it is in the totals but in no named channel"+(sel.v_channel?"; Channel & Region shows it as its own row":"")+".",note:fmtKg(noCh)+" KG of Daily FC has no channel."});
  var bA=sum(rows.filter(function(r){return r.dp==="(blank)";}),function(r){return r.a;});if(t.a&&bA/t.a>0.2)W.push({lvl:"a",text:P0(bA/t.a)+" of dispatch has no depot — depot figures are understated.",note:P0(bA/t.a)+" of dispatch has no depot."});
  if(ctx.actDays.length<=5)W.push({lvl:"b",text:"Early in the month ("+ctx.actDays.length+" day"+(ctx.actDays.length===1?"":"s")+" of actuals) — consider the early-month caveat."+(sel.n_early?"":" (tick it under Notes)")});
  if(!S.cm&&sel.n_watch)W.push({lvl:"b",text:"Customers are named by code — load a customer master on the Data page to use their names."});
  return W;}
function ebFocus(ctx){var rows=ctx.rows,out=[],t=ctx.tot;
  var gs=groupBy(rows,["p","s"]).filter(function(g){return g.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;})[0];
  if(gs)out.push("Close the "+gs.p+" "+gs.s+" gap — "+SHt(gs.m.short)+" short at "+P0(gs.m.fulfil)+" fulfillment.");
  var fa=groupBy(rows,["p","c","s"]).filter(function(g){return g.m.cdp>=0.005*(t.cdp||1)&&g.m.fcacc!=null;}).sort(function(a,b){return a.m.fcacc-b.m.fcacc;})[0];
  if(fa&&fa.m.fcacc<0.5)out.push("Review the Daily FC for "+fa.p+" "+fa.c+" "+fa.s+" (FC accuracy "+P0(fa.m.fcacc).replace("-","−")+", Daily FC "+ebBias(fa.m.bias,0)+").");
  var gc=groupBy(rows,["p","ch"]),mis=gc.filter(function(g){return g.m.attain!=null&&g.m.attain>1.3&&g.m.fulfil!=null&&g.m.fulfil<0.5;}).sort(function(a,b){return b.m.over-a.m.over;})[0];
  if(mis)out.push("Match dispatch to the forecast by size in "+mis.p+" "+mis.ch+" (attainment "+P0(mis.m.attain)+", fulfillment "+P0(mis.m.fulfil)+").");
  else{var wc=gc.filter(function(g){return g.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;})[0];if(wc)out.push("Recover "+wc.p+" "+wc.ch+" — "+SHt(wc.m.short)+" short, "+P0(wc.m.fulfil)+" fulfillment.");}
  var w=ebToWatch(ctx);if(/customer/.test(w))out.push("Follow up "+w.replace(/^Customers? /,"").replace(/;.*$/,"").replace(/\.$/,"")+".");
  var pj=monthProjection(ctx.sl),T=pj&&pj.filter(function(x){return x.p==="Total";})[0];if(T&&T.cdp&&T.proj/T.cdp<0.95)out.push("Lift the run-rate: the month projects to about "+Math.round(T.proj/T.cdp*100)+"% of CDP.");
  var bA=sum(rows.filter(function(r){return r.dp==="(blank)";}),function(r){return r.a;});if(t.a&&bA/t.a>0.2)out.push("Fill in the depot on dispatch rows ("+P0(bA/t.a)+" has none).");
  return out.slice(0,5);}

/* ---------- tables (shared by preview, Word and Outlook) ---------- */
function ebCell(v,o){return Object.assign({v:v},o||{});}
function ebMrow(lab,m,bold){return [ebCell(lab,{b:bold,left:1}),ebCell(fmtKg(m.cdp)),ebCell(fmtKg(m.f)),ebCell(fmtKg(m.a)),ebCell(fmtPct(m.attain,1),{band:cfClass(m.attain)}),ebCell(fmtPct(m.fulfil,1),{band:cfClass(m.fulfil)}),ebCell(fmtPct(m.fcacc,1),{band:cfClass(m.fcacc)}),ebCell(fmtPct(m.cov,1)),ebCell(fmtSigned(m.bias)),ebCell(m.short<-0.5?"("+fmtKg(-m.short)+")":"0")];}
var EB_MH=["","CDP","Daily FC","Dispatch","Attainment","Fulfillment","FC accuracy","Dispatch ÷ CDP","Bias","Shortfall"];
function ebTables(sel,ctx){var out=[],rows=ctx.rows;
  if(sel.t_ksa){var kr=rows.filter(function(r){return r.rg==="KSA Sales";});if(!kr.length)kr=rows;var R=[];ctx.prods.forEach(function(p){var pr=kr.filter(function(r){return r.p===p;});if(pr.length)R.push(ebMrow(ebProdName(p),agg(pr)));});R.push(ebMrow("Total",agg(kr),true));
    out.push({title:(kr===rows&&!rows.some(function(r){return r.rg==="KSA Sales";})?"Summary":"KSA summary"),head:EB_MH.map(function(h,i){return i?h:"Product";}),rows:R,tot:[R.length-1]});}
  if(sel.t_channel){var R2=[],grp=[];ctx.prods.forEach(function(p){var pr=rows.filter(function(r){return r.p===p;});grp.push(R2.length);R2.push(ebMrow(ebProdName(p),agg(pr),true));
      sortVals("ch",uniq(pr.map(function(r){return r.ch;}))).forEach(function(c){R2.push(ebMrow("   "+c,agg(pr.filter(function(r){return r.ch===c;}))));});});
    out.push({title:"Channel performance",head:EB_MH.map(function(h,i){return i?h:"Product / Channel";}),rows:R2,grp:grp});}
  if(sel.t_size)ctx.prods.forEach(function(p){var pr=rows.filter(function(r){return r.p===p;}),R3=groupBy(pr,["s"]).sort(function(a,b){return sizeOrder(a.s)-sizeOrder(b.s);}).map(function(g){return ebMrow(g.s,g.m);});
    R3.push(ebMrow(ebProdName(p)+" total",agg(pr),true));out.push({title:ebProdName(p)+" — size performance",head:EB_MH.map(function(h,i){return i?h:"HO/WR Size";}),rows:R3,tot:[R3.length-1]});});
  if(sel.t_salesch&&S.sales.length){var sv=salesView(),sr=sv.sales.filter(function(r){return r.d<=ctx.asOf;}),G=sgroup(sr,function(r){return r.ach||"(blank)";}),R4=[],T={q:0,v:0};
    Object.keys(G).sort().forEach(function(k){var a=sagg(G[k],S.settings.salesUnit);T.q+=a.q;T.v+=a.v;R4.push([ebCell(k,{left:1}),ebCell(fmtKg(a.q)),ebCell(a.hasV?fmtKg(a.v):"—"),ebCell(String(a.nc))]);});
    R4.push([ebCell("Total",{left:1,b:1}),ebCell(fmtKg(T.q),{b:1}),ebCell(fmtKg(T.v),{b:1}),ebCell("")]);out.push({title:"Sales by major channel",head:["Major channel","Sold KG","Value ("+(S.settings.currency||"SAR")+")","Customers"],rows:R4,tot:[R4.length-1]});}
  return out;}
var EB_BAND={g:["#D5F5E3","#1E8449","D5F5E3","1E8449"],a:["#FDEBD0","#9A6200","FDEBD0","9A6200"],r:["#FADBD8","#C0392B","FADBD8","C0392B"]};
function ebTableHtml(tb){var td='border:1px solid #D5D8DC;padding:4px 8px;',th='background:#1B2A4A;color:#fff;border:1px solid #1B2A4A;padding:5px 8px;font-weight:600;';
  return '<p style="margin:14px 0 4px;font-family:Calibri,Arial,sans-serif;color:#156082;font-weight:700">'+esc(tb.title)+'</p><table cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:12px;margin:0 0 12px"><tr>'+
    tb.head.map(function(h,i){return '<th style="'+th+'text-align:'+(i?'right':'left')+'">'+esc(h)+'</th>';}).join("")+'</tr>'+
    tb.rows.map(function(r,ri){var hl=(tb.tot&&tb.tot.indexOf(ri)>=0)||(tb.grp&&tb.grp.indexOf(ri)>=0);return '<tr'+(hl?' style="background:#EEF2F7"':'')+'>'+r.map(function(c){var bd=c.band&&EB_BAND[c.band];
      return '<td style="'+td+'text-align:'+(c.left?'left':'right')+(bd?';background:'+bd[0]+';color:'+bd[1]+';font-weight:600':'')+(c.b||hl?';font-weight:700':'')+';white-space:pre">'+esc(c.v)+'</td>';}).join("")+'</tr>';}).join("")+'</table>';}

/* ---------- preview <-> blocks ---------- */
function ebBlocksHtml(blocks){var h="",list=null;
  function close(){if(list){h+=list==="li"?"</ul>":"</ol>";list=null;}}
  function runs(rs){return rs.map(function(r){if(r.br)return "<br>";var t=esc(r.text);if(r.i)t="<i>"+t+"</i>";return r.b?"<b>"+t+"</b>":t;}).join("");}
  blocks.forEach(function(b){if(b.t==="li"||b.t==="oli"){if(list!==b.t){close();h+=b.t==="li"?"<ul>":"<ol>";list=b.t;}h+="<li>"+runs(b.runs)+"</li>";return;}
    close();h+=b.t==="h"?'<p class="ebh">'+runs(b.runs)+'</p>':'<p>'+runs(b.runs)+'</p>';});close();return h;}
function ebBlocksFromDom(root){var out=[];
  function runsOf(node,st,acc){Array.prototype.forEach.call(node.childNodes,function(n){if(n.nodeType===3){if(n.nodeValue)acc.push({text:n.nodeValue.replace(/\s+/g," "),b:!!st.b,i:!!st.i});return;}if(n.nodeType!==1)return;
    var tg=n.tagName;if(tg==="BR"){acc.push({br:1});return;}var fw=n.style&&n.style.fontWeight,s2={b:st.b||tg==="B"||tg==="STRONG"||fw==="bold"||+fw>=600,i:st.i||tg==="I"||tg==="EM"};
    runsOf(n,s2,acc);if(/^(P|DIV|LI)$/.test(tg))acc.push({br:1});});return acc;}
  function clean(rs){while(rs.length&&(rs[0].br||!rs[0].text.trim()&&!rs[0].br))rs.shift();while(rs.length&&(rs[rs.length-1].br||!String(rs[rs.length-1].text||"").trim()))rs.pop();if(rs.length&&rs[0].text)rs[0].text=rs[0].text.replace(/^\s+/,"");return rs;}
  Array.prototype.forEach.call(root.childNodes,function(n){if(n.nodeType===3){if(n.nodeValue.trim())out.push({t:"p",runs:[{text:n.nodeValue.trim()}]});return;}if(n.nodeType!==1)return;var tg=n.tagName;
    if(tg==="UL"||tg==="OL"){Array.prototype.forEach.call(n.children,function(li){var rs=clean(runsOf(li,{},[]));if(rs.length)out.push({t:tg==="UL"?"li":"oli",runs:rs});});return;}
    var rs=clean(runsOf(n,{},[]));if(rs.length)out.push({t:(n.classList.contains("ebh")||/^H\d$/.test(tg))?"h":"p",runs:rs});});
  return out;}
function ebText(blocks){return blocks.map(function(b){return b.runs.map(function(r){return r.br?" ":r.text;}).join("");}).join("\n");}
function ebWordCount(blocks){return (ebText(blocks).match(/[^\s—–·•]+/g)||[]).length;}

/* ---------- views: render each page behind a cover and capture it with its Screenshot options ---------- */
/* email pictures: captured at 2.4× and kept up to 2400 px wide (shown at 900 px, so sharp on high-DPI screens and when zoomed), JPEG quality 0.92 */
var EB_SCALE=2.4,EB_MAXW=2400,EB_JPEG=0.92;
function ebCaptureViews(views){if(!views.length||!window.html2canvas)return Promise.resolve([]);
  var cur=S.page,out=[],cover=document.createElement("div"),anim=window.Chart?Chart.defaults.animation:null,pageEl=document.getElementById("page");
  cover.setAttribute("data-html2canvas-ignore","true");cover.style.cssText="position:fixed;inset:0;z-index:900;background:var(--bg);display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;font-size:15px;color:var(--sub)";
  /* v4.7.2 · the builder's status line under the progress (the cover hid it: "it is copied when ready", errors) */
  cover.className="ebcover";cover.innerHTML='<div class="ebcover-m"></div><div class="ebcover-s" role="status" aria-live="polite"></div>';(function(){var s=document.getElementById("ebStat");if(s&&s.textContent)cover.lastChild.textContent=s.textContent;})();
  document.body.appendChild(cover);if(window.Chart)Chart.defaults.animation=false;
  function tabs(p){Array.prototype.forEach.call(document.querySelectorAll("#tabs button"),function(b){b.classList.toggle("on",b.getAttribute("data-page")===p);});}
  function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
  var chain=Promise.resolve();
  views.forEach(function(v,i){chain=chain.then(function(){cover.firstChild.textContent="Preparing views… "+(i+1)+" of "+views.length+" ("+v.title+")";S.page=v.page;tabs(v.page);renderPage();if(!document.querySelector("#page [data-shotid]"))shotBlocks();else shotBlocks();
      var o=Object.assign({},SHOT_DEF,lsGet("of_shot_"+v.page,{}));if(typeof shotHideSl==="function"&&shotHideSl()){o.slicers="none";o.chips=false;}v._o=o;
      if(o.fullWidth){pageEl.classList.add("shotwide");CHARTS.forEach(function(c){try{c.resize();}catch(e){}});}return wait(80);})
    .then(function(){var o=v._o,sls=shotSlicers(),sl0=slice(),ftxt=filtersText();
      return html2canvas(CAP,{scale:EB_SCALE,backgroundColor:bgc(),onclone:function(doc){var c=doc.getElementById("capture");["syncbar","filebar"].forEach(function(id){var e=doc.getElementById(id);if(e)e.style.display="none";});
        var shown=0;Array.prototype.forEach.call(doc.querySelectorAll("#slicebar .sl"),function(el,k){var s=sls[k];if(!s)return;var keep=o.slicers==="all"||(o.slicers==="filtered"&&s.filtered)||(o.slicers==="pick"&&o.pick.indexOf(s.key)>=0);if(!keep)el.style.display="none";else shown++;});
        var chips=doc.getElementById("chips"),has=chips&&chips.children.length;if(chips&&!o.chips)chips.style.display="none";if(!shown&&!(o.chips&&has)){var bar=doc.getElementById("slicebar");if(bar)bar.style.display="none";}
        (o.hidden||[]).forEach(function(k){doc.querySelectorAll("[data-shotid]").forEach(function(e){if(e.getAttribute("data-shotid")===k)e.style.display="none";});});
        if(o.head)doc.querySelectorAll("#page > .corplogo").forEach(function(e){e.remove();});
        if(o.head||o.filtersLine){var ab=isAbyss(),h=doc.createElement("div");h.style.cssText="display:flex;align-items:center;gap:16px;padding:12px 16px;background:"+(ab?"#2D3730":"#fff")+";border-bottom:"+(ab?"3px solid #C9A24A":"3px solid #1F3864")+";font-family:Segoe UI,Arial,sans-serif;color:"+(ab?"#F3E7C4":"#252423");
          h.innerHTML=(o.head?(ab?'<span style="display:inline-flex;background:#fff;padding:4px 7px;border:1px solid #C9A24A;border-radius:3px"><img src="'+LOGO_FULL+'" style="height:50px;width:auto"></span>':'<img src="'+LOGO_FULL+'" style="height:58px;width:auto">'):'')+'<div style="flex:1">'+(o.head?'<div style="font-size:18px;font-weight:700;color:'+(ab?'#F3E7C4':'#1F3864')+'">Order Fulfillment — '+esc(v.title)+'</div><div style="font-size:12px;color:'+(ab?'#CDBF9C':'#605E5C')+'">'+esc((sl0.from?dLabel(sl0.from,true):"")+" – "+(sl0.to?dLabel(sl0.to,true):""))+'</div>':'')+
            (o.filtersLine?'<div style="font-size:12px;margin-top:'+(o.head?4:0)+'px"><b>Filters:</b> '+esc(ftxt)+'</div>':'')+'</div>';c.insertBefore(h,c.firstChild);}}});})
    .then(function(cv){var k=Math.min(1,EB_MAXW/cv.width),c2=cv;if(k<1){c2=document.createElement("canvas");c2.width=Math.round(cv.width*k);c2.height=Math.round(cv.height*k);c2.getContext("2d").drawImage(cv,0,0,c2.width,c2.height);}
      out.push({page:v.page,title:v.title,data:c2.toDataURL("image/jpeg",EB_JPEG),w:c2.width,h:c2.height});if(v._o.fullWidth){pageEl.classList.remove("shotwide");}});});
  function restore(){pageEl.classList.remove("shotwide");if(window.Chart)Chart.defaults.animation=anim;S.page=cur;tabs(cur);renderPage();cover.remove();}
  return chain.then(function(){restore();return out;},function(e){restore();throw e;});}

/* ---------- Word (.docx) — OOXML written by hand, zipped in the browser ---------- */
var EB_CRC=null;function ebCrc(u){if(!EB_CRC){EB_CRC=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;EB_CRC[n]=c>>>0;}}var x=0xFFFFFFFF;for(var i=0;i<u.length;i++)x=EB_CRC[(x^u[i])&255]^(x>>>8);return (x^0xFFFFFFFF)>>>0;}
function zipStore(files){var parts=[],central=[],off=0,now=new Date(),dt=((now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1))&0xFFFF,dd=(((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate())&0xFFFF;
  function u16(v){return [v&255,(v>>>8)&255];}function u32(v){return [v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255];}
  files.forEach(function(f){var name=TE.encode(f.name),data=typeof f.data==="string"?TE.encode(f.data):f.data,crc=ebCrc(data);
    var lh=[].concat(u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(dt),u16(dd),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0));
    parts.push(new Uint8Array(lh),name,data);
    central.push(new Uint8Array([].concat(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(dt),u16(dd),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off))),name);
    off+=lh.length+name.length+data.length;});
  var cs=central.reduce(function(a,b){return a+b.length;},0),end=new Uint8Array([].concat(u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cs),u32(off),u16(0)));
  var all=parts.concat(central,[end]),len=all.reduce(function(a,b){return a+b.length;},0),z=new Uint8Array(len),p=0;all.forEach(function(b){z.set(b,p);p+=b.length;});return z;}
function xesc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"");}
function wR(text,o){o=o||{};var rp=(o.b?'<w:b/>':'')+(o.i?'<w:i/>':'')+(o.color?'<w:color w:val="'+o.color+'"/>':'')+(o.sz?'<w:sz w:val="'+o.sz+'"/><w:szCs w:val="'+o.sz+'"/>':'');return '<w:r>'+(rp?'<w:rPr>'+rp+'</w:rPr>':'')+'<w:t xml:space="preserve">'+xesc(text)+'</w:t></w:r>';}
function wP(inner,o){o=o||{};var pp=(o.style?'<w:pStyle w:val="'+o.style+'"/>':'')+(o.keepNext?'<w:keepNext/>':'')+(o.pageBreak?'<w:pageBreakBefore/>':'')+(o.num?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+o.num+'"/></w:numPr>':'')+
  (o.border?'<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="'+o.border+'"/></w:pBdr>':'')+(o.after!=null?'<w:spacing w:after="'+o.after+'"/>':'')+(o.jc?'<w:jc w:val="'+o.jc+'"/>':'');
  return '<w:p>'+(pp?'<w:pPr>'+pp+'</w:pPr>':'')+inner+'</w:p>';}
function wImg(rid,id,cx,cy,name){return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="'+xesc(name)+'"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'+
  '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+xesc(name)+'"/><pic:cNvPicPr/></pic:nvPicPr>'+
  '<pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';}
function wTable(tb){var n=tb.head.length,first=Math.round(9890*0.22),rest=Math.floor((9890-first)/(n-1)),grid='<w:tblGrid>'+tb.head.map(function(h,i){return '<w:gridCol w:w="'+(i?rest:first)+'"/>';}).join("")+'</w:tblGrid>';
  function cell(c,i,o){o=o||{};var bd=c.band&&EB_BAND[c.band],fill=o.head?"1B2A4A":(bd?bd[2]:(o.hl?"EEF2F7":null)),col=o.head?"FFFFFF":(bd?bd[3]:null);
    return '<w:tc><w:tcPr><w:tcW w:w="'+(i?rest:first)+'" w:type="dxa"/>'+(fill?'<w:shd w:val="clear" w:color="auto" w:fill="'+fill+'"/>':'')+'</w:tcPr>'+wP(wR(c.v,{b:o.head||c.b||o.hl||!!bd,color:col,sz:17}),{after:0,jc:c.left||(o.head&&!i)?"left":"right"})+'</w:tc>';}
  return wP(wR(tb.title,{b:true,color:"156082"}),{keepNext:true,after:60})+'<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+["top","left","bottom","right","insideH","insideV"].map(function(s){return '<w:'+s+' w:val="single" w:sz="4" w:space="0" w:color="D5D8DC"/>';}).join("")+'</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>'+grid+
    '<w:tr><w:trPr><w:tblHeader/></w:trPr>'+tb.head.map(function(h,i){return cell({v:h},i,{head:1});}).join("")+'</w:tr>'+
    tb.rows.map(function(r,ri){var hl=(tb.tot&&tb.tot.indexOf(ri)>=0)||(tb.grp&&tb.grp.indexOf(ri)>=0);return '<w:tr><w:trPr><w:cantSplit/></w:trPr>'+r.map(function(c,i){return cell(c,i,{hl:hl});}).join("")+'</w:tr>';}).join("")+'</w:tbl>'+wP("",{after:120});}
function ebImgSize(src){return new Promise(function(res){var im=new Image();im.onload=function(){res({w:im.naturalWidth||1,h:im.naturalHeight||1});};im.onerror=function(){res({w:3,h:1});};im.src=src;});}
function ebDocx(model){var TW=9890,EMU=635,cxMax=TW*EMU,pageH=(16838-2*1008)*EMU,capH=420*EMU,media=[],rels=[],rid=0,pid=1;
  function addImg(dataUrl){var b64=dataUrl.split(",")[1],png=/^data:image\/png/.test(dataUrl),name="image"+(media.length+1)+(png?".png":".jpeg");media.push({name:"word/media/"+name,data:new Uint8Array(bufFromB64(b64))});var r="rIdImg"+(++rid);rels.push('<Relationship Id="'+r+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+name+'"/>');return r;}
  return ebImgSize(LOGO_FULL).then(function(ls){var body="";
    var lw=1.6*914400,lh=Math.round(lw*ls.h/ls.w);body+=wP(wImg(addImg(LOGO_FULL),pid++,Math.round(lw),lh,"Takween logo"),{after:160});
    body+=wP(wR("Subject: ",{b:true,color:"156082"})+wR(model.subject||""),{border:"2BB3A9",after:200});
    model.blocks.forEach(function(b){var inner=b.runs.map(function(r){return r.br?'<w:r><w:br/></w:r>':wR(r.text,{b:r.b||b.t==="h",i:r.i,color:b.t==="h"?"156082":null});}).join("");
      body+=wP(inner,b.t==="li"?{num:1,after:40}:b.t==="oli"?{num:2,after:40}:b.t==="h"?{keepNext:true,after:40}:{});});
    var used=Infinity;model.views.forEach(function(v,i){var cx=cxMax,cy=Math.round(cx*v.h/v.w);if(cy+capH>pageH){var k=(pageH-capH)/cy;cy=Math.round(cy*k);cx=Math.round(cx*k);}
      var newPage=used+cy+capH>pageH;if(newPage)used=0;used+=cy+capH+200*EMU;
      body+=wP(wImg(addImg(v.data),pid++,cx,cy,v.title),{keepNext:true,pageBreak:newPage,after:60,jc:"center"})+wP(wR("Figure "+(i+1)+" — "+v.title,{i:true,color:"595959",sz:18}),{after:200,jc:"center"});});
    if(model.tables.length){body+=wP("",{pageBreak:true,after:0});model.tables.forEach(function(tb){body+=wTable(tb);});}
    body+='<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1008" w:right="1008" w:bottom="1008" w:left="1008" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    var NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    var X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    var doc=X+'<w:document '+NS+'><w:body>'+body+'</w:body></w:document>';
    var styles=X+'<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:color w:val="1A1A2E"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'+
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="7F7F7F"/><w:sz w:val="16"/></w:rPr></w:style></w:styles>';
    var lvl=function(fmt,txt){return '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="'+fmt+'"/><w:lvlText w:val="'+txt+'"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr>'+(fmt==="bullet"?'<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr>':'')+'</w:lvl>';};
    var numbering=X+'<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>'+lvl("bullet","•")+'</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/>'+lvl("decimal","%1.")+'</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>';
    var footer=X+'<w:ftr '+NS+'>'+wP(wR(model.footer+" · Page ")+'<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>',{style:"Footer",jc:"center",after:0})+'</w:ftr>';
    var docRels=X+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'+rels.join("")+'</Relationships>';
    var ct=X+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>'+
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    var rootRels=X+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    var core=X+'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+xesc(model.subject||"Email draft")+'</dc:title><dc:creator>'+xesc(model.sig||"Order Fulfillment Dashboard")+'</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'+new Date().toISOString().replace(/\.\d+Z$/,"Z")+'</dcterms:created></cp:coreProperties>';
    return new Blob([zipStore([{name:"[Content_Types].xml",data:ct},{name:"_rels/.rels",data:rootRels},{name:"docProps/core.xml",data:core},{name:"word/document.xml",data:doc},{name:"word/styles.xml",data:styles},{name:"word/numbering.xml",data:numbering},{name:"word/footer1.xml",data:footer},{name:"word/_rels/document.xml.rels",data:docRels}].concat(media))],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});});}

/* ---------- v4.6.1 · the clipboard ----------
   ebClipStart(built): called in the click, before any waiting; built resolves to {html, plain}. Resolves when the browser
   confirms the copy, rejects otherwise (no clipboard API, refused, or the email could not be built).
   ebManualCopy: the finished email in a window, selected; its Copy button is a fresh click (clipboard API, then the older
   copy command); success is said only when one of them confirms it, otherwise Ctrl+C on the selected email. */
function ebClipStart(built){if(!(navigator.clipboard&&navigator.clipboard.write&&window.ClipboardItem))return Promise.reject(new Error("no clipboard API"));
  try{return navigator.clipboard.write([new ClipboardItem({"text/html":built.then(function(x){return new Blob([x.html],{type:"text/html"});}),"text/plain":built.then(function(x){return new Blob([x.plain],{type:"text/plain"});})})]);}
  catch(e){return Promise.reject(e);}}
function ebSelect(node){var r=document.createRange();r.selectNodeContents(node);var s=getSelection();s.removeAllRanges();s.addRange(r);}
function ebManualCopy(html,plain,why){var subj=(/^Subject: ([^\n]*)/.exec(plain||"")||[])[1]||""; /* v4.7.2: the subject, with its own Copy (the browser's copy command copies only the selected email) */
  /* its own layer above the builder (the builder stays open behind it, with its settings); Esc closes this layer only */
  var old=document.getElementById("ebCopyLayer");if(old&&old._close)old._close();
  var back=document.createElement("div");back.id="ebCopyLayer";back.className="modal-back ebcopyback";back.setAttribute("data-html2canvas-ignore","true");
  back.innerHTML='<div class="modal ebcopym" role="dialog" aria-modal="true" aria-labelledby="ebCopyH"><div class="mhead"><h3 id="ebCopyH">Copy the email</h3><button type="button" data-ebx aria-label="Close">×</button></div>'+
    '<div class="mbody"><div class="vnote" style="margin-top:0">This browser did not let the dashboard copy on its own'+(why&&why.name==="NotAllowedError"?' (the click had expired, or the window was not in front)':'')+'. Press <b>Copy</b>, or press <b>Ctrl+C</b> (Cmd+C on a Mac) — the email below is already selected. Then paste it into your email.</div>'+
    (subj?'<div class="ebcopy-subj"><span>Subject: <b>'+esc(subj)+'</b></span><button type="button" class="btn" id="ebCopySubj">Copy subject</button></div>':'')+'<div class="ebcopy" id="ebCopyBox" contenteditable="true" spellcheck="false" aria-label="The email, selected for copying"></div></div>'+
    '<div class="mfoot"><span class="ebstat" id="ebCopyMsg" role="status" aria-live="polite"></span><button type="button" class="btn" data-ebx>Close</button><button type="button" class="btn pri" id="ebCopyGo">Copy</button></div></div>';
  /* the builder's own HTML (every value in it escaped by ebHtml), read in an inert document first: nothing in it runs or loads before it is cleaned */
  /* only the elements and attributes the email itself is made of; a picture only from the email (a data: image); no style
     that could fetch anything */
  var doc=new DOMParser().parseFromString(html,"text/html"),TAGS=/^(div|p|span|b|i|u|em|strong|small|sup|sub|br|hr|ul|ol|li|img|table|caption|colgroup|col|thead|tbody|tfoot|tr|th|td|h[1-6]|font|a)$/,
    ATTR=/^(style|width|height|alt|title|src|href|colspan|rowspan|align|valign|border|cellpadding|cellspacing|bgcolor|color)$/;
  Array.prototype.slice.call(doc.body.querySelectorAll("*")).forEach(function(n){if(!doc.body.contains(n))return;if(!TAGS.test(String(n.tagName).toLowerCase())){n.remove();return;}
    Array.prototype.slice.call(n.attributes).forEach(function(a){var nm=String(a.name).toLowerCase(),v=String(a.value||"").replace(/[\s\u0000-\u001f]+/g,"").toLowerCase();
      if(!ATTR.test(nm)||(nm==="src"&&!/^data:image\//.test(v))||(nm==="href"&&!/^(https?:|mailto:)/.test(v))||(nm==="style"&&/url\(|expression|@import|javascript:|behavior/.test(v)))n.removeAttribute(a.name);});});
  var box=back.querySelector("#ebCopyBox"),msg=back.querySelector("#ebCopyMsg");while(doc.body.firstChild)box.appendChild(document.adoptNode(doc.body.firstChild));
  function close(){document.removeEventListener("keydown",onKey,true);back.remove();}back._close=close;
  function onKey(e){if(e.key==="Escape"&&document.body.contains(back)){e.preventDefault();close();}} /* capture phase, default prevented: the builder behind stays open */
  function say(ok,how){msg.textContent=ok?(how?"Copied with the browser's copy command — paste into your email. If nothing pastes, press Ctrl+C: the email is still selected.":"Copied — paste into your email."):"Not allowed here: the email is selected — press Ctrl+C (Cmd+C on a Mac).";msg.className="ebstat "+(ok?"ok":"bad");if(ok)toast("Copied — paste into your email.");}
  function legacy(){ebSelect(box);var ok=false;try{ok=document.execCommand("copy")===true;}catch(e){ok=false;}ebSelect(box);say(ok,"legacy");}
  back.querySelector("#ebCopyGo").addEventListener("click",function(){var api=navigator.clipboard&&navigator.clipboard.write&&window.ClipboardItem;msg.textContent="Copying…";msg.className="ebstat";
    if(!api){legacy();return;}
    try{navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([html],{type:"text/html"}),"text/plain":new Blob([plain],{type:"text/plain"})})]).then(function(){say(true);},legacy);}catch(e){legacy();}});
  back.querySelectorAll("[data-ebx]").forEach(function(b){b.addEventListener("click",close);});
  var sb=back.querySelector("#ebCopySubj");if(sb)sb.addEventListener("click",function(){function done(ok){msg.textContent=ok?"Subject copied — paste it into the email’s subject line, then copy the email.":"Not allowed here: select the subject and press Ctrl+C (Cmd+C on a Mac).";msg.className="ebstat "+(ok?"ok":"bad");ebSelect(box);}
    function leg(){var t=document.createElement("textarea");t.value=subj;t.setAttribute("readonly","");t.style.cssText="position:fixed;left:-9999px;top:0";back.appendChild(t);t.select();var ok=false;try{ok=document.execCommand("copy")===true;}catch(e){ok=false;}t.remove();done(ok);}
    try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(subj).then(function(){done(true);},leg);else leg();}catch(e){leg();}});
  document.addEventListener("keydown",onKey,true);document.body.appendChild(back);
  setTimeout(function(){if(!document.body.contains(back))return;box.focus();ebSelect(box);},30);return {el:back,close:close};}
/* ---------- Outlook (.eml) and clipboard HTML ---------- */
function ebHtml(model,cid){var st={p:"margin:0 0 8px",ul:"margin:4px 0 8px 18px;padding:0",li:"margin:2px 0"},h="";var list=null;
  function runs(rs){return rs.map(function(r){if(r.br)return "<br>";var t=esc(r.text);if(r.i)t="<i>"+t+"</i>";return r.b?"<b>"+t+"</b>":t;}).join("");}
  function close(){if(list){h+=list==="li"?"</ul>":"</ol>";list=null;}}
  model.blocks.forEach(function(b){if(b.t==="li"||b.t==="oli"){if(list!==b.t){close();h+=(b.t==="li"?"<ul":"<ol")+' style="'+st.ul+'">';list=b.t;}h+='<li style="'+st.li+'">'+runs(b.runs)+'</li>';return;}
    close();h+=b.t==="h"?'<p style="margin:12px 0 2px;color:#156082"><b>'+runs(b.runs)+'</b></p>':'<p style="'+st.p+'">'+runs(b.runs)+'</p>';});close();
  return '<div style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:14px;color:#1a1a2e;line-height:1.45"><div style="margin:0 0 14px"><img src="'+(cid?"cid:takween_logo":LOGO_FULL)+'" width="150" alt="Takween — 180 Takween Solutions" style="display:block;width:150px;height:auto"></div>'+h+
    model.views.map(function(v,i){return '<p style="margin:16px 0 4px;color:#595959"><i>Figure '+(i+1)+' — '+esc(v.title)+'</i></p><img src="'+(cid?"cid:view"+(i+1):v.data)+'" width="900" alt="'+esc(v.title)+'" style="max-width:100%;border:1px solid #D5D8DC">';}).join("")+
    model.tables.map(ebTableHtml).join("")+'</div>';}
function ebEml(model,to,cc){var B="=_eb_"+Date.now().toString(36),L=[];if(to)L.push("To: "+to);if(cc)L.push("Cc: "+cc);
  L.push("Subject: =?UTF-8?B?"+b64u(model.subject||"")+"?=","X-Unsent: 1","MIME-Version: 1.0",'Content-Type: multipart/related; boundary="'+B+'"; type="text/html"',"","--"+B,'Content-Type: text/html; charset="utf-8"',"Content-Transfer-Encoding: base64","",wrap76(b64u('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>'+ebHtml(model,true)+'</body></html>')));
  L.push("--"+B,"Content-Type: image/jpeg","Content-Transfer-Encoding: base64","Content-ID: <takween_logo>",'Content-Disposition: inline; filename="takween_logo.jpg"',"",wrap76(LOGO_FULL.split(",")[1]));
  model.views.forEach(function(v,i){L.push("--"+B,"Content-Type: image/jpeg","Content-Transfer-Encoding: base64","Content-ID: <view"+(i+1)+">",'Content-Disposition: inline; filename="view'+(i+1)+'.jpg"',"",wrap76(v.data.split(",")[1]));});
  L.push("--"+B+"--","");return new Blob([L.join("\r\n")],{type:"message/rfc822"});}

/* ---------- the builder dialog ---------- */
function ebCb(sel,k,label,cls){return '<label class="chk'+(cls?" "+cls:"")+'"><input type="checkbox" data-eb="'+esc(k)+'"'+(sel[k]?' checked':'')+'> '+label+'</label>';}
function ebTree(sel,ctx){var h='<details open><summary>Header</summary>'+ebCb(sel,"subject","Subject line")+ebCb(sel,"greet","Greeting “Dear Team,”")+ebCb(sel,"headline","Opening headline")+
    '<div class="ebsub">'+EB_HL.map(function(x){return ebCb(sel,x[0],x[1]);}).join("")+'</div>'+
    ebCb(sel,"cmp","Comparison with an earlier date")+'<div class="ebsub"><input type="date" id="ebCmpDate" value="'+esc(sel.cmpDate||"")+'"'+(ctx?' max="'+ctx.asOf+'"':'')+'></div></details>';
  h+='<details open><summary>Products</summary>'+prodsAll().map(function(p){return ebCb(sel,"P_"+p,"<b>"+esc(productName(p))+"</b>")+'<div class="ebsub">'+
    ebCb(sel,p+"_metrics","Metrics line")+'<div class="ebsub">'+EB_PM.map(function(m){return ebCb(sel,p+"_m_"+m[0],m[1]);}).join("")+'</div>'+EB_PS.slice(1).map(function(x){return ebCb(sel,p+"_"+x[0],x[1]);}).join("")+'</div>';}).join("")+'</details>';
  h+='<details open><summary>Notes</summary>'+EB_NOTES.map(function(x){return ebCb(sel,x[0],x[1]+(x[0]==="n_sales"&&!S.sales.length?' <span class="vnote" style="margin:0">(no sales data)</span>':'')+(x[0]==="n_early"&&ctx&&ctx.actDays.length<=5?' <span class="pill">suggested</span>':''));}).join("")+'</details>';
  h+='<details open><summary>Attach dashboard views</summary><div class="ebgrid">'+EB_PAGES.map(function(v){return ebCb(sel,"v_"+v[0],v[1]+(v[0]==="sales"&&!S.sales.length?" (no data)":""));}).join("")+'</div><div class="vnote">Each uses that page’s saved Screenshot options.</div></details>';
  h+='<details open><summary>Tables</summary>'+EB_TABLES.map(function(x){return ebCb(sel,x[0],x[1]);}).join("")+'</details>';
  h+=ebCb(sel,"closing","Closing (“Regards,” + signature)")+'<div class="fld"><label>Signature</label><input id="ebSig" value="'+esc(sel.sig||"")+'"></div>';
  return h;}
function openEmailDialog(){
  if(!can("email"))return;var ctx=ebCtx();if(!ctx){toast("Load data first — no dispatch or Daily FC in the current filters.",true);return;}
  var st=ebState(),sp=st.preset||"short",saved=sp.indexOf("saved:")===0?st.saved[sp.slice(6)]:null;if(sp.indexOf("saved:")===0&&!saved)sp="custom";
  var sel=Object.assign({},sp==="custom"?st.sel:saved?saved:ebPreset(sp,ctx));sel.sig=st.sig;if(sp!=="custom"&&!saved&&ctx.actDays.length<=5)sel.n_early=1;
  var presetR=function(cur){return EB_PRESETS.map(function(p){return '<label class="chk"><input type="radio" name="ebPre" value="'+p[0]+'"'+(cur===p[0]?' checked':'')+'> '+p[1]+'</label>';}).join("")+
    Object.keys(st.saved).map(function(n){return '<label class="chk"><input type="radio" name="ebPre" value="saved:'+esc(n)+'"'+(cur==="saved:"+n?' checked':'')+'> '+esc(n)+' <button type="button" class="ebdel" data-ebdel="'+esc(n)+'" title="Delete this preset">×</button></label>';}).join("");};
  var body='<div class="eb"><div class="ebl"><div class="fld"><label>Preset</label><div class="ebpre" id="ebPre">'+presetR(sp)+'</div></div><div id="ebTree">'+ebTree(sel,ctx)+'</div></div>'+
    '<div class="ebr"><div class="frow" style="align-items:flex-end"><div class="fld" style="flex:1"><label>Subject</label><input id="ebSub"></div><button type="button" class="btn" id="ebRegen" title="Rebuild the text from the ticks (your edits are replaced)">Regenerate</button></div>'+
    '<div class="frow"><div class="fld" style="flex:1"><label>To (for Outlook)</label><input id="ebTo" value="'+esc(st.to||"")+'" placeholder="name@company.com; …"></div><div class="fld" style="flex:1"><label>CC</label><input id="ebCc" value="'+esc(st.cc||"")+'"></div></div>'+
    '<div id="ebWarn"></div><div class="ebprev" id="ebPrev" contenteditable="true" spellcheck="true" aria-label="Email preview — editable"></div>'+
    '<div class="ebmeta"><span id="ebWords"></span><span id="ebViews"></span></div><div id="ebTabs" class="ebtables"></div></div></div>';
  var md=modal("Email Draft Builder",body,[{label:"Close"},{label:"Save as preset",onClick:function(){savePreset();return false;}},{label:"Copy for email",onClick:function(){go("copy");return false;}},{label:"Open in Outlook (.eml)",onClick:function(){go("eml");return false;}},{label:"Download Word",pri:true,onClick:function(){go("docx");return false;}}]);
  var el=md.el;el.querySelector(".modal").classList.add("ebmodal");var res=null,cur=sp;
  function readTree(){el.querySelectorAll("[data-eb]").forEach(function(c){sel[c.getAttribute("data-eb")]=c.checked?1:0;});sel.cmpDate=(el.querySelector("#ebCmpDate")||{}).value||"";sel.sig=(el.querySelector("#ebSig")||{}).value||"";}
  function regen(){readTree();ctx=ebCtx()||ctx;res=ebGenerate(sel,ctx);el.querySelector("#ebSub").value=sel.subject?res.subject:"";el.querySelector("#ebSub").disabled=!sel.subject;
    el.querySelector("#ebPrev").innerHTML=ebBlocksHtml(res.blocks);el.querySelector("#ebTabs").innerHTML=res.tables.map(ebTableHtml).join("");
    el.querySelector("#ebWarn").innerHTML=res.warnings.length?'<div class="watch">'+res.warnings.map(function(w){return '<div class="w '+w.lvl+'"><span class="dot"></span><span>'+esc(w.text)+'</span></div>';}).join("")+'</div>':"";
    el.querySelector("#ebViews").textContent=res.views.length?" · Views: "+res.views.map(function(v){return v.title;}).join(", "):" · No views attached";words();persist();}
  function words(){var n=ebWordCount(ebBlocksFromDom(el.querySelector("#ebPrev"))),w=el.querySelector("#ebWords");w.textContent=n+" words — short email: aim for ≤ 230 words";w.style.color=n>230?"var(--warn)":"";}
  function persist(){var s2=ebState();s2.sel=sel;s2.preset=cur;s2.sig=sel.sig;s2.to=el.querySelector("#ebTo").value.trim();s2.cc=el.querySelector("#ebCc").value.trim();lsSet(ebKey(),s2);st=s2;}
  function wireTree(){el.querySelectorAll("[data-eb]").forEach(function(c){c.addEventListener("change",function(){cur="custom";var r=el.querySelector('input[name="ebPre"][value="custom"]');if(r)r.checked=true;regen();});});
    var cd=el.querySelector("#ebCmpDate");if(cd)cd.addEventListener("change",function(){if(cd.value){var c=el.querySelector('[data-eb="cmp"]');if(c)c.checked=true;}cur="custom";var r=el.querySelector('input[name="ebPre"][value="custom"]');if(r)r.checked=true;regen();});
    var sg=el.querySelector("#ebSig");if(sg)sg.addEventListener("change",regen);}
  function wirePresets(){el.querySelectorAll('input[name="ebPre"]').forEach(function(r){r.addEventListener("change",function(){cur=r.value;var sig=sel.sig;
      sel=r.value==="custom"?Object.assign({},st.sel):r.value.indexOf("saved:")===0?Object.assign({},st.saved[r.value.slice(6)]):ebPreset(r.value,ctx);sel.sig=sig;
      el.querySelector("#ebTree").innerHTML=ebTree(sel,ctx);wireTree();regen();});});
    el.querySelectorAll("[data-ebdel]").forEach(function(b){b.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();var n=b.getAttribute("data-ebdel");if(!confirm("Delete the preset “"+n+"”?"))return;var s2=ebState();delete s2.saved[n];lsSet(ebKey(),s2);st=s2;if(cur==="saved:"+n)cur="custom";el.querySelector("#ebPre").innerHTML=presetR(cur);wirePresets();});});}
  function savePreset(){var n=prompt("Name for this preset:",cur.indexOf("saved:")===0?cur.slice(6):"");if(!n)return;n=n.trim().slice(0,40);if(!n)return;readTree();var s2=ebState();s2.saved[n]=Object.assign({},sel);lsSet(ebKey(),s2);st=s2;cur="saved:"+n;
    el.querySelector("#ebPre").innerHTML=presetR(cur);wirePresets();persist();toast("Preset “"+n+"” saved.");}
  function model(views){var blocks=ebBlocksFromDom(el.querySelector("#ebPrev"));var sub=sel.subject?el.querySelector("#ebSub").value.trim():"";
    return {subject:sub,blocks:blocks,views:views,tables:res.tables,meridian:res.meridian||null,sig:sel.sig,footer:"Takween · KSA Supply Chain Operations · "+ebMonth(ctx.asOf)+" MTD"};}
  /* v4.6.1 · Copy for email: the views are captured first (4 to 20 s), and a browser lets a page write to the clipboard only
     right after a click (Firefox, Safari; Chrome and Edge when the window lost focus). The copy began after the capture, so
     it was refused, and the fallback was refused too. Now the clipboard write starts in the click itself, with the email
     handed over when it is ready; where the browser still refuses, the finished email opens with its own Copy button (a
     fresh click) and is selected for Ctrl+C. Success is said only when the browser confirms it, in the dialog itself. */
  function stat(t,bad){var s=el.querySelector("#ebStat");if(s){s.textContent=t;s.className="ebstat"+(bad?" bad":t?" ok":"");}var cs=document.querySelector(".ebcover .ebcover-s");if(cs)cs.textContent=t;}
  function go(mode){persist();if(res.warnings.some(function(w){return w.lvl==="r";})&&!confirm("A data check failed (see the red warning). Continue anyway?"))return;
    var busy=el.querySelectorAll(".mfoot .btn");busy.forEach(function(b){b.disabled=true;});
    var nv=res.views.length,built=ebCaptureViews(res.views).then(function(views){var m=model(views);return {m:m,views:views,html:ebHtml(m,false),plain:(m.subject?"Subject: "+m.subject+"\n\n":"")+ebText(m.blocks)};});
    if(mode==="copy"){stat(nv?"Building the email ("+nv+" view"+(nv>1?"s":"")+")… it goes on the clipboard when ready.":"Copying…");
      var cw=ebClipStart(built),ready=false;built.then(function(){ready=true;},function(){ready=true;});
      cw.catch(function(){if(!ready)stat("Building the email ("+nv+" view"+(nv>1?"s":"")+")… this browser will need one more click to copy it.");}); /* the outcome is handled below */
      built.then(function(x){return cw.then(function(){stat("Copied — paste into your email. Images may not paste in every email program.");toast("Copied — paste into your email.");audit("Email draft (copy)",x.m.subject);},
          function(e){stat("This browser did not allow copying automatically — use the Copy button in the window that opened.",true);ebManualCopy(x.html,x.plain,e);});})
        .catch(function(e){console.error(e);stat("Couldn't build the email"+(e&&e.message?": "+e.message:"")+". Nothing was copied.",true);toast("Couldn't build the draft"+(e&&e.message?": "+e.message:"")+".",true);})
        .then(function(){busy.forEach(function(b){b.disabled=false;});});return;}
    stat(nv?"Building the email ("+nv+" view"+(nv>1?"s":"")+")… the "+(mode==="docx"?"Word file":"Outlook file (.eml)")+" downloads when ready.":""); /* v4.7.2: Word and Outlook say what is happening too */
    built.then(function(x){var m=x.m,views=x.views,fn=ebMonth(ctx.asOf)+"_MTD_"+ebMon(ctx.asOf)+(+ctx.asOf.slice(8,10));
      if(mode==="docx")return ebDocx(m).then(function(b){saveBlob("Email_Draft_"+fn+".docx",b);audit("Email draft (Word)",m.subject);stat("Word draft downloaded"+(views.length?" with "+views.length+" view(s)":"")+".");toast("Word draft downloaded"+(views.length?" with "+views.length+" view(s)":"")+".");});
      if(mode==="eml"){saveBlob("Email_Draft_"+fn+".eml",ebEml(m,el.querySelector("#ebTo").value.trim(),el.querySelector("#ebCc").value.trim()));audit("Email draft (.eml)",m.subject);stat("Email draft saved — open it to send from Outlook.");toast("Email draft saved — open it to send from Outlook.");return;}
      }).catch(function(e){console.error(e);stat("Couldn't build the email"+(e&&e.message?": "+e.message:"")+". Nothing was saved.",true);toast("Couldn't build the draft"+(e&&e.message?": "+e.message:"")+".",true);}).then(function(){busy.forEach(function(b){b.disabled=false;});});}
  (function(){var f=el.querySelector(".mfoot");if(f&&!f.querySelector("#ebStat")){var s=document.createElement("span");s.id="ebStat";s.className="ebstat";s.setAttribute("role","status");s.setAttribute("aria-live","polite");f.insertBefore(s,f.firstChild);}})();
  el.querySelector("#ebRegen").addEventListener("click",regen);el.querySelector("#ebPrev").addEventListener("input",words);
  ["#ebTo","#ebCc"].forEach(function(s){el.querySelector(s).addEventListener("change",persist);});
  wireTree();wirePresets();regen();
  window.__ebLast=function(){return {sel:sel,res:res,preset:cur,blocks:ebBlocksFromDom(el.querySelector("#ebPrev"))};};}
if(window.__TEST__)window.__EBCLIP={start:ebClipStart,manual:ebManualCopy};
