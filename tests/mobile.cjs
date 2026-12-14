// Headless Chrome touch events exercise both native landscape and the rotated fallback.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function test(){
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  for(const [width,height] of [[844,390],[390,844],[667,320],[360,740],[915,412],[1024,768],[568,265],[740,280],[812,375],[800,360]]){
   const pg=await browser.newPage({isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',viewport:{width,height},deviceScaleFactor:1});
   pg.on('pageerror',e=>errors.push(e.message));pg.setDefaultTimeout(20000);
   await pg.goto(base,{timeout:42000});
   await pg.evaluate(()=>{Object.defineProperty(document,'fullscreenEnabled',{value:false})});
   const check=async selector=>{
    const r=await pg.locator(selector).boundingBox();
    assert.ok(r&&r.x>=-.5&&r.y>=-.5&&r.x+r.width<=width+1&&r.y+r.height<=height+1,selector+' off screen '+JSON.stringify(r));return r
   };
   await check('#play');await check('#online');await check('.pick:last-child');await check('#mapPick');
   await pg.tap('#mapPick');await check('#randomMap');await check('[data-stage="8"]');await pg.tap('[data-stage="8"]');
   await pg.tap('#next');await pg.tap('[data-id="10"]');await pg.tap('#rival');await pg.tap('[data-id="2"]');
   assert.deepEqual(await pg.evaluate(()=>[stage,...choices]),[8,10,2]);
   await pg.tap('#level');await check('[data-level="3"]');await pg.tap('[data-level="3"]');
   await pg.tap('#play');await pg.waitForFunction(()=>playing&&state?.frame>0);
   const js=await check('#joystick'),shoot=await check('#shoot');
   // No caption over the court. The compact glyphs keep their original hit areas.
   assert.equal(await pg.textContent('#joystick'),'');
   assert.deepEqual(await pg.locator('#pace button').evaluateAll(buttons=>buttons.map(b=>
    [b.getAttribute('aria-label'),b.textContent.trim(),!!b.querySelector('svg')])),
    [['Đi bộ','',true],['Tự động','',true],['Bứt tốc','',true]]);
   for(const mode of ['walk','auto','sprint']){
    const r=await check('[data-pace="'+mode+'"]');
    assert.ok(Math.min(r.width,r.height)>=27.9&&Math.max(r.width,r.height)>=37.9)
   }
   for(const key of ['burst','rush','skill','heat'])await check('#'+key);
   const cd=await pg.context().newCDPSession(pg);
   const touch=(type,touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
   const center=(b,id)=>({x:b.x+b.width/2,y:b.y+b.height/2,id});
   const pos=center(js,1),tap=center(shoot,2);
   await touch('touchStart',[pos]);
   const right=width>height?'x':'y',depth=width>height?'y':'x';
   pos[right]+=js.width*.34;
   await touch('touchMove',[pos]);
   await pg.waitForFunction(()=>controls.stick.x>.85&&Math.abs(controls.stick.y)<.1&&state.p[0].x>890);
   await touch('touchStart',[pos,tap]);
   await pg.waitForFunction(()=>Hoops.meter(state,0)&&controls.stick.x>.8);
   // Moving the shooting thumb off the button must not drop its pointer capture.
   tap[right]-=1.8*shoot.width;
   await touch('touchMove',[pos,tap]);
   assert.equal(await pg.locator('#shoot').evaluate(b=>b.classList.contains('press')),true);
   await touch('touchEnd',[]);
   await pg.waitForFunction(()=>controls.stick.x===0&&!document.querySelector('.press'));
   await pg.waitForFunction(()=>state.stats[0].shots>=1);
   await pg.tap('#repeat');
   const blank=width>height?{x:width*.31,y:height*.65,id:3}:{x:width*.35,y:height*.31,id:3};
   await touch('touchStart',[blank]);
   assert.equal(await pg.evaluate(()=>joystick.classList.contains('dragging')||controls.stick.x!==0),false);
   await touch('touchEnd',[]);
   await pg.tap('#post');
   await pg.waitForFunction(()=>/^Quay lưng [1-3]s$/.test(document.querySelector('.team .fuel span').textContent));
   assert.equal(await pg.textContent('#joystick'),'');
   await pg.tap('#repeat');await pg.waitForFunction(()=>!state.p[0].post);
   for(const gear of ['walk','sprint','auto']){
    await pg.tap('[data-pace="'+gear+'"]');
    const chosen='#pace button[aria-pressed=true]';
    assert.equal(await pg.locator(chosen).getAttribute('data-pace'),gear);
    const move=center(js,3);move[depth]+=(width>height?1:-1)*js.width*(gear==='walk'?.49:.34);
    await touch('touchStart',[move]);
    await pg.waitForFunction(()=>controls.stick.y>.8&&Math.abs(controls.stick.x)<.15);
    assert.equal(await pg.locator('#joystick').evaluate(el=>el.classList.contains('boost')),gear==='sprint');
    assert.equal(await pg.evaluate(()=>joystick.style.transform),'');
    if(gear==='auto')await pg.waitForFunction(()=>+getComputedStyle(document.querySelector('#pace [aria-pressed=true] svg')).opacity<.6);
    assert.deepEqual(await pg.locator('#joystick').boundingBox(),js);
    await touch('touchCancel',[]);await pg.waitForFunction(()=>controls.stick.y===0)
   }
   await pg.tap('#pause');await pg.waitForFunction(()=>paused);
   await pg.waitForFunction(()=>+getComputedStyle(document.querySelector('#pace [aria-pressed=true] svg')).opacity===1);
   await check('#resume');await check('#padSize');await pg.tap('#padSize');
   assert.ok((await check('#shoot')).width>shoot.width);
   for(const k of ['burst','rush','skill','heat','joystick'])await check('#'+k);
   await pg.tap('#padSize');assert.ok((await check('#shoot')).width<shoot.width);
   await pg.tap('#padSize');assert.equal((await check('#shoot')).width,shoot.width);
   await pg.tap('#quit');await pg.waitForFunction(()=>!playing);
   await pg.tap('#online');await check('#join');await check('#digits button:last-child');
   for(const n of '123456')await pg.tap('#digits button:nth-child('+n+')');
   assert.equal(await pg.inputValue('#number'),'123456');
   await pg.tap('#digits button:last-child');await pg.tap('#digits button:nth-child(11)');
   assert.equal(await pg.inputValue('#number'),'123450');
   await pg.tap('#digits button:nth-child(10)');assert.equal(await pg.inputValue('#number'),'');await pg.tap('.x');
   await pg.tap('#play');await pg.waitForFunction(()=>training()&&state.frame>1&&state.p[0].energy===100);
   await pg.tap('#nextSpot');await pg.waitForFunction(()=>state.gym.spot===1);
   await pg.tap('#heat');await pg.waitForFunction(()=>state.p[0].hot>0);
   await pg.tap('#skill');await pg.waitForFunction(()=>state.stats[0].dunks+state.stats[0].dunkMisses===1);
   await pg.tap('#pause');await check('#quit');await pg.tap('[data-spot="2"]');
   await pg.waitForFunction(()=>!paused&&state.gym.spot===2);
   await pg.tap('#rush');await pg.waitForFunction(()=>state.stats[0].dunks+state.stats[0].dunkMisses===2);
   await pg.tap('#pause');await pg.tap('#newStats');await pg.waitForFunction(()=>!paused&&state.stats[0].dunks===0);
   await pg.tap('#pause');await pg.tap('#quit');await pg.waitForFunction(()=>!playing);
   assert.equal(await pg.evaluate(()=>document.querySelector('#modal').open),false);
   console.log(width+'x'+height,'passed touch, joystick, skill, practice, keypad, map, pause and lobby');
   await pg.close()
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close();server?.close()}
}
test().catch(e=>{console.error(e);server?.close();process.exitCode=1});
