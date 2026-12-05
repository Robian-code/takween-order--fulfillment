/* A protected dashboard with a very large load (synthetic data only).
 * Run:  node tools/load-surf.cjs small <html> <dataDir> && node tools/load-surf.cjs huge <html> <dataDir>   (writes the files once)
 *       node tools/load-protected.cjs <dataDir> [dist/Order_Fulfillment_Dashboard.html]
 * Sets up sign-in on a small load (an Admin and a user limited to Orvex), then loads three CSV files of about 100 MB
 * each through the Data page. Prints whether the encrypted record and the limited user's slice were kept in the browser
 * (and in how many parts), then reopens the page and signs in as each. Nothing leaves the machine. */
'use strict';
const path=require('path'),fs=require('fs'),os=require('os');const {chromium}=require('playwright');
const D=path.resolve(process.argv[2]||path.join(os.tmpdir(),'of-load-surf-data')),APP=path.resolve(process.argv[3]||path.join(__dirname,'..','dist','Order_Fulfillment_Dashboard.html')),sleep=(ms)=>new Promise(r=>setTimeout(r,ms)),T0=Date.now(),t=()=>((Date.now()-T0)/1000).toFixed(0)+' s';
(async()=>{const prof=fs.mkdtempSync(path.join(os.tmpdir(),'of-hugeprot-'));const ctx=await chromium.launchPersistentContext(prof,{viewport:{width:1440,height:900},acceptDownloads:true,executablePath:process.env.PW_CHROMIUM}),p=ctx.pages()[0]||await ctx.newPage();const errs=[],toasts=[];
 p.on('pageerror',e=>errs.push('pageerror: '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});p.on('dialog',d=>d.accept());p.on('crash',()=>{console.log('PAGE CRASHED at',t());});
 await p.addInitScript(()=>{window.__TEST__=true;try{localStorage.setItem('of_bk_auto','false');}catch(e){}});
 const ready=()=>p.waitForFunction(()=>(window.__T&&document.getElementById('loading').classList.contains('hidden'))||document.querySelector('#loginRoot .login'),null,{timeout:120000});
 await p.goto('file://'+APP);await ready();await p.exposeFunction('__toast',(x)=>{if(x&&toasts.indexOf(x)<0){toasts.push(x);console.log('  ['+t()+'] toast:',x.slice(0,160));}});
 const watch=()=>p.evaluate(()=>{const el=document.getElementById('toast');new MutationObserver(()=>{if(/show/.test(el.className))window.__toast((/err/.test(el.className)?'[error] ':'')+el.textContent);}).observe(el,{attributes:true,childList:true,characterData:true,subtree:true});});await watch();
 const go=async(pg)=>{await p.evaluate((pg)=>document.querySelector('#tabs [data-page="'+pg+'"]').click(),pg);await sleep(900);};
 const load=async(files,cap)=>{await go('data');await p.setInputFiles('#fileIn',files);for(let i=0;i<6;i++){const m=await p.waitForSelector('#modalRoot .modal',{timeout:cap||300000}).catch(()=>null);if(!m)break;await p.click('#modalRoot .modal .btn.pri');await sleep(600);if(!(await p.$('#modalRoot .modal')))break;}};
 await load([path.join(D,'compiled-data-small-sep.csv')]);await sleep(2000);console.log('['+t()+'] small rows',await p.evaluate(()=>window.__T.S.rows.length));
 await p.click('#btnApp');await p.check('input[name="dlMode"][value="data"]');await sleep(300);await p.fill('#dlAu','ayoub');await p.fill('#dlAp','Admin#2026x');await p.fill('#dlAp2','Admin#2026x');await p.fill('.rcp [data-r="u"]','viewer1');await p.fill('.rcp [data-r="p"]','Viewer#2026');await p.selectOption('[data-scope="rc0"] select[data-sc="p"]',['Orvex']);
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#modalRoot .btn.pri')]);await dl.path();await sleep(2500);console.log('['+t()+'] protected:',await p.evaluate(()=>({prot:window.__T.S.protected,user:window.__T.S.user})));
 const t1=Date.now();await load(['compiled-data-huge-jul.csv','compiled-data-huge-aug.csv','compiled-data-huge-sep.csv'].map(f=>path.join(D,f)),600000);
 await p.waitForFunction(()=>window.__T.S.rows.length>1000000,null,{timeout:600000,polling:1000});console.log('['+t()+'] rows in:',await p.evaluate(()=>window.__T.S.rows.length),'load',((Date.now()-t1)/1000).toFixed(1)+' s');
 // wait for the save of the data and of the slice (or a failure)
 let st=null;for(let i=0;i<120;i++){await sleep(5000);st=await p.evaluate(async()=>{const B=window.__BIG,d=await B.raw('data').catch(e=>({err:String(e)})),s=await B.raw('scoped').catch(e=>({err:String(e)}));const n=(h)=>h&&h.__parts?h.__parts.f.reduce((a,x)=>a+x.n,0):0,len=(h)=>h&&h.__parts?h.__parts.f.reduce((a,x)=>a+x.len,0):(h&&(h.ct||h.v||'').length)||0;return {saved:B.saved(),data:n(d),dataLen:len(d),enc:d&&d.enc,scoped:n(s),scopedLen:len(s),heap:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):0};}).catch(e=>({evalErr:String(e).slice(0,120)}));
   if(i%4===0)console.log('  ['+t()+']',JSON.stringify(st));if(st&&st.saved!==null&&(st.saved===false||(st.dataLen>100e6&&st.scopedLen>50e6)))break;if(toasts.some(x=>/failed/i.test(x)))break;}
 console.log('['+t()+'] after save:',JSON.stringify(st));await sleep(8000);
 const t2=Date.now();await p.reload();await ready();const login=!!(await p.$('#lgU'));console.log('['+t()+'] reopened, sign-in screen:',login);
 const signIn=async(u,pw)=>{const a=Date.now();await p.fill('#lgU',u);await p.fill('#lgP',pw);await p.click('#lgBtn');await p.waitForFunction(()=>window.__T&&window.__T.S.ready&&document.getElementById('loading').classList.contains('hidden'),null,{timeout:600000,polling:500});return ((Date.now()-a)/1000).toFixed(1)+' s';};
 if(login){const s1=await signIn('ayoub','Admin#2026x');console.log('['+t()+'] Admin signed in after',s1,'rows',await p.evaluate(()=>window.__T.S.rows.length));
  await p.evaluate(()=>document.getElementById('btnLock').click());await sleep(1500);const s2=await signIn('viewer1','Viewer#2026');console.log('['+t()+'] limited user signed in after',s2,JSON.stringify(await p.evaluate(()=>({rows:window.__T.S.rows.length,prods:[...new Set(window.__T.S.rows.map(r=>r.p))].join()}))));}
 console.log('errors:',errs.slice(0,4));console.log('toasts:',toasts);await ctx.close();fs.rmSync(prof,{recursive:true,force:true});})().catch(e=>{console.error('FAILED',e.message.slice(0,400));process.exit(1);});
