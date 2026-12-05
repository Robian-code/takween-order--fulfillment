/* ================= The midnight rule — dispatch loaded after 12 am counts for the day before =================
   v2.6.1, at the user's request: ON by default, from 00:00 to 09:00, with four customers left on their own loading
   date (by code: CXA000001, CXA000002, CXA000003, CXA000004). v2.6.0 had it off; a setting saved before v2.6.1 (rev < 3) is
   not used — these defaults apply until the rule is set again on the 360° page (on / off, the end of the window, the
   customer codes left out), which saves it with the settings into the file and every backup (`rev:3`).
   Codes only: an entry that is not a customer code (letters then digits, e.g. CXA000001) is dropped, and a dispatch is
   left out when one of its customer's whole tokens equals a code (so CXA000002 never matches CXA0000021).
   A dispatch loaded (released or gated out) inside the window belongs to the previous day's Daily FC: it is
   moved to the day before, so it fulfils that day's forecast, and it is marked "delay loaded" so it still shows as a
   late load. The customers on the exempt list (by code) are left on their own loading date. The time comes from the Date cell (an Excel date-time or text such as "24-Oct-26 01:30") or
   from a "Time" / "Loading time" / "Dispatch time" column; rows without a time stay where they are.
   The original date is kept (r.od) and saved, so the rule can be changed or switched off at any time.             */
var NIGHT_DEF={on:true,end:540,ex:["CXA000001","CXA000002","CXA000003","CXA000004"]},NIGHT_REV=3;
function nightCfg(){var n=(S.settings&&S.settings.night)||{};if(n.rev!==NIGHT_REV)n={}; /* saved before v2.6.1: not used, the v2.6.1 defaults apply until the rule is set again */var end=+n.end;
  return {on:n.on===undefined?NIGHT_DEF.on:n.on===true,end:isFinite(end)&&end>=0&&end<=720?Math.round(end):NIGHT_DEF.end,
    ex:(Array.isArray(n.ex)?n.ex:NIGHT_DEF.ex).filter(function(x){return typeof x==="string"||typeof x==="number";}).map(function(x){return String(x).trim().toUpperCase().slice(0,40);}).filter(nightCode).slice(0,50)};}
var NIGHT_CODE=/^[A-Z]{2,6}\d{3,10}$/;function nightCode(x){return NIGHT_CODE.test(x);}
function nightExempt(bp,C){if(!C.ex.length)return false;var T=String(bp||"").toUpperCase().split(/[^A-Z0-9]+/);return C.ex.some(function(x){return T.indexOf(x)>=0;});}
function nightShifts(r,C){return C.on&&r.k==="a"&&r.t!=null&&r.t<C.end&&!nightExempt(r.bp,C);}
function nightApply(rows){var C=nightCfg(),n=0;(rows||[]).forEach(function(r){var base=r.od||r.d;
    if(nightShifts(r,C)){r.od=base;r.d=addDays(base,-1);r.dl=1;n++;}else{if(r.od){r.d=r.od;delete r.od;}r.dl=0;}});return n;}
function nightHM(t){return t==null?"":pad(Math.floor(t/60))+":"+pad(t%60);}
function nightLabel(){var C=nightCfg();return "00:00–"+nightHM(C.end);}
var _rebuildIndexNT=rebuildIndex;rebuildIndex=function(){nightApply(S.rows);return _rebuildIndexNT.apply(this,arguments);};
// the settings are opened after the data — apply them once they are in
var _readyNT=ready;ready=function(){nightApply(S.rows);_cache={};return _readyNT.apply(this,arguments);};
