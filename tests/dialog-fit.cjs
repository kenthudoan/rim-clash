'use strict';
// Regression for the actual Vietnamese rules popup and real replay end state.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const server=process.env.GAME_URL?null:require('./preview.cjs');
const url=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 for(const [width,height] of [[1920,1080],[1366,768],[535,456],[602,477],[844,390],[390,844],[360,740],[412,915],[667,320],[568,265],[480,320]]){
  const pg=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,serviceWorkers:'block'});
  const errors=[];pg.on('pageerror',e=>errors.push(e.message));
  // Exercise the same rotated-court fallback as browsers without fullscreen.
  // Chromium cannot resize a fullscreen window through Playwright.
  await pg.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await pg.goto(url);await pg.waitForFunction(()=>!document.getElementById('opening'));
  // Actual settings and practice controls, including short landscape.
  const compact=async(stage,selector,dialog=true)=>{
   await pg.evaluate(()=>document.fonts.ready);
   const bad=await pg.evaluate(({selector,dialog})=>{
    const issues=[];
    if(dialog&&(modal.scrollHeight>modal.clientHeight+1||modal.scrollWidth>modal.clientWidth+1))
     issues.push(['dialog',modal.scrollWidth,modal.clientWidth,modal.scrollHeight,modal.clientHeight]);
    for(const el of document.querySelectorAll(selector)){
     const box=el.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(el);
     const text=r.getBoundingClientRect(),style=getComputedStyle(el);
     if(style.whiteSpace!=='nowrap'||text.left<box.left+1||text.right>box.right-1||
        text.top<box.top+1||text.bottom>box.bottom-1||el.scrollWidth>el.clientWidth+1||
        el.scrollHeight>el.clientHeight+1)issues.push([el.id||el.textContent,'label outside safe area']);
     if(box.left<-.5||box.top<-.5||box.right>innerWidth+.5||box.bottom>innerHeight+.5)
      issues.push([el.id||el.textContent,'outside screen']);
    }
    return issues
   },{selector,dialog});
   assert.deepEqual(bad,[],width+'x'+height+' '+stage);
  };
  await pg.locator('#settings').click();
  await compact('settings','#feedback button,#doneSettings');
  for(const id of ['#padSize','#joystickSpeed','#quality','#keyMode']){
   for(let i=0;i<3;i++){
    await pg.locator(id).click();
    await compact('setting cycle '+id,'#feedback button,#doneSettings')
   }
  }
  if(process.env.PICS){fs.mkdirSync(process.env.PICS,{recursive:true});await pg.screenshot({path:process.env.PICS+'/settings-'+width+'x'+height+'.png'})}
  await pg.locator('#doneSettings').click();
  await pg.locator('#level').click();await pg.locator('[data-level="3"]').click();await pg.locator('#play').click();
  await pg.waitForFunction(()=>playing&&state.mode==='gym'&&state.frame>2);
  const practiceFit=async(stage)=>{
   // Wait for the real game update and ResizeObserver after changing labels,
   // partner visibility, or orientation.
   await pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
   await compact(stage,'#lab,#training button',false);
   const geometry=await pg.evaluate(()=>{
    const rect=el=>el.getBoundingClientRect(),visible=el=>!el.hidden&&el.getClientRects().length;
    const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    const buttons=[...document.querySelectorAll('#training button')],boxes=buttons.map(rect);
    const obstacles=[...document.querySelectorAll('#score,#pause,#lab,.team,#training button,#talent')].filter(visible);
    const issues=[];
    for(let i=0;i<obstacles.length;i++){
     const a=obstacles[i],r=rect(a);
     if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
      issues.push((a.id||a.className)+' outside screen');
     for(const b of obstacles.slice(i+1))
      if(overlap(r,rect(b)))issues.push((a.id||a.className)+' overlaps '+(b.id||b.className))
    }
    const portrait=matchMedia('(orientation:portrait)').matches;
    const top=r=>portrait?-r.right:r.top;
    if(boxes.some(b=>Math.abs(top(b)-top(boxes[0]))>1))issues.push('practice buttons split into multiple rows');
    const hud=document.querySelector('#practiceHud'),clock=document.querySelector('#practiceClock');
    return {issues,row:top(rect(document.querySelector('#training'))),score:top(rect(clock)),
     spar:hud.classList.contains('spar'),stacked:hud.classList.contains('stacked'),available:hud.clientWidth,
     clockWidth:clock.offsetWidth,controlsWidth:document.querySelector('#training').offsetWidth,
     partner:state.gym.partner,lesson:state.gym.lesson,full:document.querySelector('#partner').getAttribute('aria-label')}
   });
   assert.deepEqual(geometry.issues,[],width+'x'+height+' '+stage);
   assert.equal(geometry.spar,!!geometry.partner,width+'x'+height+' effective simulation partner');
   if(!geometry.partner&&!geometry.lesson){
    assert.equal(geometry.full,'Không đối tác');
    assert.equal(geometry.stacked,false,width+'x'+height+' '+stage+' unnecessary fallback: '+JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.row-geometry.score)<=1,width+'x'+height+' solo HUD must share the first row: '+JSON.stringify(geometry))
   }else assert.ok(geometry.row>geometry.score,width+'x'+height+' opponent row must precede the controls');
  };
  await practiceFit('practice HUD');
  assert.equal(await pg.locator('#lab').textContent(),'Bài tập');
  if(process.env.PICS)await pg.screenshot({path:process.env.PICS+'/practice-hud-'+width+'x'+height+'.png'});
  for(let spot=0;spot<6;spot++){
   await pg.evaluate(spot=>train({spot,partner:0,lesson:0}),spot);
   await practiceFit('solo spot '+spot)
  }
  for(let partner=1;partner<3;partner++){
   await pg.evaluate(partner=>train({partner,lesson:0}),partner);
   await practiceFit('partner '+partner)
  }
  for(let lesson=1;lesson<5;lesson++){
   await pg.evaluate(lesson=>train({lesson}),lesson);
   await practiceFit('lesson '+lesson)
  }
  await pg.evaluate(()=>train({spot:0,partner:0,lesson:0}));
  await practiceFit('return to solo');
  if(width===844){
   const before=await pg.locator('#nextSpot').elementHandle();
   await pg.setViewportSize({width:390,height:844});await practiceFit('rotate to portrait');
   await pg.setViewportSize({width,height});await practiceFit('rotate to landscape');
   assert.ok(await before.evaluate(el=>el===document.querySelector('#nextSpot')),'orientation must preserve button identity');
   await before.dispose()
  }
  await pg.locator('#pause').click();
  await compact('practice pause','.drillbar button,#feedback button,#resume,#how,#quit');
  assert.equal(await pg.locator('[data-spot]').count(),6);
  if(process.env.PICS)await pg.screenshot({path:process.env.PICS+'/practice-pause-'+width+'x'+height+'.png'});
  await pg.locator('[data-spot="5"]').click();
  await pg.waitForFunction(()=>!paused&&state.gym.spot===5);
  await pg.locator('#pause').click();await pg.locator('#free').click();
  await pg.waitForFunction(()=>!paused&&state.gym.free);
  await pg.locator('#pause').click();await pg.locator('#free').click();
  await pg.waitForFunction(()=>!paused&&!state.gym.free);
  await pg.locator('#lab').click();await pg.waitForSelector('#lessonGrid');
  await pg.locator('#backCourt').click();
  await pg.locator('#pause').click();await pg.locator('#quit').click();
  await pg.waitForFunction(()=>!playing&&!modal.open);
  console.log(width+'x'+height+' — compact settings, practice controls and HUD passed');
  await pg.evaluate(()=>openRules());await pg.evaluate(()=>document.fonts.ready);
  const fit=()=>pg.evaluate(()=>{
   const bad=[],sheet=document.querySelector('#sheet'),modal=document.querySelector('#modal');
   for(const e of [modal,sheet,...document.querySelectorAll('#ruleForm,#ruleForm .ruleChoices,#ruleForm .ruleRow,#ruleForm #ruleInfo,#ruleForm .ruleChoices button,#applyRules')]){
    if(e.scrollWidth>e.clientWidth+1)bad.push([e.id||e.className,e.scrollWidth,e.clientWidth])
   }
   const box=sheet.getBoundingClientRect();
   for(const e of document.querySelectorAll('#ruleForm .ruleChoices button,#goal,#timed,#applyRules')){
    const r=e.getBoundingClientRect();
    if(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)bad.push([e.id||e.textContent,'outside sheet']);
   }
   return bad
  });
  assert.deepEqual(await fit(),[],width+'x'+height+' rule overflow');
  assert.equal(await pg.locator('[data-goal]').count(),6);
  for(const n of [3,5,7,11,15,21]){
   await pg.locator('[data-goal="'+n+'"]').click();
   assert.equal(await pg.inputValue('#goal'),String(n));
   assert.equal(await pg.getAttribute('[data-goal="'+n+'"]','aria-pressed'),'true');
   const inset=await pg.locator('[data-goal="'+n+'"]').evaluate(e=>{
    const css=getComputedStyle(e),r=document.createRange();r.selectNodeContents(e);
    const t=r.getBoundingClientRect(),b=e.getBoundingClientRect();
    return {pad:Math.min(parseFloat(css.paddingLeft),parseFloat(css.paddingRight)),clearance:Math.min(t.left-b.left,b.right-t.right,t.top-b.top,b.bottom-t.bottom)}
   });
   assert.ok(inset.pad>=5&&inset.clearance>=2,JSON.stringify({width,height,n,inset}));
  }
  await pg.locator('#goal').fill('99');await pg.locator('#timed').check();
  assert.deepEqual(await fit(),[],width+'x'+height+' timed max goal');
  assert.equal(await pg.locator('#modal').evaluate(e=>e.scrollLeft),0);
  if(process.env.PICS){fs.mkdirSync(process.env.PICS,{recursive:true});await pg.screenshot({path:process.env.PICS+'/rules-'+width+'x'+height+'.png'})}
  await pg.locator('#applyRules').click();
  assert.deepEqual(await pg.evaluate(()=>({target:matchRules.target,timed:matchRules.timed})),{target:99,timed:true});
  await pg.evaluate(()=>Showcase.watch(0,0));
  await pg.waitForSelector('#cinema i.replay',{timeout:20000});
  const replay=await pg.evaluate(()=>{
   const badge=document.querySelector('#cinema i.replay'),prompt=document.querySelector('#cinema b'),footer=document.querySelector('#cinema .demoFooter');
   const css=getComputedStyle(badge),r=document.createRange();r.selectNodeContents(badge);
   const t=r.getBoundingClientRect(),b=badge.getBoundingClientRect(),p=prompt.getBoundingClientRect(),f=footer.getBoundingClientRect();
   const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
   return {text:badge.textContent,padding:Math.min(parseFloat(css.paddingLeft),parseFloat(css.paddingRight)),clearance:Math.min(t.left-b.left,b.right-t.right,t.top-b.top,b.bottom-t.bottom),overlap:overlap(b,p),inside:b.left>=f.left-1&&b.right<=f.right+1&&b.top>=f.top-1&&b.bottom<=f.bottom+1,overflow:modal.scrollWidth>modal.clientWidth+1}
  });
  assert.equal(replay.text,'Phát lại');assert.ok(replay.padding>=5&&replay.clearance>=2&&!replay.overlap&&replay.inside&&!replay.overflow,JSON.stringify({width,height,replay}));
  if(process.env.PICS)await pg.screenshot({path:process.env.PICS+'/replay-'+width+'x'+height+'.png'});
  await pg.locator('#cinema').click();await pg.waitForSelector('#cinema i:not(.replay)');
  assert.deepEqual(errors,[]);await pg.close();
  console.log(width+'x'+height+' — all six presets, timed target, zero horizontal overflow, padded replay passed');
 }
 }finally{await browser.close();server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server?.close()});
