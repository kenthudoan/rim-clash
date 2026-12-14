// The windmill and its afterimages briefly overlap at the apex. Exercise the
// real rendering path and the offscreen layers on both phone pixel densities.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
const server=process.env.GAME_URL?null:require('./preview.cjs');
async function verify(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const scale of [1,2]){
   const errors=[];
   const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:848,height:392},deviceScaleFactor:scale,serviceWorkers:'block'});
   page.on('pageerror',err=>errors.push(err.message));
   await page.goto(url);
   const result=await page.evaluate(async()=>{
    const fresh=fn=>{
     const first=fn();
     first.dispatchEvent(new Event('contextlost'));
     const next=fn();
     return first!==next&&next===fn()
    };
    const floor=fresh(()=>Arena.plankFloor());
    const kit=fresh(()=>Athletes.shirtSprite(Athletes.uniforms[27],1));
    const ctx=document.createElement('canvas').getContext('2d');
    const venue=Arena.createVenue(ctx,false);
    const sample=Hoops.create(27,18,{seed:8});
    let board;
    ctx.drawImage=img=>{board=img};
    const glass=fresh(()=>{venue.hoop(sample,0);return board});
    choices=[27,18];changeMap(8);
    await Promise.all([faceAt(27),faceAt(18),getStage(8)].map(img=>img.decode()));
    Renderer.tune('high');start();paused=true;countdown=0;
    state=Hoops.create(27,18,{seed:7424318,mode:'gym',gym:{spot:1}});
    const canvas=document.getElementById('court'),pen=canvas.getContext('2d');
    let losses=0,empty=0;
    canvas.addEventListener('contextlost',()=>losses++);
    const frame=()=>new Promise(requestAnimationFrame);
    for(let i=0;i<72;i++){
     Hoops.step(state,{skill:i===7},{shoot:i===35});
     for(const e of state.events)gameEvent(e);
     Renderer.paint(state,1000/60);
     if(i>=47&&i<=58){
      const pixel=pen.getImageData(canvas.width/2,canvas.height/2,1,1).data;
      if(!pixel[3]||!(pixel[0]+pixel[1]+pixel[2]))empty++
     }
     if(i%3===0||i>=44)await frame()
    }
    return {floor,kit,glass,losses,empty,width:canvas.width,dunks:state.stats[0].dunks}
   });
   assert.deepEqual(errors,[]);
   assert.deepEqual(result,{floor:true,kit:true,glass:true,losses:0,empty:0,width:848*scale,dunks:1});
   console.log('Windmill and canvas recovery passed',result);
   await page.close()
  }
 }finally{server?.close();await browser.close()}
}
verify().catch(e=>{console.error(e);server?.close();process.exitCode=1});
