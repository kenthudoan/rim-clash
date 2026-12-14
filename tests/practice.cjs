// Browser tests for timed shooting, individual drills, adaptive quality, and a rack finish.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function verify(){
 const safari=process.argv.includes('--webkit');
 const browser=await(safari?webkit.launch():chromium.launch({channel:'chrome'}));
 const errors=[];
 try{
  const pg=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390},deviceScaleFactor:safari?1.5:2,serviceWorkers:'block'});
  pg.setDefaultTimeout(25000);
  pg.on('pageerror',e=>errors.push(e.message));
  await pg.goto(url);
  await pg.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await pg.tap('#next');await pg.tap('[data-id="13"]');await pg.tap('#help');await pg.tap('#tryNow');
  await pg.waitForFunction(()=>playing&&state.mode==='gym'&&state.p[0].id===13);
  await pg.tap('#shoot');
  await pg.waitForFunction(()=>state.stats[0].shots>0&&state.release?.mark==='Chạm ném');
  await pg.tap('#repeat');
  await pg.keyboard.down('Space');await pg.waitForFunction(()=>Hoops.meter(state,0)?.progress>.22);
  await pg.keyboard.up('Space');await pg.waitForFunction(()=>state.stats[0].shots===2);
  await pg.tap('#nextSpot');await pg.waitForFunction(()=>state.gym.spot===1);
  await pg.tap('#partner');await pg.tap('#partner');
  await pg.waitForFunction(()=>state.gym.partner===2&&state.owner===1);
  await pg.waitForFunction(()=>state.stats[1].shots>0);
  await pg.tap('#pause');await pg.tap('#newStats');
  await pg.waitForFunction(()=>playing&&!paused&&!state.stats[0].shots&&state.gym.partner===2);
  await pg.tap('#pause');await pg.tap('#free');
  await pg.waitForFunction(()=>!paused&&state.gym.free);
  await pg.tap('#pause');await pg.tap('#quit');
  await pg.waitForFunction(()=>!playing);
  await pg.tap('#shootout');await pg.waitForFunction(()=>state.mode==='rack'&&!countdown);
  assert.equal(await pg.locator('#joystick').isVisible(),false);
  assert.equal(await pg.locator('#pad button:visible').count(),1);
  await pg.tap('#shoot');await pg.waitForFunction(()=>state.rack.index===1);
  const check=await pg.evaluate(()=>{
   // Force several quality changes. A resize that clears the canvas after paint
   // will leave all sampled pixels at zero on at least one of these frames.
   const canvas=document.querySelector('#court'),ctx=canvas.getContext('2d');
   Renderer.tune('high');Renderer.tune('auto');
   let blank=0,ratios=[];
   for(let i=0;i<63;i++){
    Renderer.paint(state,28,0);
    ratios.push(Renderer.metrics().ratio);
    const row=ctx.getImageData(0,Math.floor(canvas.height*.6),canvas.width,1).data;
    if(!row.some((v,n)=>n%4!==3&&v>5))blank++
   }
   const start=state.score[0];
   // Exercise the remaining rack through the real fixed-step rules.
   while(state.winner==null&&state.frame<3900){
    const p=state.p[0];
    Hoops.step(state,{shoot:state.owner===0&&(!p.act||p.act.t<p.act.center-1)})
   }
   finish();
   return {blank,ratios:new Set(ratios).size,expected:29+start,points:state.score[0],marks:state.rack.marks.length}
  });
  assert.deepEqual([check.blank,check.marks,check.points],[0,25,check.expected]);assert.ok(check.ratios>=2);
  await pg.waitForSelector('#again');assert.equal(await pg.locator('.rackcard i').count(),25);
  assert.equal(await pg.evaluate(()=>Number(localStorage.getItem('rim-clash-best-3'))),check.points);
  await pg.tap('#again');await pg.waitForFunction(()=>state.mode==='rack'&&state.score[0]===0);
  await pg.tap('#pause');await pg.tap('#quit');
  await pg.waitForFunction(()=>!playing&&!modal.open);
  assert.deepEqual(errors,[]);console.log(safari?'WebKit':'Chrome','practice, shooting and adaptive resize passed',check)
 }finally{server?.close();await browser.close()}
}
verify().catch(e=>{console.error(e);server?.close();process.exitCode=1})
