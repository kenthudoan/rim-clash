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

test('Official Vietnamese Pages, offline update links and room identity stay independent',()=>{
 const official='https://kenthudoan.github.io/rim-rush/';
 const index=read('index.html'),md=read('README.md'),rooms=read('src/rooms.js');
 const legacyHost=/bstyyd\.github\.io/i;
 const runtime=['index.html','start.html','play.html','manifest.webmanifest','style.css','battle.css','README.md',...fs.readdirSync(path.join(root,'src')).filter(x=>x.endsWith('.js')).map(x=>'src/'+x)];
 for(const f of runtime)assert.doesNotMatch(read(f),legacyHost,f);
 assert.ok(md.includes(official+'start.html'));
 assert.match(md,/git clone -b main --single-branch/);
 assert.match(rooms,/const namespace = 'rimrush-vi-kenthudoan-v2-';/);
 assert.match(rooms,/const label = 'rimrush-vi-kenthudoan-game-v2';/);
 assert.deepEqual(fs.readdirSync(root).filter(x=>x.endsWith('.cmd')),['MoPhong-WiFi.cmd']);
 assert.match(read('MoPhong-WiFi.cmd'),/node tools\\lan\.cjs --wifi --show/);
 assert.match(read('.github/workflows/vi-check.yml'),/push:\s*branches: \[main\]/);
 const source=index.slice(index.indexOf('function updateLink('),index.indexOf('let releaseProbe,checkedAt=0;'));
 const vm=require('node:vm'),build=JSON.parse(read('version.json')).build;
 for(const [href,base] of [['file:///C:/Rim-Rush-VI.html',official],[official+'?keys=1',official],['http://127.0.0.1:38177/rim-rush/', 'http://127.0.0.1:38177/rim-rush/']]){
  const link=vm.runInNewContext(source+"\nupdateLink('123456')",{URL,location:new URL(href),Rooms:{revision:build}});
  const expected=new URL('start.html',base);expected.searchParams.set('rr',build);expected.hash='room=123456';
  assert.equal(link,expected.href)
 }
});
