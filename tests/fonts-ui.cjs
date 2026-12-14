'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const server=process.env.GAME_URL?null:require('./preview.cjs');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [width,height] of [[1366,768],[844,390],[390,844],[568,265]]){
   const pg=await browser.newPage({viewport:{width,height},hasTouch:width<1000,serviceWorkers:'block'});
   const errors=[];pg.on('pageerror',e=>errors.push(e.message));
   await pg.goto(base);await pg.waitForFunction(()=>!document.getElementById('opening'));
   const loaded=await pg.evaluate(async()=>{
    const faces=await document.fonts.load('italic 700 18px "Rim Caption"','Đạt mục tiêu trước — Đặng Thị Bích');
    return faces.length===1&&faces[0].status==='loaded'
   });
   assert.equal(loaded,true,'Caption face not loaded');
   await pg.evaluate(()=>{start();paused=true;countdown=0;state.score[1]=12;state.winner=1;finish()});
   await pg.waitForSelector('#recap .podium b');
   await pg.evaluate(()=>document.fonts.ready);
   const cdp=await pg.context().newCDPSession(pg);
   await cdp.send('DOM.enable');await cdp.send('CSS.enable');
   const {root}=await cdp.send('DOM.getDocument');
   const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.podium small'});
   const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
   assert.ok(fonts.length===1&&fonts[0].isCustomFont&&/Arimo/i.test(fonts[0].familyName),JSON.stringify(fonts));
   const style=await pg.evaluate(()=>{
    const title=document.querySelector('.podium b'),caption=document.querySelector('.podium small'),stats=document.querySelector('.figures b'),p=caption.parentElement;
    return {title:getComputedStyle(title).fontFamily,titleStroke:getComputedStyle(title).webkitTextStrokeWidth,titleStyle:getComputedStyle(title).fontStyle,caption:getComputedStyle(caption).fontFamily,stats:getComputedStyle(stats).fontFamily,transform:getComputedStyle(p).transform,captionFits:caption.scrollWidth<=caption.clientWidth+2&&caption.scrollHeight<=caption.clientHeight+2};
   });
   assert.match(style.title,/Segoe UI/);assert.doesNotMatch(style.title,/Rim Caption/);
   assert.equal(style.titleStyle,'normal');assert.ok(parseFloat(style.titleStroke)>0);
   assert.match(style.caption,/Rim Caption/);assert.match(style.stats,/Impact/);
   assert.notEqual(style.transform,'none');assert.ok(style.captionFits,JSON.stringify(style));
   const insets=await pg.evaluate(()=>{
    const bad=[];
    for(const selector of ['#recap .figures>div','#recap #again','#recap #out']){
     for(const el of document.querySelectorAll(selector)){
      const css=getComputedStyle(el),label=el.querySelector('.figureLabel')||el;
      const min=Math.min(parseFloat(css.paddingLeft),parseFloat(css.paddingRight));
      if(min<4||label.scrollWidth>label.clientWidth+2||el.scrollHeight>el.clientHeight+2)bad.push([selector,min,label.scrollWidth,label.clientWidth,el.scrollHeight,el.clientHeight]);
     }
    }
    return bad
   });
   assert.deepEqual(insets,[],width+'x'+height+' result label safe area');
   assert.deepEqual(errors,[]);
   await pg.close();
  }
  console.log('Complete caption glyphs and preserved title/display styles: four viewports');
 }finally{await browser.close();server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server?.close()});
