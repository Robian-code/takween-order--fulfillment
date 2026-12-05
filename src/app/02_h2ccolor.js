/* ================= v4.7.1 · pictures with every colour the browser writes =================
   You sent two messages: "Couldn't capture the visuals." (Screenshot) and "Couldn't build the email: Attempting to parse an
   unsupported color function "color". Nothing was copied." (the email's pictures). Every picture the dashboard takes —
   screenshots, the email's views, the slide decks, the committee review — is drawn by html2canvas 1.4.1, which reads only
   rgb(), hsl() and hex colours. The browser writes a colour mixed with color-mix() as color(srgb …) (the "Show FP weight"
   columns are tinted that way), and html2canvas then stopped the whole picture. In the copy of the page that html2canvas
   draws from (never on the page you see), every colour written as color(), oklch(), oklab(), lab(), lch() or hwb() is
   rewritten as the same rgba() before html2canvas reads it, for the elements and their ::before / ::after. One place
   covers every caller; the library itself is unchanged (its checksum is checked in G2). Nothing is sent anywhere. */
var H2C_ANY=/\b(?:color|oklch|oklab|lab|lch|hwb|color-mix|light-dark)\(/i;
var H2C_FN=/\b(?:color|oklch|oklab|lab|lch|hwb)\([^()]*\)/gi;
var H2C_PROPS=["color","background-color","background-image","border-top-color","border-right-color","border-bottom-color","border-left-color",
  "outline-color","text-decoration-color","box-shadow","text-shadow","column-rule-color","-webkit-text-stroke-color","-webkit-text-fill-color","fill","stroke"];
var H2C_SIMPLE=/color$|^fill$|^stroke$/; /* a property that holds one colour (not an image or a shadow list) */
var H2C_MEMO=Object.create(null),H2C_CV=null;
function h2cNum(v,pct){var p=/%$/.test(v),n=parseFloat(v);if(!isFinite(n))return 0;return p?n/100:n/(pct||1);}
/* one colour → "rgba(r, g, b, a)": color(srgb …) read directly; any other form drawn on a 1×1 canvas and read back */
function h2cRgba(fn){fn=String(fn).trim();if(fn in H2C_MEMO)return H2C_MEMO[fn];var out=null,m=/^color\(\s*srgb\s+(\S+)\s+(\S+)\s+(\S+)\s*(?:\/\s*(\S+)\s*)?\)$/i.exec(fn);
  var c8=function(v){return Math.max(0,Math.min(255,Math.round(h2cNum(v)*255)));};
  if(m){var a=m[4]==null?1:Math.max(0,Math.min(1,h2cNum(m[4])));out="rgba("+c8(m[1])+", "+c8(m[2])+", "+c8(m[3])+", "+(Math.round(a*1000)/1000)+")";}
  else{try{var c=H2C_CV||(H2C_CV=document.createElement("canvas"));c.width=c.height=1;var x=c.getContext("2d",{willReadFrequently:true});x.clearRect(0,0,1,1);
      x.fillStyle="rgba(0,0,0,0)";x.fillStyle=fn;x.fillRect(0,0,1,1);var d=x.getImageData(0,0,1,1).data;out="rgba("+d[0]+", "+d[1]+", "+d[2]+", "+(Math.round(d[3]/255*1000)/1000)+")";}
    catch(e){out="rgba(0, 0, 0, 0)";}}
  return (H2C_MEMO[fn]=out);}
function h2cValue(p,v){var o=String(v).replace(H2C_FN,function(f){return h2cRgba(f);});if(H2C_ANY.test(o)&&H2C_SIMPLE.test(p))o=h2cRgba(o);return o;}
/* the copy html2canvas draws from: the element captured and everything in it, and the page's root */
function h2cClean(doc,root){var win=doc&&doc.defaultView;if(!win||!doc.documentElement)return 0;var n=0,k=0,rules=[],base=root&&root.querySelectorAll?root:(doc.body||doc.documentElement);
  var els=[doc.documentElement,doc.body,base].concat(Array.prototype.slice.call(base.querySelectorAll("*"))),done=new Set();
  els.forEach(function(el){if(!el||el.nodeType!==1||done.has(el))return;done.add(el);
    var cs=win.getComputedStyle(el);H2C_PROPS.forEach(function(p){var v=cs.getPropertyValue(p);if(v&&H2C_ANY.test(v)){el.style.setProperty(p,h2cValue(p,v),"important");n++;}});
    ["::before","::after"].forEach(function(ps){var c2=win.getComputedStyle(el,ps),ct=c2.getPropertyValue("content");if(!ct||ct==="none"||ct==="normal")return;
      var d=[];H2C_PROPS.forEach(function(p){var v=c2.getPropertyValue(p);if(v&&H2C_ANY.test(v))d.push(p+":"+h2cValue(p,v)+" !important");});
      if(d.length){var cl="h2cfx-"+(++k);el.classList.add(cl);rules.push("."+cl+ps+"{"+d.join(";")+"}");n++;}});});
  if(rules.length){var st=doc.createElement("style");st.textContent=rules.join("\n");(doc.head||doc.documentElement).appendChild(st);}
  return n;}
/* v4.7.2 · a table wider than its box (it scrolls on screen) is drawn whole in a picture: in the copy only, the table's
   size unit (--u: every font, padding and border of the dashboard follows it) is lowered until it fits, to 70 % at least */
var H2C_FIT=0,H2C_FITLOG=[];
function h2cFit(doc,root){var win=doc&&doc.defaultView,base=root&&root.querySelectorAll?root:doc&&doc.body;if(!win||!base)return 0;var n=0;H2C_FITLOG=[];
  Array.prototype.forEach.call(base.querySelectorAll(".tblwrap"),function(w){var cw=w.clientWidth,sw=w.scrollWidth;if(!cw||sw<=cw+2)return;
    var u=h2cUnit(w),k=Math.max(0.7,cw/sw*0.99);w.style.setProperty("--u",(u*k).toFixed(4)+"px");
    for(var t=0;t<3&&w.scrollWidth>w.clientWidth+2&&k>0.7;t++){k=Math.max(0.7,k*w.clientWidth/w.scrollWidth*0.99);w.style.setProperty("--u",(u*k).toFixed(4)+"px");}
    /* still wider at 70 % (the Committee's verdict table is twice its box): its cells wrap onto more lines, every column shown */
    var wrapped=false;if(w.scrollWidth>w.clientWidth+2){wrapped=true;Array.prototype.forEach.call(w.querySelectorAll("th,td"),function(c){c.style.setProperty("white-space","normal","important");c.style.setProperty("overflow-wrap","anywhere","important");});}
    H2C_FITLOG.push({was:sw-cw,left:Math.max(0,w.scrollWidth-w.clientWidth),k:Math.round(k*100)/100,wrapped:wrapped});n++;});return n;}
/* the size unit in px where the table is (--u is a length such as clamp(1px, …, 1.5px), read through a probe) */
function h2cUnit(w){var d=w.ownerDocument.createElement("div");d.style.cssText="position:absolute;visibility:hidden;height:0;width:calc(var(--u) * 100)";w.appendChild(d);var v=d.getBoundingClientRect().width/100;d.remove();return v>0?v:1;}
/* every caller: html2canvas(el, options) — the caller's own onclone first, then the colours. Installed first: the later
   wrappers (80_ui.js for the page's capture, 93_shotclean.js) call through this one. */
var H2C_LAST=0,H2C_ON=false;
(function(){var H=window.html2canvas;if(typeof H!=="function"||H._h2c)return;
  var W=function(el,opt){opt=Object.assign({},opt||{});var own=opt.onclone;
    opt.onclone=function(doc,clone){var self=this,args=arguments;return Promise.resolve(typeof own==="function"?own.apply(self,args):null).then(function(){try{H2C_LAST=h2cClean(doc,clone);}catch(e){console.warn("colours for the picture",e);}try{H2C_FIT=h2cFit(doc,clone);}catch(e){console.warn("tables for the picture",e);}});};
    return H(el,opt);};
  W._h2c=1;try{window.html2canvas=W;H2C_ON=true;}catch(e){}})();
if(window.__TEST__)window.__H2C={rgba:h2cRgba,last:function(){return H2C_LAST;},wrapped:function(){return H2C_ON;},fit:function(){return H2C_FIT;},fitLog:function(){return H2C_FITLOG.slice();}};
