'use strict';
/* Browser test of the transaction form's labels on parcels of ordinary and large size (synthetic GeoJSON written here).
   A) S-ORD, an ordinary 40 × 30 m parcel with a 2.5 m chamfer and a 2 m jog (7 edges, two of them shorter on paper than their
      length label): every edge keeps its length and its own setback value on both maps, values repeated; no «widened» note.
   B) S-BIG, a large parcel in two parts with a hole (a 12-edge part some 600 m across, a 100 m square part, a 60 m hole):
      labels are thinned (bigParcel): lengths on the 4 longest edges of the main part and on the longest edge of the other part,
      so every part keeps a dimension (the hole's longest edge too, where it finds room: as before, a hole's label is never forced
      over others); each setback value is written once.
   C) S-BIG with a different setback value on each of its 12 edges: there is not room for them all, yet every value is written
      (on its own edge, over another label if it must) rather than left out, since the written values are the ones to rely on.
   Needs playwright-core and Chromium/Chrome (CHROME_PATH).  Run: npm test, or node tests/e2e_txform_scale.js */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const ROOT=path.resolve(__dirname,'..');
const log=(...a)=>console.log('  ✓',...a);
function browserPath(){if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
  return['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>fs.existsSync(p))}
const serve=()=>new Promise(res=>{const srv=http.createServer((q,out)=>{const file=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname));
  if(!file.startsWith(ROOT)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){out.writeHead(404);out.end();return}
  const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};out.writeHead(200,{'Content-Type':T[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(out)});srv.listen(0,'127.0.0.1',()=>res(srv))});

/* ---------- synthetic parcels: local metres east / north of (LAT0, LON0) → WGS 84 degrees ---------- */
const A=6378137,E2=0.00669437999014,D2R=Math.PI/180,LAT0=21.47,LON0=39.80;
const sn=Math.sin(LAT0*D2R),w=Math.sqrt(1-E2*sn*sn),M_LAT=A*(1-E2)/(w*w*w)*D2R,M_LON=A/w*Math.cos(LAT0*D2R)*D2R;
const ring=(pts,dx=0,dy=0)=>{const r=pts.map(([x,y])=>[+(LON0+(x+dx)/M_LON).toFixed(9),+(LAT0+(y+dy)/M_LAT).toFixed(9)]);r.push(r[0]);return r};
const ORD=[[0,0],[40,0],[40,27.5],[37.5,30],[15,30],[15,28],[0,28]];                      // 7 edges: 40, 27.5, 3.54, 22.5, 2, 15, 28 m
const BIG=[[0,0],[480,0],[560,60],[600,120],[620,200],[600,260],[560,300],[500,320],[380,330],[200,320],[80,260],[25,150]];
const HOLE=[[200,100],[200,160],[260,160],[260,100]],PART2=[[700,0],[800,0],[800,100],[700,100]];
const geojson=()=>Buffer.from(JSON.stringify({type:'FeatureCollection',features:[
  {type:'Feature',properties:{PARCEL_NO:'S-ORD'},geometry:{type:'Polygon',coordinates:[ring(ORD,3000,0)]}},
  {type:'Feature',properties:{PARCEL_NO:'S-BIG'},geometry:{type:'MultiPolygon',coordinates:[[ring(BIG),ring(HOLE)],[ring(PART2)]]}}]}));

(async()=>{const srv=await serve(),browser=await chromium.launch({executablePath:browserPath()});let failed=false;
  try{const page=await (await browser.newContext({viewport:{width:1500,height:950}})).newPage();
    page.on('pageerror',e=>{failed=true;console.error('page error:',e.message)});
    await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);await page.waitForFunction(()=>typeof useParcelLayer==='function'&&map);
    await page.setInputFiles('#parcelFile',{name:'scale-cases.geojson',mimeType:'application/geo+json',buffer:geojson()});
    await page.waitForFunction(()=>PARCELS.length===2&&CUR_PC,null,{timeout:20000});
    // opens the form of parcel «no» (full style: both maps dimensioned) with the given role / setback / name of each main-ring edge
    const form=async(no,role)=>{const id=await page.evaluate(n=>PARCELS.find(p=>p.no===n).stableId,no);await page.selectOption('#parcelSel',id);
      await page.waitForFunction(n=>CUR_PC&&CUR_PC.no===n,no);
      return page.evaluate(async role=>{closeBld();S.tx.style='full';S.verts.forEach((v,i)=>Object.assign(v,new Function('i','return '+role)(i)));structural();
        await txOpen(false);await new Promise(r=>setTimeout(r,800));const d=BLD_OUT.diag,T=BLD_OUT.tx,ringOf=no=>{const e=T.edges.find(x=>x.no===no);return e.main?'main':e.hole?'hole':'part'};
        const on=(list,map)=>list.filter(l=>l.map===map);
        return{edges:T.edges.length,main:T.edges.filter(e=>e.main).length,note:d.note||null,
          lens:['top','plan'].map(m=>on(d.lengths,m).map(l=>l.no)),sbs:['top','plan'].map(m=>on(d.setbacks,m).map(l=>({no:l.no,t:l.text}))),
          ringsWithLen:[...new Set(on(d.lengths,'plan').map(l=>ringOf(l.no)))].sort()}},role)};

    // A) ordinary size: nothing thinned
    const a=await form('S-ORD',"i===0?{role:'front',name:'شارع الاختبار',sb:5,sbSrc:'user'}:i===3?{role:'rear',sb:3,sbSrc:'user'}:{role:'side',sb:2,sbSrc:'user'}");
    assert.equal(a.main,7,'S-ORD has 7 edges');
    for(const [k,map] of [[0,'top'],[1,'plan']]){
      assert.deepEqual(a.lens[k].slice().sort((p,q)=>p-q),[1,2,3,4,5,6,7],`S-ORD ${map}: every edge keeps its length (short chamfer and jog included): ${a.lens[k]}`);
      assert.deepEqual(a.sbs[k].map(x=>x.no).sort((p,q)=>p-q),[1,2,3,4,5,6,7],`S-ORD ${map}: every edge keeps its own setback value: ${JSON.stringify(a.sbs[k])}`)}
    assert.equal(a.sbs[1].filter(x=>x.t==='2 م').length,5,'the side value «2 م» on each of its 5 edges, not once');assert.equal(a.note,null,'drawn to scale: no «widened» note');
    log('S-ORD (40 × 30 m, 7 edges, 2 m jog): all 7 lengths and all 7 setback values on both maps; no thinning, no note');

    // B) large, two parts and a hole: thinned, every ring dimensioned
    const b=await form('S-BIG',"[1,2,3,8].includes(i)?{role:'front',name:'شارع الاختبار',sb:6,sbSrc:'user'}:i===0||i===11?{role:'rear',sb:2.5,sbSrc:'user'}:{role:'side',sb:3,sbSrc:'user'}");
    assert.equal(b.main,12,'S-BIG main part has 12 edges');assert.equal(b.edges,20,'with the 4 edges of the hole and the 4 of the other part');
    assert.ok(b.ringsWithLen.includes('main')&&b.ringsWithLen.includes('part'),'a length on the main part and on the other part: '+JSON.stringify(b.lens[1]));
    assert.ok(b.lens[1].length>=5&&b.lens[1].length<=6,'4 on the main part + 1 on the other part (+ 1 on the hole where there is room): '+JSON.stringify(b.lens[1]));
    const vals=b.sbs[1].map(x=>x.t);assert.deepEqual([...new Set(vals)].sort(),['2.5 م','3 م','6 م'],'each setback value written: '+vals);
    assert.equal(vals.length,new Set(vals).size,'each value once: '+vals);assert.ok(b.note,'widened bands noted');
    log(`S-BIG (two parts and a hole, some 800 m across): lengths ${b.lens[1].length} (main 4, other part 1${b.ringsWithLen.includes('hole')?', hole 1':''}), setbacks ${vals.join(' · ')} once each`);

    // C) twelve different values on the large parcel: none left out
    const VALS=[2,2.5,3,3.5,4,4.5,5,5.5,6,1.5,1.25,1.75];
    const c=await form('S-BIG',`({role:i===1?'front':'side',name:i===1?'شارع الاختبار':'',sb:${JSON.stringify(VALS)}[i],sbSrc:'user'})`);
    for(const [k,map] of [[0,'top'],[1,'plan']]){const got=c.sbs[k].map(x=>x.t);
      assert.deepEqual([...new Set(got)].sort(),VALS.map(v=>`${v} م`).sort(),`S-BIG ${map}: all 12 values written: ${got}`);assert.equal(got.length,12,`${map}: each once`)}
    log('S-BIG with 12 different setback values: all 12 written on both maps, none left out for lack of room');
    console.log(failed?'FAILED (page errors)':'ALL OK');if(failed)process.exitCode=1}
  catch(e){console.error(e);process.exitCode=1}
  finally{await browser.close();srv.close()}})();
