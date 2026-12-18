import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,symlinkSync,truncateSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const call=(...args)=>spawnSync(process.execPath,['bin/ordokind.mjs',...args],{encoding:'utf8'});
const audit=(d,...opts)=>call('skills','audit',d,'--json',...opts);
function fixture(t){
 const d=mkdtempSync(join(tmpdir(),'ordokind-'));
 t.after(()=>rmSync(d,{recursive:true,force:true}));
 return d;
}
function add(d,name){
 const p=join(d,name);mkdirSync(p,{recursive:true});writeFileSync(join(p,'SKILL.md'),'');return p;
}
test('sample',()=>{const r=audit('examples');assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).skills[0].csvFiles,1);});
test('8 GiB sparse CSV, largest, private and symlink ignored',t=>{
 const d=fixture(t),p=add(d,'big'),f=join(p,'big.CSV');
 writeFileSync(f,'');truncateSync(f,8*1024**3);
 add(p,'.private');add(p,'.git');symlinkSync(d,join(p,'loop'));
 const r=audit(d,'--top','1');assert.equal(r.status,1);
 const x=JSON.parse(r.stdout);assert.equal(x.skills.length,1);assert.equal(x.skills[0].csvBytes,8*1024**3);
 assert.equal(x.largest.length,1);assert.equal(x.largest[0].path,'big/big.CSV');assert.equal(x.skippedLinks,1);
});
test('nested skill counted once and duplicate folder flagged',t=>{
 const d=fixture(t);add(d,'a/Foo');const p=add(d,'a/Foo/foo');writeFileSync(join(p,'x'),'abc');
 const r=audit(d);assert.equal(r.status,1);const x=JSON.parse(r.stdout);assert.equal(x.skills[1].bytes,0);assert.equal(x.findings[0].type,'duplicate-folder');
});
test('exact threshold passes',t=>{
 const d=fixture(t);add(d,'a');truncateSync(join(d,'a/SKILL.md'),1024**2);
 assert.equal(audit(d,'--max-mib','1').status,0);
});
test('empty and invalid arguments',t=>{
 assert.equal(audit(fixture(t)).status,2);assert.equal(audit('examples','--top','0').status,2);
 assert.equal(audit('examples','--bad').status,2);assert.equal(audit('examples/missing').status,2);
});
test('help and version',()=>{assert.equal(call('--help').status,0);assert.equal(call('--version').stdout.trim(),'0.1.0');});
