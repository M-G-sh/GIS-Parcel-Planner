'use strict';
/* Browser test of the office name in the sheet's title block (اسم المكتب / وصف المكتب).
   A) first run (nothing saved): both are empty, the fields show their hints, the sheet is drawn without a page error.
   B) a name typed in «اسم المكتب» is saved and is back after the page is reloaded.
   C) a user who already has saved settings keeps the office name and description saved there (nothing is reset).
   Needs playwright-core and Chromium/Chrome (CHROME_PATH).  Run: npm test, or node tests/e2e_title_block.js */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const ROOT=path.resolve(__dirname,'..'),STORE='mosque-site-planner-v1';
const log=(...a)=>console.log('  ✓',...a);
function browserPath(){if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
  return['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>fs.existsSync(p))}
const serve=()=>new Promise(res=>{const srv=http.createServer((q,out)=>{const file=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname));
  if(!file.startsWith(ROOT)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){out.writeHead(404);out.end();return}
  const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};out.writeHead(200,{'Content-Type':T[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(out)});srv.listen(0,'127.0.0.1',()=>res(srv))});

(async()=>{const srv=await serve(),browser=await chromium.launch({executablePath:browserPath()});let failed=false;
  const url=`http://127.0.0.1:${srv.address().port}/index.html`;
  const open=async(seed)=>{const ctx=await browser.newContext({viewport:{width:1500,height:950}});
    if(seed)await ctx.addInitScript(([k,v])=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem(k,v);sessionStorage.setItem('seeded','1')}},[STORE,JSON.stringify(seed)]);
    const page=await ctx.newPage();page.on('pageerror',e=>{failed=true;console.error('page error:',e.message)});
    await page.goto(url);await page.waitForFunction(()=>typeof persist==='function'&&typeof S==='object'&&map);return{ctx,page}};
  const read=page=>page.evaluate(()=>({office:S.tb.office,sub:S.tb.officeSub,inOff:$('#tOff').value,inSub:$('#tOffS').value,
    hint:$('#tOff').placeholder,saved:JSON.parse(localStorage.getItem('mosque-site-planner-v1')||'null')}));
  try{
    // A) first run
    let{ctx,page}=await open();let r=await read(page);
    assert.equal(r.office,'','office name empty on first run');assert.equal(r.sub,'','office description empty on first run');
    assert.equal(r.inOff,'');assert.ok(r.hint.length>0,'the office field shows a hint');
    await page.evaluate(()=>setView('sheet'));await page.waitForTimeout(800);
    log('first run: office name and description empty, the field shows its hint, the sheet draws');
    // B) typed, saved, reloaded
    await page.evaluate(()=>{const el=$('#tOff');el.value='مكتب الاختبار';el.dispatchEvent(new Event('input',{bubbles:true}))});
    r=await read(page);assert.equal(r.office,'مكتب الاختبار');assert.equal(r.saved.tb.office,'مكتب الاختبار','saved in the browser');
    await page.reload();await page.waitForFunction(()=>typeof S==='object'&&map);r=await read(page);
    assert.equal(r.office,'مكتب الاختبار','kept after reload');assert.equal(r.inOff,'مكتب الاختبار','shown in the field after reload');
    log('a typed office name is saved and comes back after a reload');await ctx.close();
    // C) existing user with saved settings
    ({ctx,page}=await open({tb:{office:'مكتب سابق',officeSub:'وصف سابق',project:'مشروع سابق'}}));r=await read(page);
    assert.equal(r.office,'مكتب سابق','saved office name kept');assert.equal(r.sub,'وصف سابق','saved description kept');
    assert.equal(r.inOff,'مكتب سابق');assert.equal(await page.evaluate(()=>S.tb.project),'مشروع سابق','other saved settings kept');
    log('saved settings of an existing user are kept as they were');await ctx.close();
    console.log(failed?'FAILED (page errors)':'ALL OK');if(failed)process.exitCode=1}
  catch(e){console.error(e);process.exitCode=1}
  finally{await browser.close();srv.close()}})();
