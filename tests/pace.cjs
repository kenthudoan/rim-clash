// Fixed-tick gameplay checks. Every matchup below works on either side of the court.
const test=require('node:test'),assert=require('node:assert/strict');
for(const module of ['players','motion','signatures','hoops','ai','input','sync'])require('../src/'+module);
const H=Hoops;
function drill(id,def=1,side=0,range=301,dx=90,seed=57){
 const s=H.create(...(side?[def,id]:[id,def]),{first:side,seed});
 const f=side?-1:1,p=s.p[side],q=s.p[1-side],events=[];
 p.x=Court.rim[side]-f*range;p.y=q.y=0;q.x=p.x+f*dx;p.shield=p.burst=0;
 const step=(a={},b={})=>{H.step(s,...(side?[b,a]:[a,b]));events.push(...s.events)};
 const run=(n,a={},b={})=>{while(n--)step(a,b)};
 return {s,p,q,f,step,run,events}
}
test('Shift and the outer circle cost stamina only in motion, exhaust once and recover at the notch',()=>{
 const {p,q,step,run}=drill(13,28,0,720,550);
 run(12,{sprint:true});assert.equal(p.stamina,100);assert.ok(!p.sprinting);
 step({x:1});const base=p.vx;step({x:1,sprint:true});
 assert.ok(p.vx>base*1.2&&p.sprinting&&p.stamina<100);
 step({x:-1,sprint:true});assert.ok(p.vx<0);
 for(let n=0;n<171&&!p.tired;n++)step({x:n%40<20?-1:1,sprint:true});
 assert.ok(p.tired&&p.stamina===0);step({x:1,sprint:true});assert.ok(!p.sprinting);
 const before=p.x;run(16);assert.equal(p.x,before);assert.equal(p.stamina,0);
 for(let i=0;i<100&&p.tired;i++){assert.ok(p.stamina<H.FUEL.resume);step()}
 assert.ok(!p.tired&&p.stamina>=H.FUEL.resume);
 step({x:1,sprint:true});assert.ok(p.sprinting);
 assert.equal(q.stamina,100);step();assert.ok(!p.sprinting&&p.vx===0);
 const edge=drill(30);edge.p.x=66;edge.step({x:-1,sprint:true});assert.equal(edge.p.stamina,100)
});
test('A post moves the ball to the outside shoulder. Strength, the defender and the chosen exit matter',()=>{
 function advance(a,b,side,post){
  const {p,q,f,step,run,s}=drill(a,b,side,392,84);const x=p.x;
  run(9,{}, {burst:true});step({post,x:f},{burst:true});run(50,{x:f,sprint:true},{burst:true});
  if(post){
   assert.ok(p.post&&!p.sprinting&&p.face===-f);
   assert.ok((s.ball.x-p.x)*f<-35);assert.ok(q.guard&&H.wall(s,p))
  }
  return (p.x-x)*f
 }
 for(const side of [0,1]){
  const strong=advance(15,30,side,true),weak=advance(16,15,side,true);
  assert.ok(strong>weak+67);assert.ok(strong>advance(15,30,side,false)+65);
  const pos=drill(24,15,side,292,84);
  pos.step({post:true});pos.run(6);pos.step({burst:true,y:-1});
  assert.equal(pos.p.act.form,'spin');assert.equal(pos.p.post,0);
  pos.run(16);assert.ok(pos.p.y<-74&&pos.p.turn>0);
  const shot=drill(1,9,side,298);shot.step({post:true});shot.step({shoot:true});
  assert.equal(shot.p.act.style,'turn');assert.ok(shot.p.act.backdown&&shot.p.act.motion==='fade');
  const hook=drill(14,1,side,139);hook.step({post:true});hook.step({shoot:true});
  assert.equal(hook.p.act.motion,'hook');assert.ok(hook.p.act.loft>10)
 }
 const t=drill(8);t.step({post:true});t.run(7);t.step({post:true});assert.equal(t.p.post,0);
 t.step();t.step({post:true});assert.equal(t.p.post,0);t.run(30);t.step({post:true});t.run(180);assert.equal(t.p.post,0)
});
test('A swipe makes a single read. Back-down and a timed escape beat reaching. Missing costs recovery',()=>{
 const result={idle:0,run:0,sprint:0,rear:0,post:0,escape:0,skill:0};
 const samples=225;
 for(const mode of Object.keys(result))for(let k=0;k<samples;k++){
  const side=k%2,dx=(mode==='rear'?-1:1)*(75+k%7*10);
  const {p,q,s,step,f,events}=drill(1,35,side,470,dx,Math.imul(k+319,822171));
  p.drib=k%21/21;
  if(mode==='post')p.post=108;
  for(let frame=0;frame<27;frame++){
   step({x:mode==='run'||mode==='sprint'?f:0,sprint:mode==='sprint',burst:mode==='escape'&&frame===3},
    {[mode==='skill'?'skill':'rush']:!frame});
  }
  result[mode]+=s.stats[q.side].steals;
  assert.ok(events.filter(e=>['steal','safe'].includes(e.type)).length<=1);
  if(mode==='escape'){
   assert.equal(s.owner,side);assert.ok(q.cd[2]>45&&q.act?.kind==='steal');
   assert.ok(events.some(e=>e.tag==='Né cướp bóng'))
  }
 }
 assert.ok(result.idle<samples*.17&&result.rear<samples*.18,JSON.stringify(result));
 assert.ok(result.post<result.idle&&result.escape===0);
 assert.ok(result.run>result.idle&&result.sprint>=result.run&&result.sprint<samples*.37);
 assert.ok(result.skill<samples*.41&&result.skill>result.idle);
 // A distant defender behind the dribbler cannot earn a free takeaway.
 const r=drill(15,35,0,460,-316,1);r.step({},{skill:true});r.run(32);assert.equal(r.s.owner,0)
});
test('A planted defender stops straight-line dunks. A tired finisher can still lay up or shoot',()=>{
 for(const side of [0,1])for(const name of ['rush','skill']){
  const open=drill(10,6,side,175,-290);open.step({[name]:true});open.run(45);
  assert.equal(open.s.stats[side].dunks,1);
  const sealed=drill(10,6,side,175,84);sealed.run(20,{},{burst:true});
  sealed.step({[name]:true},{burst:true});assert.ok(sealed.p.act.tough&&sealed.p.act.kind==='shot');
  sealed.run(90);assert.equal(sealed.s.stats[side].dunks,0);
  const empty=drill(15,1,side,148,-259);empty.p.stamina=11;
  assert.ok(!H.canDunk(empty.p));empty.step({[name]:true});
  assert.equal(empty.p.act.kind,'shot');assert.ok(['lay','scoop'].includes(empty.p.act.style));
  const lane=drill(0,6,side,476,162);lane.run(20,{},{burst:true});
  lane.step({[name]:true},{burst:true});lane.run(30,{},{burst:true});
  assert.ok(lane.events.some(e=>e.type==='stop'));assert.equal(lane.s.owner,side);
  assert.equal(lane.s.stats[side].dunks,0)
 }
 const short=drill(10,1,0,500);short.p.stamina=26;short.step({skill:true});
 assert.equal(short.p.cd[3],0);assert.ok(short.events.some(e=>e.type==='spent'));
 short.step({shoot:true});assert.equal(short.p.act.kind,'shot')
});
test('Sprint chase-downs have a real timing window on both baskets, with no remote or late blocks',()=>{
 function defend(side,offset,dt,sprint,id=1){
  const {s,step,events,f}=drill(0,id,side,205,-offset);
  for(let t=0;t<47;t++)step({rush:t===0},t===dt?{shoot:true}:t<dt?{sprint,x:f}:{});
  assert.ok(s.stats[side].dunks+s.stats[1-side].blocks<=1);
  return events.find(e=>e.type==='block')?.tag
 }
 for(const side of [0,1]){
  let burst=0,normal=0,tall=0;
  for(let dt=2;dt<=25;dt++){
   if(defend(side,185,dt,true)==='Chắn bóng truy cản')burst++;
   if(defend(side,185,dt,false))normal++;
   if(defend(side,185,dt,true,6))tall++
  }
  assert.ok(burst>normal+5&&burst>=7&&tall>=burst,[burst,normal,tall].join('/'));
  assert.ok(!defend(side,185,32,true));assert.ok(!defend(side,603,12,true))
 }
});
test('A moving, contested or very deep three is more difficult than a balanced one. Two-point looks stay distinct',()=>{
 const look=(id,dist,space,run=false)=>{
  const {p,q,s}=drill(id,1,0,dist,space);
  q.guard=true;q.stance=23;p.drive=run?1:0;
  return H.rating(s,p)
 };
 for(const id of [0,2,7,11,13,17,19,38]){
  const open=look(id,540,263),guard=look(id,540,90),running=look(id,540,263,true),deep=look(id,839,260);
  assert.ok(open.size>guard.size*1.8&&open.assisted>guard.assisted*2);
  assert.ok(open.size>running.size&&open.assisted>running.assisted);
  assert.ok(open.size>deep.size&&open.assisted>deep.assisted);
  assert.ok(open.assisted<.6&&open.size<7);
 }
 assert.ok(look(13,702,300).size>look(0,702,300).size*1.72);
 assert.ok(look(2,530,310).assisted>look(15,530,310).assisted*3);
 assert.ok(look(1,314,108).size>look(1,538,108).size*2)
});
test('All 39 on-court passive markers are tied to reachable play, including both masked variants',()=>{
 for(const u of Players){
  const id=u.id,arc=[2,7,13,19,38].includes(id);
  const range=arc?595:[4,6,14,15,23,27,29,34,36,37].includes(id)?141:296;
  const {p,q,s,step,run}=drill(id,1,0,range,159);
  if(id===33)s.stats[0].streak=1;
  if(id===17)s.score[1]=3;
  if(id===7)p.y=219;
  if(id===25)p.y=78;
  if([0,10,20].includes(id)){
   const t=H.create(id,1);H.step(t,{x:1,sprint:true});H.step(t,{x:1,sprint:true});
   assert.ok(t.p[0].trait>0,u.title);continue
  }
  if([22,35,6,23,9,29].includes(id)){
   const t=H.create(1,id);
   if(id===9||id===23){
    t.owner=-1;Object.assign(t.ball,{mode:'free',age:4,x:1100,y:13,z:199,vz:-1,last:0})
   }
   for(let tick=0;tick<10;tick++)H.step(t,{},[22,35].includes(id)?{burst:true,y:.8}:{shoot:!tick});
   assert.ok(t.p[1].trait>0,u.title);continue
  }
  if(id===4){const t=H.create(0,id);H.step(t,{},{rush:true});assert.ok(t.p[1].trait>0);continue}
  if([8,15,24].includes(id))step({post:true});
  else if([5,16,19,31,38].includes(id))step({burst:true,x:-1});
  else if([27,32,36].includes(id))step({rush:true});
  else step({shoot:true});
  assert.ok(p.trait>0,u.title+' missing trait');
  assert.equal(q.trait,0)
 }
});
test('Fast stops, signature footwork and reserves depend on the player',()=>{
 const stop=id=>{
  const t=drill(id,28,0,634,360);t.run(6,{x:1,sprint:true});t.step({shoot:true});return t.p.act
 };
 assert.ok(stop(13).center<Players[13].release&&stop(13).planted);
 assert.ok(!stop(1).planted);
 const sprint=id=>{const s=H.create(id,1);for(let i=0;i<18;i++)H.step(s,{x:1,sprint:true});return s.p[0].stamina};
 assert.ok(sprint(10)>sprint(0)&&sprint(0)>sprint(1));
 const a=drill(24),b=drill(13);
 for(const t of [a,b]){t.step({post:true});t.step({burst:true})}
 assert.ok(a.p.act.n<b.p.act.n&&a.p.stamina>b.p.stamina);
 const base=drill(2,1,0,545,235),moving=drill(2,1,0,545,235);moving.p.fresh=0;
 base.step({shoot:true});moving.run(6,{x:1});moving.step({shoot:true,x:1});
 assert.equal(base.p.act.center,Players[2].release);assert.ok(moving.p.act.center>base.p.act.center)
});
test('Touch, keyboard and room packets keep both held sprint and one-frame post taps',()=>{
 const t=new Controls.Timeline();
 t.axis(1,0,4,true);t.button('post',true,5);t.button('post',false,6);
 const input=t.read(15);assert.deepEqual(input,{x:1,y:0,sprint:true,tap:32});
 assert.deepEqual(Controls.hold(input),{x:1,y:0,sprint:true});
 t.axis(1,0,19);assert.ok(!t.read(20).sprint);
 assert.deepEqual(RoomSync.control(input),input);
 assert.deepEqual(RoomSync.control({sprint:1,post:'true',tap:64}),{x:0,y:0});
 const s=H.create(28,10,{first:1});H.step(s,{x:1,sprint:true},input);
 assert.ok(s.p[1].post>0&&s.p[0].sprinting);
 const wire=o=>JSON.parse(JSON.stringify(o));
 const check=s=>RoomSync.readState(wire(RoomSync.packState(s)),[28,10]);
 const r=check(s);
 for(let n=0;n<80;n++){
  const a={burst:true,sprint:n<38},b={burst:n===15,y:n<10?1:0,shoot:n===23};
  H.step(r,a,b);H.step(s,a,b);
  assert.deepEqual(RoomSync.packState(r),RoomSync.packState(s))
 }
 s.p[1].stamina=101;assert.equal(check(s),null);
 s.p[1].stamina=100;s.p[1].post=181;assert.equal(check(s),null)
});

test('Four coached drills use real moves, recognize failures and return the next ball',()=>{
 for(const lesson of [1,2,3,4]){
  const s=H.create(0,1,{mode:'gym',gym:{lesson}}),g=s.gym;
  function take(play){
   for(let i=0;i<600&&!g.result;i++){
    const [p,q]=s.p,n=s.frame-g.begin;
    const input=lesson===1?{post:n===62,burst:n===81}:
     lesson===2?{post:n===29,x:n>=35&&n<63?1:0,shoot:s.owner===0&&n>=69&&(!p.act||p.act.t<p.act.center-1)}:
     lesson===3?{x:n>=45?-1:0,sprint:n>=45,shoot:q.act?.t===11}:{burst:true};
    H.step(s,play?input:{},CPU.cpu(s,1))
   }
   assert.ok(g.result&&s.phase!=='play');assert.equal(g.success,play,g.result);
   const first=g.begin;while(s.phase!=='play'&&s.frame-first<780)H.step(s);
   assert.ok(g.begin>first&&s.phase==='play'&&!g.result&&s.p[0].stamina===100)
  }
  take(false);take(true);
  assert.equal(g.tries,2);assert.equal(g.passes,1);
  if(lesson===3)assert.equal(s.stats[0].blocks,1);
  H.resetGym(s,{lesson:0,partner:0});assert.ok(!g.lesson&&!g.passes&&!g.tries&&!H.active(s,1))
 }
});

test('The CPU plays distinct first possessions with the same opponents and seeds',()=>{
 function plays(id){
  const tally={};
  for(let j=0;j<24;j++){
   const s=H.create(id,(j*17+4)%39,{seed:333+j*1421});
   const p=s.p[0],seen=new Set();
   for(let t=0;t<440&&s.owner===0;t++){
    H.step(s,CPU.cpu(s,0),CPU.cpu(s,1));
    if(p.post)seen.add('post');
    if(p.sprinting)seen.add('run');
    const a=p.act;
    if(a?.kind!=='shot'||a.t>2)continue;
    if(a.style==='turn')seen.add('fade');
    if(a.style==='posthook')seen.add('hook');
    if(a.style==='jelly'&&a.motion==='finish')seen.add('jelly');
    if(Motion.value(p)!==3)continue;
    if(a.braked)seen.add('brake');
    if(Math.abs(p.y)>165)seen.add('corner');
    if(t<16)seen.add('catch');
    if(p.retreat)seen.add('step')
   }
   for(const key of seen)tally[key]=(tally[key]||0)+1
  }
  return tally
 }
 const james=plays(0),kobe=plays(1),klay=plays(2),ray=plays(7),curry=plays(13),shaq=plays(15);
 assert.ok(james.run>=10&&kobe.post>=5&&kobe.fade>=2);
 assert.ok(klay.catch>=6&&curry.brake>=8&&ray.corner>=10);
 assert.ok(shaq.hook>=3&&plays(37).hook>=2);
 assert.ok(plays(19).step>=8&&plays(34).jelly>=4)
});

test('CPU shooters choose a launch spot for the footwork, on either basket',()=>{
 function shots(id,side){
  const plays=[];
  for(let j=0;j<39;j++){
   const pair=[id,(j*17+4)%39];
   const s=H.create(...(side?pair.reverse():pair),{seed:333+j*1421,first:side}),p=s.p[side];
   for(let t=0;t<390&&s.owner===side;t++){
    H.step(s,CPU.cpu(s,0),CPU.cpu(s,1));
    const a=p.act;
    if(!a?.special||a.kind!=='shot'||!a.released)continue;
    const r=H.rating(s,{...p,x:a.fromX,y:a.fromY},a);
    plays.push({three:r.worth===3,d:r.d,retreat:p.retreat,form:a.style});
    break
   }
  }
  return plays
 }
 for(const side of [0,1]){
  for(const id of [4,19,38]){
   const looks=shots(id,side);
   const placed=looks.filter(v=>v.three&&!v.retreat&&v.d<620);
   assert.ok(placed.length>=4&&placed.length>=looks.length*.7,Players[id].title+' took an extra step back')
  }
  const cp=shots(30,side),nash=shots(28,side);
  assert.ok(cp.filter(v=>v.form==='snakepull'&&!v.three&&v.d>205).length>=6);
  assert.ok(nash.filter(v=>v.form==='runner'&&v.d<255).length>=3)
 }
});
