'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
require('../src/players');
test('Vietnamese runtime and launcher contain no untranslated Han text',()=>{
 const files=['index.html','start.html','play.html','manifest.webmanifest','style.css','battle.css',...fs.readdirSync(path.join(root,'src')).filter(x=>x.endsWith('.js')).map(x=>'src/'+x)];
 for(const f of files)assert.doesNotMatch(read(f),/\p{Script=Han}/u,f);
 for(const f of ['index.html','start.html','play.html'])assert.match(read(f),/<html lang="vi">/,f);
 assert.equal(JSON.parse(read('manifest.webmanifest')).lang,'vi');
});
test('All 39 profiles retain IDs, localized gameplay data and immutable skills',()=>{
 assert.equal(Players.length,39);
 for(const [i,p] of Players.entries()){
  assert.equal(p.id,i);
  for(const v of [p.name,p.full,p.team,p.role,p.passive,p.tip,p.off.label,p.off.description,p.def.label,p.def.description,p.heat.label,p.heat.description]){
   assert.ok(typeof v==='string'&&v.trim(),String(i));
   assert.doesNotMatch(v,/\p{Script=Han}|\uFFFD/u);
  }
  assert.ok(p.off.cd>0&&p.def.cd>0&&Object.isFrozen(p.off)&&Object.isFrozen(p.def));
  assert.match(p.tip+p.off.description+p.def.description+p.heat.description,/[À-ỹ]/u);
 }
 assert.deepEqual(Players.filter(p=>p.mask).map(p=>p.id),[10,11]);
});
