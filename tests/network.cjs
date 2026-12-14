// Delay both directions, then cross "cancel" and "ready" messages during
// the pre-match handshake. Launches two mobile browser contexts on loopback.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {openLan}=require('../tools/lan.cjs');
const server=openLan('127.0.0.1',0);
async function run(){
 const browser=await chromium.launch({channel:'chrome'});
 const pages=[],errors=[];
 try{
  const url='http://127.0.0.1:'+server.address().port+'/rim-clash/';
  for(let i=0;i<2;i++){
   const pg=await browser.newPage({isMobile:true,hasTouch:true,viewport:i?{width:390,height:844}:{width:844,height:390}});
   pages.push(pg);pg.on('pageerror',e=>errors.push(e.message));pg.setDefaultTimeout(30000);
   await pg.addInitScript(()=>{
    window.WebSocket=class Delayed extends WebSocket{
     send(data){
      if(typeof data==='string'&&data.startsWith('["play"')){
       setTimeout(()=>{if(this.readyState===1)super.send(data)},90)
      }else super.send(data)
     }
    };
    Object.defineProperty(document,'fullscreenEnabled',{value:false})
   })
  }
  const [a,b]=pages;
  const both=(fn)=>Promise.all(pages.map(fn));
  await a.goto(url+'#phones');
  assert.equal(await a.textContent('#wifiAddress'),url);
  assert.equal(await a.locator('#inviteQR svg').count(),1);
  await a.tap('#wifiHost');
  await a.waitForFunction(()=>document.querySelector('#roomCode')?.textContent.length===6);
  const code=await a.textContent('#roomCode');
  await b.goto(url+'#room='+code);
  await b.tap('#join');
  await both(pg=>pg.waitForFunction(()=>linked&&roundtrip>150));
  await a.tap('#play');await b.waitForFunction(()=>ready[0]);
  await b.evaluate(()=>{toggleReady();toggleReady()});
  await a.waitForFunction(()=>offer!==null);
  await a.waitForFunction(()=>offer===null&&!ready[1]);
  await both(pg=>pg.waitForFunction(()=>!playing&&ready[0]&&!ready[1]));
  console.log('Cancellation before guest confirmation was respected.');
  // A second sequence replaces the player before a stale offer arrives.
  await b.evaluate(()=>{toggleReady();toggleReady();select(2);toggleReady()});
  await both(pg=>pg.waitForFunction(()=>playing&&state.frame>0&&session===1&&choices[1]===2));
  // The guest should see the first step before the delayed authoritative round trip.
  await b.evaluate(()=>{
   const original=Renderer.paint;
   window.startX=state.p[1].x;
   window.earlyStep=false;
   Renderer.paint=(s,...args)=>{
    if(s.p[1].x<window.startX-1&&link.origin?.p[1].x===window.startX)window.earlyStep=true;
    window.seenX=s.p[1].x;
    original(s,...args)
   }
  });
  const initial=await a.evaluate(()=>({x:state.p[1].x,period:state.period}));
  await b.keyboard.down('Shift');await b.keyboard.down('a');
  await b.waitForFunction(()=>window.earlyStep);
  // Wait for measured displacement at the host too. A prediction may be a
  // few pixels ahead. A hard-coded X target could also pass on the next serve.
  await b.waitForFunction(()=>state.p[1].x<window.startX-22);
  await a.waitForFunction(v=>state.period===v.period&&state.p[1].x<v.x-24,initial,{timeout:5200});
  await b.keyboard.up('a');await b.keyboard.up('Shift');
  await b.evaluate(()=>window.stopAt=link.seq+2);
  await b.waitForFunction(()=>link.ack>=window.stopAt);
  await both(pg=>pg.waitForFunction(v=>state.period===v.period&&state.owner===0&&
   state.p[1].pose==='idle'&&state.p[1].x<v.x-24,initial,{timeout:5200}));
  await b.waitForFunction(()=>Math.abs(window.seenX-state.p[1].x)<.2);
  assert.equal(await a.evaluate(()=>state.p[1].x),await b.evaluate(()=>state.p[1].x));
  console.log('Local movement was visible before the authoritative update and converged after release.');
  await both(pg=>pg.waitForFunction(()=>state.p[1].stamina<100&&!state.p[1].sprinting));
  await a.tap('#post');
  await b.waitForFunction(()=>link.origin.p[0].post>0);
  await a.tap('#post');await b.waitForFunction(()=>link.origin.p[0].post===0);
  assert.equal(await b.evaluate(()=>link.origin.p[0].face),1);
  await b.keyboard.press('h');await b.waitForFunction(()=>modal.open&&!!$('#guide')&&!paused);
  const before=await b.evaluate(()=>link.origin.frame);
  await b.waitForFunction(x=>link.origin.frame>x+5,before);await b.keyboard.press('h');
  console.log('Guest sprint, host post toggle and non-pausing online guide confirmed.');
  // The long signature must end outside the restricted area. Continue with
  // a second move using the same touch controls as a local game.
  await a.tap('#skill');
  await a.waitForFunction(()=>state.p[0].act?.kind==='dash');
  await both(pg=>pg.waitForFunction(()=>!state.p[0].act&&state.p[0].cd[3]>0&&state.p[0].cd[1]===0&&state.owner===0));
  assert.equal(await a.evaluate(()=>state.stats[0].shots),0);
  // Time an open mid-range jumper. Room seeds differ on purpose, so
  // a blind auto-finish cannot be assumed to score in every game.
  await a.keyboard.down('j');
  const target=await a.evaluate(()=>roster[choices[0]].release);
  await a.waitForTimeout(target*1000/60-5);await a.keyboard.up('j');
  await both(pg=>pg.waitForFunction(()=>state.score[0]===2&&state.owner===1));
  // Watch the actual guest button duration survive both legs of the delay.
  await b.evaluate(()=>{
   window.meterBeforeAck=false;
   const old=Renderer.paint;
   Renderer.paint=(s,...args)=>{
    if(Hoops.meter(s,1)&&!Hoops.meter(link.origin,1))window.meterBeforeAck=true;
    old(s,...args)
   };
   document.querySelector('#shoot').addEventListener('pointerdown',e=>window.downAt=e.timeStamp);
   window.addEventListener('pointerup',e=>window.held=(e.timeStamp-window.downAt)*.06)
  });
  const box=await b.locator('#shoot').boundingBox();
  const cdp=await b.context().newCDPSession(b);
  const touchPoints=[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
  const release=await b.evaluate(()=>roster[2].release);
  await b.waitForTimeout((release-1)*1000/60);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await b.evaluate(()=>window.meterBeforeAck),true);
  await a.waitForFunction(()=>state.release?.side===1);
  await b.waitForFunction(()=>link.origin?.release?.side===1);
  const result=await a.evaluate(()=>state.release),local=await b.evaluate(()=>[link.origin.release,window.held]);
  assert.deepEqual(result,local[0]);assert.ok(Math.abs(result.delta+release-local[1])<.1,JSON.stringify([result,local]));
  console.log('Guest hold',Math.round(1000*local[1]/60),'ms. Two identical shot grades:',result.mark);
  await b.tap('#pause');await b.tap('#quit');
  await a.waitForFunction(()=>!linked&&!playing);
  await both(pg=>pg.waitForFunction(()=>!linked&&!playing&&offer===null&&!ready.some(Boolean)));
  console.log('Passed rapid repick, 180 ms simulated RTT, guest shot, and return to lobby.');
  assert.deepEqual(errors,[])
 }catch(e){
   for(const pg of pages)console.log(await pg.evaluate(()=>[linked,ready,session,offer,choices,playing,state?.frame,roundtrip,state?.period,state?.score,state?.owner]).catch(()=>null));
   throw e
 }finally{server.stop();await browser.close()}
}
run().catch(e=>{console.error(e);server.stop();process.exitCode=1})
