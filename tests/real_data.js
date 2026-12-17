'use strict';
/* Test of tests/lib/real-data.js and of the tests that use it: a real-data variable that is not set skips that part; one that
   is set to a wrong path (missing, an unmounted drive, the parent folder instead of the .gdb, only one of MERC_ZIP / MERC_GDB)
   makes the test exit with code 1 naming the variable and the path, so `npm test` shows FAIL and never a silent skip.
   Node only, no browser: each test stops before starting one.  Run: node tests/real_data.js */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const ok=m=>console.log('  ✓',m);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'real-data-'));
try{
  // synthetic stand-ins: an empty-table .gdb folder and a small file
  const gdb=path.join(tmp,'Test.gdb');fs.mkdirSync(gdb);fs.writeFileSync(path.join(gdb,'a00000001.gdbtable'),'');
  const file=path.join(tmp,'test.zip');fs.writeFileSync(file,'PK');const missing=path.join(tmp,'missing','None.gdb');
  const helper=JSON.stringify(path.join(__dirname,'lib','real-data.js'));
  const run=(code,env)=>spawnSync(process.execPath,['-e',`const R=require(${helper});console.log(JSON.stringify(${code}))`],
    {encoding:'utf8',env:{...process.env,X:'',...env}});
  const val=(code,env)=>{const r=run(code,env);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)};
  const bad=(code,env,p)=>{const r=run(code,env);assert.equal(r.status,1,'should fail: '+JSON.stringify(env));assert.match(r.stderr,/X is set/);assert.ok(r.stderr.includes(p),r.stderr)};

  // the helper
  assert.equal(val("R.realData('X','gdb')",{X:''}),'','not set → empty (skip)');
  assert.equal(val("R.realData('X','gdb')",{X:gdb}),gdb,'a .gdb folder');assert.equal(val("R.realData('X','file')",{X:file}),file,'a file');
  bad("R.realData('X','gdb')",{X:missing},missing);bad("R.realData('X','gdb')",{X:tmp},tmp);bad("R.realData('X','file')",{X:tmp},tmp);
  bad("R.realData('X','gdb')",{X:file},file);
  assert.deepEqual(val("R.realDataList('X','gdb')",{X:''}),[],'list not set → empty');
  assert.deepEqual(val("R.realDataList('X','gdb')",{X:`${gdb};${gdb}`}),[gdb,gdb],'list of two');
  bad("R.realDataList('X','gdb')",{X:`${gdb};${missing}`},missing);
  ok('real-data helper: unset → skip; a valid .gdb / file → its path; missing path, parent folder or wrong kind → exit 1 naming it');

  // the tests that read real data: a wrong path fails before anything runs
  const test=(f,env)=>spawnSync(process.execPath,[path.join(__dirname,f)],{encoding:'utf8',timeout:60000,
    env:{...process.env,GDB_MASTER:'',MERC_ZIP:'',MERC_GDB:'',PP_GDB:'',PP_GDBS:'',ROAD_TEST_ZIP:'',...env}});
  for(const [f,env,name] of [['e2e_gdb_import.js',{GDB_MASTER:missing},'GDB_MASTER'],['e2e_gdb_import.js',{GDB_MASTER:tmp},'GDB_MASTER'],
      ['e2e_web_mercator.js',{MERC_ZIP:missing,MERC_GDB:gdb},'MERC_ZIP'],['e2e_photo_points.js',{PP_GDB:missing},'PP_GDB'],
      ['photo_points.js',{PP_GDBS:`${missing}`},'PP_GDBS'],['e2e_street_diag.js',{ROAD_TEST_ZIP:missing},'ROAD_TEST_ZIP']]){
    const r=test(f,env);assert.equal(r.status,1,`${f} with a wrong ${name} must fail, got ${r.status}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr,new RegExp(name+' is set'),f);assert.ok(!/skipped/i.test(r.stdout+r.stderr.replace(/unset \w+ to skip/,'')),`${f}: not reported as skipped`)}
  const one=test('e2e_web_mercator.js',{MERC_ZIP:file});assert.equal(one.status,1);assert.match(one.stderr,/MERC_ZIP and MERC_GDB go together/);
  ok('e2e_gdb_import, e2e_web_mercator, e2e_photo_points, photo_points, e2e_street_diag: a wrong path → exit 1 (FAIL), not a skip');
  ok('e2e_web_mercator: only one of MERC_ZIP / MERC_GDB → exit 1');
  console.log('ALL OK')}
finally{fs.rmSync(tmp,{recursive:true,force:true})}
