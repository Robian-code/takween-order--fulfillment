/* ================= Two angles of analysis (v1.29) — the Admin reads what to do, management reads what is going on =================
   The same numbers, written two ways.
   · Action angle — the Admin, an Editor (they run the stand-up and set reason codes) and an unprotected file (everyone
     there has full control): each finding says what to do, with the number behind it.
   · Management angle — a signed-in Viewer, or anyone who picks it in the header to preview, present or export it: facts,
     sizes, drivers and comparisons only — never an instruction, a "should", a recommendation or an owner.
   Only wording and controls change between the angles; no number does. The header switch "Analysis: Admin · Management"
   shows for everyone with the action angle; a Viewer has no switch. Used by the delta panel, the 360° root-cause board,
   the council, the stand-up, the deck and the Boardroom toolkit.                                                        */
function pvLocked(){return !!(S.protected&&S.user&&S.role==="viewer");}
function pvA(){return !pvLocked()&&lsGet("of_pv","admin")!=="mgmt";}
function pv(a,m){return pvA()?a:m;}
function pvApply(){document.documentElement.classList.toggle("pv-mgmt",!pvA());var w=document.querySelector(".hpv");if(!w)return;w.hidden=pvLocked();
  w.querySelectorAll("[data-pv]").forEach(function(b){var on=(b.getAttribute("data-pv")==="mgmt")===!pvA();b.classList.toggle("on",on);b.setAttribute("aria-pressed",on?"true":"false");});}
(function(){var em=document.getElementById("btnEmail"),zw=document.querySelector(".hzoom"),at=zw||em;if(!at||document.querySelector(".hpv"))return;
  var w=document.createElement("div");w.className="hpv";w.setAttribute("role","group");w.setAttribute("aria-label","Analysis angle");
  w.title="Analysis angle: Admin — each finding says what to do; Management — what is going on, without instructions. The numbers are the same.";
  w.innerHTML='<span class="hpv-l">Analysis</span><button type="button" data-pv="admin" aria-pressed="true">Admin</button><button type="button" data-pv="mgmt" aria-pressed="false">Management</button>';
  at.parentNode.insertBefore(w,at);
  w.addEventListener("click",function(e){var b=e.target.closest("[data-pv]");if(!b||pvLocked())return;var v=b.getAttribute("data-pv");if((v==="mgmt")===!pvA())return;
    lsSet("of_pv",v);pvApply();audit("Analysis angle",v==="mgmt"?"Management":"Admin");toast(v==="mgmt"?"Management angle: what is going on, without instructions.":"Admin angle: each finding says what to do.");if(S.ready)renderPage(true);});
  pvApply();})();
var _renderPagePV=renderPage;renderPage=function(k){pvApply();_renderPagePV(k);}; // the role can change at sign-in or sign-out
