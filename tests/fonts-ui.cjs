'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const server=process.env.GAME_URL?null:require('./preview.cjs');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-rush/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [width,height] of [[1366,768],[844,390],[390,844],[568,265]]){
   const pg=await browser.newPage({viewport:{width,height},hasTouch:width<1000,serviceWorkers:'block'});
   const errors=[];pg.on('pageerror',e=>errors.push(e.message));
   await pg.goto(base);await pg.waitForFunction(()=>!document.getElementById('opening'));
   const loaded=await pg.evaluate(async()=>{
    const sample='Đặng Thị Bích — Thất bại, Chiến thắng, Tôi, Bạn';
    return (await Promise.all(['500','700','900','italic 700','italic 900'].map(w=>document.fonts.load(w+' 18px "Rim Barlow"',sample)))).every(f=>f.length&&f.every(face=>face.status==='loaded'))
   });
   assert.equal(loaded,true,'Vietnamese faces not loaded');
   // Exercise the actual result popup using the normal end-of-match handler.
   await pg.evaluate(()=>{start();paused=true;countdown=0;state.score[1]=12;state.winner=1;finish()});
   await pg.waitForSelector('#recap .podium b');
   const cdp=await pg.context().newCDPSession(pg);
   await cdp.send('DOM.enable');await cdp.send('CSS.enable');
   const {root}=await cdp.send('DOM.getDocument');
   for(const selector of ['.podium small','.podium b','.podium span','.survivors em','.figures>div','#again','#out']){
    const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
    assert.ok(nodeId,selector);
    const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
    assert.ok(fonts.length&&fonts.every(f=>f.isCustomFont&&/Barlow/i.test(f.familyName)),selector+' '+JSON.stringify(fonts));
   }
   const fit=await pg.evaluate(()=>{
    const errors=[];
    for(const selector of ['.podium>div','.podium small','.podium b','.survivors','.figures','#again','#out']){
     const e=document.querySelector(selector);
     if(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)errors.push(selector)
    }
    return errors
   });
   assert.deepEqual(fit,[],width+'x'+height+' result text');
   assert.deepEqual(errors,[]);
   await pg.close();
  }
  console.log('Vietnamese font loading, rendered glyph families and result geometry: four viewports');
 }finally{await browser.close();server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server?.close()});
