/* ================= v2.9.0 — Glass theme: the light that follows the pointer across a card =================
   The CSS draws it (a radial gradient in the card's own background, faded in on hover); this only says where the
   pointer is, as --gx / --gy on the card under it. One delegated listener, at most one update per frame, and nothing
   at all when the theme is not Glass, on touch, or when the system asks for reduced motion.                       */
var GL={raf:0,ev:null};
function glassOn(){return document.documentElement.getAttribute("data-theme")==="glass"&&!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);}
function glassPaint(){GL.raf=0;var e=GL.ev;GL.ev=null;if(!e||!glassOn())return;var el=e.target&&e.target.closest?e.target.closest(".v"):null;if(!el)return;
  var r=el.getBoundingClientRect();el.style.setProperty("--gx",Math.round(e.clientX-r.left)+"px");el.style.setProperty("--gy",Math.round(e.clientY-r.top)+"px");}
document.addEventListener("pointermove",function(e){if(e.pointerType==="touch")return;GL.ev=e;if(!GL.raf)GL.raf=requestAnimationFrame(glassPaint);},{passive:true});
