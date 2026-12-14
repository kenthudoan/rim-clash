const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const url=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function run(){
 const other=process.argv.includes('--webkit');
 const browser=await(other?webkit.launch():chromium.launch({channel:'chrome'}));
 const errors=[],requests=[];
 try{
  const pg=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390},deviceScaleFactor:1.25,serviceWorkers:'block'});
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('request',r=>requests.push([r.method(),r.url().slice(0,140)]));
  pg.setDefaultTimeout(15000);
  if(process.argv.includes('--basic'))await pg.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined});
  await pg.goto(url,{timeout:90000});
  await pg.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await pg.tap('#jukebox');
  const info=()=>pg.evaluate(()=>Deck.info());
  const wait=async id=>{
   await pg.waitForFunction(id=>{const d=Deck.info();return d.active===id&&!d.loading&&(d.playing||d.error||d.localError)},id);
   const state=await info();
   if(!state.playing)throw Error(JSON.stringify(state));
   return state
  };
  if(process.env.PICS)for(const [width,height] of [[844,390],[568,265],[360,740],[1360,768]]){
   await pg.setViewportSize({width,height});await pg.waitForTimeout(240);
   await pg.screenshot({path:path.join(__dirname,'../.check/hoops/music'+width+(other?'w':'')+'.png'),scale:'css'});
   console.log(width,height,await pg.evaluate(()=>[modal.offsetHeight,modal.scrollHeight,modal.offsetWidth,modal.scrollWidth]))
  }
  await pg.setViewportSize({width:844,height:390});
  const catalogue=await pg.evaluate(()=>Deck.tracks);
  if(other&&await pg.evaluate(()=>!window.AudioContext&&!window.webkitAudioContext)){
   await pg.waitForFunction(()=>{const a=Deck.info();return a.playing||a.localError});
   if((await info()).localError){
    await pg.tap('.x');await pg.tap('#play');await pg.waitForFunction(()=>state.frame>10);
    assert.deepEqual(errors,[]);
    console.log('No Web Audio or media decoding in this WebKit build. Verified error notice and playable court only.');return
   }
  }
  for(const t of catalogue){
   await pg.tap('[data-track="'+t.id+'"]');
   const actual=await wait(t.id);
   assert.ok(Math.abs(actual.duration-(t.id===9?16:24)*240/t.bpm)<.12);
  }
  console.log('10 decoded loops with correct durations');
  if(!other&&!process.argv.includes('--basic')){
   await pg.waitForFunction(()=>Sfx.audience);
   console.log('Crowd and sneaker samples decoded')
  }
  if(!other&&!process.argv.includes('--basic')&&!url.startsWith('file:')){
   await pg.route('**/assets/music3.mp3',r=>r.abort(),{times:1});
   await pg.tap('[data-track="3"]');await pg.waitForFunction(()=>Deck.info().error);
   await pg.tap('#nowName');await wait(3);
   await pg.tap('[data-track="9"]');await wait(9);
   console.log('Recovered after a simulated failed music request')
  }
  await pg.tap('#bgmLive');await pg.waitForFunction(()=>!Deck.info().on);
  await pg.tap('#bgmLive');await wait(9);
  await pg.tap('#follow');await wait(0);
  await pg.tap('#songPrev');await wait(9);
  await pg.tap('#songNext');await wait(0);
  await pg.evaluate(()=>{const s=$('#musicSlider');s.value=36;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))});
  assert.equal(await pg.locator('#volumeText').textContent(),'36');
  await pg.evaluate(()=>{const s=$('#fxSlider');s.value=0;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))});
  const start=requests.length;
  await pg.setInputFiles('#songFiles',[path.join(__dirname,'../assets/music1.mp3'),path.join(__dirname,'../assets/music2.mp3')]);
  assert.equal((await wait(-2)).name,'music1');
  await pg.tap('#songNext');assert.equal((await wait(-2)).name,'music2');
  assert.ok(requests.slice(start).every(([method,u])=>method==='GET'&&(u.startsWith('blob:')||!u.includes('music'))));
  const settings=await pg.evaluate(()=>localStorage.getItem('rim-clash-settings'));
  assert.ok(!settings||!settings.includes('music2'));
  await pg.tap('#discard');await wait(0);assert.equal((await info()).count,0);
  await pg.tap('.x');
  await pg.tap('#sound');await pg.waitForFunction(()=>!Deck.info().on);
  await pg.tap('#sound');await wait(0);
  await pg.tap('#mapPick');await pg.tap('[data-stage="3"]');await wait(3);
  await pg.tap('#play');await pg.waitForFunction(()=>playing&&countdown===0);
  await pg.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
  await pg.waitForFunction(()=>paused&&!Deck.info().on);
  await pg.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
  await pg.tap('#tunes');await wait(3);await pg.tap('[data-track="5"]');await wait(5);
  await pg.tap('.x');await pg.tap('#resume');await wait(5);
  await pg.tap('#pause');await pg.tap('#quit');
  await pg.tap('#mapPick');await pg.tap('[data-stage="2"]');assert.equal((await info()).active,5);
  await pg.reload({waitUntil:'load',timeout:90000});await pg.tap('#jukebox');await wait(5);
  assert.deepEqual(await pg.evaluate(()=>[prefs.track,prefs.musicVolume,prefs.fxVolume]),[5,36,0]);
  assert.deepEqual(errors,[]);
  console.log('Passed music selection, local playlist, gain, sharing boundaries, visibility, pause and saved mix')
 }finally{await browser.close();server?.close()}
}
run().catch(e=>{console.error(e);server?.close();process.exitCode=1});
