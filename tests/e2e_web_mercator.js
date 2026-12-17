'use strict';
/* Browser test of parcel layers in Web Mercator (EPSG:3857, «WGS 1984 Web Mercator Auxiliary Sphere»), as exported from ArcGIS
   Online / ArcGIS Pro web maps.
   A) prjInfo recognises the projection; a 100 m × 100 m parcel in Makkah given in Web Mercator metres is converted to degrees and
      keeps its true area (10 000 m²), not the stretched Web Mercator area (about 11 600 m²); a point round-trips.
   B) a synthetic zipped shapefile in Web Mercator, written by this test (a made-up 12-edge parcel some 600 m across, with a
      Shape_Area measured on the Web Mercator plane as ArcGIS does): imported through «استيراد الأرض», converted to degrees, its
      true area kept, its Shape_Area = true area ÷ the Web Mercator area factor.
   C) the transaction form of that large parcel: lengths on its 4 longest edges only, each setback value once, setback bands drawn
      at least 7 px wide so that they show, the street name once per run of street edges (repeated only where there is room).
      The import note explains that Shape_Area is the flat Web Mercator area and the area shown is on the ground; the form notes
      that the widened setback bands are not to scale.
   D) optional, real data given by environment variables (skipped when unset; a wrong path, or only one of the two, fails):
      MERC_ZIP = a zipped Web Mercator shapefile with one
      parcel, MERC_GDB = a .gdb folder holding the same parcel; both are imported, at the same place, with the same area.
   Needs playwright-core and Chromium/Chrome (CHROME_PATH).  Run: npm test, or node tests/e2e_web_mercator.js */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {realData}=require('./lib/real-data.js');
const ROOT=path.resolve(__dirname,'..'),REAL_ZIP=realData('MERC_ZIP','file'),REAL_GDB=realData('MERC_GDB','gdb');
if(!REAL_ZIP!==!REAL_GDB){console.error('  ✗ MERC_ZIP and MERC_GDB go together (the same parcel from a .zip and from a .gdb): set both, or neither.');process.exit(1)}
const log=(...a)=>console.log('  ✓',...a);
function browserPath(){if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
  return['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>fs.existsSync(p))}
const serve=()=>new Promise(res=>{const srv=http.createServer((q,out)=>{const file=path.join(ROOT,decodeURIComponent(new URL(q.url,'http://x').pathname));
  if(!file.startsWith(ROOT)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){out.writeHead(404);out.end();return}
  const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};out.writeHead(200,{'Content-Type':T[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(out)});srv.listen(0,'127.0.0.1',()=>res(srv))});

/* ---------- a synthetic Web Mercator shapefile ---------- */
const WKT='PROJCS["WGS_1984_Web_Mercator_Auxiliary_Sphere",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.017453292519943295]],PROJECTION["Mercator_Auxiliary_Sphere"],PARAMETER["False_Easting",0.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",0.0],PARAMETER["Standard_Parallel_1",0.0],PARAMETER["Auxiliary_Sphere_Type",0.0],UNIT["Meter",1.0]]';
const A=6378137,E2=0.00669437999014,D2R=Math.PI/180,LAT0=21.47,LON0=39.80;
// a made-up parcel in local metres east / north of (LAT0, LON0): 12 edges of different lengths, no two of the 4 longest equal
const LOCAL=[[0,0],[480,0],[560,60],[600,120],[620,200],[600,260],[560,300],[500,320],[380,330],[200,320],[80,260],[25,150]];
const sn=Math.sin(LAT0*D2R),w=Math.sqrt(1-E2*sn*sn),M_LAT=A*(1-E2)/(w*w*w)*D2R,M_LON=A/w*Math.cos(LAT0*D2R)*D2R;
const toMerc=([x,y])=>{const lat=LAT0+y/M_LAT,lon=LON0+x/M_LON;return[lon*D2R*A,A*Math.log(Math.tan(Math.PI/4+lat*D2R/2))]};
const shoelace=P=>Math.abs(P.reduce((s,p,i)=>{const q=P[(i+1)%P.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2;
function shapefile(){
  const ring=LOCAL.slice().reverse().map(toMerc);ring.push(ring[0]);           // outer ring clockwise and closed, as a shapefile wants
  const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  const content=4+32+4+4+4+16*ring.length,shp=Buffer.alloc(100+8+content);
  shp.writeInt32BE(9994,0);shp.writeInt32BE(shp.length/2,24);shp.writeInt32LE(1000,28);shp.writeInt32LE(5,32);box.forEach((v,i)=>shp.writeDoubleLE(v,36+8*i));
  let o=100;shp.writeInt32BE(1,o);shp.writeInt32BE(content/2,o+4);o+=8;
  shp.writeInt32LE(5,o);box.forEach((v,i)=>shp.writeDoubleLE(v,o+4+8*i));shp.writeInt32LE(1,o+36);shp.writeInt32LE(ring.length,o+40);shp.writeInt32LE(0,o+44);
  ring.forEach(([x,y],i)=>{shp.writeDoubleLE(x,o+48+16*i);shp.writeDoubleLE(y,o+56+16*i)});
  // attributes: a test parcel number and the Web Mercator plane area (what ArcGIS stores as Shape_Area)
  const F=[['PARCEL_NO','C',20,0],['Shape_Area','N',19,6]],val={PARCEL_NO:'MERC-TEST',Shape_Area:shoelace(ring.slice(0,-1)).toFixed(6)};
  const hl=32+32*F.length+1,rl=1+F.reduce((s,f)=>s+f[2],0),dbf=Buffer.alloc(hl+rl+1,0);
  dbf[0]=3;dbf[1]=126;dbf[2]=12;dbf[3]=10;dbf.writeUInt32LE(1,4);dbf.writeUInt16LE(hl,8);dbf.writeUInt16LE(rl,10);
  F.forEach(([n,t,len,dec],i)=>{const b=32+32*i;dbf.write(n,b,'latin1');dbf.write(t,b+11,'latin1');dbf[b+16]=len;dbf[b+17]=dec});
  dbf[hl-1]=0x0d;let r=hl;dbf[r++]=0x20;
  F.forEach(([n,t,len])=>{const s=String(val[n]);dbf.write(t==='N'?s.padStart(len):s.padEnd(len),r,'latin1');r+=len});dbf[r]=0x1a;
  return{shp,dbf,prj:Buffer.from(WKT),cpg:Buffer.from('UTF-8'),mercArea:+val.Shape_Area}}

(async()=>{const srv=await serve(),browser=await chromium.launch({executablePath:browserPath()});let failed=false;
  try{const page=await (await browser.newContext({viewport:{width:1500,height:950}})).newPage();
    page.on('pageerror',e=>{failed=true;console.error('page error:',e.message)});
    await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);await page.waitForFunction(()=>window.FileGDB&&window.JSZip&&typeof useParcelLayer==='function'&&map);
    const state=()=>page.evaluate(()=>{const m=compute();return{n:PARCELS.length,info:$('#importInfo').textContent,area:m.plotArea,attrs:CUR_PC.attrs,c:CUR_PC.polygon[0]}});
    // waits for the import named «name» and, when «prev» (the previous parcel's first point) is given, for a different parcel
    const imported=(name,prev)=>page.waitForFunction(([n,p])=>$('#importInfo').textContent.includes(n)&&CUR_PC&&CUR_PC.attrs&&CUR_PC.attrs.Shape_Area&&
      !(p&&CUR_PC.polygon[0][0]===p[0]&&CUR_PC.polygon[0][1]===p[1]),[name,prev||null],{timeout:20000});
    // the true area from the Web Mercator plane area: × cos²φ × (1−e²)/(1−e² sin²φ)² at the parcel's latitude
    const trueArea=(mercArea,lat)=>{const p=lat*D2R;return mercArea*Math.cos(p)**2*(1-E2)/(1-E2*Math.sin(p)**2)**2};

    // A) a 100 m square at 21.47° N given in Web Mercator metres
    const a=await page.evaluate(async WKT=>{
      // square corners from metres around (21.47, 39.80): 1° of latitude / longitude in metres at that latitude
      const kind=prjInfo(WKT).kind,s=Math.sin(21.47*Math.PI/180),w=Math.sqrt(1-E2*s*s),mLat=GA*(1-E2)/(w*w*w)*Math.PI/180,mLon=GA/w*Math.cos(21.47*Math.PI/180)*Math.PI/180;
      const ring=[[0,0],[100,0],[100,100],[0,100]].map(([x,y])=>ll2merc(21.47+y/mLat,39.80+x/mLon)),mercArea=Math.abs(polyArea(ring));
      const{prj,pt}=parcelInput(prjInfo(WKT)),r=ring.map(pt),back=merc2ll(ll2merc(21.47,39.8).x,ll2merc(21.47,39.8).y);
      await useParcelLayer([{label:'قطعة 1',ring:r,rings:[r],geometry:{type:'Polygon',coordinates:[r.map(p=>[p.x,p.y])]},sourceId:'1',prj,attrs:{}}],'merc-test','');
      return{kind,mercArea,area:compute().plotArea,back,info:prjLabel(prj)}},WKT);
    assert.equal(a.kind,'merc');assert.ok(Math.abs(a.area-10000)<5,'true area of a 100 m square: '+a.area);assert.ok(a.mercArea>11000,'Web Mercator area stretched: '+a.mercArea);
    assert.ok(Math.abs(a.back.lat-21.47)<1e-9&&Math.abs(a.back.lon-39.8)<1e-9,'point round trip');assert.match(a.info,/Web Mercator/);
    log(`Web Mercator recognised; 100 m square: ${a.area.toFixed(1)} m² (Web Mercator plane: ${a.mercArea.toFixed(0)} m²)`);

    // B) the synthetic zipped shapefile through «استيراد الأرض» (the ZIP is made in the page with its own JSZip)
    const S0=shapefile(),files={'merc-test.shp':S0.shp,'merc-test.dbf':S0.dbf,'merc-test.prj':S0.prj,'merc-test.cpg':S0.cpg};
    const zip=Buffer.from(await page.evaluate(async F=>{const z=new JSZip();for(const[n,b64]of Object.entries(F))z.file(n,b64,{base64:true});return z.generateAsync({type:'base64'})},
      Object.fromEntries(Object.entries(files).map(([n,b])=>[n,b.toString('base64')]))),'base64');
    await page.setInputFiles('#parcelFile',{name:'merc-test.zip',mimeType:'application/zip',buffer:zip});await imported('merc-test.zip');const b=await state();
    const want=shoelace(LOCAL);
    assert.equal(b.n,1);assert.match(b.info,/Web Mercator/,'import note names the projection');
    assert.match(b.info,/Shape_Area/,'import note explains Shape_Area');assert.match(b.info,/سطح الأرض/,'and that the area shown is on the ground');
    assert.ok(Math.abs(b.c[1]-LAT0)<0.01&&Math.abs(b.c[0]-LON0)<0.01,'converted to degrees at the right place: '+b.c);
    assert.ok(Math.abs(b.area-want)/want<0.003,`true area kept: ${b.area} vs ${want}`);
    assert.ok(Math.abs(trueArea(+b.attrs.Shape_Area,b.c[1])-want)/want<0.003,'Shape_Area is the Web Mercator plane area');
    log(`synthetic Web Mercator shapefile: ${b.area.toFixed(0)} m² (drawn as ${want.toFixed(0)} m²; Shape_Area on the Web Mercator plane ${(+b.attrs.Shape_Area).toFixed(0)} m²)`);

    // C) its transaction form: a large parcel of 12 edges, three consecutive street edges (ض2–4) and a separate one (ض9)
    const tf=await page.evaluate(async()=>{S.verts.forEach((v,i)=>Object.assign(v,[1,2,3,8].includes(i)?{role:'front',name:'شارع الاختبار',sb:6,sbSrc:'user'}:{role:i===0||i===11?'rear':'side',sb:i===0||i===11?2.5:3,sbSrc:'user'}));structural();
      closeBld();await txOpen(false);await new Promise(r=>setTimeout(r,800));const d=BLD_OUT.diag,m=compute();
      return{lens:d.lengths.filter(l=>l.map==='plan').map(l=>l.text),all:m.edges.map(e=>`${nE(e.len,2)} م`),longest:m.edges.map(e=>e.len).sort((p,q)=>q-p).slice(0,4).map(v=>`${nE(v,2)} م`),
        sbs:d.setbacks.filter(l=>l.map==='plan').map(l=>({t:l.text,px:Math.hypot(l.P1.x-l.P0.x,l.P1.y-l.P0.y)})),names:d.streets.filter(l=>l.map==='plan').length,note:d.note,bands:['top','plan'].map(mp=>d.bands.filter(b=>b.map===mp).map(b=>b.edges))}});
    assert.equal(tf.all.length,12,'12 edges');
    assert.deepEqual(tf.lens.slice().sort(),tf.longest.slice().sort(),'lengths on the 4 longest edges only: '+tf.lens);
    assert.deepEqual(tf.sbs.map(x=>x.t).sort(),['2.5 م','3 م','6 م'],'each setback value once: '+JSON.stringify(tf.sbs));
    assert.ok(tf.sbs.every(x=>x.px>=6.9),'setback bands widened: '+JSON.stringify(tf.sbs));
    assert.ok(tf.note&&tf.note.map==='plan'&&/مكبَّر للوضوح/.test(tf.note.text)&&/القيم المكتوبة/.test(tf.note.text),'the widened bands are noted on the plan: '+JSON.stringify(tf.note));
    for(const b of tf.bands)assert.deepEqual(b,[[2,3,4],[9]],'one street: its curved frontage ض2–ض4 (turns of about 20°) is one band, ض9 its own: '+JSON.stringify(tf.bands));
    assert.ok(tf.names>=1&&tf.names<=2,'the street name once per run of street edges, the second only where there is room');
    log(`its form: lengths ${tf.lens.join(' · ')}; setbacks ${tf.sbs.map(x=>x.t).join(' · ')} drawn ≥ ${Math.min(...tf.sbs.map(x=>x.px)).toFixed(1)} px wide; ${tf.names} street name(s)`);

    // D) optional real data (environment variables only)
    if(!REAL_ZIP)log('real data skipped (set MERC_ZIP and MERC_GDB to run it)');
    else{await page.evaluate(()=>closeBld());const before=(await state()).c;await page.setInputFiles('#parcelFile',REAL_ZIP);await imported(path.basename(REAL_ZIP),before);const z=await state();
      await page.setInputFiles('#gdbIn',REAL_GDB);await page.waitForFunction(()=>!document.getElementById('gdbModal').hidden,null,{timeout:20000});
      await page.selectOption('#gdbScope','all');await page.click('#gdbGo');await imported('.gdb /');const g=await state();
      const wantR=trueArea(+z.attrs.Shape_Area,z.c[1]);
      for(const [k,v] of [['zip',z],['gdb',g]]){assert.equal(v.n,1);assert.match(v.info,/Web Mercator/);assert.ok(Math.abs(v.area-wantR)/wantR<0.002,`${k} area ${v.area} vs ${wantR} (${v.info})`)}
      assert.ok(Math.abs(z.c[0]-g.c[0])<1e-9&&Math.abs(z.c[1]-g.c[1])<1e-9,'same place from both sources');
      log(`real data: ${z.area.toFixed(0)} m² from .zip and .gdb, at the same place`)}
    console.log(failed?'FAILED (page errors)':'ALL OK');if(failed)process.exitCode=1}
  catch(e){console.error(e);process.exitCode=1}
  finally{await browser.close();srv.close()}})();
