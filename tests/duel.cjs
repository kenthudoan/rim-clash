// Two independent devices play to a real final score and then rematch. Set
// GAME_URL for Pages, --lan for a local relay or SECOND_BROWSER=webkit.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const lan=process.argv.includes('--lan'),touchHost=process.argv.includes('--touch-host');
const url=process.env.GAME_URL||'http://127.0.0.1:'+(lan?'38178':'38177')+'/rim-clash/';
const local=process.env.GAME_URL?null:lan?require('../tools/lan.cjs').openLan():require('./preview.cjs');
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
const targets=[touchHost,!touchHost||process.argv.includes('--both-touch')];
async function verify(){
 const errors=[],browsers=[],pages=[];
 const both=fn=>Promise.all(pages.map(fn));
 try{
  for(let i=0;i<2;i++){
   const target=i&&process.env.SECOND_BROWSER||'chrome',touch=targets[i];
   const browser=await(target==='webkit'?webkit.launch():chromium.launch({channel:target}));
   browsers.push(browser);
   const pg=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1220,height:680},
    hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
   pages.push(pg);pg.setDefaultTimeout(31000);pg.setDefaultNavigationTimeout(180000);
   pg.on('pageerror',e=>{if(!errors.length)console.error(e);errors.push(e.message)});
   pg.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url))errors.push(r.url())});
   await pg.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
   pg.pressButton=sel=>touch?pg.tap(sel):pg.click(sel);
   pg.playKey=(sel,key)=>touch?pg.tap(sel):pg.keyboard.press(key)
  }
  const [host,guest]=pages;
  await host.goto(url);
  await host.pressButton('#jukebox');await host.pressButton('[data-track="9"]');await host.pressButton('.x');
  await host.pressButton('#mapPick');await host.pressButton('[data-stage="3"]');
  await host.pressButton('#next');await host.pressButton('[data-id="10"]');
  await host.pressButton('#online');await host.pressButton('#create');
  await host.waitForFunction(()=>document.querySelector('#roomCode')?.textContent.length===6||document.querySelector('#roomForm:not([inert]) #hint'));
  const number=await host.locator('#roomCode').textContent({timeout:1000});
  assert.match(number,/^[0-9]{6}$/);
  await guest.goto(url+'#room='+number);
  assert.equal(await guest.inputValue('#number'),number);await guest.pressButton('#join');
  await both(pg=>pg.waitForFunction(()=>linked&&roundtrip>0));
  await guest.pressButton('#next');await guest.pressButton('[data-id="15"]');
  await both(pg=>pg.waitForFunction(()=>stage===3&&choices[0]===10&&choices[1]===15));
  await host.pressButton('#mapPick');await host.pressButton('[data-stage="8"]');
  await both(pg=>pg.waitForFunction(()=>stage===8));
  assert.deepEqual(await both(pg=>pg.evaluate(()=>musicKey())),[9,8]);
  await host.pressButton('#rules');await host.pressButton('[data-goal="5"]');await host.pressButton('#applyRules');
  await both(pg=>pg.waitForFunction(()=>matchRules.target===5&&!matchRules.timed));
  assert.deepEqual(await host.evaluate(()=>Rooms.revision),await guest.evaluate(()=>Rooms.revision));
  console.log('Room, cross-page selections and venue synchronized',targets.map(t=>t?'touch':'keyboard').join(' vs '));
  await guest.pressButton('#play');await host.waitForFunction(()=>ready[1]);
  await host.pressButton('#play');
  await both(pg=>pg.waitForFunction(()=>state?.frame>0));
  // A long-range signature only approaches the hoop. Sprint the rest of
  // the way and use a separate finish. A made basket restarts in the backcourt.
  await host.playKey('#skill','i');
  await both(pg=>pg.waitForFunction(()=>state.p[0].cd[3]>0&&!state.p[0].act&&state.owner===0));
  assert.deepEqual(await both(pg=>pg.evaluate(()=>state.stats[0].shots)),[0,0]);
  async function hold(side,move){
   const pg=pages[side];
   if(!targets[side]){
    const keys=move?['Shift',side?'a':'d']:['k'];
    for(const key of keys)await pg.keyboard.down(key);
    return async()=>{for(const key of keys.reverse())await pg.keyboard.up(key)}
   }
   const selector=move?'#joystick':'#burst',r=await pg.locator(selector).boundingBox();
   const point={x:r.x+r.width*(move?(side?.04:.96):.5),y:r.y+r.height*.5};
   if(pg.cdp===undefined){
    try{pg.cdp=await pg.context().newCDPSession(pg)}catch{pg.cdp=null}
   }
   if(pg.cdp){
    const send=(type,touchPoints)=>pg.cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',[{...point,id:3}]);
    return ()=>send('touchEnd',[])
   }
   await pg.mouse.move(point.x,point.y);await pg.mouse.down();return ()=>pg.mouse.up()
  }
  let hot=false,previous='',runs=0,end=Date.now()+115000;
  while(Date.now()<end){
   const [f,i,phase,charge,active,clock,score,mode,winner,dist,can,start]=await host.evaluate(()=>{
    const p=state.p[state.owner];
    return [state.frame,state.owner,state.phase,p?.energy,p?.act?.kind,p?.cd[3],state.score,
      state.ball.mode,state.winner,p?Math.abs(Court.rim[p.side]-p.x):0,p&&Hoops.canDunk(p),state.serial]
   });
   if(winner!==null)break;
   const hud=score.join('-');
   if(hud!==previous){console.log('Score',hud,'at tick',f);previous=hud}
   if(phase==='play'&&!active&&i>=0){
    const pg=pages[i];
    if(charge>=100){hot=true;await pg.playKey('#heat','o')}
    else if(dist>218){
     const release=await hold(i,true);
     try{
      // Straight-line movement changes the long axis only. A rebound near
      // the sideline may never enter a 155-unit circle on this run.
      await pg.waitForFunction(({i,start})=>state.serial!==start||state.owner!==i||
       Math.abs(Court.rim[i]-state.p[i].x)<=155,{i,start},{timeout:6600})
     }finally{await release()}
     runs++
    }else if(!clock&&can)await pg.playKey('#skill','i');
    else if(can)await pg.playKey('#rush','u');
    else await pg.playKey('#shoot','j')
   }else if(phase==='play'&&mode==='free'){
    const release=await both((_,i)=>hold(i,false));
    try{await host.waitForFunction(()=>state.owner>=0||state.phase!=='play',null,{timeout:7700})}
    finally{await Promise.all(release.map(stop=>stop()))}
   }
   await sleep(120)
  }
  await both(pg=>pg.waitForSelector('#again',{timeout:23000}));
  await both(pg=>pg.waitForFunction(()=>document.querySelector('.podium img')?.naturalWidth>0));
  const reports=await both(pg=>pg.evaluate(()=>({score:state.score,frame:state.frame,winner:state.winner,stage,stats:state.stats,series})));
  const report=reports[0];
  assert.deepEqual(report,reports[1]);
  assert.ok(report.stats.every(p=>p.shots>0));
  assert.ok(report.stats.some(p=>p.dunks+p.dunkMisses>0));assert.ok(runs>=2);
  assert.ok(report.score[report.winner]>=5);
  assert.equal(report.series[report.winner],1);
  assert.ok(report.frame>0&&report.frame<6900);
  console.log('Both end states match:',report.score,'winner',report.winner,'frame',report.frame,'hot',hot);
  await guest.pressButton('#again');
  await both(pg=>pg.waitForFunction(()=>!playing&&linked));
  await both(pg=>pg.pressButton('#prev'));
  await both(pg=>pg.pressButton('[data-id="2"]'));
  await both(pg=>pg.waitForFunction(()=>choices[0]===2&&choices[1]===2&&document.querySelector('.mirror')));
  await host.pressButton('[data-id="9"]');
  await both(pg=>pg.waitForFunction(()=>choices[0]===9&&choices[1]===2));
  await host.pressButton('#play');await guest.pressButton('#play');
  await both(pg=>pg.waitForFunction(()=>playing&&session===2&&state.owner===1&&state.frame>=1));
  await guest.playKey('#shoot','j');
  await both(pg=>pg.waitForFunction(()=>state.release?.side===1));
  await guest.pressButton('#pause');await guest.pressButton('#quit');
  await host.waitForFunction(()=>!linked&&!playing);
  assert.deepEqual(errors,[]);console.log('Rematch, switched opening possession, shot and disconnect passed.')
 }catch(e){
  for(const pg of pages)console.log(await pg.evaluate(()=>[document.querySelector('#sheet')?.innerText,linked,choices,seat,roundtrip,state?.frame,state?.score,state?.owner,state?.phase,link?.tick,link?.ack]).catch(()=>null));
  throw e
 }finally{
  if(local?.stop)local.stop();else local?.close();
  await Promise.all(browsers.map(b=>b.close()))
 }
}
verify().catch(e=>{console.error(e);process.exitCode=1})
