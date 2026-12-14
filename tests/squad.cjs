// End-to-end relays. Each context uses the UI and timed button events only.
// node tests/squad.cjs 3|5 [--peer] [--cloud]     GAME_URL for Pages
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{once}=require('node:events');
const count=+process.argv[2]||3,cloud=process.argv.includes('--cloud'),peer=cloud||process.argv.includes('--peer');
const ua='Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36';
async function run(){
 let server,browser,signaling,url=process.env.GAME_URL;
 const errors=[],pages=[],opts={};
 const all=fn=>Promise.all(pages.map(fn));
 try{
  if(!url&&peer){
   server=require('./preview.cjs');url='http://127.0.0.1:38177/rim-clash/'
  }else if(!url){
   server=require('../tools/lan.cjs').openLan('127.0.0.1',0);
   await once(server,'listening');url='http://127.0.0.1:'+server.address().port+'/rim-clash/'
  }
  if(peer&&!cloud){
   const {PeerServer}=require('peer');
   await new Promise(resolve=>PeerServer({host:'127.0.0.1',port:0,path:'/'},s=>{
    signaling=s;Object.assign(opts,{host:'127.0.0.1',port:s.address().port,secure:false,config:{iceServers:[]}});resolve()
   }))
  }
  browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const make=async i=>{
   const phone=count===3?i%2===1:i%2===0;
   const view=phone?{width:740,height:360}:{width:970,height:545};
   const pg=await browser.newPage({viewport:view,screen:view,deviceScaleFactor:1,isMobile:phone,hasTouch:phone,
    ...(phone?{userAgent:ua}:{}),serviceWorkers:'block'});
   pg.setDefaultTimeout(23000);
   pg.on('pageerror',e=>{errors.push(e.message);if(errors.length<=2)console.error(e.stack)});
   pg.touch=phone;
   pg.pressKey=sel=>phone?pg.tap(sel):pg.click(sel);
   await pg.addInitScript(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false});
    try{localStorage.setItem('rim-clash-settings',JSON.stringify({detail:'economy',muted:true}))}catch{}
   });
   return pg
  };
  pages.push(...await Promise.all(Array.from({length:2*count},(_,i)=>make(i))));
  const load=async(pg,hash='')=>{
   await pg.goto(url+hash,{timeout:180000});
   await pg.waitForSelector('#lobby:visible');
   if(peer&&!cloud)await pg.evaluate(opts=>{
    const open=Rooms.open;Rooms.open=args=>open({...args,peerOptions:opts})
   },opts)
  };
  const a=pages[0];await load(a);await a.pressKey('#online');await a.pressKey('[data-size="'+count+'"]');await a.pressKey('#create');
  await a.waitForSelector('#teamStart',{timeout:45000});
  const code=await a.evaluate(()=>code);
  const countPlayers=n=>a.waitForFunction(n=>Relay.people(Teams.board).length===n,n,{timeout:45000});
  await a.pressKey('[data-seat="2"]');
  await a.pressKey('#relayRules');await a.fill('#goal','1');await a.pressKey('#applyRules');
  await a.pressKey('#relayMap');await a.pressKey('[data-stage="2"]');
  for(let i=1;i<pages.length;i+=3)await Promise.all(pages.slice(i,i+3).map(pg=>load(pg,'#room='+code)));
  // Joining in a known order lets us check the first red guest and bench host.
  for(let i=1;i<pages.length;i++){
   await pages[i].pressKey('#join');await countPlayers(i+1);
   await pages[i].waitForSelector('#teamReady')
  }
  const builds=await all(pg=>pg.evaluate(()=>[Rooms.revision,stage,matchRules.target,matchRules.timed]));
  for(const x of builds)assert.deepEqual(x,[builds[0][0],2,1,false]);
  console.log('Connected',pages.length,'clients on',builds[0][0],peer?cloud?'public WebRTC':'local WebRTC':'LAN');
  const last=pages.at(-1);
  await last.pressKey('[data-seat="2"]');
  await a.waitForFunction(()=>Teams.board.slots.at(-1).swap===2);
  await a.pressKey('[data-seat="'+(count*2-1)+'"]');
  await last.waitForFunction(()=>Relay.locate(Teams.board,Teams.id)===2);
  await all(async(pg,i)=>{
   await pg.pressKey('#pickTeam');await pg.pressKey('[data-hero="'+(i%2===0?7:2)+'"]');
   await pg.waitForFunction(pick=>Teams.board.slots.find(u=>u.id===Teams.id).pick===pick,i%2===0?7:2);
   if(i)await pg.pressKey('#teamReady')
  });
  await a.waitForSelector('#teamStart:enabled');
  // Any rule edit must invalidate the old votes on every device.
  await a.pressKey('#relayRules');await a.pressKey('[data-goal="3"]');await a.pressKey('#applyRules');
  await all(pg=>pg.waitForFunction(()=>Teams.board.rules.target===3&&Relay.people(Teams.board).filter(u=>u.ready).length===1));
  await a.pressKey('#relayRules');await a.fill('#goal','1');await a.pressKey('#applyRules');
  await all(async(pg,i)=>{
   await pg.waitForFunction(()=>Teams.board.rules.target===1);
   if(i)await pg.pressKey('#teamReady')
  });
  await a.pressKey('#teamStart');
  await all(pg=>pg.waitForFunction(()=>playing&&state.frame>2));
  assert.equal(await a.evaluate(()=>Teams.bench),true);
  const spectators=await all(pg=>pg.evaluate(()=>Teams.bench));
  assert.equal(spectators.filter(Boolean).length,pages.length-2);
  const onCourt=pages.filter((pg,i)=>!spectators[i]);
  assert.equal(await onCourt[0].evaluate(()=>seat),0);
  assert.equal(await onCourt[1].evaluate(()=>seat),1);
  assert.equal(await a.isVisible('#shoot'),false);
  await last.evaluate(()=>{
   conn.send({t:'input',data:{sprint:true,x:1,shoot:true},session,seq:1000,id:1});
   conn.send({t:'line',room:{phase:'done'}});
   conn.send({t:'world',s:{score:[99,0]},session})
  });
  await a.waitForFunction(()=>state.frame>22);
  assert.equal(await a.evaluate(()=>state.p[0].act===null&&state.owner===0&&state.score[0]===0),true);
  console.log('Both fighters are guests, bench inputs ignored. Host controls the score.');
  // Generate ordinary button presses on each client, even if inactive.
  // The game's bench gate is responsible for ignoring all spectator inputs.
  await all(pg=>pg.evaluate(phone=>{
   const press=(key,code,ms)=>{
    const el=document.getElementById(key);
    if(!el)return;
    const fire=down=>phone?el.dispatchEvent(new PointerEvent('pointer'+(down?'down':'up'),
     {bubbles:true,pointerType:'touch',pointerId:87,button:0})):
     window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{bubbles:true,code:'Key'+code}));
    fire(true);setTimeout(()=>fire(false),ms)
   };
   let at=0;
   window.attempts=0;
   setInterval(()=>{
    if(!playing||countdown||ended||state.phase!=='play'||performance.now()<at)return;
    const p=state.p[seat];
    if(p.act)return;
    if(state.owner===seat){
     at=performance.now()+920;
     if(Hoops.rimDistance(p)>665)press('rush','U',45);
     else{press('shoot','J',roster[p.id].release*1000/60);window.attempts++}
    }else if(state.owner<0&&state.ball.mode==='free'){
     press('shoot','J',55);at=performance.now()+530
    }
   },70)
  },pg.touch));
  let rounds=0,champ=-1;
  while(champ===-1){
   await a.waitForFunction(n=>Teams.board.history.length>n,rounds,{timeout:65000});
   const result=await a.evaluate(()=>Teams.board);rounds=result.history.length;champ=result.champ;
   await all(pg=>pg.waitForFunction(n=>Teams.board?.history.length===n,rounds,{timeout:10000}));
   const final=await all(pg=>pg.evaluate(()=>[Teams.board.history,state.score,state.winner,state.frame,Teams.board.champ]));
   for(const f of final)assert.deepEqual(f,final[0]);
   const h=result.history.at(-1);
   assert.equal(h.score[h.win]>=1,true);assert.equal(h.forfeit,false);
   assert.equal(h.win,final[0][2]);assert.deepEqual(h.score,final[0][1]);
   console.log('Round',rounds,h.ids.join('/'),h.score.join('-'),'confirmed on all',final.length,'at tick',final[0][3]);
   if(champ===-1){
    const next=await a.evaluate(()=>Relay.pair(Teams.board).map(v=>v.id));
    assert.equal(next[h.win],h.ids[h.win]);assert.notEqual(next[1-h.win],h.ids[1-h.win]);
    assert.equal(result.first,1-h.win)
   }
  }
  assert.ok(rounds>=count&&rounds<2*count);
  await a.pressKey('#results');await a.waitForSelector('.results');await a.pressKey('.x');await a.pressKey('#another');
  await all(pg=>pg.waitForFunction(()=>Teams.board.phase==='lobby'&&Teams.board.history.length===0&&!playing));
  assert.equal(await a.isEnabled('#teamStart'),false);
  await a.pressKey('#leaveTeam');await a.pressKey('#disband');
  await all(pg=>pg.waitForFunction(()=>!linked&&!playing&&!Teams.active));
  assert.deepEqual(errors,[]);
  console.log(count+'v'+count,'winner stays, seats rotate, results, rematch and host close passed')
 }catch(err){
  for(const [i,pg] of pages.entries())console.log(i,await pg.evaluate(()=>[Teams.id,Teams.board?.phase,Teams.board?.history.length,session,seat,playing,state?.frame,state?.score,state?.owner,state?.phase,link?.tick,window.attempts,$('#hint')?.textContent]).catch(()=>'-'));
  throw err
 }finally{await browser?.close();if(server?.stop)server.stop();else server?.close();signaling?.close()}
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
