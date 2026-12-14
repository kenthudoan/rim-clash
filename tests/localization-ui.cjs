'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const server=process.env.GAME_URL?null:require('./preview.cjs');
const base=process.env.GAME_URL||'http://127.0.0.1:38177/rim-clash/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 for(const [width,height] of [[1366,768],[844,390],[390,844],[667,320],[568,265]]){
  const pg=await browser.newPage({viewport:{width,height},hasTouch:width<1000});
  const errors=[];pg.on('pageerror',e=>errors.push(e.message));
  await pg.goto(base);await pg.waitForFunction(()=>!document.getElementById('opening'));
  assert.equal(await pg.getAttribute('html','lang'),'vi');
  const inspect=()=>pg.evaluate(()=>{
   const bad=[],visible=e=>e&&e.getClientRects().length&&!e.hidden&&getComputedStyle(e).visibility!=='hidden';
   for(const e of document.querySelectorAll('#lobby header button,#lobby .actions button,#lobby #categories button,#lobby #mapPick,#modal[open] .buttons button')){
    if(!visible(e))continue;
    const b=e.getBoundingClientRect();
    if(b.x<-.75||b.y<-.75||b.right>innerWidth+1||b.bottom>innerHeight+1)bad.push([e.id||e.textContent,'screen']);
    if(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)bad.push([e.id||e.textContent,'content']);
   }
   return bad;
  });
  assert.deepEqual(await inspect(),[],width+'x'+height+' lobby');
  for(const id of [0,10,11,26,36,38]){
   await pg.evaluate(id=>moves(id),id);
   const status=await pg.evaluate(()=>({title:document.querySelector('#sheet h2').textContent,
    skills:document.querySelectorAll('.ability').length,overflow:modal.scrollWidth>modal.clientWidth+1||modal.scrollHeight>modal.clientHeight+1,
    scroll:document.querySelector('.bio .insight').scrollHeight,client:document.querySelector('.bio .insight').clientHeight}));
   assert.equal(status.skills,4);assert.equal(status.overflow,false,JSON.stringify(status));
   assert.ok(status.client>0&&status.scroll>=status.client);
   assert.deepEqual(await inspect(),[],width+'x'+height+' profile '+id);
   await pg.evaluate(()=>hide());
  }
  assert.deepEqual(errors,[]);
  await pg.close();
 }
 console.log('Vietnamese UI: five viewports, 30 profile layouts');
 }finally{await browser.close();server?.close()}
})().catch(e=>{console.error(e);process.exitCode=1;server?.close()});
