// Exercise the actual asset variants, skeletal rig and release poses in a browser.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const source=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function run(){
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
  const pg=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:667,height:320}});
  pg.on('pageerror',e=>errors.push(e.message));pg.setDefaultTimeout(30000);
  await pg.goto(source);
  await pg.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  const swipe=async()=>{
   const box=await pg.locator('#roster').boundingBox(),cd=await pg.context().newCDPSession(pg);
   for(const [type,rx] of [['touchStart',.8],['touchMove',.35],['touchEnd',null]]){
    await cd.send('Input.dispatchTouchEvent',{type,touchPoints:rx==null?[]:[{x:box.x+box.width*rx,y:box.y+box.height/2,id:1}]})
   }
  };
  await swipe();await pg.waitForFunction(()=>page===1);
  assert.deepEqual(await pg.evaluate(()=>choices),[0,1]);
  await pg.waitForTimeout(340);
  await pg.tap('[data-id="14"]');await pg.tap('#rival');await pg.tap('#next');await pg.tap('[data-id="16"]');
  await pg.tap('.plate.right .moves');await pg.tap('#compare');assert.match(await pg.innerText('#sheet h2'),/46/);
  await pg.tap('#stance');await pg.waitForTimeout(120);
  await pg.tap('#backCompare');await pg.tap('#tryPlayer');await pg.waitForFunction(()=>training()&&state.p[0].id===16);
  await pg.tap('#pause');assert.equal(await pg.getAttribute('#bgm','aria-pressed'),'true');
  await pg.tap('#bgm');assert.equal(await pg.getAttribute('#bgm','aria-pressed'),'false');
  await pg.tap('#bgm');assert.equal(await pg.getAttribute('#bgm','aria-pressed'),'true');
  await pg.tap('#resume');await pg.waitForTimeout(250);
  await pg.tap('#pause');await pg.tap('#allSound');assert.equal(await pg.getAttribute('#allSound','aria-pressed'),'false');
  await pg.tap('#quit');
  await pg.tap('#categories button:nth-child(6)');assert.equal(await pg.locator('.pick').count(),2);
  await pg.tap('#categories button:first-child');
  const picks=await pg.evaluate(async()=>{
   const all=new Set();
   for(let n=0;n<4;n++){for(const b of document.querySelectorAll('.pick'))all.add(+b.dataset.id);pageBy(1)}
   await Promise.all([...stages.map((s,i)=>getStage(i)),...roster.map(p=>faceAt(p.id)),...roster.flatMap(p=>[matchupArt(p.id,0).sprite,matchupArt(p.id,1).sprite])].map(im=>im.decode()));
   return [...all].sort((a,b)=>a-b)
  });
  assert.deepEqual(picks,Array.from({length:39},(_,i)=>i));
  for(const [width,height] of [[667,320],[844,390],[390,844],[568,265],[740,280]]){
   await pg.setViewportSize({width,height});
   const misfit=await pg.evaluate(()=>{
    const bad=[];
    for(const u of roster){
     moves(u.id);
     if(modal.scrollHeight>modal.clientHeight+1||modal.scrollWidth>modal.clientWidth+1||
       document.querySelectorAll('.ability').length!==4||document.querySelectorAll('.ratings b').length!==11)bad.push([u.id,modal.scrollHeight-modal.clientHeight])
    }
    hide();return bad
   });
   assert.deepEqual(misfit,[],width+' x '+height+' '+JSON.stringify(misfit.slice(0,4)))
  }
  const draw=await pg.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=620;canvas.height=600;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   let frames=0,acts=0;
   for(const role of ['attack','defense'])for(const u of roster){
    const side=role==='defense'?1:0,id=u.id;
    const s=Hoops.create(side?1:id,side?id:1,{mode:'gym',gym:{spot:Signatures.slams[u.off.style]?2:1,partner:side,free:true}});
    const p=s.p[side];
    for(let t=0;t<91;t++){
     const input={skill:!t||p.act?.kind==='shot'&&p.act.t<p.act.center-1};
     Hoops.step(s,...(side?[{},input]:[input,{}]));
     acts+=s.events.filter(e=>e.side===side&&e.type==='special').length;
     if(t%4)continue;
     const owns=s.owner===side;
     const a=Motion.sample(p,owns,s.frame),rig=Athletes.physical(p,a);
     for(const v of [a.back,a.front,a.near,a.far,a.hip,rig.head,rig.l,rig.r])if(!v.every(Number.isFinite))throw Error('Bad rig '+id);
     if(owns&&a.ball){
      const h=Motion.held(p,s.frame);
      if(Math.hypot(s.ball.x-h.x,s.ball.z-h.z)>1)throw Error('Detached ball '+id+' '+p.pose+' '+t)
     }
     ctx.clearRect(0,0,620,600);
     ctx.save();ctx.translate(310,555-p.z);
     Athletes.draw(ctx,p,s.frame,faceAt(id),owns);ctx.restore();
     if(t===0&&ctx.getImageData(310,Math.round(555-p.z-rig.u.height*116),1,1).data[3]===0)throw Error('Empty sprite '+id);
     frames++
    }
   }
   return {frames,acts}
  });
  assert.equal(draw.acts,78);
  assert.deepEqual(errors,[]);
  console.log('39 bios, five viewports, 46 cm comparison, two directions, skill frames:',draw)
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server?.close())
