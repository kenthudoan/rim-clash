'use strict';
// Verify the critical path against a slow, metered first visit. High resolution
// downloads must not stand between opening the link and playing the first shot.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const http=require('node:http'),path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib');
const mime={'.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.js':'text/javascript','.html':'text/html; charset=utf-8','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const f=req.url.split('?')[0].replace(/^\/rim-clash\//,'')||'index.html';
 if(!/^(?:[\w-]+\.(?:webmanifest|js|html|css|json)|(?:assets|vendor|src)\/[\w.-]+)$/.test(f)){res.writeHead(404);return res.end()}
 fs.readFile(path.join(__dirname,'..',f),(err,data)=>{
  if(err){res.writeHead(404);return res.end()}
  const ext=path.extname(f),headers={'Content-Type':mime[ext],'Cache-Control':'public,max-age=60'};
  if(!['.mp3','.png','.webp'].includes(ext)){data=zlib.gzipSync(data);headers['Content-Encoding']='gzip'}
  res.writeHead(200,headers);res.end(data)
 })
});
async function verify(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url=process.env.GAME_URL||'http://127.0.0.1:'+server.address().port+'/rim-clash/';
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  const pg=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:1.5,viewport:{width:844,height:390}});
  pg.setDefaultTimeout(120000);
  const client=await pg.context().newCDPSession(pg);
  const snap=async k=>{if(process.env.PICS)await pg.screenshot({scale:'css',path:path.resolve('.check/hoops/boot-'+k+'.png')})};
  await pg.addInitScript(()=>{
   Object.defineProperty(navigator,'connection',{value:{saveData:true}});
   Object.defineProperty(document,'fullscreenEnabled',{value:false})
  });
  pg.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  if(!process.env.GAME_URL){
   await client.send('Network.enable');
   await client.send('Network.emulateNetworkConditions',{offline:false,latency:220,downloadThroughput:48*1024,uploadThroughput:120*1024});
  }
  const begin=Date.now();
  await pg.goto(url,{waitUntil:'commit'});
  if(process.env.PICS){
   await pg.waitForSelector('#opening',{timeout:9000}).catch(()=>{});await pg.waitForTimeout(1200);await snap('progress')
  }
  await pg.waitForFunction(()=>!document.querySelector('#opening')&&document.querySelectorAll('.pick').length===10);
  const playable=Date.now()-begin;
  await pg.waitForLoadState('load');
  await pg.waitForFunction(()=>document.querySelectorAll('.thumb').length===10&&document.querySelectorAll('.star img').length===2&&Array.from(document.images).every(el=>el.complete&&el.naturalWidth));
  const report=await pg.evaluate(()=>{const entries=performance.getEntriesByType('resource');return {
   bytes:entries.filter(e=>!e.name.endsWith('.ttf')).reduce((t,e)=>t+e.encodedBodySize,0),
   fontBytes:entries.filter(e=>e.name.endsWith('.ttf')).reduce((t,e)=>t+e.encodedBodySize,0),
   requested:entries.filter(e=>e.name.includes('/assets/')).map(e=>e.name.split('/').pop()),
   slow:slowLink(),manual:typeof offlineAction==='function'
  }});
  console.log('Playable',playable,'ms, painted after',Date.now()-begin,'ms',report);
  assert.ok(report.bytes<340000,report.bytes); // Existing non-font budget stays intact.
  assert.ok(report.fontBytes<700000,report.fontBytes); // Fonts are demand-loaded, not a mandatory boot gate.
  assert.ok(report.requested.includes('picks0.webp'));assert.ok(!report.requested.some(f=>/^(court|[pq]\d)/.test(f)));
  assert.equal(report.manual,true);
  await snap('lobby');
  await pg.tap('#settings');await snap('settings');await pg.tap('#doneSettings');
  await pg.evaluate(()=>{
   const paint=CanvasRenderingContext2D.prototype.drawImage;
   window.skyline=0;window.incomplete=0;
   CanvasRenderingContext2D.prototype.drawImage=function(im,...args){
    if(im instanceof HTMLImageElement&&this.canvas.id==='court'){
     if(!im.complete)window.incomplete++;
     if(im.src.endsWith('c0.webp')||im.src.endsWith('court.webp'))window.skyline++
    }
    return paint.call(this,im,...args)
   }
  });
  // Delay the first PeerJS request. Cancel once before it completes.
  assert.equal(await pg.evaluate(()=>!!window.Peer),false);
  await pg.route('**/vendor/peerjs.min.js',async r=>{await new Promise(resolve=>setTimeout(resolve,650));await r.continue()},{times:1});
  await pg.tap('#online');await pg.tap('#create');await pg.tap('#cancel');
  await pg.waitForFunction(()=>!!window.Peer);
  assert.ok(await pg.evaluate(()=>!linked&&!conn&&!modal.open&&!playing),'Cancelled join took effect later');
  await pg.tap('#level');await pg.tap('[data-level="3"]');await pg.tap('#play');
  await pg.tap('#nextSpot');await pg.waitForFunction(()=>state.gym.spot===1);
  await pg.tap('#skill');await pg.waitForFunction(()=>state.stats[0].dunks+state.stats[0].dunkMisses===1);
  await pg.waitForTimeout(320);await snap('dunk');
  assert.ok(await pg.evaluate(()=>window.skyline>20&&window.incomplete===0),'Court or head lost during streaming');
  await pg.tap('#pause');await pg.tap('#quit');
  for(let i=1;i<4;i++){
   await pg.tap('#next');await pg.waitForFunction(i=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('picks'+i+'.webp')),i);
   await snap('picks'+i)
  }
  await pg.tap('#settings');await pg.tap('#quality');await pg.tap('#quality');await pg.tap('#doneSettings');
  await pg.tap('#play');await pg.waitForFunction(()=>!compactArt&&getStage(stage).naturalWidth>1000);
  assert.deepEqual(errors,[]);console.log('Metered launch, close-range finish, all four thumbnail strips and HD transition passed')
 }finally{await browser.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
