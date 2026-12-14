// Desktop, touch laptop, two-thumb landscape and rotated-phone fallback.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
const phoneUA='Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36';
async function checkKeys(pg,shown){
 const keys=await pg.evaluate(()=>Array.from(document.querySelectorAll('#pad button'),el=>{
  const cap=el.querySelector('kbd'),r=cap.getBoundingClientRect();
  return [el.dataset.key,cap.textContent,el.getAttribute('aria-keyshortcuts'),
   r.width>=15&&r.height>=15&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&getComputedStyle(cap).visibility==='visible']
 }));
 assert.deepEqual(keys,['J','K','U','I','O','L'].map(k=>[k,k,k==='J'?'J Space':k,shown]));
 assert.equal(await pg.isVisible('#keyHelp'),shown)
}
async function exercise(){
 const browser=await chromium.launch({channel:'chrome'}),errors=[];
 try{
  for(const [width,height,device] of [[1366,768,'pc'],[1175,724,'hybrid'],[1024,630,'hybrid'],[844,390,'phone'],[375,812,'phone'],[568,265,'phone']]){
   const phone=device==='phone',touch=device!=='pc';
   const pg=await browser.newPage({viewport:{width,height},screen:{width,height},hasTouch:touch,isMobile:phone,...(phone?{userAgent:phoneUA}:{}),deviceScaleFactor:1,serviceWorkers:'block'});
   pg.setDefaultTimeout(13000);
   pg.on('pageerror',e=>errors.push(e.message));
   await pg.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
   await pg.goto(base,{timeout:120000});
   const press=sel=>phone?pg.tap(sel):pg.click(sel);
   const kb=pg.keyboard;
   // A touch PC must show shortcuts before a mouse or keyboard event.
   assert.equal(await pg.evaluate(()=>game.classList.contains('keyboard')),!phone);
   if(touch){
    await pg.tap('#settings');
    assert.ok(await pg.evaluate(()=>modal.scrollHeight-modal.clientHeight<=2),'settings should fit '+width);
    await pg.tap('#doneSettings')
   }
   if(touch)await pg.tap('#help');else await kb.press('h');
   await pg.waitForSelector('#guide');
   assert.match(await pg.textContent('#guide'),/đánh lưng/i);
   assert.ok(await pg.isVisible('#tryPost'));
   assert.ok(await pg.evaluate(()=>modal.scrollHeight-modal.clientHeight<=2),'lobby guide '+width);
   await press('#tryNow');
   await pg.waitForFunction(()=>playing&&state.mode==='gym'&&state.frame>=3);
   await checkKeys(pg,!phone);
   assert.equal(await pg.textContent('#post span'),'Đánh lưng');
   assert.equal(await pg.textContent('.team .fuel b'),'100');
   if(!phone){
    await kb.down('Shift');await kb.down('d');
    await pg.waitForFunction(()=>state.p[0].sprinting&&state.p[0].stamina<96);
    await kb.up('Shift');
    await pg.waitForFunction(()=>!state.p[0].sprinting&&state.p[0].vx>0);
    await kb.up('d');await pg.waitForFunction(()=>state.p[0].vx===0);
    await kb.press('l');await pg.waitForFunction(()=>state.p[0].post>0);
    assert.equal(await pg.textContent('#burst span'),'Xoay người');
    assert.equal(await pg.textContent('#post span'),'Quay mặt');
    assert.match(await pg.textContent('#shoot span'),/Xoay ném|Móc bóng/);
    await kb.press('Space');
    await pg.waitForFunction(()=>state.p[0].act?.backdown);
    assert.equal(await pg.evaluate(()=>state.p[0].act.key),'shoot');
    await kb.press('h');await pg.waitForFunction(()=>paused&&modal.open&&!!$('#guide'));
    const tick=await pg.evaluate(()=>state.frame);await pg.waitForTimeout(100);
    assert.equal(await pg.evaluate(()=>state.frame),tick);
    await kb.press('h');await pg.waitForFunction(()=>!paused&&!modal.open);
    await kb.press('Escape');await press('#how');await pg.waitForSelector('#guide');await press('#ok');
    await press('#keyHelp');await press('#ok')
   }else{
    const cd=await pg.context().newCDPSession(pg);
    const input=(type,touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
    const center=(el,id)=>({x:el.x+el.width/2,y:el.y+el.height/2,id});
    const stick=await pg.locator('#joystick').boundingBox(),tip=center(stick,1);
    const axis=width>height?'x':'y',origin=tip[axis];
    const move=distance=>{tip[axis]=origin+stick.width*distance;return input('touchMove',[tip])};
    await input('touchStart',[tip]);await move(.34);
    await pg.waitForFunction(()=>state.p[0].vx>3);
    assert.equal(await pg.evaluate(()=>state.p[0].sprinting),false);
    await move(.485);await pg.waitForFunction(()=>state.p[0].sprinting&&state.p[0].stamina<98);
    await move(.37);assert.equal(await pg.locator('#joystick').evaluate(el=>el.classList.contains('boost')),true);
    await move(.29);await pg.waitForFunction(()=>!state.p[0].sprinting);
    await move(.49);await pg.waitForFunction(()=>state.p[0].sprinting);
    await input('touchStart',[tip,center(await pg.locator('#post').boundingBox(),2)]);
    await pg.waitForFunction(()=>state.p[0].post>0&&!state.p[0].sprinting&&state.p[0].vx>0);
    await input('touchEnd',[]);
    await pg.waitForFunction(()=>controls.stick.x===0&&!document.querySelector('.press'));
    await press('#burst');await pg.waitForFunction(()=>state.p[0].act?.form==='spin'||state.p[0].turn>0);
    await pg.waitForFunction(()=>state.p[0].post===0&&state.p[0].turn>0);
    await press('#pause');await press('#how');
    for(const tab of [0,1,2]){
     await press('[data-guide="'+tab+'"]');
     assert.equal(await pg.getAttribute('#guide','data-view'),String(tab));
     assert.ok(await pg.evaluate(()=>modal.scrollHeight-modal.clientHeight<=2),'guide should fit '+width+' tab '+tab)
    }
    await press('#ok')
   }
   await pg.waitForFunction(()=>!paused&&!modal.open);
   await press('#repeat');await pg.waitForFunction(()=>state.p[0].stamina===100&&state.p[0].vx===0&&!state.p[0].post);
   await press('#lab');await pg.waitForSelector('#lessonGrid');
   assert.ok(await pg.evaluate(()=>modal.scrollHeight-modal.clientHeight<=1),'training overlay '+width);
   await press('[data-lesson="1"]');
   // A correctly timed post can still be stolen. Use the standard drill
   // seed here so the keyboard/touch check does not depend on a random steal.
   await pg.evaluate(()=>{state.seed=3741765});
   await pg.waitForFunction(()=>state.gym.lesson===1&&state.frame-state.gym.begin>=33);
   if(phone)await pg.tap('#post');else await kb.press('l');
   await pg.waitForFunction(()=>state.gym.passes>=1);
   for(const id of [2,3,4]){
    await press('#lab');await press('[data-lesson="'+id+'"]');
    await pg.waitForFunction(n=>state.gym.lesson===n&&state.gym.tries===0&&state.owner===(n>=3?1:0),id);
    assert.equal(await pg.locator('#lab').isVisible(),true)
   }
   await pg.waitForFunction(()=>document.querySelector('#post').disabled&&document.querySelector('#burst span').textContent==='Kèm');
   assert.equal(await pg.isVisible('#post'),!phone);
   await press('#partner');
   await pg.waitForFunction(()=>!state.gym.lesson&&state.gym.partner===0&&state.owner===0);
   await pg.close();console.log(width+'x'+height,device,'stamina, post, follow-up, keycaps and guided practice passed')
  }
  for(const mobile of [false,true]){
   const pg=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:mobile,
    ...(mobile?{userAgent:phoneUA}:{}),serviceWorkers:'block'});
   pg.setDefaultTimeout(12000);
   pg.on('pageerror',e=>errors.push(e.message));
   await pg.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
   await pg.goto(base);
   await pg.tap('#help');await pg.tap('#tryPost');
   await pg.waitForFunction(()=>playing&&state.gym.lesson===2&&state.frame>8);
   await checkKeys(pg,!mobile);
   if(mobile){
    await pg.tap('#post');
    await pg.waitForFunction(()=>state.p[0].post>0);
    await checkKeys(pg,false);
    await pg.tap('#burst');await pg.waitForFunction(()=>state.p[0].turn>0)
   }else{
    await pg.keyboard.press('l');await pg.waitForFunction(()=>state.p[0].post>0);
    await pg.keyboard.down('d');await pg.waitForFunction(()=>state.p[0].post>0&&state.p[0].vx>0);
    await pg.keyboard.up('d');await pg.keyboard.press('j');
    await pg.waitForFunction(()=>state.p[0].act?.backdown)
   }
   // Shared link forces visible labels, then settings take precedence.
   const entry=new URL(base);entry.searchParams.set('keys','1');entry.hash='backdown';
   await pg.goto(entry.href,{waitUntil:'load'});
   await pg.waitForFunction(()=>playing&&state.gym.lesson===2&&state.frame>=4&&!location.hash);
   await checkKeys(pg,true);
   await pg.reload();await pg.tap('#settings');
   assert.equal(await pg.textContent('#keyMode'),'Phím Luôn hiện');
   await pg.tap('#keyMode');assert.equal(await pg.textContent('#keyMode'),'Phím Ẩn');
   await pg.reload();
   assert.equal(await pg.evaluate(()=>prefs.keyMode),'off');
   await pg.tap('#settings');await pg.tap('#keyMode');assert.equal(await pg.textContent('#keyMode'),'Phím Tự động');
   await pg.tap('#doneSettings');await pg.tap('#help');await pg.tap('#tryPost');
   await pg.waitForFunction(()=>playing&&state.gym.lesson===2&&state.frame>4);
   await checkKeys(pg,!mobile);
   if(mobile){
    await pg.keyboard.press('l');await pg.waitForFunction(()=>state.p[0].post>0);
    await checkKeys(pg,true)
   }
   await pg.close();console.log(mobile?'Phone':'Touch PC','direct post practice, follow-up and remembered settings passed')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
exercise().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.close());
