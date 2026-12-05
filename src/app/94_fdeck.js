/* ================= Deck slide: Fulfillment and its delta, MECE — the day and the month to date (v1.29) =================
   Right after the daily stand-up: the deck's as-of day and its month to date side by side, each with Fulfillment (the KPI),
   the delta = Shortfall + Oversupply, and the root-cause × side matrix whose rows and columns add up to the delta (v2.4.1:
   the "before you act" box under them is removed). The numbers are fdCalc's,
   rounded as on the panel (fdShown), so the slide, its Excel sheet and the panel always agree. Nothing new is computed.   */
function fdDeckSlice(from,to){var sl={from:from,to:to,rows:filterRows(Object.assign({},S.f,{from:from,to:to}))};if(!sl.rows.length)return null;var D=fdCalc(sl);return D.F&&D.fulfil!=null?{D:D,X:fdShown(D)}:null;}
function fdDeckCol(nm,Z){if(!Z)return '<div class="fdk-col"><h4>'+esc(nm)+'</h4>'+emptyBox("No Daily FC.")+'</div>';var D=Z.D,X=Z.X;
  return '<div class="fdk-col"><h4>'+esc(nm)+'</h4><div class="dk-kpis">'+dkKpi("Fulfillment",fmtPct(D.fulfil,1),fmtKg(D.F)+" KG Daily FC")+dkKpi("Fulfillment delta",fmtPct(D.delta,1),"Shortfall "+fdN(X.sh)+" + Oversupply "+fdN(X.ov)+"")+'</div>'+(fdWarnText(D," below")?'<p class="fd-note">'+esc(fdWarnText(D," below"))+'</p>':'')+
    dkTbl(["Root cause","Shortfall","Oversupply","Delta","KG"],FD_ROOTS.map(function(r){var c=X.cell[r[0]];return '<tr><td style="text-align:left"><i class="mc-sw" style="background:var(--mc-'+r[0]+')"></i>'+esc(r[1])+'</td><td>'+(c.sh==null?"·":fdN(c.sh))+'</td><td>'+(c.ov==null?"·":fdN(c.ov))+'</td><td><b>'+fdN(c.pts)+'</b></td><td>'+fmtKg(c.kg)+'</td></tr>';}).concat(
      ['<tr class="tot"><td style="text-align:left">Fulfillment delta</td><td>'+fdN(X.sh)+'</td><td>'+fdN(X.ov)+'</td><td>'+fdN(X.tot)+'</td><td>'+fmtKg(X.tKg)+'</td></tr>']),"mc-mx")+'</div>';}
function dkSlideFdelta(X){var day=fdDeckSlice(X.asOf,X.asOf),mtd=fdDeckSlice(X.ms,X.asOf),dl=dLabel(X.asOf),ml=dLabel(X.ms)+" – "+dLabel(X.asOf);
  var top=mtd?FD_ROOTS.slice().sort(function(a,b){return mtd.X.cell[b[0]].pts-mtd.X.cell[a[0]].pts;})[0]:null;
  return {key:"fdelta",label:"Fulfillment and its delta, MECE",def:true,
    title:mtd?"Fulfillment "+fmtPct(mtd.D.fulfil,1)+" month to date; "+(fdWarnText(mtd.D)?"|Dispatch − Daily FC| of "+fmtPct(mtd.D.devPct,1)+" is ":"the "+fmtPct(mtd.D.delta,1)+" delta is ")+fdN(mtd.X.sh)+" shortfall and "+fdN(mtd.X.ov)+" oversupply"+(mtd.X.tot>0&&top?", mostly "+top[1].toLowerCase():""):"Fulfillment and its delta",
    html:function(){if(!day&&!mtd)return emptyBox("No Daily FC.");return '<div class="fdk"><div class="fdk-two">'+fdDeckCol("The day — "+dl,day)+fdDeckCol("Month to date — "+ml,mtd)+'</div></div>';},
    data:function(){var out=[],m=[],lv=[],q=function(v){return v==null||v===""?"":Math.round(v*10)/1000;}; /* shown % as a fraction: the deck's Excel formats a “%” column as 0.0% (v1.32) */[["The day",dl,day],["Month to date",ml,mtd]].forEach(function(s){var Z=s[2];if(!Z)return;var D=Z.D,Xs=Z.X;
        FD_ROOTS.forEach(function(r){var c=Xs.cell[r[0]];m.push([s[0]+" — "+s[1],r[1],q(c.sh),q(c.ov),q(c.pts),c.kg]);});m.push([s[0]+" — "+s[1],"Fulfillment delta",q(Xs.sh),q(Xs.ov),q(Xs.tot),Xs.tKg]);
        lv.push([s[0]+" — "+s[1],"","Fulfillment delta","",q(Xs.tot),Xs.tKg]);[["Shortfall",FD_SH,Xs.sh,Xs.shKg],["Oversupply",FD_OV,Xs.ov,Xs.ovKg]].forEach(function(sd){lv.push([s[0]+" — "+s[1],sd[0],sd[0],"",q(sd[2]),sd[3]]);
          sd[1].forEach(function(k){if((D.why[k]||0)>0.5)lv.push([s[0]+" — "+s[1],sd[0],FD_WHY[k],fdRootName(FD_ROOT[k]),q(Xs.P[k]),Xs.G[k]]);});});});
      if(m.length)out.push({name:"Fulfillment delta — root cause × side",head:["Scope","Root cause","Shortfall, % of Daily FC","Oversupply, % of Daily FC","Delta, % of Daily FC","KG"],rows:m},{name:"Fulfillment delta — the MECE tree",head:["Scope","Side","Cause","Root cause","% of the Daily FC","KG"],rows:lv});return out;}};}
var _dkSlidesFD=dkSlides;dkSlides=function(X){var L=_dkSlidesFD(X);try{L.push(dkSlideFdelta(X));}catch(e){console.error(e);}L.sort(function(a,b){return DK_ORDER.indexOf(a.key)-DK_ORDER.indexOf(b.key);});return L;};
DK_ORDER.splice(DK_ORDER.indexOf("standup")<0?DK_ORDER.length:DK_ORDER.indexOf("standup")+1,0,"fdelta"); // right after the daily stand-up (69_rcstand.js loads first), else last
DK_SHEET.fdelta="Fulfillment delta"; // its sheet in the deck's Excel
