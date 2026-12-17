'use strict';
/* Runs every test in tests/ one after another and prints a summary.
     npm test                 all tests
     npm run test:unit        Node-only tests (no browser)
     npm run test:e2e         browser tests (need Chrome/Chromium: CHROME_PATH)

   Each test file gets one of three results:
     PASS   exited with code 0 and ran its checks (a part it could not run is listed under it as «skipped part»)
     SKIP   exited with code 0 but every check it printed was a skip (its data was not given), so nothing was tested
     FAIL   exited with a code other than 0 (the last lines of its output are shown)
   A line of a test's output counts as a skip when it mentions «skipped». Tests whose real data is not given
   (GDB_MASTER, PP_GDB, PP_GDBS, ROAD_TEST_ZIP, MERC_ZIP, MERC_GDB) skip that part by themselves; one that is set to a wrong
   path FAILs (tests/lib/real-data.js), so a part that was asked for and could not run is never counted as passed.
   The run fails (exit code 1) only when a test FAILs; SKIP does not fail it.
   tests/fixtures/grid-expected.json is restored after the run if a test rewrote it. */
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');

const DIR=__dirname,ROOT=path.resolve(DIR,'..');
const EXCLUDE=new Set(['run-all.js','generate_fixtures.js']);
const only=process.argv[2]||'';
const files=fs.readdirSync(DIR).filter(f=>f.endsWith('.js')&&!EXCLUDE.has(f)).sort()
  .filter(f=>only==='--e2e'?f.startsWith('e2e_'):only==='--unit'?!f.startsWith('e2e_'):true);

const GRID=path.join(DIR,'fixtures','grid-expected.json');
const gridBefore=fs.existsSync(GRID)?fs.readFileSync(GRID):null;

const isSkip=line=>/skipped/i.test(line);
const isCheck=line=>/^\s*[✓·]/.test(line);        // the tests print one «✓ …» (or «· …» note) line per check

const results=[];
for(const f of files){
  const t=Date.now();
  const r=spawnSync(process.execPath,[path.join(DIR,f)],{cwd:ROOT,encoding:'utf8',timeout:10*60*1000,maxBuffer:64*1024*1024});
  const out=(r.stdout||'')+(r.stderr||''),lines=out.split(/\r?\n/);
  const skipped=lines.filter(isSkip).map(l=>l.trim());
  const ran=lines.filter(l=>isCheck(l)&&!isSkip(l)).length;
  const status=r.status!==0?'FAIL':skipped.length&&!ran?'SKIP':'PASS';
  results.push({f,status,skipped});
  console.log(`${status.padEnd(4)}  ${f}  (${((Date.now()-t)/1000).toFixed(1)} s)`);
  for(const s of skipped)console.log(`        ${status==='SKIP'?'reason':'skipped part'}: ${s.replace(/^[✓·]\s*(skipped:\s*)?/i,'')}`);
  if(status==='FAIL')console.log(lines.slice(-40).map(l=>'      | '+l).join('\n')+(r.error?'\n      | '+r.error.message:''));
}

if(gridBefore&&!fs.readFileSync(GRID).equals(gridBefore))fs.writeFileSync(GRID,gridBefore);

const count=s=>results.filter(r=>r.status===s).length;
const parts=results.filter(r=>r.status==='PASS').reduce((n,r)=>n+r.skipped.length,0);
console.log(`\n${results.length} test files: ${count('PASS')} PASS · ${count('SKIP')} SKIP · ${count('FAIL')} FAIL`+
  (parts?`  (${parts} skipped part(s) inside passing tests)`:''));
for(const s of ['FAIL','SKIP'])if(count(s))console.log(`${s}: ${results.filter(r=>r.status===s).map(r=>r.f).join(', ')}`);
process.exit(count('FAIL')?1:0);
