'use strict';
// Every replay must score, block, take the ball or get the board by playing
// normal inputs. A skill label alone isn't a demonstration.
const assert=require('node:assert/strict');
for(const file of ['players','motion','signatures','hoops','ai','showcase'])require('../src/'+file+'.js');
for(const u of Players)for(const defend of [false,true]){
 const take=Showcase.sequence(u.id,defend);
 let result;
 const expected=!defend?'basket':Signatures.defense.cut[u.def.style]?'steal':Signatures.defense.box[u.def.style]?'board':'block';
 for(let t=0;t<190;t++){
  result=take.tick();
  if(result.outcome)break
 }
 assert.ok(result.skill>0&&result.skill<result.impact,u.title+' skill missing');
 assert.equal(result.outcome,expected,u.title)
}
console.log('Both moves for each of',Players.length,'forms produced the intended play.');
const {chromium}=require('playwright');
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function verify(){
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  for(const [width,height,touch] of [[844,390,true],[568,265,true],[1280,720,false]]){
   const pg=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,serviceWorkers:'block'});
   const press=sel=>touch?pg.tap(sel):pg.click(sel);
   const snap=async name=>{
    if(process.env.PICS)await pg.screenshot({path:'.check/hoops/'+name+width+'.jpg',type:'jpeg',quality:92})
   };
   pg.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   await pg.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
   await pg.goto(process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/');
   const fits=async()=>pg.evaluate(()=>{
    const modal=document.querySelector('#modal');
    return modal.scrollWidth<=modal.clientWidth+1&&modal.scrollHeight<=modal.clientHeight+1&&
     Array.from(document.querySelectorAll('#sheet .buttons button')).every(btn=>btn.scrollWidth<=btn.clientWidth+1)
   });
   await press('.plate:not(.right) .moves');await snap('props');
   assert.ok(await fits(),'profile '+width);
   await press('#watchPlay');
   await pg.waitForSelector('#demoCourt');
   await press('#cinema');await snap('film');
   assert.equal(await pg.getAttribute('#cinema','aria-label'),'Tiếp tục minh họa');
   assert.ok(await fits(),'demo '+width);
   await press('#slowPlay');await press('#cinema');
   await pg.waitForFunction(()=>document.querySelector('#cinema b')?.textContent.includes('Chạm'));
   await snap('playing');
   await pg.waitForSelector('[aria-label="Phát lại minh họa"]');
   assert.match(await pg.textContent('#cinema b'),/Trúng/);
   await press('#nextPlay');
   await pg.waitForSelector('[aria-label="Phát lại minh họa"]');
   await snap('stopped');
   assert.match(await pg.textContent('#cinema b'),/Chắn/);
   assert.ok(await pg.evaluate(()=>!playing&&!state&&choices[0]===0&&choices[1]===1));
   await press('#cinema');
   await press('#backPlay');
   await press('#watchPlay');await press('#nextPlay');await press('#myTurn');
   await pg.waitForFunction(()=>state?.gym.lesson===3&&playing&&!modal.open);
   assert.ok(await pg.evaluate(()=>previewCleanup===null&&!drawing));
   await press('#pause');await press('#quit');
   await pg.waitForFunction(()=>!playing);
   await press('[data-id="7"]');await press('.plate:not(.right) .moves');
   await press('#watchPlay');await press('#myTurn');
   await pg.waitForFunction(()=>playing&&state?.p[0].id===7&&state.gym.spot===4);
   assert.equal(await pg.evaluate(()=>state.gym.lesson),0);
   await pg.close();
   console.log(width+' x '+height,'replay, half speed, defense and matching practice passed.')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close();server?.close()}
}
verify().catch(err=>{server?.close();console.error(err);process.exitCode=1});
