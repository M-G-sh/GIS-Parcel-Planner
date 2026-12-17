'use strict';
/* Real data for the optional parts of the tests: local files given by environment variables, never part of the repository.

     realData(name, kind)       the path in the variable «name»: '' when it is not set (that part of the test is skipped);
                                the path when it is set and is of the right kind
     realDataList(name, kind)   the same for several paths in one variable, separated by «;»
     kind: 'gdb'  a File Geodatabase folder (holding a00000001.gdbtable)
           'file' an existing file (a .zip …)

   A variable that is set but names a missing path, an unmounted drive or the wrong kind of path (a parent folder instead of the
   .gdb …) stops the test with exit code 1 and says which variable and path: the part it asked for did not run, so it must show
   as FAIL, never as a skip. */
const fs=require('node:fs'),path=require('node:path');

const KINDS={
  gdb:{ok:p=>fs.existsSync(path.join(p,'a00000001.gdbtable')),what:'a File Geodatabase folder (.gdb holding a00000001.gdbtable)'},
  file:{ok:p=>{try{return fs.statSync(p).isFile()}catch(e){return false}},what:'an existing file'}};

function fail(name,p,what){
  console.error(`  ✗ ${name} is set but «${p}» is not ${what}.\n    The part of this test that uses it cannot run: fix the path (or the drive), or unset ${name} to skip that part.`);
  process.exit(1)}

function realData(name,kind){const K=KINDS[kind];if(!K)throw new Error('unknown kind '+kind);
  const p=(process.env[name]||'').trim();if(!p)return'';if(!K.ok(p))fail(name,p,K.what);return p}

function realDataList(name,kind){const K=KINDS[kind];if(!K)throw new Error('unknown kind '+kind);
  const list=(process.env[name]||'').split(';').map(s=>s.trim()).filter(Boolean);
  for(const p of list)if(!K.ok(p))fail(name,p,K.what);return list}

module.exports={realData,realDataList};
