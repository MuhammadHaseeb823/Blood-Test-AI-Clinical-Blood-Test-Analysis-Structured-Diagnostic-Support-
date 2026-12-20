/* Automated accessibility audit (axe-core, WCAG 2 A/AA + best practice) of every page/view.
   Needs:  npm install axe-core  (and Playwright, see README.md)
   Run:    node tests/browser/axe-audit.js <root> index.html bti out.json   |   node tests/browser/axe-audit.js <clinqc root> index.html cq out.json
   Automated checks find only part of the accessibility problems; they do not replace a manual review. */
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=process.argv[2],ENTRY=process.argv[3]||'index.html',MODE=process.argv[4]||'bti',OUT=process.argv[5];
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json','.wasm':'application/wasm'};
const axeSrc=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0,async()=>{
 const port=srv.address().port;const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:900}});const p=await ctx.newPage();
 await p.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 await p.addInitScript(()=>{try{localStorage.setItem('bti:tourDone','true')}catch(e){}});
 await p.goto(`http://localhost:${port}/${ENTRY}`);await p.waitForTimeout(1500);
 let units;
 if(MODE==='bti'){await p.evaluate(()=>{const d=document.getElementById('demoHome');d&&d.click()});await p.waitForTimeout(500);
  units=await p.evaluate(()=>[...document.querySelectorAll('#nav [data-page],#nav [data-p],#nav button,#nav a')].map(e=>e.getAttribute('data-page')||e.getAttribute('data-p')||(e.getAttribute('href')||'').replace('#/','')).filter(Boolean));
  units=[...new Set(units)];}
 else units=await p.evaluate(()=>[...document.querySelectorAll('[id^="view-"]')].map(e=>e.id.replace('view-','')));
 await p.addScriptTag({content:axeSrc});
 const res=[];
 for(const u of units){
  if(MODE==='bti')await p.evaluate(id=>{location.hash='#/'+id},u);else await p.evaluate(id=>{try{(window.showView||window.switchView||window.navigate)(id)}catch(e){}},u);
  await p.waitForTimeout(900);
  const root=MODE==='bti'?'#'+u:'#view-'+u;
  const r=await p.evaluate(async sel=>{const el=document.querySelector(sel);if(!el)return {missing:true};const o=await axe.run(el,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}});return {v:o.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,t:v.nodes.slice(0,60).map(n=>({s:n.target.join(' '),h:n.html.slice(0,110),m:(n.any[0]&&n.any[0].message||'').slice(0,140)}))})),pass:o.passes.length}},root);
  res.push({page:u,...r});
 }
 fs.writeFileSync(OUT,JSON.stringify({units:units.length,res},null,1));console.log('pages',units.length,'missing',res.filter(r=>r.missing).length);await b.close();srv.close()});
