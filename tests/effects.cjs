// Exercise all real shot styles in the game renderer. No state sent to the
// renderer can affect the score. Also exercise reduced motion and quality changes.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  for(const quiet of [false,true]){
   const pg=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:740,height:340},deviceScaleFactor:1.3,reducedMotion:quiet?'reduce':'no-preference',serviceWorkers:'block'});
   pg.on('pageerror',e=>errors.push(e.message));
   await pg.goto(base,{timeout:60000});
   const log=await pg.evaluate(async quiet=>{
    await Promise.all([...stages.map((_,i)=>getStage(i)),...roster.map(p=>faceAt(p.id)),imageAt('heat'),imageAt('ultimate')].map(im=>im.decode()));
    difficulty=3;start();paused=true;countdown=0;
    const heat=new Set(),used=new Set();
    let frames=0,ended=0,goals=0,dominant=0;
    for(const player of roster.slice(0,quiet?9:39)){
     const id=player.id,slam=!!Signatures.slams[player.off.style];
     changeMap(id%stages.length);used.add(stage);Renderer.tune(id%2?'economy':'high');
     state=Hoops.create(id,0,{mode:'gym',gym:{spot:slam?2:[14,20,24,31,34].includes(id)?3:player.three>=90?0:1,free:false}});
     Renderer.reset();HUD.init(state);Renderer.paint(state,0);HUD.update(state,null,0);
     const heatStyle=getComputedStyle($('#heat i'));
     heat.add(heatStyle.backgroundPosition+(heatStyle.backgroundImage.includes('heat.webp')||$('#heat i').classList.contains('extra')?'x':''));
     for(let t=0;t<209;t++){
      const a=state.p[0].act;
      const input={heat:t===1,skill:t===6||a?.kind==='shot'&&a.t<a.center-1};
      Hoops.step(state,input,{});
      const s=state;
      for(const e of s.events){
       Renderer.event(e,s);
       if(e.type==='basket')goals++;
       if(e.type==='heat')dominant++
      }
      if(t%6===0||s.events.length){
       const probe=JSON.stringify(s);
       HUD.update(s,null,0);Renderer.paint(s,33,0);frames++;
       if(probe!==JSON.stringify(s))throw Error('Renderer changed player '+id)
      }
      if(s.period>1){ended++;break}
     }
    }
    return {frames,goals,heated:dominant,count:heat.size,completed:ended,venues:used.size}
   },quiet);
   const expected=quiet?9:39;
   assert.equal(log.count,expected);assert.equal(log.heated,expected);assert.equal(log.venues,9);
   assert.equal(log.completed,expected);assert.equal(log.goals,expected);
   assert.deepEqual(errors,[]);console.log(quiet?'Reduced motion':'Normal',log);
   await pg.close()
  }
 }finally{await browser.close();server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server?.close()})
