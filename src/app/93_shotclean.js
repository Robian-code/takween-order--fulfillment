/* ================= Clean screenshots — no on-screen controls in any capture =================
   Every capture (Full page, Page only, Select an area, Charts & tables, the Email builder views and the Word draft) goes
   through html2canvas; this wraps it once so the copy it draws never shows the controls next to an exhibit title:
   the Labels tick box, the screenshot / Excel / chart-style icons, and the exhibit's date range (the capture's own
   header already states the period). Other exhibit notes in that corner (e.g. “Run-rate to Sep 24”) stay.            */
var SC_HIDE=".vshot,.vxl,.vstyle,.lblchk,[data-html2canvas-ignore]";
function scPeriodText(){try{return metaFor(slice());}catch(e){return "";}}
function shotClean(doc){if(!doc||!doc.documentElement)return;doc.documentElement.classList.add("h2c");
  doc.querySelectorAll(SC_HIDE).forEach(function(e){e.style.setProperty("display","none","important");});
  var per=scPeriodText(),dateOnly=/^(?:[A-Z][a-z]{2} \d{1,2}|—)\s*[–-]\s*(?:[A-Z][a-z]{2} \d{1,2}|—)$/;
  doc.querySelectorAll(".vt .meta, .cc-head .meta").forEach(function(m){var t=(m.textContent||"").trim();if(t===per||dateOnly.test(t))m.style.setProperty("display","none","important");});}
(function(){var h=window.html2canvas;if(!h||h._clean)return;
  var w=function(el,opts){opts=Object.assign({},opts||{});var oc=opts.onclone;opts.onclone=function(doc){try{shotClean(doc);}catch(e){}return oc?oc.apply(this,arguments):undefined;};return h(el,opts);};
  w._clean=true;window.html2canvas=w;})();
