'use strict';
/* Runs every test in tests/ one after another and prints a summary.
     npm test                 all tests
     npm run test:unit        Node-only tests (no browser)
     npm run test:e2e         browser tests (need Chrome/Chromium: CHROME_PATH)
   A test passes when its process exits with code 0. Tests whose real data is not given
   (GDB_MASTER, PP_GDB, PP_GDBS, ROAD_TEST_ZIP, MERC_ZIP, MERC_GDB) skip that part by themselves.
   tests/fixtures/grid-expected.json is restored after the run if a test rewrote it. */
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');

const DIR=__dirname,ROOT=path.resolve(DIR,'..');
const SKIP=new Set(['run-all.js','generate_fixtures.js']);
const only=process.argv[2]||'';
const files=fs.readdirSync(DIR).filter(f=>f.endsWith('.js')&&!SKIP.has(f)).sort()
  .filter(f=>only==='--e2e'?f.startsWith('e2e_'):only==='--unit'?!f.startsWith('e2e_'):true);

const GRID=path.join(DIR,'fixtures','grid-expected.json');
const gridBefore=fs.existsSync(GRID)?fs.readFileSync(GRID):null;

const results=[];
for(const f of files){
  const t=Date.now();
  const r=spawnSync(process.execPath,[path.join(DIR,f)],{cwd:ROOT,encoding:'utf8',timeout:10*60*1000,maxBuffer:64*1024*1024});
  const out=(r.stdout||'')+(r.stderr||'');
  const pass=r.status===0;
  const skipped=out.split(/\r?\n/).filter(l=>/skipped/i.test(l)).map(l=>l.trim());
  results.push({f,pass,ms:Date.now()-t,skipped});
  console.log(`${pass?'PASS':'FAIL'}  ${f}  (${((Date.now()-t)/1000).toFixed(1)} s)`);
  for(const s of skipped)console.log('      '+s);
  if(!pass)console.log(out.split(/\r?\n/).slice(-40).map(l=>'      | '+l).join('\n')+(r.error?'\n      | '+r.error.message:''));
}

if(gridBefore&&!fs.readFileSync(GRID).equals(gridBefore))fs.writeFileSync(GRID,gridBefore);

const failed=results.filter(r=>!r.pass);
console.log(`\n${results.length-failed.length}/${results.length} passed`+(failed.length?`; failed: ${failed.map(r=>r.f).join(', ')}`:''));
process.exit(failed.length?1:0);
