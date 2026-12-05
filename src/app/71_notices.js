/* ================= Guide chapter 9 · Third-party notices (v3.0.0) =================
   The licence texts of everything bundled in this file, as their projects publish them (src/notices/SOURCES.md). The
   build embeds them as a JSON data block (#third-party-notices) outside the app script; this module only reads that block
   and adds the chapter. Nothing is fetched. */
(function(){var el=document.getElementById("third-party-notices"),L=[];try{L=JSON.parse(el?el.textContent:"[]")||[];}catch(e){L=[];}if(!Array.isArray(L)||!L.length)return;
  function p(t){return {k:"p",runs:[{text:t,b:false}]};}
  GUIDE.push({title:"9. Third-party notices",intro:[p("This file carries the libraries and fonts below. Each is used under its licence, printed in full as its project publishes it. The design references are credited at the end; no code was copied from them.")],
    sections:L.map(function(n,i){return {title:"9."+(i+1)+" "+n.name+" "+n.version+" — "+n.licence,blocks:[p("Used for: "+n.use+"."),{k:"pre",text:String(n.text||"")}]};}).concat([
      {title:"9."+(L.length+1)+" Design references (ideas only)",blocks:[p("Skiper UI (skiper-ui.com) and Animmaster Lib: some card, link and motion details are inspired by them and rebuilt in this file’s own CSS and JavaScript; no code is copied. The executive cards credit them on screen.")]}])});
})();
