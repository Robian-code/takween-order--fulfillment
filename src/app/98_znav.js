/* v2.10.0 · Page navigation: a grouped, searchable sidebar (the default) or the bottom tab bar.
   Built from the user's takween-navigation-layout skill. Admin chooses the layout on the Access page; it is saved with the
   settings (S.settings.navLayout: "sidebar" or "bottom"; anything else, or nothing, means the sidebar) and goes into
   shared copies with Save into file. The one set of page buttons (#tabs) moves into the sidebar and back, so every page,
   permission and click handler stays as it is. This module loads after every page has added its tab, and before boot.
   It stores one browser preference: of_nav_compact (the rail collapsed or not). Below 1,500 px the rail starts folded, so a
   laptop keeps nearly the full report width (and every daily bar its label); one click opens it. Nothing is sent anywhere. */
var NAV_DEFAULT="sidebar";
var NAV_GROUPS=[["Executive",["overview","brief","decision","exec3d","summary","sales","planvs","trade"]],["Performance",["rca","committee","channel","category","size","depot","customers","skus","cp360","trend","trendx"]],
  ["Planning",["harvest","forecast","analyze"]],["Data & access",["reporting","data","attrs","formulas","guide","admin"]]];
var NAV_ICON={
  menu:'<path d="M4 5h16v14H4zM9 5v14M12 9h5m-5 4h5"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  brief:'<path d="M6 3h9l3 3v15H6zM14 3v5h4M9 12h6m-6 4h6"/>',decision:'<path d="m12 2 9 10-9 10-9-10zM8 12l3 3 5-5"/>',exec3d:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 5 8-5m-8 5V21"/>',
  overview:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  summary:'<path d="M5 19V5h14v14zM8 9h8m-8 3h8m-8 3h5"/>',sales:'<path d="M3 20h18M6 17v-5m6 5V8m6 9V4"/>',rca:'<path d="M4.5 9a8 8 0 1 1 0 6M4.5 4v5h5M12 8v4l2.5 2"/>',
  committee:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1M4 11a2 2 0 1 0 0-4m16 4a2 2 0 1 1 0-4"/>',
  channel:'<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4a13 13 0 0 1 0 16m0-16a13 13 0 0 0 0 16"/>',category:'<path d="M3 7h7l2 2h9v10H3zM3 7V5h7l2 2h7"/>',
  size:'<path d="m4 15 11-11 5 5L9 20zM13 6l2 2m-5 1 2 2m-5 1 2 2"/>',depot:'<path d="m3 9 9-5 9 5v11H3zM8 20v-7h8v7m-8-3h8"/>',
  customers:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',skus:'<path d="M4 5v14M7 5v14m4-14v14m3-14v14m4-14v14m2-14v14"/>',
  trend:'<path d="M4 4v16h16M7 15l4-4 4 2 5-6"/>',trendx:'<path d="M4 4v16h16M7 14l3-3 3 2 4-5"/><circle cx="16.5" cy="15.5" r="2.5"/><path d="m18.3 17.3 2.2 2.2"/>',harvest:'<path d="M12 20v-7m0 2c-5 0-8-3-8-8 5 0 8 3 8 8zm0 0c0-7 3-10 8-11 0 6-3 10-8 11z"/>',
  forecast:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>',analyze:'<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6m-3-3v6"/>',
  reporting:'<path d="M8 5H5v16h14V5h-3M8 3h8v4H8zM8 13l2 2 5-5"/>',data:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  attrs:'<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8" cy="8" r="1"/>',formulas:'<path d="M18 4H6l6 8-6 8h12M18 4v3m0 13v-3"/>',
  trade:'<path d="M3 12c2.6-3.6 7.4-5 11.5-2.6L20 6v12l-5.5-3.4C10.4 17 5.6 15.6 3 12z"/><circle cx="8" cy="11.2" r=".7"/>',
  guide:'<path d="M12 6v15M4 4c3-1 6 0 8 2 2-2 5-3 8-2v14c-3-1-6 0-8 3-2-3-5-4-8-3z"/>',admin:'<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4"/>'
};
var NAV={ok:false,pending:null,drawer:false,saved:null,active:null,groups:[],parts:[],buttons:[]};
function navIcon(n){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(NAV_ICON[n]||NAV_ICON.brief)+'</svg>';}
function navValid(v){return v==="sidebar"||v==="bottom";}
function navLayout(){var v=NAV.pending?NAV.pending.before:(S.settings||{}).navLayout;return navValid(v)?v:NAV_DEFAULT;}
function navCanSet(){return !!S.ready&&can("users")&&can("settings");}
function navName(v){return v==="bottom"?"Bottom tab bar":"Sidebar";}

/* ---------- Admin: the layout card at the top of the Access page ---------- */
function navForm(){var f=document.getElementById("navLayoutSel"),b=document.getElementById("navLayoutSave");if(!f||!b)return;
  f.disabled=b.disabled=!!NAV.pending;if(!NAV.pending)f.value=navLayout();}
function navSave(f){var next=f.value;if(!navCanSet()||NAV.pending||!navValid(next)||next===navLayout())return;
  var st=S.settings,before=st.navLayout,had=Object.prototype.hasOwnProperty.call(st,"navLayout"),user=S.user,btn=document.getElementById("navLayoutSave"),hf=!!btn&&document.activeElement===btn;
  function refocus(){if(hf&&btn.isConnected)btn.focus({preventScroll:true});}
  NAV.pending={before:before};st.navLayout=next;navForm();
  return saveSettings().then(function(){NAV.pending=null;navSync();navForm();refocus();if(S.user!==user||!navCanSet())return;
      audit("Navigation layout",navName(next));toast(S.storeOK===false?navName(next)+" applied until you close the page.":navName(next)+" saved. Save into file to include it in a shared copy.");},
    function(){if(st.navLayout===next){if(had)st.navLayout=before;else delete st.navLayout;}NAV.pending=null;navSync();navForm();refocus();
      if(S.user===user&&navCanSet())toast("The page navigation couldn't be saved. Nothing changed.",true);});}
var _pgAdminNav=pgAdmin;pgAdmin=function(el){var r=_pgAdminNav.apply(this,arguments),g=el.querySelector(".grid");if(!g||!navCanSet())return r;
  var note=NAV.ok?"":"This browser can't show the sidebar, so it uses the bottom tab bar. ";
  g.insertAdjacentHTML("afterbegin",visual(12,"Page navigation","",'<div class="form"><div class="frow"><div class="fld"><label for="navLayoutSel">Show the pages in</label>'+
    '<select id="navLayoutSel"><option value="sidebar">Sidebar (left)</option><option value="bottom">Bottom tab bar</option></select></div>'+
    '<button type="button" class="btn pri" id="navLayoutSave">Save</button></div>'+
    '<div class="vnote">'+note+'The sidebar groups the pages, has a search box, and folds into a Pages button on phones. Everyone who opens this copy sees the layout you choose; Save into file carries it to shared copies.</div></div>',""));
  var f=el.querySelector("#navLayoutSel"),b=el.querySelector("#navLayoutSave");f.value=navLayout();b.addEventListener("click",function(){navSave(f);});navForm();return r;};

/* ---------- the sidebar ---------- */
function navEligible(b){return !b.hidden&&!b.disabled&&!b.classList.contains("hidden");}
function navMount(){var N=NAV;if(N.tabs.parentNode===N.dock)return;
  N.parts.forEach(function(p){var b=p.button,name=b.textContent.trim();while(b.firstChild)p.label.appendChild(b.firstChild);b.appendChild(p.mark);b.appendChild(p.label);
    b.title=p.title&&p.title!==name?name+" · "+p.title:name;if(!p.aria)b.setAttribute("aria-label",name);});
  N.groups.forEach(function(g){g.buttons.forEach(function(b){g.section.appendChild(b);});N.tabs.appendChild(g.section);});
  N.dock.insertBefore(N.tabs,N.empty);}
function navUnmount(){var N=NAV;if(N.tabs.parentNode!==N.dock)return;navClearSearch();
  N.order.forEach(function(b){var p=N.parts.find(function(x){return x.button===b;});p.mark.remove();while(p.label.firstChild)b.appendChild(p.label.firstChild);p.label.remove();
    if(p.title===null)b.removeAttribute("title");else b.setAttribute("title",p.title);if(p.aria===null)b.removeAttribute("aria-label");b.classList.remove("nav-filtered");N.tabs.appendChild(b);});
  N.groups.forEach(function(g){g.section.remove();});N.home.insertBefore(N.tabs,N.next&&N.next.parentNode===N.home?N.next:null);N.tabs.scrollTop=0;}
function navFilter(){var N=NAV,words=N.query.value.toLowerCase().trim().split(/\s+/).filter(Boolean),any=false;
  N.groups.forEach(function(g){var shown=false;g.buttons.forEach(function(b){var t=(b.textContent+" "+b.getAttribute("data-page")+" "+(b.getAttribute("title")||"")).toLowerCase(),m=words.every(function(w){return t.indexOf(w)>=0;});
    b.classList.toggle("nav-filtered",!m);shown=shown||(m&&navEligible(b));});g.section.hidden=!shown;any=any||shown;});N.empty.hidden=any;}
function navClearSearch(){if(!NAV.query.value)return;NAV.query.value="";navFilter();}
function navCurrent(){return NAV.buttons.find(function(b){return b.getAttribute("data-page")===S.page&&navEligible(b);});}
function navReveal(){var N=NAV,b=navCurrent();if(!N.dock.open||!b||b.classList.contains("nav-filtered"))return;
  var r=N.tabs.getBoundingClientRect(),i=b.getBoundingClientRect();if(i.top<r.top)N.tabs.scrollTop+=i.top-r.top;else if(i.bottom>r.bottom)N.tabs.scrollTop+=i.bottom-r.bottom;}
function navSetDrawer(on){var N=NAV;N.drawer=on;document.documentElement.classList.toggle("nav-drawer",on);if(on)N.dock.setAttribute("aria-label","Dashboard pages");else N.dock.removeAttribute("aria-label");N.launcher.setAttribute("aria-expanded",String(on));N.launcher.setAttribute("aria-label",on?"Close the page list":"Open the page list");}
function navCloseDrawer(){var N=NAV;if(!N.drawer)return;navSetDrawer(false);if(N.dock.open)N.dock.close();navClearSearch();}
function navInset(){var h=document.querySelector(".appbar");if(h)document.documentElement.style.setProperty("--nav-top",Math.ceil(Math.max(0,h.getBoundingClientRect().bottom)+10)+"px");}
function navSync(){var N=NAV,R=document.documentElement;if(!N.ok)return;
  var avail=!!S.ready&&can("view"),side=avail&&navLayout()==="sidebar",compact=side&&!N.mobile.matches&&(N.saved===null?N.narrow.matches:N.saved),was=R.classList.contains("nav-compact")+"|"+R.classList.contains("nav-on");
  if(avail)R.classList.remove("nav-wait");
  R.classList.toggle("nav-on",side);R.classList.toggle("nav-compact",!!compact);N.launcher.hidden=!side;
  N.buttons.forEach(function(b){var on=avail&&b.getAttribute("data-page")===S.page;b.classList.toggle("on",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  if(!side){navCloseDrawer();if(N.dock.open)N.dock.close();navUnmount();N.active=null;}
  else{navMount();var cap=N.mobile.matches?"Close the page list":compact?"Show page names":"Hide page names";N.control.setAttribute("aria-label",cap);N.control.title=cap;
    if(N.mobile.matches)N.control.removeAttribute("aria-expanded");else N.control.setAttribute("aria-expanded",String(!compact));
    var ic=N.mobile.matches?"close":"menu";if(N.control.getAttribute("data-icon")!==ic){N.control.setAttribute("data-icon",ic);N.control.innerHTML=navIcon(ic);}
    if(N.mobile.matches){if(N.dock.open&&!N.drawer)N.dock.close();}
    else{navCloseDrawer();if(!N.dock.open)N.dock.setAttribute("open","");} /* not show(): it would move the focus into the rail */
    navFilter();if(N.active!==S.page){N.active=S.page;navReveal();}}
  /* the report got wider or narrower: let the charts and the screen fit measure again */
  if(was!==R.classList.contains("nav-compact")+"|"+R.classList.contains("nav-on")&&N.booted)setTimeout(function(){window.dispatchEvent(new Event("resize"));},0);}
function navSet(v){if(!navValid(v))return false;S.settings.navLayout=v;navSync();return true;}
function navState(){var N=NAV,R=document.documentElement;return {ok:N.ok,layout:navLayout(),on:R.classList.contains("nav-on"),compact:R.classList.contains("nav-compact"),drawer:N.drawer,
  inDock:!!(N.tabs&&N.dock&&N.tabs.parentNode===N.dock),open:!!(N.dock&&N.dock.open),saved:N.saved,order:(N.order||[]).map(function(b){return b.getAttribute("data-page");})};}

(function navInit(){var N=NAV,tabs=document.getElementById("tabs"),header=document.querySelector(".appbar"),dock=document.createElement("dialog");
  N.ok=!!(tabs&&header&&window.matchMedia&&typeof dock.showModal==="function"&&typeof dock.show==="function");if(!N.ok)return;
  var R=document.documentElement;R.classList.add("nav-wait");
  N.tabs=tabs;N.dock=dock;N.home=tabs.parentNode;N.buttons=Array.prototype.slice.call(tabs.querySelectorAll("button[data-page]"));N.order=N.buttons.slice();
  N.mobile=matchMedia("(max-width: 760px)");N.narrow=matchMedia("(max-width: 1499px)");N.saved=lsGet("of_nav_compact",null);if(typeof N.saved!=="boolean")N.saved=null;
  dock.id="navDock";dock.className="nav-dock";dock.setAttribute("data-html2canvas-ignore","true");N.next=tabs.nextSibling;
  dock.innerHTML='<div class="nav-head"><div class="nav-brand"><strong>Pages</strong></div><button type="button" class="nav-ctl" id="navCtl" aria-controls="tabs"></button></div>'+
    '<label class="nav-search">'+navIcon("search")+'<input id="navQuery" type="search" placeholder="Find a page" aria-label="Find a page" autocomplete="off" spellcheck="false"></label>'+
    '<p id="navEmpty" class="nav-empty" role="status" hidden>No page matches. Try another word.</p>';
  var cap=document.getElementById("capture");N.home.insertBefore(dock,cap&&cap.parentNode===N.home?cap:tabs); /* before the report in the tab order; it is fixed, so nothing moves */
  tabs.setAttribute("aria-label","Dashboard pages");
  var L=document.createElement("button");L.type="button";L.className="nav-launch";L.id="navLaunch";L.hidden=true;L.setAttribute("aria-controls","navDock");L.setAttribute("aria-expanded","false");
  L.setAttribute("aria-label","Open the page list");L.setAttribute("data-html2canvas-ignore","true");L.innerHTML=navIcon("menu")+"<span>Pages</span>";header.insertBefore(L,header.firstChild);N.launcher=L;
  var used=new Set();function group(label,keys){var m=keys.map(function(k){return N.buttons.find(function(b){return b.getAttribute("data-page")===k;});}).filter(Boolean);if(!m.length)return;
    var sec=document.createElement("div"),t=document.createElement("p");sec.className="nav-group";sec.setAttribute("role","group");t.className="nav-group-title";t.textContent=label;t.id="navG"+N.groups.length;t.setAttribute("aria-hidden","true");sec.setAttribute("aria-labelledby",t.id);
    sec.appendChild(t);m.forEach(function(b){used.add(b);});N.groups.push({section:sec,buttons:m});}
  NAV_GROUPS.forEach(function(g){group(g[0],g[1]);});group("More pages",N.buttons.filter(function(b){return !used.has(b);}).map(function(b){return b.getAttribute("data-page");}));
  N.parts=N.buttons.map(function(b){var l=document.createElement("span"),k=document.createElement("span");l.className="nav-label";k.className="nav-icon";k.innerHTML=navIcon(b.getAttribute("data-page"));
    return {button:b,label:l,mark:k,title:b.getAttribute("title"),aria:b.getAttribute("aria-label")};});
  N.control=dock.querySelector("#navCtl");N.query=dock.querySelector("#navQuery");N.empty=dock.querySelector("#navEmpty");
  L.addEventListener("click",function(){if(!N.mobile.matches||!S.ready||!can("view")||navLayout()!=="sidebar")return;if(N.drawer){navCloseDrawer();return;}
    if(dock.open)dock.close();dock.showModal();navSetDrawer(true);navReveal();(navCurrent()||N.control).focus({preventScroll:true});});
  N.control.addEventListener("click",function(){if(navLayout()!=="sidebar")return;if(N.mobile.matches){navCloseDrawer();L.focus({preventScroll:true});return;}
    N.saved=!R.classList.contains("nav-compact");lsSet("of_nav_compact",N.saved);navClearSearch();navSync();navReveal();});
  dock.addEventListener("close",function(){if(!dock.open&&N.drawer){navSetDrawer(false);navClearSearch();}});
  dock.addEventListener("cancel",function(e){if(N.drawer){e.preventDefault();navCloseDrawer();L.focus({preventScroll:true});}});
  dock.addEventListener("click",function(e){if(!N.drawer||e.target!==dock)return;var x=dock.getBoundingClientRect();
    if(e.clientX<x.left||e.clientX>x.right||e.clientY<x.top||e.clientY>x.bottom)navCloseDrawer();});
  N.query.addEventListener("input",navFilter);
  N.query.addEventListener("keydown",function(e){if(e.key==="Escape"&&N.query.value&&!N.drawer){e.preventDefault();navClearSearch();return;}if(e.key!=="Enter"||!N.query.value.trim())return;
    var hit=Array.prototype.find.call(tabs.querySelectorAll("button[data-page]"),function(b){return navEligible(b)&&!b.classList.contains("nav-filtered");});if(hit){e.preventDefault();hit.click();}});
  tabs.addEventListener("click",function(e){if(!e.target.closest("button[data-page]"))return;navClearSearch();
    if(N.drawer){navCloseDrawer();var rp=document.getElementById("report");if(rp){rp.setAttribute("tabindex","-1");rp.focus({preventScroll:true});}}navReveal();});
  [N.mobile,N.narrow].forEach(function(m){function rs(){navInset();navSync();navReveal();}if(m.addEventListener)m.addEventListener("change",rs);else if(m.addListener)m.addListener(rs);});
  if(typeof ResizeObserver==="function")new ResizeObserver(navInset).observe(header);window.addEventListener("resize",navInset);
  var _perm=applyPermsUI;applyPermsUI=function(){var r=_perm.apply(this,arguments);navSync();return r;};
  var _render=renderPage;renderPage=function(){var r=_render.apply(this,arguments);navSync();return r;};
  navInset();navSync();N.booted=true;})();
