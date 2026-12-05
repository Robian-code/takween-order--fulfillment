/* ================= Admin control: Dune theme on/off for users (internal id "abyss") =================
   Access page → Appearance. When an Admin turns the Dune theme off, Editors and Viewers no longer see it in the
   Theme menu, and anyone who was using it is switched to Light (corporate) — the choice is stored so the next
   start opens in Light too. Admins can always use Dune. The setting is saved with the dashboard's settings
   (encrypted, saved into the file, and part of each limited user's settings), so shared copies follow it.     */
function abyssAllowed(){return !S.protected||!S.user||S.role==="admin"||S.settings.abyssAllowed!==false;}
function enforceTheme(){var sel=document.getElementById("optTheme");if(!sel)return;var opt=sel.querySelector('option[value="abyss"]'),ok=abyssAllowed();
  if(opt){opt.hidden=!ok;opt.disabled=!ok;}
  var cur=document.documentElement.getAttribute("data-theme");
  if(!ok&&(cur==="abyss"||sel.value==="abyss")){sel.value="light";document.documentElement.setAttribute("data-theme","light");try{localStorage.setItem("of_theme","light");}catch(e){}
    toast("The Dune theme is turned off by your Admin — switched to Light (corporate).");}}
var _ready9=ready;ready=function(){_ready9();enforceTheme();};
var _applyPermsUI9=applyPermsUI;applyPermsUI=function(){_applyPermsUI9();enforceTheme();};
var _lock9=lock;lock=function(reason){_lock9(reason);var opt=document.querySelector('#optTheme option[value="abyss"]');if(opt){opt.hidden=false;opt.disabled=false;}};
var _pgAdmin9=pgAdmin;pgAdmin=function(el){_pgAdmin9(el);if(!S.protected||!can("users"))return;var grid=el.querySelector(".grid");if(!grid)return;var on=S.settings.abyssAllowed!==false;
  var h='<div class="form"><label class="chk"><input type="checkbox" id="thAbyss"'+(on?' checked':'')+'> <b>Allow the Dune theme</b> for Editors and Viewers</label>'+
    '<div class="vnote">When off, users don’t see Dune in the Theme menu, and anyone using it is switched to Light (corporate). Admins can always use it. Save the file afterwards so shared copies follow.</div>'+
    '<div><button class="btn pri" id="btnTheme" type="button">Save appearance settings</button></div></div>';
  var d=document.createElement("div");d.innerHTML=visual(6,"Appearance","",h,"");grid.insertBefore(d.firstChild,grid.children[2]||null);
  document.getElementById("btnTheme").addEventListener("click",function(){S.settings.abyssAllowed=document.getElementById("thAbyss").checked;
    saveSettings().then(function(){audit("Settings","Dune theme "+(S.settings.abyssAllowed?"allowed":"turned off")+" for users");toast(S.settings.abyssAllowed?"Users can use the Dune theme.":"The Dune theme is turned off for Editors and Viewers.");enforceTheme();});});};
