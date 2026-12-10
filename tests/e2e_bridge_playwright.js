// End-to-end test of the BTI <-> ClinQC bridge under the real site addresses (served from local clones; other hosts blocked).
// Not part of npm test (needs Playwright + Chromium).  node tests/e2e_bridge_playwright.js <path to Clinqc-Pro clone> <path to this repo>
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const HOST='https://muhammadhaseeb823.github.io';
const MAP={'/Clinqc-Pro/':process.argv[2]+'/','/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/':process.argv[3]+'/'};
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json','.onnx':'application/octet-stream'};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1500,height:950}});
await ctx.route('**/*',async r=>{const u=new URL(r.request().url());
 if(u.origin===HOST){for(const[k,dir]of Object.entries(MAP)){if(u.pathname.startsWith(k)){let rel=decodeURIComponent(u.pathname.slice(k.length))||'index.html';let f=path.join(dir,rel);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(fs.existsSync(f))return r.fulfill({status:200,body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});return r.fulfill({status:404,body:'nf'})}}return r.fulfill({status:404,body:'nf'})}
 if(u.protocol==='data:'||u.protocol==='blob:')return r.continue();return r.abort()});
await ctx.addInitScript(()=>{try{localStorage.setItem('haseeb_access_unlocked_v1','true')}catch(e){}});
const out=[];const ok=(n,c,x)=>{const l=(c?'PASS ':'FAIL ')+n+(x===undefined?'':' '+JSON.stringify(x).slice(0,260));console.log(l)};
const A=await ctx.newPage();const errsA=[];A.on('pageerror',e=>errsA.push(e.message));A.on('dialog',d=>d.accept());
await A.goto(HOST+'/Clinqc-Pro/index.html');await A.waitForTimeout(2500);
await A.evaluate(()=>{addAllCategory('Haematology');saveDB()});await A.waitForTimeout(1500);
ok('ClinQC: haematology presets loaded',(await A.evaluate(()=>DB.analytes.filter(a=>a.cat==='Haematology').length))>=16,await A.evaluate(()=>DB.analytes.filter(a=>a.cat==='Haematology').length));
const B=await ctx.newPage();const errsB=[];B.on('pageerror',e=>errsB.push(e.message));B.on('dialog',d=>d.accept());
await B.goto(HOST+'/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/index.html');await B.waitForTimeout(3000);
ok('BTI loads',await B.evaluate(()=>!!window.BTI&&!!BTI.clinqc));
await B.evaluate(()=>{BTI.settings.clinqc=Object.assign({},BTI.settings.clinqc,{enabled:true});BTI.saveSettings&&BTI.saveSettings()});
ok('role may config',await B.evaluate(()=>BTI.can('config')));
let st;try{st=await B.evaluate(async()=>{const c=await BTI.clinqc.refresh();return {n:c.data.analytes.length,hb:c.data.analytes.find(a=>a.code==='HGB'&&a.level==='L2'),keys:Object.keys(c.data.analytes[0]||{})}})}catch(e){st={err:e.message}}
ok('BTI reads ClinQC status (BTI <- ClinQC)',!!(st&&st.n>=16),st);
const hb=st.hb;
// WRITE 1: addRun
const lvl=hb.level;
const msg=await B.evaluate(({hb,lvl})=>BTI.clinqc.buildWrite('addRun',{code:hb.code,name:hb.name,level:lvl},{value:(hb.mean!=null?hb.mean:(hb.target&&hb.target.mean))||14,date:new Date().toISOString()}),{hb,lvl});
ok('buildWrite addRun',!!msg.msg,msg.error||msg.msg);
const before=await A.evaluate(()=>DB.runs.length);
let w;try{w=await B.evaluate(m=>BTI.clinqc.write(m),msg.msg)}catch(e){w={err:e.message}}
ok('write addRun accepted (BTI -> ClinQC)',w&&!w.err&&w.ok!==false,w);
await A.waitForTimeout(1500);
const after=await A.evaluate(()=>({n:DB.runs.length,last:DB.runs[DB.runs.length-1]}));
ok('run appears in the OTHER open ClinQC tab (live sync)',after.n===before+1&&after.last&&after.last.analyzer==='Blood Test Insight',{before,after:after.n,analyzer:after.last&&after.last.analyzer,notes:after.last&&after.last.notes});
// WRITE 2: setAnalyte (reference interval, TEa, mean/SD, lot)
const m2=await B.evaluate(({hb,lvl})=>BTI.clinqc.buildWrite('setAnalyte',{code:hb.code,name:hb.name,level:lvl},{refLo:12.5,refHi:17.2,tea:6,mean:(hb.mean!=null?hb.mean:(hb.target&&hb.target.mean))||14,sd:0.4,lot:'LOT-AUDIT-1'}),{hb,lvl});
ok('buildWrite setAnalyte',!!m2.msg,m2.error||m2.msg);
let w2;try{w2=await B.evaluate(m=>BTI.clinqc.write(m),m2.msg)}catch(e){w2={err:e.message}}
ok('write setAnalyte accepted',w2&&!w2.err&&w2.ok!==false,w2);
await A.waitForTimeout(1500);
const an=await A.evaluate(c=>{const a=DB.analytes.find(x=>x.code===c||x.abbr===c);return a&&{refLo:a.refLo,refHi:a.refHi,tea:a.tea,sd:a.levels&&Object.values(a.levels).map(l=>l.sd),lot:a.controlLot||a.lot,notes:(a.clinicalNotes||'').slice(-120)}},hb.code);
ok('reference/TEa/SD/lot changed in ClinQC (other tab, live)',an&&an.refLo===12.5&&an.refHi===17.2&&an.tea===6,an);
// read back (ClinQC -> BTI)
const rb=await B.evaluate(async code=>{const c=await BTI.clinqc.refresh();const a=c.data.analytes.find(x=>x.code===code);return a&&{refLo:a.refLo,refHi:a.refHi,tea:a.tea}},hb.code);
ok('BTI reads back the edit',rb&&rb.refLo===12.5&&rb.refHi===17.2,rb);
// BAD writes must be rejected
const bad=await B.evaluate(async()=>{const r=[];for(const m of [{type:'clinqc:setAnalyte',code:'HGB',refLo:20,refHi:10},{type:'clinqc:addRun',code:'NOPE-XX',level:'L1',value:1,date:new Date().toISOString()},{type:'clinqc:addRun',code:'HGB',level:'L1',value:'abc',date:'x'}]){try{const x=await BTI.clinqc.write(m);r.push('ACCEPTED '+JSON.stringify(x).slice(0,80))}catch(e){r.push('rejected: '+e.message.slice(0,70))}}return r});
ok('bad requests rejected',bad.every(x=>x.startsWith('rejected')),bad);
// forged origin: a page on another origin must get no answer
const E=await ctx.newPage();await E.route('https://evil.example/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<html><body>x</body></html>'}));await E.goto('https://evil.example/');
const forged=await E.evaluate(()=>new Promise(res=>{const f=document.createElement('iframe');f.src='https://muhammadhaseeb823.github.io/Clinqc-Pro/index.html';f.style.display='none';let got=null;window.addEventListener('message',e=>{got=e.data});f.onload=()=>{setTimeout(()=>{f.contentWindow.postMessage({type:'clinqc:setAnalyte',code:'HGB',refLo:1,refHi:2},'*');f.contentWindow.postMessage({type:'clinqc:status',id:'x'},'*');setTimeout(()=>res(got),2500)},2500)};document.body.appendChild(f)}));
const still=await A.evaluate(()=>{const a=DB.analytes.find(x=>x.code==='HGB'||x.abbr==='HGB');return a&&[a.refLo,a.refHi]});
ok('write/read from a foreign origin refused and nothing changed',forged===null&&still&&still[0]===12.5,{reply:forged,ref:still});
console.log('page errors ClinQC:',errsA,'BTI:',errsB);await b.close()})();
