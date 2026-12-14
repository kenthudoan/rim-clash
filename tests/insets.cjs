// Check touch targets at the edges of notched screens in both orientations.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
const assert=require('node:assert/strict');
const url=process.env.GAME_URL||pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const failures=[];
 try{
 for(const [width,height,top,right,bottom,left] of [[1024,768,0,0,20,0],[852,393,0,59,21,59],[844,300,0,47,21,47],[780,290,0,44,21,44],[736,280,0,32,15,32],[390,844,47,0,34,0],[375,812,44,0,34,0],[915,412,0,0,0,40]]){
  const pg=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height},deviceScaleFactor:2});
  pg.setDefaultTimeout(30000);
  const cdp=await pg.context().newCDPSession(pg);
  await pg.goto(url);
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,right,bottom,left}});
  await pg.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await pg.waitForTimeout(240);
  const check=async(sel,stage)=>{
   const out=await pg.evaluate(({top,right,bottom,left,width,height,sel})=>{
    const data=[];
    for(const el of document.querySelectorAll(sel)){
     const r=el.getBoundingClientRect();
     if(!r.width||!r.height)continue;
     const d=Math.min(r.x-left,r.y-top,width-right-r.right,height-bottom-r.bottom);
     if(d<-1)data.push((el.id||el.className)+' '+Math.round(d))
    }
    if(sel.includes('#pause')){
     const score=document.querySelector('#score').getBoundingClientRect();
     const pause=document.querySelector('#pause').getBoundingClientRect();
     const lab=document.querySelector('#lab')?.getBoundingClientRect();
     if(lab)for(const el of document.querySelectorAll('.team.right,#training button')){
      const rect=el.getBoundingClientRect();
      if(Math.min(lab.right,rect.right)-Math.max(lab.left,rect.left)>1&&
         Math.min(lab.bottom,rect.bottom)-Math.max(lab.top,rect.top)>1)data.push('practice overlap '+(el.id||el.className))
     }
     for(const box of [score,...Array.from(document.querySelectorAll('.team'),el=>el.getBoundingClientRect())]){
      if(Math.min(box.right,pause.right)-Math.max(box.left,pause.left)>1&&
         Math.min(box.bottom,pause.bottom)-Math.max(box.top,pause.top)>1)data.push('pause overlap')
     }
     if(state.mode==='gym'&&!state.gym.partner&&!state.gym.lesson){
      const hud=document.querySelector('#practiceHud'),clock=document.querySelector('#practiceClock').getBoundingClientRect();
      const row=document.querySelector('#training').getBoundingClientRect();
      const axis=matchMedia('(orientation:portrait)').matches?'right':'top';
      if(hud.classList.contains('stacked')||Math.abs(clock[axis]-row[axis])>1)data.push('solo HUD not on one safe row')
     }
    }
    if(modal.open&&modal.scrollHeight>modal.clientHeight+1)data.push('scroll '+(modal.scrollHeight-modal.clientHeight));
    return data
   },{top,right,bottom,left,width,height,sel});

   if(out.length)failures.push([width,stage,out])
  };
  await check('#rules,#level,#play,#shootout,#prev,#next,#categories button,#online,#mapPick,#full,nav button,.pick,#random','lobby');
  await pg.tap('#mapPick');await check('#randomMap,.mapCard,.x','map');await pg.tap('.x');
  await pg.tap('#online');await check('#digits button,#format button,#join,#create,.x','room');await pg.tap('.x');
  await pg.tap('#rules');await check('#goal,#timed,#applyRules,.ruleChoices button,.x','rules');await pg.tap('.x');
  await pg.tap('.plate:not(.right) .moves');await check('#backBio,#tryPlayer,.x','moves');
  await pg.tap('#tryPlayer');await pg.waitForFunction(()=>playing&&state.frame>0);
  await check('#training button,#pad button,#joystick,#pause,#lab,.team,#score','arena');
  await pg.tap('#pause');await check('#newStats,#resume,#quit,.x','pause');
  await pg.tap('#padSize');await pg.tap('#resume');
  await check('#training button,#pad button,#joystick,#pause,#lab,.team,#score','large');
  await pg.tap('#pause');await pg.tap('#quit');
  console.log('Checked',width,height,await pg.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--pad')));
  await pg.close()
 }
 console.log(JSON.stringify(failures));assert.equal(failures.length,0)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
