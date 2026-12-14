// Chrome's service worker must serve every court and both sides of every jersey.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  const pg=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  pg.on('pageerror',err=>errors.push(err.message));pg.setDefaultTimeout(30000);pg.setDefaultNavigationTimeout(180000);
  // Hold one nonessential portrait so a fast localhost download cannot
  // finish between the two taps in the pause test.
  let resume;
  if(server){
   const gate=new Promise(resolve=>{resume=resolve});
   await pg.context().route('**/assets/q32.webp',async route=>{await gate;await route.continue()},{times:1})
  }
  await pg.goto(base);
  const bundle=base.startsWith('file:');
  if(!bundle){
   const manifest=require('node:fs').readFileSync(require.resolve('../bundle-version.js'),'utf8');
   const total=JSON.parse(manifest.match(/const FILES=(\[[\s\S]+?\]);/)[1]).length;
   const heads=await pg.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/\/h\d+\.webp/.test(e.name)).length);
   assert.ok(heads<=12,'Unselected roster pages loaded '+heads+' faces');
   if(await pg.evaluate(()=>offlineAction===installOffline)){
    await pg.tap('#settings');await pg.tap('#offlineNote');await pg.tap('#doneSettings')
   }
   if(!process.env.GAME_URL){
    // Leave mid-download, then reopen the game and resume from settings.
    await pg.tap('#settings');
    await pg.waitForFunction(()=>offlineNote.includes('tạm dừng'));
    await pg.tap('#offlineNote');
    await pg.waitForFunction(()=>packStopped&&offlineNote.includes('Tiếp tục'));
    const saved=await pg.evaluate(async()=>{
     const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('rim-clash:')));
     return (await cache.keys()).length
    });
    assert.ok(saved>20&&saved<total);
    resume();await pg.reload();
    await pg.waitForFunction(()=>packStopped&&offlineNote.includes('Tiếp tục tải '));
    const checkpoint=await pg.evaluate(()=>Number(offlineNote.match(/\d+/)[0]));
    assert.ok(checkpoint>=saved&&checkpoint<total);
    console.log('Paused with',saved,'files, restored',checkpoint,'on reload');
    await pg.tap('#settings');await pg.tap('#offlineNote');await pg.tap('#doneSettings')
   }
   await pg.waitForFunction(()=>navigator.serviceWorker.controller!==null&&offlineNote.includes('Đã có thể chơi đơn offline'),{},{timeout:process.env.GAME_URL?1800000:75000});
   const count=await pg.evaluate(async()=>{const list=await caches.keys();return (await (await caches.open(list.find(k=>k.startsWith('rim-clash:')))).keys()).length});
   assert.equal(count,total);
   console.log(count,'cached assets')
  }
  await pg.context().setOffline(true);
  await pg.reload({waitUntil:'load'});
  if(!bundle){
   await pg.waitForFunction(()=>offlineNote.includes('Đã có thể chơi đơn offline')&&!compactArt&&
    Array.from(document.querySelectorAll('.star img')).every(el=>!el.src.includes('/opening')&&el.naturalWidth));
   const result=await pg.evaluate(async()=>{
    const ranges=['bytes=0-1','bytes=-128','bytes=9999999-'];
    return Promise.all(ranges.map(async range=>{
     const r=await fetch('assets/music3.mp3',{headers:{Range:range}});
     return [r.status,(await r.arrayBuffer()).byteLength]
    }))
   });
   assert.deepEqual(result,[[206,2],[206,128],[416,0]])
  }
  const report=await pg.evaluate(async()=>{
   await Promise.all([document.fonts.ready,...Array.from(document.images,im=>im.decode())]);
   const kits=new Set(),courts=new Set();
   for(let i=0;i<stages.length;i++){
    changeMap(i);
    await getStage(i).decode();await document.querySelector('#mapPick img').decode();
    courts.add(getStage(i).getAttribute('src'))
   }
   for(let i=0;i<roster.length;i++){
    choices=[i,(i+1)%roster.length];refresh();
    await Promise.all(Array.from(document.querySelectorAll('.star img'),im=>im.decode()));
    for(const img of document.querySelectorAll('.star img'))kits.add(img.src);
    if(!roster[i].title||!roster[i].full||![roster[i].off,roster[i].def,roster[i].heat].every(m=>m.label&&m.description))throw Error('missing player details')
   }
   choices=[0,1];refresh();
   return [kits.size,courts.size,document.querySelectorAll('.pick').length]
  });
  assert.deepEqual(report,[77,9,10]);
  await pg.tap('#jukebox');await pg.tap('[data-track="9"]');
  await pg.waitForFunction(()=>Deck.info().playing&&Deck.info().active===9&&Sfx.audience);
  await pg.tap('.x');
  await pg.tap('#level');await pg.tap('[data-level="3"]');await pg.tap('#play');
  // Both CSS and the asynchronous image loader need the same icon sheet.
  await pg.waitForFunction(()=>!document.querySelector('#skill i svg,#heat i svg'));
  if(bundle)assert.ok(await pg.evaluate(async()=>{
   const icons=['skills','ultimate','heat'];
   return (await Promise.all(icons.map(controlPicture))).every(Boolean)&&
    icons.every(name=>getComputedStyle(document.documentElement).getPropertyValue('--art-'+name).includes(mediaUrl(name)))
  }));
  await pg.tap('#nextSpot');await pg.waitForFunction(()=>state.gym.spot===1);
  await pg.tap('#skill');await pg.waitForFunction(()=>state.stats[0].dunks+state.stats[0].dunkMisses===1);
  assert.equal(await pg.evaluate(()=>navigator.onLine),false);
  if(!bundle){
   const route=new URL('play.html?keys=1#backdown',base);
   await pg.goto(route.href,{waitUntil:'commit'});
   await pg.waitForFunction(()=>location.pathname.endsWith('/')&&document.querySelector('#post kbd')?.offsetWidth>0&&state.gym.lesson===2);
   assert.equal(await pg.textContent('#post kbd'),'L')
  }
  assert.deepEqual(errors,[]);
  console.log('Passed offline reload, 39 picks, 77 directional images, 9 venues, music and a signature dunk attempt')
 }finally{server?.close();await browser.close()}
})().catch(e=>{console.error(e);server?.close();process.exitCode=1});
