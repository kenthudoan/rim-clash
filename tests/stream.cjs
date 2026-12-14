// Drop individual WebP requests in a real browser. On a slow mobile network
// the correct player and court must recover without reopening a room.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const server=require('./preview.cjs');
async function verify(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const pg=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const errors=[],attempts={};
  pg.on('pageerror',e=>errors.push(e.message));
  await pg.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
  const fail={opening0:1,h0:1,c0:1,picks0:1,miniskills:2,court8:2,c3:1,h9:99};
  await pg.route(/\.webp(\?.*)?$/,route=>{
   const u=new URL(route.request().url());
   const key=u.pathname.split('/').pop().split('.')[0];
   const n=Number(u.searchParams.get('artTry')||0);
   (attempts[key]??=[]).push(n);
   if(n<(fail[key]||0))return route.abort('connectionreset');
   return route.continue()
  });
  await pg.goto('http://127.0.0.1:38177/rim-clash/');
  await pg.waitForFunction(()=>document.querySelectorAll('.pick').length===10);
  const ok=await pg.evaluate(async()=>{
   const failed=faceAt(9).ready;
   const icons=controlPicture('skills');
   const court=getStage(8).ready;
   changeMap(3);
   await new Promise(resolve=>setTimeout(resolve,155));
   changeMap(8);
   const [noMore,pad,loaded,head,sheet]=await Promise.all([failed,icons,court,faceAt(0).ready,stripAt(0).ready]);
   return {noMore,pad,loaded,head,sheet,stage,src:document.querySelector('#mapPick img').getAttribute('src'),
    face:document.querySelector('.star img').naturalWidth>0,
    icon:document.documentElement.style.getPropertyValue('--art-skills').includes('artTry=2'),
    roster:getComputedStyle(document.querySelector('.thumb')).backgroundImage.includes('artTry=1')}
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(ok,{noMore:false,pad:true,loaded:true,head:true,sheet:true,stage:8,src:'assets/c8.webp',face:true,icon:true,roster:true});
  assert.deepEqual(attempts.h9,[0,1,2,3]);
  assert.deepEqual(attempts.court8,[0,1,2]);
  assert.ok(attempts.opening0.includes(1));
  console.log('Recovered player, portrait strip, controls and court. Stale and excessive retries blocked.')
 }finally{await browser.close();server.close()}
}
verify().catch(e=>{server.close();console.error(e);process.exitCode=1});
