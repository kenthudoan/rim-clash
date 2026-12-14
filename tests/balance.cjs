// Measure actual possessions and both baskets. Use spread-out seeds: consecutive
// low xorshift seeds give a biased sample for the first shot of a new game.
const test=require('node:test'),assert=require('node:assert/strict');
for(const key of ['players','motion','signatures','hoops','ai'])require('../src/'+key);
const H=Hoops,C=Court;
function setup(id,def,n,range,dx){
 const side=n%2,f=1-2*side,seed=Math.imul(2654435761,n+9001)>>>0;
 const s=H.create(...(side?[def,id]:[id,def]),{first:side,seed});
 const p=s.p[side],q=s.p[1-side];
 p.x=C.rim[side]-f*range;q.x=p.x+f*dx;p.y=q.y=0;p.fresh=p.shield=p.burst=0;
 const step=(a={},b={})=>H.step(s,...(side?[b,a]:[a,b]));
 return {s,p,q,step,f}
}
function shotRate({id=13,def=35,range=515,dx=340,mode='',tap=false,offset=0}={},count=400){
 let made=0;
 for(let n=0;n<count;n++){
  const {s,p,q,step}=setup(id,def,n,range,dx);
  if(mode==='run')p.drive=1;
  if(mode==='post')p.post=146;
  if(mode==='tired')p.stamina=7;
  if(mode==='hot')p.hot=280;
  const key=mode==='hot'?'skill':'shoot';
  for(let t=0;t<170;t++){
   const hold=!t||(!tap&&p.act?.kind==='shot'&&!p.act.released&&p.act.t<p.act.center+offset-1);
   step({[key]:hold},{burst:dx<146});
   if(s.stats[p.side].made){made++;break}
   if(s.ball.mode==='free'||s.owner===q.side)break
  }
  assert.equal(s.stats[p.side].shots,1);assert.equal(s.stats[p.side].attempts3,Number(range>=C.line))
 }
 return made/count
}
function stealRate(mode,count=600){
 let lost=0;
 for(let n=0;n<count;n++){
  const {s,p,q,step,f}=setup(1,35,n,490,(mode==='rear'?-1:1)*(75+n%7*10));
  p.drib=(n%31)/31;
  if(mode==='post')p.post=147;
  if(mode==='exposed')p.exposed=30;
  for(let t=0;t<32;t++){
   step({x:mode==='run'?f:0,sprint:mode==='run',burst:mode==='escape'&&t===3},
    {[mode==='skill'?'skill':'rush']:t===0});
   if(s.owner!==p.side){lost++;break}
  }
 }
 return lost/count
}
function recover(id,gap,sprint){
 const {p,q,step,f}=setup(13,id,0,571,-gap);
 for(let t=0;t<40;t++)step({x:f,sprint:true},{x:f,sprint});
 return Math.round((p.x-q.x)*f)
}
function backdown(id,def){
 const {p,step,f}=setup(id,def,0,327,84);
 const x=p.x;
 for(let t=0;t<46;t++)step({post:!t,x:f},{burst:true});
 return Math.round((p.x-x)*f)
}

test('A green three rewards spacing and timing. Deep, moving, hot and contested releases still miss',()=>{
 const open=shotRate(),guard=shotRate({dx:94}),run=shotRate({mode:'run'});
 const deep=shotRate({range:781}),tap=shotRate({tap:true}),hot=shotRate({mode:'hot',dx:89});
 assert.ok(open>.58&&open<.79&&tap>.28&&tap<open-.18);
 assert.ok(guard>.04&&guard<.29&&hot<.37);
 assert.ok(deep<open*.62&&run>guard&&run<open*.8);
 assert.ok(shotRate({mode:'tired'})<open-.12);
 assert.ok(shotRate({id:15})<open*.26);
 assert.ok(shotRate({offset:5})>shotRate({offset:8}));
 for(const u of Players){
  const {p,s}=setup(u.id,13,0,510,290);p.hot=369;
  const r=H.rating(s,p,{special:true,style:u.off.style});
  assert.ok(r.accuracy<=.75&&r.assisted<=.42,u.title)
 }
});
test('An immediate dribble cancel into a three is a moving shot. Waiting for the plant restores balance',()=>{
 for(const n of [0,1])for(const wait of [0,21]){
  const {p,step,f}=setup(1,13,n,546,205);
  step({burst:true,x:-f});
  for(let i=1;i<9+wait;i++)step();
  step({shoot:true});
  assert.equal(p.act.kind,'shot');assert.equal(p.act.planted,!!wait)
 }
});
test('Size changes hooks and low post resistance. A prepared big can still stop a center',()=>{
 const hook=def=>shotRate({id:15,def,mode:'post',range:151,dx:84,tap:true});
 const small=hook(13),big=hook(14);
 assert.ok(small>big+.24&&small<.86&&big>.09);
 assert.ok(backdown(15,13)>backdown(15,14)+48);
 assert.ok(backdown(24,35)>backdown(13,35)+23);
 assert.ok(shotRate({id:13,def:14,range:151,dx:84})<.5)
});
test('Bad reaches rarely take the ball. Facing the dribble and reading a sprint still pay',()=>{
 const idle=stealRate('idle'),skill=stealRate('skill'),run=stealRate('run');
 assert.ok(idle>.02&&idle<.12&&idle<skill&&skill<.21);
 assert.ok(run>idle&&run<.255&&stealRate('exposed')>idle);
 assert.ok(stealRate('rear')<idle&&stealRate('post')<idle);
 assert.equal(stealRate('escape'),0)
});
test('Holding guard with a late reaction cuts towards the paint, costs energy and accepts steering',()=>{
 for(const side of [0,1]){
  const {p,q,step,f}=setup(0,1,side,580,-96);q.y=78;
  for(let t=0;t<16;t++)step({x:f,sprint:true});
  const behind=(p.x-q.x)*f;
  for(let t=0;t<29;t++)step({x:f,sprint:true},{burst:true});
  assert.ok((p.x-q.x)*f<behind-35&&q.stamina<95&&q.chase&&q.guard);
  step({x:f},{x:-f,burst:true});assert.ok(q.vx*f<0);
  q.stamina=14;step({x:f},{burst:true});assert.ok(!q.sprinting)
 }
 assert.ok(recover(14,148,true)<recover(14,148,false)-64)
});
test('Ordinary button timing works against the CPU. One-button defense also matters after a reaction delay',()=>{
 // First possession against every form twice. No prediction or frame-perfect
 // defense. Wait 14–26 ticks, then tap or hold; vary the release by ±6 ticks.
 function score(level,kind){
  const defending=kind==='guard'||kind==='watch';
  let makes=0;
  for(let n=0;n<78;n++){
   const s=H.create(defending?n%2:13,(17*n+4)%39,{seed:Math.imul(2654435761,n+9001)>>>0,first:+defending});
   const p=s.p[0],i=+defending;
   for(let t=0;t<610;t++){
    const late=t>=14+n%13;
    const input=defending?{burst:late&&kind==='guard'}:
     {shoot:late&&(!p.act||kind==='aim'&&p.act.t<p.act.center+n%13-7)};
    H.step(s,input,CPU.cpu(s,1,level));
    if(s.stats[i].made||s.owner===1-i||s.ball.mode==='free'||s.phase!=='play')break
   }
   makes+=s.stats[i].made
  }
  return makes
 }
 for(const level of [0,1]){
  const guard=score(level,'guard'),watch=score(level,'watch'),tap=score(level,'tap'),aim=score(level,'aim');
  assert.ok(guard>7&&guard<watch-9&&tap>=10&&tap<aim&&aim<50,JSON.stringify({level,guard,watch,tap,aim}))
 }
});
