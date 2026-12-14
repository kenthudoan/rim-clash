'use strict';
// Exercise the real install and room handshake. Optionally pass a checked-out
// 2.x release directory to use its original page and service worker.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright');
const {PeerServer}=require('peer');
const root=path.resolve(__dirname,'..'),previous=process.argv[2];
const current=require('../version.json').build;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
 '.svg':'image/svg+xml','.ttf':'font/ttf','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png',
 '.json':'application/json','.webmanifest':'application/manifest+json'};
const vintage={
 'index.html':`<title>2.x</title><script>navigator.serviceWorker.register('sw.js')</script>`,
 'play.html':'<title>2.x</title>',
 'sw.js':`
 const root=self.registration.scope, key='rim-clash:'+root+':old';
 oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['index.html','play.html'])));
 onactivate=e=>e.waitUntil(clients.claim());
 onfetch=e=>{
   const url=e.request.url.split('?')[0];
   if([root,root+'index.html',root+'play.html'].includes(url))
    e.respondWith(caches.match(url===root?root+'index.html':url))
 }`
};
let live=false,broken=false,retries=0;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const name=url.pathname.replace(/^\/rim-clash\//,'')||'index.html';
 const fail=()=>{res.writeHead(404);res.end()};
 if(!/^(?:(?:assets|vendor|src)\/)?[\w-]+(?:\.min)?\.\w+$/.test(name))return fail();
 function send(bytes){
  res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'text/plain',
    'Cache-Control':live?'no-store':'public,max-age=86400'});res.end(bytes)
 }
 if(!live&&!previous)return Object.hasOwn(vintage,name)?send(vintage[name]):fail();
 if(live&&name==='src/teams.js'){
  if(broken||!url.search)return send('// stale deployment');
  if(url.searchParams.get('rr')===current)retries++
 }
 fs.readFile(path.join(live?root:previous,name),(error,data)=>error?fail():send(data))
});
async function run(){
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port+'/rim-clash/';
 const signal=await new Promise(resolve=>PeerServer({host:'127.0.0.1',port:0,path:'/'},resolve));
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  const phone=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
  await phone.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  const old=await phone.newPage(),guest=await phone.newPage();
  const host=await browser.newPage({serviceWorkers:'block'});
  for(const pg of [old,guest,host])pg.on('pageerror',e=>errors.push(e.message));
  await old.goto(base);
  await old.waitForFunction(()=>!!navigator.serviceWorker.controller);
  if(previous){
   await old.waitForFunction(()=>offlineNote.includes('Đã có thể chơi đơn offline'));
   await old.tap('#play');await old.waitForFunction(()=>playing)
  }
  const initial=await old.evaluate(()=>performance.timeOrigin);
  live=true;
  if(!previous){
   await guest.goto(base+'?rr='+current);
   assert.equal(await guest.title(),'2.x','a query alone cannot escape the old cache');
   broken=true;
   await guest.goto(base+'start.html#room=123456',{waitUntil:'commit'});
   await guest.waitForSelector('#options:not([hidden])');
   assert.match(await guest.textContent('#notice'),/kiểm tra/);
   assert.ok(await old.evaluate(async()=>!!await caches.match('./index.html')));
   assert.ok(await old.evaluate(()=>navigator.serviceWorker.controller.scriptURL.endsWith('/sw.js')));
   broken=false
  }
  const inject=pg=>pg.evaluate(port=>{
   const open=Rooms.open;
   Rooms.open=args=>open({...args,peerOptions:{host:'127.0.0.1',port,secure:false,config:{iceServers:[]}}})
  },signal.address().port);
  // A suspended tab may hold old code even after its caches have updated.
  await host.goto(base);
  await host.evaluate(()=>{Rooms.revision='3.0.0-000000000000';checkedAt=0});
  await host.click('#online');await host.fill('#number','123456');await host.click('#join');
  await host.waitForURL(u=>u.searchParams.get('rr')===current&&u.pathname==='/rim-clash/');
  assert.equal(await host.inputValue('#number'),'123456');
  await host.click('.x');await inject(host);
  await host.click('#online');await host.click('#create');
  await host.waitForFunction(()=>/^\d{6}$/.test(code)||document.querySelector('#hint'));
  assert.match(await host.evaluate(()=>code),/^\d{6}$/,await host.innerText('#sheet'));
  const invite=await host.evaluate(()=>invitation());
  assert.equal(new URL(invite).pathname,'/rim-clash/start.html');
  await guest.goto(invite,{waitUntil:'commit'});
  await guest.waitForSelector('#number');
  assert.equal(await guest.inputValue('#number'),new URL(invite).hash.slice(6));
  assert.equal(await guest.evaluate(()=>Rooms.revision),current);
  assert.equal(await old.evaluate(()=>performance.timeOrigin),initial);
  if(previous)assert.ok(await old.evaluate(()=>playing));
  assert.ok(retries>0,'stale asset must be retried using the current build');
  await inject(guest);await guest.tap('#join');
  const both=fn=>Promise.all([host,guest].map(fn));
  await both(pg=>pg.waitForFunction(()=>linked&&roundtrip>0));
  await guest.tap('#play');await host.waitForFunction(()=>ready[1]);await host.click('#play');
  await both(pg=>pg.waitForFunction(()=>playing&&state.frame>5));
  assert.deepEqual(await both(pg=>pg.evaluate(()=>Rooms.revision)),[current,current]);
  await guest.evaluate(async()=>{
   const original=Rooms.revision;
   Rooms.revision='3.0.0-000000000000';
   try{if(await checkRelease())throw Error('Midmatch reload')}finally{Rooms.revision=original}
  });
  assert.deepEqual(errors,[]);
  console.log('Mobile cache upgraded to',current,'with old tab preserved. Desktop + mobile WebRTC match started.')
 }finally{await browser.close();server.close();signal.close()}
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
