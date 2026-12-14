// Court regressions. Only the contact fixtures set positions directly.
const test=require('node:test'),assert=require('node:assert/strict');
for(const n of ['players','motion','signatures','hoops','ai','input','sync','relay'])require('../src/'+n);
const H=Hoops,R=Relay,C=Court,P=Players;

const wire=s=>RoomSync.readState(JSON.parse(JSON.stringify(RoomSync.packState(s))),s.p.map(p=>p.id));
test('Race targets, both baskets, timed and untimed matches round-trip through the wire',()=>{
 assert.deepEqual(H.rules(),{target:11,timed:true});
 for(const n of [0,1.2,100,Infinity,'7'])assert.equal(H.validTarget(n),false);
 for(const target of [1,5,7,11,21,99])for(const side of [0,1]){
  const s=H.create(2,2,{first:side,target});
  const p=s.p[side];s.score[side]=s.stats[side].points=target-1;
  for(let n=0;n<250&&s.winner===null;n++){
   const keys={shoot:s.owner===side&&(!p.act||p.act.t<p.act.center-1)};
   H.step(s,...(side?[{},keys]:[keys,{}]));
   const rx=wire(s);assert.ok(rx);assert.equal(rx.target,target);assert.equal(rx.timed,false);
   assert.equal(rx.time,C.match);assert.deepEqual(rx.score,s.score)
  }
  assert.equal(s.winner,side);assert.equal(s.score[side],target+2)
 }
 const time=H.create(2,1,{target:21,timed:true});
 time.time=1;time.score[1]=time.stats[1].points=2;H.step(time);
 assert.equal(time.winner,1);assert.ok(wire(time))
});
test('Guard ratings change with the matchup and the part of the floor',()=>{
 for(const p of P)for(const key of ['interior','perimeter'])assert.ok(p[key]>=30&&p[key]<=100);
 function compare(id,d){
  const s=H.create(1,id),[p,q]=s.p;
  p.x=C.rim[0]-d;q.x=p.x+121;q.y=p.y;q.guard=true;
  return H.contact(s,0)
 }
 assert.ok(compare(14,160)>compare(35,160));
 assert.ok(compare(35,485)>compare(14,485));
 assert.ok(compare(14,160)>compare(14,485));
 const s=H.create(13,14),[p,q]=s.p;
 p.x=C.rim[0]-329;q.x=p.x+83;q.y=p.y;
 let warn=0,stand=0;
 for(let i=0;i<112;i++){
  H.step(s,{post:!i,x:1},{burst:true});
  if(s.events.some(e=>e.type==='pressure'))warn=i;
  if(s.events.some(e=>e.type==='stand')){stand=i;break}
 }
 assert.ok(warn>0&&stand>warn&&stand<110);
 assert.ok(!p.post&&p.exposed>0&&!p.shield&&p.postCd>0);
 H.step(s,{post:true},{burst:true});assert.equal(p.post,0);
 assert.ok(wire(s))
});
test('A dig creates a playable loose ball. Either player can recover by chasing.',()=>{
 let tip;
 for(let i=0;i<120&&!tip;i++){
  const s=H.create(0,35,{seed:((i+9)*2654435761)>>>0});
  const [p,q]=s.p;p.x=C.rim[0]-329;q.x=p.x+83;p.shield=0;q.y=i%2?34:0;
  const delay=37+i%34;
  for(let n=0;n<delay+35;n++){
   H.step(s,{post:!n,x:1},{burst:true,rush:n===delay});
   if(s.events.some(e=>e.type==='tip')){tip=s;break}
  }
 }
 assert.ok(tip&&tip.ball.loose&&tip.owner===-1);
 for(const i of [0,1]){
  const s=wire(tip),clock=s.shotClock;
  const chase={burst:true,sprint:true};
  let n=0;
  while(s.owner<0&&n++<180)H.step(s,...(i?[{},chase]:[chase,{}]));
  assert.equal(s.owner,i);assert.ok(n>=14&&n<180);
  assert.equal(s.stats[1].steals,i);assert.ok(i?s.shotClock===C.clock:s.shotClock<clock)
 }
});
test('Dunk signatures cannot launch from outside. Close attempts may miss, especially over a center.',()=>{
 for(const u of P.filter(p=>Signatures.slams[p.off.style]))for(const side of [0,1]){
  const s=H.create(u.id,u.id,{first:side});
  for(let t=0;t<90;t++){
   const keys={skill:!t};
   H.step(s,...(side?[{},keys]:[keys,{}]));
   assert.notEqual(s.p[side].act?.kind,'dunk')
  }
  assert.equal(s.stats[side].shots,0)
 }
 for(const id of [0,10,15,36])for(const side of [0,1]){
  const rates=[false,true].map(crowd=>{
   let ok=0,missed=0;
   for(let i=0;i<128;i++){
    const s=H.create(...(side?[14,id]:[id,14]),{seed:((i+9)*2654435761)>>>0,first:side});
    const p=s.p[side],q=s.p[1-side],f=Motion.direction(side);
    p.x=C.rim[side]-145*f;q.x=p.x+(crowd?87:-312)*f;q.y=p.y;
    for(let t=0;t<60;t++){
     const keys={skill:!t};
     H.step(s,...(side?[{},keys]:[keys,{}]));
     if(s.stats[side].dunkMisses){
      missed++;assert.equal(s.ball.mode,'free');assert.equal(s.score[side],0);assert.ok(wire(s));break
     }
     if(s.stats[side].dunks){ok++;break}
    }
   }
   assert.equal(ok+missed,128);assert.ok(missed>0&&ok>0);return ok
  });
  assert.ok(rates[0]>rates[1]+22,JSON.stringify(rates))
 }
});
function contact(off,whom,extra={},offset=0){
 const s=H.create(6,6,{first:off,target:9});
 s.owner=-1;s.stats[off].shots=1;
 Object.assign(s.ball,{mode:'free',z:700,x:C.mid,y:111,last:off});
 H.step(s,{shoot:whom.includes(0)},{shoot:whom.includes(1)});
 const b=s.ball;
 Object.assign(b,{mode:'flight',x:C.rim[off],y:0,z:333,vz:-1,age:12,life:30,worth:3,attempt:true,...extra});
 for(const i of whom){
  const p=s.p[i],a=p.act;
  a.t=a.peak;p.z=a.rise;
  const hand=Motion.point(p,Motion.sample(p,false,s.frame+1).near);
  a.rise+=b.z-5-hand.z;a.x=a.tx=p.x-hand.x+b.x+offset;a.y=a.ty=b.y;a.t--;
 }
 H.step(s);return s
}
test('Whistles require actual hand contact. Check both teams, two/three points, roll and double interference.',()=>{
 for(const i of [0,1]){
  const def=1-i;
  for(const worth of [2,3])for(const extra of [{},{mode:'roll',span:16,r0:14,theta:0,lr:1},{mode:'free',rimHit:true}]){
   const s=contact(i,[def],{...extra,worth});
   assert.equal(s.score[i],worth);assert.equal(s.stats[def].goaltends,1);
   assert.equal(s.last.tag,'Lỗi can thiệp bóng (thủ)');assert.ok(wire(s));
   for(let n=0;n<84;n++)H.step(s);
   assert.equal(s.score[i],worth);assert.equal(s.owner,def);
   assert.ok(H.rimDistance(s.p[def])>C.mid)
  }
  const attack=contact(i,[i]);assert.equal(attack.phase,'turn');assert.equal(attack.next,def);
  assert.equal(attack.stats[i].goaltends,1);assert.deepEqual(attack.score,[0,0]);
  const both=contact(i,[0,1]);assert.equal(both.ball.x,C.mid);assert.equal(both.owner,-1);
  assert.deepEqual(both.stats.map(v=>v.goaltends),[1,1]);
  const far=contact(i,[def],{},235);assert.equal(far.stats[def].goaltends,0);
  const x=C.rim[i]-58*Motion.direction(i);
  const drop={x,vx:6*Motion.direction(i)};
  assert.equal(contact(i,[def],drop).last?.tag,'Lỗi can thiệp bóng (thủ)');
  const air={...drop,vx:0};
  assert.equal(contact(i,[def],air).stats[def].goaltends,0);
  assert.equal(contact(i,[def],{...drop,vz:1,vx:4*Motion.direction(i),banked:true,glassHigh:true}).stats[def].goaltends,1)
 }
});
test('Recovering a block or a tip does not reset the clock. An offensive rim rebound does.',()=>{
 for(const kind of ['loose','blocked','rimHit','air'])for(const side of [0,1]){
  const s=H.create(0,1);s.owner=-1;s.shotClock=178;
  Object.assign(s.ball,{last:0,mode:'free',x:s.p[side].x,y:s.p[side].y,z:80,age:17,[kind]:true});
  H.step(s);assert.equal(s.owner,side);
  assert.equal(s.shotClock,side?C.clock:kind==='rimHit'?600:177)
 }
});
