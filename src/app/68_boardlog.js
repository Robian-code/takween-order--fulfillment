/* ================= Weekly Board log — kept from an earlier version (the page was removed in v2.5.0) =================
   The Weekly Board page is gone. A file saved with its log (goals, answers, logged meetings) still opens: the log stays in
   the data, is written back on every save so nothing a user wrote is lost, never goes into a limited user's copy, and the
   full Excel report still offers its "Board log" sheet while there is one. Nothing reads or changes it otherwise.     */
function bdState(){if(!S.board||typeof S.board!=="object")S.board={};var b=S.board;b.goals=b.goals||{};b.meet=b.meet||{};b.log=b.log||[];return b;}
function bdHasLog(){var b=bdState();return b.log.length>0;}
var _applyLoadedB=applyLoaded;applyLoaded=function(obj){S.board=(obj&&obj.board)||null;bdState();_applyLoadedB(obj);};
var _dataPayloadB=dataPayload;dataPayload=function(){var o=_dataPayloadB(),b=bdState();if(b.log.length||Object.keys(b.meet).length||Object.keys(b.goals).length)o.board=b;return o;};
var _scopedPayloadB=scopedPayload;scopedPayload=function(sc){var keep=S.board;S.board=null;try{return _scopedPayloadB(sc);}finally{S.board=keep;}};
/* the "Check next Monday" column of the sheet, worded as the page worded it */
var BD_MET={short:["Shortfall","le","kg"],fulfil:["Fulfillment","ge","pct"],over:["Oversupply","le","kg"],fcacc:["FC accuracy","ge","pct"],disp:["Dispatch","ge","kg"],
  saleskg:["Sales KG","ge","kg"],salesval:["Sales value","ge","val"],unserved:["Customers with Daily FC but no dispatch","le","n"],nofc:["Dispatch with no Daily FC","le","pct"]};
function bdMetFmt(k,v){if(v==null||!isFinite(v))return "—";var t=BD_MET[k][2];return t==="pct"?fmtPct(v,1):t==="kg"?fmtKg(v)+" KG":t==="val"?fmtKg(v)+" "+(S.settings.currency||"SAR"):fmtKg(v);}
function bdCheckLabel(c){return c&&BD_MET[c.metric]?BD_MET[c.metric][0]+" "+(BD_MET[c.metric][1]==="le"?"≤ ":"≥ ")+bdMetFmt(c.metric,c.target):"";}
