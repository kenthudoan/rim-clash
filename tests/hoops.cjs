// Offline rules / animation / input regression suite. No DOM or dependencies.
const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['players','motion','signatures','hoops','ai','input','athletes'])require('../src/'+name);
const {step,create}=Hoops;
const drill=(id=0,spot=0,partner=0,other=1)=>create(id,other,{mode:'gym',gym:{spot,partner,free:false},seed:7424318});
function play(s,n,inputs=()=>[],until=()=>false){
 const events=[];
 for(let t=0;t<n&&s.winner==null;t++){
  step(s,...inputs(t,s));events.push(...s.events);
  if(until(s))break
 }
 return events
}
function perfect(p,key='shoot'){
 return {[key]:!p.act||p.act.kind==='shot'&&!p.act.released&&p.act.t<p.act.center-1}
}
test('Only the 37 supplied players and two masked variants, with complete unique kits',()=>{
 assert.equal(Players.length,39);
 assert.equal(new Set(Players.map(p=>p.full)).size,37);
 assert.deepEqual(Players.filter(p=>p.mask).map(p=>p.id),[10,11]);
 const numbers=[6,24,11,12,'',2,23,20,34,5,6,24,23,30,11,34,3,1,35,13,32,33,33,10,34,21,41,15,13,3,3,1,0,17,2,2,34,15,77];
 assert.deepEqual(Players.map(p=>p.no),numbers);
 assert.equal(Athletes.uniforms[0].name,'MIAMI');
 assert.equal(Athletes.uniforms[10].shirt,Athletes.uniforms[0].shirt);
 assert.equal(Athletes.uniforms[11].shirt,'#ffca28');
 assert.equal(Athletes.uniforms[11].trim,'#552095');
 assert.deepEqual(Players.map(p=>p.id),Players.map((p,i)=>i));
 for(const u of Players){
  assert.ok(u.off.label&&u.def.label&&u.heat.label&&u.passive&&u.tip);
  assert.ok(Signatures.jumps[u.off.style]||Signatures.slams[u.off.style],u.off.style);
  assert.ok(Object.values(Signatures.defense).some(group=>group[u.def.style]),u.def.style);
  for(const k of ['three','mid','dunk','finish','block','board','pace','handle','steal','perimeter','interior'])assert.ok(u[k]>=30&&u[k]<=100)
 }
 for(const part of ['off','def','heat'])assert.equal(new Set(Players.map(p=>p[part].label)).size,39);
 for(const i of [0,1]){
  assert.equal(Players[i].cm,Players[i+10].cm);
  for(const key of ['three','mid','dunk','finish','block','pace','handle'])assert.ok(Players[i+10][key]>=Players[i][key])
 }
});
test('Soles and crown lie on the same centimeter scale for both orientations',()=>{
 assert.equal(Players[16].cm,183);assert.equal(Players[14].cm,229);
 for(const u of Players)for(const p of create(u.id,u.id).p){
  const pose=Athletes.standing(p),rig=Athletes.physical(p,pose);
  assert.ok(Math.abs((-rig.head[1]+rig.h-3)*u.height-u.cm)<1e-6);
  assert.equal(pose.front[1],11);assert.equal(pose.back[1],11);
  assert.equal(rig.u.no,u.no);
  assert.equal(rig.flip,p.side?-1:1)
 }
 assert.ok(Athletes.uniforms[15].body>Athletes.uniforms[18].body)
});
test('Game plane, corner and arc agree for both rims. A step-back can cross the line',()=>{
 for(const side of [0,1]){
  const rim=Court.rim[side],d=Motion.direction(side);
  assert.equal(Hoops.value({x:rim-d*474,y:0,side}),2);
  assert.equal(Hoops.value({x:rim-d*475,y:0,side}),3);
  assert.equal(Hoops.value({x:rim,y:-Court.corner,side}),3);
  const s=create(19,19,{first:side});
  const p=s.p[side];p.x=rim-d*402;
  const events=play(s,70,()=>side?[{},perfect(p,'skill')]:[perfect(p,'skill')]);
  assert.equal(events.find(e=>e.type==='release').worth,3)
 }
});
test('Hundreds of precisely timed open shots from six court zones and 39 signature actions',()=>{
 for(const u of Players){
  for(const spot of [0,1,2,3,4,5])for(const key of ['shoot','skill']){
   const s=drill(u.id,spot);
   const events=play(s,190,t=>[s.owner===0&&t<96?perfect(s.p[0],key):{}],s=>s.period!==1);
   const tag=u.title+' '+spot+' '+key;
   if(key==='skill'){
    assert.equal(events.filter(e=>e.type==='special').length>=1,true,tag);
    if(Signatures.slams[u.off.style]&&(spot===0||spot===5)){
     assert.ok(events.some(e=>e.type==='range'),tag);
     assert.equal(s.owner,0);assert.equal(s.stats[0].shots,0);
     assert.ok(!events.some(e=>e.type==='takeoff'),tag);continue
    }
   }
   const rel=events.find(e=>e.type==='release');
   if(rel)assert.equal(rel.perfect,true,tag);
   assert.equal(s.stats[0].shots,1,tag);assert.equal(s.stats[0].made,1,tag);
   assert.equal(events.filter(e=>e.type==='basket').length,1,tag);
   if(key==='shoot')assert.equal(s.score[0],[3,2,2,2,3,3][spot],tag)
  }
 }
});
test('Signature dunks on both rims keep the ball through the turn and release the rim continuously',()=>{
 const styles=new Set();
 for(const u of Players){
  if(!Signatures.slams[u.off.style])continue;
  styles.add(u.off.style);
  for(const side of [0,1]){
   const s=side?drill(0,2,2,u.id):drill(u.id,2);
   let touched=false,landed=false,last=null;
   for(let t=0;t<128;t++){
    const buttons={heat:t===1,skill:t===6};
    step(s,side?{}:buttons,side?buttons:{});
    const p=s.p[side],d=p.act,pose=Motion.sample(p,s.owner===side,s.frame);
    const hand=Motion.point(p,pose.near);
    const delta=last?Math.hypot(hand.x-last.x,hand.z-last.z):0;
    if(d?.kind==='dunk'){
     if(d.reverse&&d.t===d.turn){
      assert.ok(Math.abs(s.ball.x-last.ball)<12,u.off.style+' ball snapped at turn');
      assert.ok(delta<18)
     }
     if(d.t===d.contact){
      touched=true;
      assert.ok(delta<11,u.off.style+' changed grip too late');
      assert.ok(Math.hypot(hand.x-Court.rim[side],hand.z-Court.height)<11);
      if(!['hammer','crush','two'].includes(d.form))assert.ok(pose.far[0]>50)
     }
     last={...hand,ball:s.ball.x}
    }else if(last){
     landed=true;
     assert.ok(delta<32,u.off.style+' popped on landing');
     break
    }
   }
   assert.ok(touched&&landed&&s.stats[side].dunks===1,u.off.style+' did not finish')
  }
 }
 assert.equal(styles.size,11)
});
test('A drive from the practice paint finishes for bigs and non-dunking guards',()=>{
 for(const u of Players){
  const s=drill(u.id,2);
  const fx=play(s,120,t=>[{rush:t===0}],s=>s.period!==1);
  assert.equal(s.stats[0].shots,1,u.title);
  if(u.dunk<65)assert.ok(fx.some(e=>e.type==='release'&&['lay','scoop'].includes(e.style)),u.title);
  else assert.equal(s.stats[0].dunks,1,u.title);
 }
});
test('Court specialists retain different timing windows, ranges and release types',()=>{
 const window=(id,spot)=>{const s=drill(id,spot);step(s,{shoot:true});return Hoops.meter(s,0)};
 const deep=window(13,5),big=window(15,5);
 assert.ok(deep.size>big.size*2.5&&deep.assisted>big.assisted*2&&deep.center<big.center);
 assert.ok(window(2,0).size>window(0,0).size);
 assert.ok(window(7,4).size>window(7,0).size);
 assert.ok(window(1,1).size>window(1,0).size);
 assert.ok(Hoops.dunkRange(drill(27).p[0])>Hoops.dunkRange(drill(1).p[0]));
 const s=drill(25,1);s.p[0].y=92;
 const fx=play(s,140,()=>[perfect(s.p[0],'skill')]);
 assert.ok(fx.some(e=>e.type==='bank')&&fx.some(e=>e.tag==='Ném bảng trúng'));
 const k=drill(1,1),d=drill(26,1);
 for(const q of [k,d])step(q,{skill:true});
 assert.equal(k.p[0].act.motion,'fade');assert.equal(d.p[0].act.motion,'knee')
});
test('Nine-tick quick taps, early and late releases and protected pump fakes',()=>{
 for(const [ticks,grade] of [[0,'Chạm ném'],[9,'Chạm ném'],[13,'Hơi sớm'],[61,'Hơi muộn']]){
  const s=drill(0);
  const events=play(s,98,t=>[t===0&&ticks===0?{tap:1,up:{shoot:0}}:t===ticks?{up:{shoot:ticks}}:{shoot:t<ticks}]);
  assert.equal(events.find(e=>e.type==='release').mark,grade)
 }
 const s=drill(1);
 step(s,{shoot:true});step(s,{shoot:true,burst:true});
 assert.equal(s.p[0].pose,'fake');
 play(s,23);assert.equal(s.stats[0].shots,0);assert.equal(s.owner,0)
});
test('No drift; early crossover can branch into a queued jump shot',()=>{
 const s=drill(16),p=s.p[0];
 step(s,{x:1});assert.ok(p.vx>5);
 step(s,{x:-1});assert.ok(p.vx<-5);step(s);
 const still=p.x;play(s,15);assert.equal(still,p.x);
 const events=play(s,84,t=>[t===0?{burst:true}:t===2?{tap:1,up:{shoot:3}}:{}]);
 assert.equal(events.filter(e=>e.type==='release').length,1);
 assert.equal(s.stats[0].shots,1);
 assert.equal(events.find(e=>e.type==='release').mark,'Chạm ném')
});

test('All defensive signatures trigger once on defense with an independent cooldown',()=>{
 for(const u of Players){
  const s=create(1,u.id),p=s.p[1];p.cd[3]=111;
  const ev=play(s,23,()=>[{}, {skill:true}]);
  assert.equal(ev.filter(e=>e.type==='special'&&e.defense).length,1,u.title);
  assert.equal(p.cd[3],88);assert.equal(p.cd[4],u.def.cd*60-22,u.title);
  p.energy=100;step(s,{}, {heat:true});assert.equal(p.hot,540);
  assert.equal(p.cd[3],0);assert.equal(p.cd[4],0)
 }
});
test('Defensive reach: contest time and positioning matter, bigs can catch a dunk with one hand',()=>{
 function count(id,signature){
  let blocks=0,reverse=0,catches=0;
  for(let dist=69;dist<198;dist+=22)for(let t=2;t<30;t+=3){
   const s=drill(0,2,1,id);
   s.gym.free=true;
   const [p,q]=s.p;q.x=p.x+dist;q.y=0;
   const fx=play(s,59,n=>[{rush:n===0},n===t?{[signature?'skill':'shoot']:true}:{}]);
   blocks+=s.stats[1].blocks;
   if(fx.some(e=>e.reverse))reverse++;
   if(fx.some(e=>e.caught))catches++;
   assert.ok(s.stats[0].made+s.stats[1].blocks<=1)
  }
  return {blocks,reverse,catches}
 }
 for(const id of [6,14,24]){
  const normal=count(id,false),signature=count(id,true),small=count(13,false);
  assert.ok(normal.blocks>small.blocks+18);
  assert.ok(signature.catches>0&&signature.blocks>15&&signature.blocks<60,JSON.stringify(signature))
 }
 assert.ok(count(6,true).reverse>0)
});
test('Auto-rebound support leads into a catch, offensive putback and a real pressure steal',()=>{
 const s=drill(15,2);s.gym.free=true;
 const p=s.p[0];s.owner=-1;
 Object.assign(s.ball,{mode:'free',age:14,x:p.x+33,y:p.y,z:134,vz:-1,last:0,missed:true,attempt:true});
 const fx=play(s,108,t=>[{rush:t===0}]);
 assert.ok(fx.some(e=>e.type==='board'&&e.off));
 assert.ok(fx.some(e=>e.tag==='Úp bồi'));
 assert.equal(s.stats[0].dunks,1);assert.equal(s.stats[0].offensive,1);
 const loose=create(2,7);loose.owner=-1;
 Object.assign(loose.ball,{mode:'free',z:20,x:loose.p[0].x+18,y:14,last:0,age:8,missed:true});
 play(loose,110,()=>[{burst:true}],s=>s.owner>=0);
 assert.equal(loose.owner,0);assert.equal(loose.stats[0].rebounds,1);
 const steal=create(15,35,{seed:1});steal.p[0].shield=0;steal.p[1].x=steal.p[0].x+140;
 const got=play(steal,32,t=>[{}, {skill:!t}]);
 assert.ok(got.some(e=>e.type==='steal'));
 assert.equal(steal.owner,1);assert.equal(steal.stats[1].steals,1)
});
test('14-second violation, game clock, golden goal, final shot in flight, first-to-eleven',()=>{
 const s=create(2,7);
 play(s,Court.clock);assert.equal(s.phase,'turn');assert.equal(s.last.tag,'Hết giờ tấn công');
 play(s,60);assert.equal(s.owner,1);assert.equal(s.stats[0].loss,1);
 const overtime=create(0,13);overtime.time=1;step(overtime);
 assert.equal(overtime.extra,true);assert.equal(overtime.winner,null);
 overtime.p[0].x=Court.rim[0]-245;overtime.p[1].x=Court.mid;
 play(overtime,200,()=>[perfect(overtime.p[0])]);
 assert.equal(overtime.winner,0);assert.equal(overtime.score[0],2);
 const buzzer=create(13,9);buzzer.time=Players[13].release+2;
 buzzer.score[1]=2;buzzer.stats[1].points=2;
 play(buzzer,buzzer.time,()=>[perfect(buzzer.p[0])]);
 assert.equal(buzzer.ball.mode,'flight');assert.equal(buzzer.winner,null);
 play(buzzer,200);assert.equal(buzzer.winner,0);assert.deepEqual(buzzer.score,[3,2]);
 const goal=create(0,1);goal.score[0]=9;goal.stats[0].points=9;
 goal.p[0].x=Court.rim[0]-245;goal.p[1].x=Court.mid;
 play(goal,180,()=>[perfect(goal.p[0])]);assert.equal(goal.winner,0);
 const ended=JSON.stringify(goal);
 play(goal,10);assert.equal(JSON.stringify(goal),ended)
});
test('Five racks, money balls, perfect 30 and time limit including a shot at the horn',()=>{
 for(const u of Players){
  const s=create(u.id,0,{mode:'rack'});
  play(s,3900,()=>[s.owner===0?perfect(s.p[0]):{}]);
  assert.equal(s.winner,0,u.title);assert.equal(s.score[0],30,u.title);
  assert.equal(s.rack.index,25);assert.equal(s.stats[0].bonus,5);
  assert.deepEqual(s.rack.marks,Array(5).fill([1,1,1,1,2]).flat())
 }
 const s=create(2,1,{mode:'rack'});s.time=44;
 play(s,220,()=>[perfect(s.p[0])]);assert.equal(s.winner,0);assert.equal(s.score[0],1);
 const short=create(2,1,{mode:'rack'});short.time=3;play(short,21);assert.equal(short.winner,0)
});
test('Training partner attacks from all six selected spots and resets the same drill',()=>{
 for(const id of [1,13,14,30,37])for(let spot=0;spot<6;spot++){
  const s=drill(0,spot,2,id);
  const start=[s.p[1].x,s.p[1].y];
  assert.equal(s.owner,1);
  const fx=play(s,336,()=>[{},CPU.cpu(s,1,1)],s=>s.period>1);
  assert.ok(fx.some(e=>e.type==='release'||e.type==='slam'),id+' at '+spot);
  assert.equal(s.period,2);
  assert.deepEqual([s.p[1].x,s.p[1].y],start)
 }
});
test('Replaying the same actions and seed produces the same final score and stats',()=>{
 for(let a=0;a<Players.length;a++){
  const b=(a+12)%39;
  const initial=()=>create(a,b,{first:a%2,seed:439173+a*51});
  const s=initial(),mirror=initial();
  const bot=()=>[CPU.cpu(s,0,1),CPU.cpu(s,1,1)];
  while(s.winner==null&&s.frame<15000){
   const inputs=bot();
   step(s,...inputs);step(mirror,...inputs);
   for(const p of [...s.p,s.ball])assert.ok(Number.isFinite(p.x+p.y+p.z));
   if(s.phase==='play')assert.equal(s.owner>=0,s.ball.mode==='carry')
  }
  assert.notEqual(s.winner,null);
  assert.deepEqual(s,mirror);
  for(const [i,o] of s.stats.entries()){
   assert.equal(o.points,s.score[i]);
   assert.equal(o.made*2+o.threes,o.points);
   assert.ok(o.shots>=o.made&&o.made>=o.dunks+o.layups)
  }
 }
});
