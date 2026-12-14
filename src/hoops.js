// Fixed 60 Hz court. Possession, the one live ball, and every scoring and contact
// decision belong to this serializable simulation. No renderer or wall clock here.
(() => {
 'use strict';
 const C=Court,M=Motion,P=Players,F=Signatures;
 const {abs,hypot,sign,max,min,round,sin,cos,PI,sqrt}=Math;
 const {clamp,mix,ease,bell,point,direction:dir,distance:dist,value}=M;
 const boundX=x=>clamp(x,66,C.width-66),boundY=y=>clamp(y,-C.depth,C.depth);
 const buttons=['shoot','burst','rush','skill','heat','post'];
 const held=(n,k)=>(n&(1<<k))!==0;
 const axis=x=>Number.isFinite(x)?clamp(x,-1,1):0;
 const jump=d=>d?.kind==='block'||d?.kind==='board';
 const flying=s=>s.ball.mode==='flight'||s.ball.mode==='roll';
 const {shootingSkills}=F;
 const player=id=>P[Number.isInteger(id)&&P[id]?id:0];
 const spots=offsets=>offsets.map(([dx,y])=>[C.rim[0]-dx,y]);
 const rackSpots=spots([[232,-220],[368,-150],[494,0],[368,150],[232,220]]);
 const gymSpots=spots([[571,0],[305,-38],[197,0],[97,122],[232,-218],[642,0]]);
 const validTarget=n=>Number.isInteger(n)&&n>=1&&n<=C.maxTarget;
 function rules(opts={}){
  return {target:validTarget(opts.target)?opts.target:C.target,timed:opts.timed===true||opts.timed==null&&!validTarget(opts.target)}
 }
 const stat=()=>({points:0,shots:0,made:0,threes:0,attempts3:0,blocks:0,dunks:0,layups:0,steals:0,
  rebounds:0,offensive:0,goaltends:0,deflections:0,dunkMisses:0,perfect:0,streak:0,best:0,loss:0,bonus:0});
 const makePlayer=(id,side)=>({
  id:player(id).id,side,x:0,y:0,z:0,vx:0,vy:0,face:dir(side),pose:'idle',act:null,drive:0,
  cycle:side*PI,drib:.025,guard:false,lookUp:false,prev:0,energy:34,hot:0,cd:[0,0,0,0,0],jumpCd:0,
  fresh:0,burst:0,shield:0,stop:0,ace:0,turn:0,retreat:0,
  trait:0,brake:0,stamina:100,rest:0,tired:false,sprinting:false,chase:0,post:0,postCd:0,stance:0,pressure:0,exposed:0,runTicks:0
 });
 const ball=()=>({mode:'carry',x:0,y:0,z:0,vx:0,vy:0,vz:0,spin:0,last:0,age:0,worth:2,style:'',id:0,tries:0});
 function create(a=0,b=1,options={}){
  const mode=['duel','gym','rack'].includes(options.mode)?options.mode:'duel';
  const s={mode,...rules(options),p:[makePlayer(a,0),makePlayer(b,1)],ball:ball(),owner:0,attack:0,shotClock:C.clock,
   phase:'play',wait:0,frame:0,period:0,time:mode==='rack'?C.rackTime:C.match,
   serial:0,score:[0,0],stats:[stat(),stat()],winner:null,extra:false,events:[],last:null,release:null,
   gym:{spot:0,partner:0,free:true,lesson:0,passes:0,tries:0},rack:{index:0,marks:[]},seed:(options.seed||3741765)>>>0};
  if(mode==='gym')setupGym(s,options.gym);
  serve(s,(mode==='duel'&&options.first===1)||(mode==='gym'&&s.gym.partner===2)?1:0);
  s.events=[];
  return s
 }
 function dice(s){
  let x=s.seed|0;x^=x<<13;x^=x>>>17;x^=x<<5;
  return (s.seed=x>>>0)/4294967296
 }
 function emit(s,type,i,pos=s.p[i],data={}){
  const item={type,side:i,x:pos.x,y:pos.y,z:pos.z||0,...data};
  s.events.push(item);return item
 }
 function energy(p,n){if(!p.hot)p.energy=min(100,p.energy+n)}
 // Stamina is independent of heat. Emptying the bar locks the next burst
 // until the first notch has recovered, even if the player keeps holding Shift.
 const FUEL={resume:24,cross:13,spin:18,drive:16,dunk:29,skill:35,post:8};
 const fit=(p,cost)=>!p.tired&&p.stamina>=cost;
 function use(p,cost,delay=31){
  p.stamina=max(0,p.stamina-cost);
  p.rest=max(p.rest,delay);
  if(p.stamina<.01){p.stamina=0;p.tired=true}
 }
 function breathe(p,n){
  p.stamina=min(100,p.stamina+n);
  if(p.stamina>=FUEL.resume)p.tired=false
 }
 function leavePost(p,lock=30){
  if(p.post){p.post=0;p.postCd=max(p.postCd,lock);p.pressure=0}
 }
 function clear(p){
  leavePost(p);p.stance=0;p.sprinting=false;
  p.act=null;p.z=p.vx=p.vy=p.drive=0;p.pose='idle';p.lookUp=p.guard=false
 }
 function attach(s,i){
  const p=s.p[i],a=M.sample(p,true,s.frame);
  const where=point(p,a.ball||[35,135]);
  Object.assign(s.ball,where,{spin:a.roll||0,mode:'carry',last:i,age:0});
  s.ball.z=max(C.ball,s.ball.z)
 }
 function give(s,i,shield=26,newClock=C.clock){
  const p=s.p[i];
  s.owner=s.attack=i;s.shotClock=newClock;s.serial++;s.ball=ball();
  for(const body of s.p){
   leavePost(body);body.chase=body.exposed=body.runTicks=body.pressure=0;body.sprinting=false;body.stance=0
  }
  p.fresh=93;p.shield=shield;p.drib=0;p.brake=0;
  p.guard=false;p.lookUp=false;
  p.face=sign(C.rim[i]-p.x)||dir(i);
  if(s.mode!=='rack'&&[0,10,20].includes(p.id))p.burst=p.id===10?149:102;
  if(p.hot&&p.id===20)p.cd[0]=0;
  p.ace=0;p.retreat=0;
  attach(s,i)
 }
 function serve(s,i,inbound=false){
  s.phase='play';s.wait=0;s.period++;s.release=null;
  const f=dir(i),a=s.p[i],q=s.p[1-i];
  for(const p of s.p){
   clear(p);p.face=dir(p.side);p.ace=p.shield=p.fresh=p.turn=p.stop=p.burst=p.retreat=0;p.buffer=null;
   p.trait=p.brake=p.chase=p.postCd=p.rest=0;
   breathe(p,s.mode==='gym'?100:24);
   p.jumpCd=0;p.cd[0]=p.cd[1]=p.cd[2]=0;
   if(s.mode==='gym'){p.energy=100;p.cd[3]=p.cd[4]=0;p.hot=0}
  }
  // First check above the arc. On a make, bring it up from the backcourt.
  // Rebounds, deflections and steals stay live at their actual positions.
  a.x=inbound?C.rim[1-i]+f*326:C.rim[i]-f*584;
  a.y=0;q.x=a.x+f*(inbound?321:216);q.y=7;
  if(s.mode==='rack'){
   [a.x,a.y]=rackSpots[min(4,Math.floor(s.rack.index/5))];
   q.x=100;q.y=-128;a.energy=0;a.cd[3]=0
  }
  if(s.mode==='gym'){
   s.gym.begin=s.frame;
   [a.x,a.y]=gymSpots[s.gym.spot]||gymSpots[0];
   if(i){a.x=C.width-a.x;q.x=a.x-168;q.y=a.y}
   else{q.x=min(C.rim[0]-33,a.x+158);q.y=a.y}
   if(!s.gym.partner){q.x=185;q.y=72}
   const g=s.gym;
   if(g.lesson){
    g.spin=g.protected=g.escape=g.contest=false;g.result='';g.success=false;
    // Same baskets, collision bodies and opponent stats as a live game.
    const [distance,offset]=[[0,0],[392,103],[253,85],[478,-190],[543,241]][g.lesson];
    a.x=C.rim[i]-f*distance;q.x=a.x+f*offset;a.y=q.y=0
   }
  }
  give(s,i,31);s.p[1-i].face=sign(a.x-q.x)||-f;
  if(s.mode==='gym')s.gym.serve=s.serial
 }
 function setupGym(s,opts={}){
  const g=s.gym;
  if(opts.lesson!=null&&opts.lesson!==g.lesson)g.tries=g.passes=0;
  Object.assign(g,opts);
  if(!Number.isInteger(g.lesson)||g.lesson<0||g.lesson>4)g.lesson=0;
  if(g.lesson){g.partner=g.lesson<3?1:2;g.free=false}
 }
 function coach(s){
  const g=s.gym,n=s.frame-g.begin,p=s.p[0],q=s.p[1],d=p.act;
  if(g.result)return;
  const check=(ok,good,bad)=>{
   g.tries++;if(ok)g.passes++;
   g.success=!!ok;g.result=ok?good:bad;
   if(s.phase==='play')stoppage(s,'next',61,0);
   else s.wait=max(61,s.wait)
  };
  const seen=(type,side)=>s.events.some(e=>e.type===type&&e.side===side);
  if(g.lesson===1){
   if(seen('steal',1))return check(false,'','Chậm một nhịp, thử lại');
   if(n>=49&&n<=102){
    if(p.post&&q.act?.kind==='steal')g.protected=true;
    if(d?.kind==='dash'&&!d.finish&&d.t<16)g.escape=true
   }
   if(n>=105||s.owner!==0)return check(s.owner===0&&(g.escape||g.protected),
    g.escape?'Thoát kèm thành công':'Đánh lưng che bóng thành công','Canh lúc đối thủ thò tay rồi thử lại')
  }else if(g.lesson===2){
   if(d?.kind==='dash'&&d.form==='spin')g.spin=true;
   if(d?.kind==='shot'&&d.backdown)g.protected=true;
   if(seen('basket',0))return check(g.spin||g.protected,g.spin?'Xoay người ghi điểm':'Ghi điểm đánh lưng','Đánh lưng trước rồi ném');
   if(seen('miss',0)||n>470)return check(false,'','Thử lại, thả ở vùng xanh')
  }else if(g.lesson===3){
   if(seen('block',0))return check(true,'Chắn bóng thành công','');
   if(seen('steal',0)||seen('basket',1)||seen('miss',1)||n>330)
    return check(false,'','Đợi gom bóng rồi bật chắn')
  }else if(g.lesson===4){
   if(seen('release',1)&&s.release.shade>.48)g.contest=true;
   if(seen('block',0))return check(true,'Chắn bóng thành công','');
   if(seen('steal',0)||seen('basket',1)||seen('miss',1)||n>280)
    return check(g.contest,'Đã gây nhiễu mạnh','Áp sát người ném thêm chút')
  }
  if(g.lesson&&s.phase!=='play')check(false,'','Thử lại')
 }
 function resetGym(s,opts={}){
  if(s.mode!=='gym')return;
  if(Object.keys(opts).length)s.early=null;
  setupGym(s,opts);s.winner=null;s.last=null;s.events=[];
  serve(s,s.gym.partner===2?1:0)
 }
 function active(s,i){return !i||s.mode==='duel'||s.mode==='gym'&&s.gym.partner!==0}
 function end(s,who){
  s.winner=who;s.phase='over';s.wait=0;
  emit(s,'end',who<2?who:0)
 }
 function finishTime(s){
  if(s.mode==='rack')return end(s,0);
  if(s.score[0]===s.score[1]){
   s.extra=true;s.time=0;
   emit(s,'overtime',s.attack)
  }else end(s,s.score[0]>s.score[1]?0:1)
 }
 function stoppage(s,phase,n,side){
  s.phase=phase;s.wait=n;s.next=side;s.owner=-1
 }
 function statMiss(s,i){
  if(s.ball.missed)return;
  s.ball.missed=true;s.stats[i].streak=0;
  emit(s,'miss',i,s.ball)
 }
 function rackNext(s,points){
  s.rack.marks.push(points);s.rack.index++;
  stoppage(s,'next',points?27:21,0)
 }
 function basket(s,i){
  const b=s.ball,a=s.p[i],st=s.stats[i],rack=s.mode==='rack';
  const pts=rack?(s.rack.index%5===4?2:1):b.worth;
  if(b.counted)return;
  b.counted=true;
  const swish=!b.awarded&&!b.rattled&&!b.banked&&!b.rimHit&&!b.dunk;
  s.score[i]+=pts;st.points+=pts;st.made++;st.streak++;st.best=max(st.best,st.streak);
  if(b.worth===3)st.threes++;
  if(b.dunk&&!b.awarded)st.dunks++;
  if(b.lay)st.layups++;
  if(b.perfect)st.perfect++;
  if(rack&&pts===2)st.bonus++;
  if(!rack){
   energy(a,(b.worth===3?25:20)+(b.perfect?6:0)+(b.dunk?4:0));
   energy(s.p[1-i],12);
   if(a.id===2&&a.hot&&b.worth===3)a.hot=min(680,a.hot+144);
   if(a.id===17&&a.hot&&b.worth===3)a.cd[3]=0
  }
  Object.assign(b,{mode:'net',x:C.rim[i],y:0,z:C.height,vx:0,vy:0,vz:b.dunk?-17:-9,age:0});
  const tag=b.awarded?'Lỗi can thiệp bóng (thủ)':b.putback?'Úp bồi':b.dunk?({crush:'Úp mạnh hai tay',glider:'Úp rổ lướt',reverse:'Úp mạnh ngược tay',lob:'Alley-oop ngược',windmill:'Úp rổ cối xay gió',two:'Úp rổ hai tay',hammer:'Úp mạnh hai tay',inferno:'Tomahawk hắc viêm'}[b.style]||'Úp rổ tomahawk'):
   b.lay?(['jelly','rose'].includes(b.style)?'Lên rổ né chắn':b.style==='scoop'?'Lên rổ ngược tay':b.banked?'Lên rổ bật bảng':'Hất bóng'):b.rattled?'Nảy vành vào rổ':b.banked?'Ném bảng trúng':b.perfect?'Ném hoàn hảo':swish?'Vào rổ không chạm vành':'Trúng';
  s.last={frame:s.frame,side:i,points:pts,tag,swish,style:b.style,kind:'basket'};
  emit(s,'basket',i,b,{points:pts,tag,swish,dunk:b.dunk,perfect:b.perfect,three:b.worth===3});
  if(rack)return rackNext(s,pts);
  stoppage(s,'score',s.mode==='gym'?46:76,1-i)
 }
 function deadBall(s,i,why){
  s.stats[i].loss++;s.owner=-1;
  s.last={frame:s.frame,side:i,tag:why,kind:'turn'};
  emit(s,'turn',i,s.p[i],{tag:why});s.ball.mode='dead';
  stoppage(s,'turn',55,1-i)
 }
 function afterWhistle(s){
  const b=s.ball;
  if(b.mode==='net'||b.mode==='free'&&s.phase==='next'){
   b.age++;b.z+=b.vz;b.spin+=.14;b.vz-=.28;
   if(b.z<C.ball){b.z=C.ball;b.vz=-b.vz*.51;b.vx=-dir(b.last)*2.8}
   if(b.age>6)b.x+=b.vx
  }
  for(const p of s.p){
   const d=p.act;
   if(d?.kind==='shot'||d?.kind==='dunk'||jump(d))advanceAction(s,p,{});
   else{
    clear(p);
    if(s.phase==='score'&&p.side===b.last&&s.wait>12){
     p.pose='flex';p.act={kind:'flex',t:min(65,77-s.wait),n:66}
    }
   }
  }
  if(--s.wait>0)return;
  if(s.mode==='rack')return s.time&&s.rack.index<25?serve(s,0):end(s,0);
  if(s.mode==='gym')return resetGym(s);
  if(s.phase==='score'&&(s.extra||max(...s.score)>=s.target))return end(s,b.last);
  if(s.timed&&!s.time&&!s.extra){finishTime(s);if(s.winner!==null)return}
  serve(s,s.next,s.phase==='score')
 }
 // A signature buys a different approach, never a launch from the arc.
 function dunkRange(p){
  const u=P[p.id],power=clamp((u.dunk-60)/40);
  const extra=u.id===27?23:u.id===36?17:u.id===31&&p.turn?21:0;
  const reach=96+power*78+extra+(p.hot?13:0);
  return reach*(.76+.24*clamp((p.stamina-25)/43))
 }
 function airRange(p,limit){
  return round(min(225,dunkRange(p)+clamp((limit-191)*.22,16,44)))
 }
 function approachRange(p){
  const kit=F.slams[P[p.id].off.style];
  return kit?min(293,round(kit[1]*.765)+(p.hot?15:0)):0
 }
 function rimDistance(p){return dist(p,C.rim[p.side],0,1.46)}
 function canDunk(p){return P[p.id].dunk>=65&&fit(p,FUEL.dunk)&&rimDistance(p)<=dunkRange(p)}
 function defenseAt(guard,attacker){
  const u=P[guard.id];
  return mix(u.interior,u.perimeter,ease((rimDistance(attacker)-177)/255))
 }
 // Positive for a stronger, taller attacker. Size matters where bodies meet,
 // not when crossing the arc or chasing a loose ball in open space.
 function leverage(p,q){
  const a=P[p.id],b=P[q.id];
  return clamp((a.kg-b.kg)/56+(a.cm-b.cm)/91,-1,1)
 }
 function contact(s,i,spot=s.p[i]){
  if(!active(s,1-i))return 0;
  const q=s.p[1-i],opp=P[q.id];
  const d=dist(spot,q.x,q.y,1.65),toward=sign(C.rim[i]-spot.x)||dir(i);
  const rear=(q.x-spot.x)*toward<-22;
  // A defender at the shooter's shoulder can still bother the release.
  const chase=q.chase||q.act?.pursuit;
  const shade=rear?(chase?.76:.32):1;
  const posture=q.act?.kind==='stagger'?.14:q.act?.kind==='steal'?.45:jump(q.act)?1.32:q.guard?1.09:.78;
  const rating=defenseAt(q,spot);
  const reach=151+(rating-58)*1.31+(chase?19:0)+(q.ace?40:0)+(q.hot?12:0);
  const legs=.82+.18*clamp(q.stamina/39);
  return clamp((1-(d-40)/reach)*posture*shade*(.58+rating*.0057)*legs,0,1)
 }
 function rating(s,p,a={}){
  const u=P[p.id],d=dist(p,C.rim[p.side],0,2.14),v=value(p);
  const mid=d>205&&v===2;
  const penetration=rimDistance(p);
  const deep=max(0,d-596);
  const set=(a.planted??p.drive<.19),spec=!!a.special;
  const corner=abs(p.y)>=172;
  const close=d<=205;
  const tight=abs(s.score[0]-s.score[1])<=2&&(s.timed&&s.time<1220||max(...s.score)>=max(1,s.target-4));
  let raw=v===3?u.three:mid?u.mid:u.finish;
  const rival=s.p[1-p.side],live=active(s,rival.side);
  const pressure=max(contact(s,p.side,p),a.crowd||0);
  let shade=pressure*.84;
  if(a.style==='fade'||a.style==='phantom'||a.style==='turn'||a.style==='hesitate')shade*=.72;
  if([1,11].includes(u.id)&&mid){
   const sweet=clamp(1-abs(d-314)/161);
   shade*=u.id===11?.61-.19*sweet:.78-.21*sweet;
   raw+=5*sweet
  }
  if(u.id===3&&mid)shade*=.66;
  if(u.id===5&&p.turn&&v!==3)raw+=11;
  if(u.id===8&&a.style==='hesitate'){raw+=5;shade*=.67}
  if(u.id===11&&a.style==='phantom'&&d<612)raw+=6;
  if(u.id===2&&v===3&&(p.fresh>0||set))raw+=9;
  if(u.id===7&&v===3&&corner)raw+=13;
  if([8,11].includes(u.id)&&tight)raw+=11;
  if(a.backdown&&v!==3){
   const skilled=u.footwork==='post'||u.footwork==='pivot'||u.kg>120;
   shade*=skilled?.56:.74;
   raw+=skilled?5:1
  }
  if(a.tough){raw-=7;shade=max(shade,.36)}
  if(spec)raw+=7;
  if(a.style==='quick')shade*=.69;
  if(!set&&!spec&&v===3)raw-=6;
  let extraRange=0;
  if(p.hot){
   raw+=[1,2,7,8,11].includes(p.id)?14:7;
   shade*=[1,7,8,11].includes(p.id)?.57:.77;
   extraRange=[2,7,11].includes(p.id)?128:35
  }
  ({raw,shade,extraRange}=F.ability(s,p,a,{raw,shade,extraRange,mid,close,tight,set,worth:v}));
  if(a.backdown){
   const loaded=(a.load||0)/100;
   const resistance=defenseAt(s.p[1-p.side],p);
   shade=max(shade,pressure*(.54+.004*resistance)+loaded*.12);
   raw-=loaded*11+max(0,33-p.stamina)*.19
  }
  shade=clamp(shade);
  if(v===3&&s.mode!=='rack'){
   // The green band measures timing. Balance, range and the defender also
   // shape the actual dispersion, even on a center release or a signature.
   const long=max(0,d-537-min(118,extraRange*.45));
   const legs=clamp(p.stamina/46),balance=(set?1:spec?.87:.69)*(.64+.36*legs);
   const range=1/(1+long/(u.three>=90?239:156)+max(0,long-147)/125+max(0,d-606)/426);
   // Space created by the plant still helps if a close-out arrives late.
   // Contesting the whole gather is stronger than lunging at the last tick.
   const late=max(0,pressure-(a.plantShade??pressure));
   shade=clamp((max(shade,pressure*(spec?.76:.91))-.29*late)*1.16);
   const talent=min(100,min(96,raw)+max(0,raw-96)*.28,u.three+13);
   const window=(1.04+(talent-46)*.079)*(1-.57*shade)*balance*range;
   const size=clamp(window,.58,5.35);
   const accuracy=clamp((.153+(talent-44)*.0106)*(1-.79*shade)*balance*range,.012,.75);
   const assisted=clamp(accuracy*.554,.01,.42);
   return {d,worth:v,mid,close,shade,size,assisted,accuracy:live?accuracy:1,raw,penetration,corner}
  }
  // Hooks protect the release against a mismatch. A defender who holds
  // position or forces a late pivot can still contest without having to jump.
  const paint=live&&v===2&&(close||a.motion==='finish'||a.motion==='hook');
  const edge=paint?leverage(p,rival):0;
  if(paint){
   const hook=a.backdown||a.motion==='hook';
   const touch=hook?.39:.21;
   shade=clamp(max(shade,pressure*(hook?.66:.8))*(1-touch*edge));
   if(a.backdown)raw+=edge*6
  }
  const long=max(0,deep-extraRange);
  const far=1/(1+long/(u.three>90?190:124)+max(0,long-185)/118);
  const size=clamp((1.9+(raw-47)*.128+(close?1.25:0))*far*(1-.62*shade),.65,12.5);
  let assisted=clamp((.35+(raw-52)*.0084+(close?.09:0)+(mid?.045:0)+(p.id===37?.12:0))*(1-.84*shade)*far,.025,.95);
  let accuracy=live?1-.26*clamp((shade-.4)/.6):1;
  if(paint){
   const strain=clamp((a.load||0)/100);
   accuracy=clamp(1-shade*(.54-.12*edge)-.17*strain-(a.tough?.08:0),.18,1);
   assisted=min(assisted,accuracy*.94)
  }
  return {d,worth:v,mid,close,shade,size,assisted,accuracy,raw,penetration,corner}
 }
 function meter(s,i){
  const p=s.p[i],a=p.act;
  if(a?.kind!=='shot'||a.released)return null;
  const r=rating(s,{...p,x:a.fromX,y:a.fromY},a),limit=a.center+max(17,round((a.center-a.delay)*.68));
  return {...r,t:a.t,limit,center:a.center,lo:(a.center-r.size)/limit,hi:(a.center+r.size)/limit,
   progress:clamp(a.t/limit),auto:!!a.auto,key:a.key}
 }
 function moveStart(p,kind,n,form,tx,ty){
  leavePost(p);p.stance=0;p.sprinting=false;
  p.vx=p.vy=0;p.pose=kind;p.guard=false;p.drive=0;
  return p.act={kind,form,t:0,n,x:p.x,y:p.y,tx:boundX(tx),ty:boundY(ty)}
 }
 function launchShot(s,p,key,input,buffer=0,post=false){
  const u=P[p.id],i=p.side,ahead=sign(C.rim[i]-p.x)||dir(i);
  const special=key==='skill',rack=s.mode==='rack';
  const braked=p.brake>0&&abs(axis(input.x))+abs(axis(input.y))<.15&&!rack;
  const stopShot=braked&&[13,16,28,30].includes(p.id);
  const unsettled=p.turn>54||p.brake>12;
  const footwork=p.retreat&&u.footwork==='step';
  const planted=rack||stopShot||p.drive<.22&&(!unsettled||footwork);
  const atRim=!rack&&rimDistance(p)<186;
  let style=special?u.off.style:atRim?((p.x-C.rim[i])*dir(i)>-64||abs(p.y)>103?'scoop':'lay'):
   (['air','fade'].includes(u.form)&&value(p)===2?'lean':u.form==='high'?'high':'jump');
  p.face=ahead;
  let delay=0,reach=0,lane=0,rise=41,tempo=u.release,form='jump',loft=0;
  const shift=sign(input.y)||(special&&['side','reap','luka','harden'].includes(style)&&abs(p.y)>145?-sign(p.y):sign(p.y))||1;
  if(special){
   ({delay,tempo,reach,lane,rise,form,loft}=F.shooting(p,style,value(p),shift));
   if([24,16,34].includes(p.id))p.shield=max(p.shield,delay+4)
  }else if(post){
   const hook=atRim&&(u.kg>=103||u.footwork==='post');
   style=hook?'posthook':'turn';
   form=hook?'hook':'fade';delay=hook?10:9;loft=hook?9:4;
   lane=shift*(hook?25:30);reach=hook?clamp(abs(C.rim[i]-p.x)-113,-30,33):-61;
   rise=hook?47:54;tempo=hook?27:u.release;
   if(p.id===1||p.id===11){reach=p.id===11?-104:-88;rise+=9;tempo-=2}
   if(p.id===14){loft+=4;rise+=7}
   if(p.id===24){lane=shift*54;delay=8}
   if(p.id===2&&!hook)tempo+=4;
   if(p.id===26&&!atRim){form='knee';rise+=7}
   if(p.id===37&&hook){tempo=24;loft+=5}
   p.shield=max(p.shield,p.pressure>60?3:8);p.turn=62;
   emit(s,'pivot',i,p,{tag:hook?'Móc bóng đánh lưng':'Xoay người bật ném'})
  }else if(style==='lay'||style==='scoop'){
   reach=abs(C.rim[i]-p.x)-(style==='lay'?116:63);
   lane=-p.y*.83;tempo=26;rise=63;form='finish'
  }else if(style==='high'){rise=46;loft=7}
  else if(style==='lean'){reach=-33;rise=u.id===12?73:52;form='fade'}
  if(!special&&!rack&&!post){
   const beyond=value(p)===3;
   if(p.id===2&&beyond&&(p.fresh||planted))form='snap';
   else if(p.id===2&&!atRim)tempo+=4;
   if(p.id===7&&beyond&&abs(p.y)>=172)tempo-=3;
   if(p.id===13&&beyond&&braked){tempo-=3;loft+=3}
   if([3,18].includes(p.id)&&!atRim&&!beyond){rise+=p.id===3?8:11;loft+=2}
   if(p.id===17&&s.score[i]<s.score[1-i]){rise+=9;tempo-=2}
   if(p.id===30&&braked&&!beyond)tempo-=2;
   if(p.id===34&&atRim){style='scoop';lane=clamp(lane+shift*39,-218,218)}
  }
  if(!special&&p.hot&&[1,11,12,18,26].includes(p.id))rise+=13;
  if(!special&&p.hot&&p.id===30)tempo-=3;
  if(rack){reach=lane=delay=0;tempo=max(28,u.release+(p.id===2?4:0));style='jump'}
  // The takeoff point, never the drifting follow-through, determines shot value.
  const tx=p.x+ahead*reach,ty=p.y+lane;
  const load=p.pressure;
  const a=moveStart(p,'shot',delay+tempo+52,style,tx,ty);
  if(post)a.load=load;
  Object.assign(a,{style,key,special,planted,braked,delay,center:delay+tempo,rise,shift,buffer,motion:form,loft,after:0,
   released:false,auto:false,chosen:-1,releaseAt:0,fromX:p.x,fromY:p.y,backdown:post});
  emit(s,'load',i,p,{style})
 }
 function ballLaunch(s,p,a){
  const i=p.side,r=rating(s,{...p,x:a.fromX,y:a.fromY},a),rack=s.mode==='rack';
  const diff=a.chosen-a.center,delta=abs(diff);
  const onTime=!a.auto&&delta<=r.size;
  const rnd=dice(s),noise=dice(s)*2-1;
  const arc=!rack&&r.worth===3;
  const touch=r.accuracy*(arc&&active(s,1-i)?1-.16*clamp(delta/r.size)**2:1);
  const perfect=onTime&&rnd<touch;
  let off;
  if(a.auto){
   const reliable=clamp(r.assisted*(rack?.92:1),.01,.97);
   off=rnd<reliable?4+13*(rnd/reliable)**2:20+33*(rnd-reliable)/(1-reliable);
   if(noise<0)off=-off
  }else if(perfect){
   off=diff*3.3/max(1,r.size)
  }else if(onTime||arc&&delta<r.size+3.5){
   // Use the same two seeded draws for either device. Misses continue to
   // the iron or glass and leave a live rebound for the better position.
   const near=touch*clamp(1-(delta-r.size)/3.5);
   off=!onTime&&rnd<near?sign(diff)*(10+6*rnd/near):
    (diff?sign(diff):noise<0?-1:1)*(19+15*noise*noise+6*r.shade)
  }else{
   const slip=(delta-r.size)/max(3,r.size);
   off=sign(diff)*clamp((arc?15.3:13.3)+slip*(arc?25:18),13.3,96)
  }
  const tight=r.shade>.49;
  const style=a.style;
  const lay=style==='lay'||style==='scoop'||a.motion==='finish';
  const start=M.held(p,s.frame);
  const hoop=C.rim[i],face=sign(hoop-start.x)||dir(i);
  const glass=p.id===25&&(a.style==='glass'||r.mid&&abs(p.y)>46);
  const bank=(style==='lay'||lay&&style==='lin'||glass)&&(hoop-start.x)*dir(i)>12;
  const board=hoop+dir(i)*39;
  let tx=hoop+face*off;
  const ty=noise*(perfect?1.8:min(28,1+abs(off)*.265));
  if(bank)tx=board*2-tx;
  const length=hypot(tx-start.x,ty-start.y);
  const loft=a.loft;
  const travel=clamp(round(34+length*.058+loft),lay?29:37,86);
  const stats=s.stats[i],worth=rack?3:r.worth;
  stats.shots++;if(worth===3)stats.attempts3++;
  const b=Object.assign(ball(),start,{
   mode:'flight',id:p.id,last:i,style,worth,perfect,auto:a.auto,lay,special:a.special,
   vx:(tx-start.x)/travel,vy:(ty-start.y)/travel,vz:(C.height-start.z)/travel+C.gravity*travel*.5,
   spin:0,life:travel,shield:0,bank,board,attempt:true
  });
  s.owner=-1;s.ball=b;
  a.released=true;a.after=0;a.n=a.t+24;
  const mark=perfect?'Hoàn hảo':onTime?'Đúng nhịp':a.auto?'Chạm ném':delta<=r.size+1.6?'Gần chuẩn':diff<0?'Hơi sớm':'Hơi muộn';
  const space=tight?'Gây nhiễu mạnh':r.d>720?'Siêu xa':r.shade>.19?'Gây nhiễu nhẹ':
   arc&&p.stamina<29?'Thiếu thể lực':arc&&!a.planted?'Ném khi di chuyển':'Trống';
  s.release={frame:s.frame,side:i,mark,space,perfect,worth,style,auto:a.auto,delta:diff,shade:r.shade};
  if(perfect)energy(p,3);
  emit(s,'release',i,b,{mark,space,perfect,worth,style})
 }
 function shotStep(s,p,a,input){
  if(a.released){
   a.after++;
   const hang=(a.style==='phantom'||p.id===12?28:22)+(p.hot&&[1,11,12].includes(p.id)?6:0);
   p.z=a.air*max(0,1-(a.after/hang)**1.65);
   if(a.after>=hang){p.act=null;p.z=0;p.pose='idle'}
   return
  }
  const t=a.t,short=a.center-a.delay;
  // Hardware timestamps measure the button interval independently of frame rate.
  // Validate against ticks so an old release can never be applied to a new possession.
  const edge=input.up?.[a.key];
  if(a.chosen<0&&(!input[a.key]||Number.isFinite(edge))){
   const stamp=Number.isFinite(edge)?clamp(edge-a.buffer,max(0,t-12),t+12):t;
   a.auto=stamp<=9;
   a.chosen=a.auto?a.center:stamp;
   a.releaseAt=a.auto?a.center:max(t,a.delay+round(short*.65))
  }
  const limit=a.center+max(17,round(short*.68));
  if(t>=limit&&a.chosen<0){a.chosen=t;a.releaseAt=t}
  const cut=a.chosen>=0&&t>=a.releaseAt;
  const u=ease((t-a.delay)/short);
  const foot=a.delay?clamp(t/a.delay):0;
  const motion=F.progress(a,foot,u);
  p.x=mix(a.x,a.tx,motion);p.y=mix(a.y,a.ty,motion);
  if(t<a.delay)p.y=boundY(p.y+a.shift*F.lateral(a,foot));
  if(['hesitate','luka'].includes(a.style)&&t<a.delay)p.x=boundX(p.x+41*p.face*bell(t/a.delay));
  const launch=a.delay+round(short*.33);
  if(t<=launch){a.fromX=p.x;a.fromY=p.y}
  if(a.delay&&t===a.delay){a.fromX=p.x;a.fromY=p.y}
  if(t>launch){
   const rise=clamp((t-launch)/(a.center-launch));
   p.z=a.rise*(1-(1-rise)**2)*(1-.77*clamp((t-a.center)/(limit-a.center))**2)
  }
  if(t===launch)a.plantShade=contact(s,p.side);
  if(t>launch&&active(s,1-p.side)){
   // Keep recent pressure through the gather. A defender flying past early
   // gives up the contest, while a late recovery still counts.
   a.crowd=max((a.crowd||0)*.93,contact(s,p.side))
  }
  if(cut){
   a.gathered=true;a.air=max(0,p.z);ballLaunch(s,p,a)
  }
 }
 function layup(s,p,tough=false){
  launchShot(s,p,'rush',{});
  const a=p.act;
  a.auto=true;a.chosen=a.releaseAt=a.center;a.tough=tough
 }
 // An established defender occupies the launch lane. Cutting around a hip,
 // beating an outstretched hand or facing an unplanted pursuer keeps the lane open.
 function wall(s,p){
  const q=s.p[1-p.side];
  const defense=defenseAt(q,p);
  if(!active(s,q.side)||q.stance<(defense>=88?5:defense<64?10:7)||!q.guard||q.act||q.z>0)return false;
  const f=sign(C.rim[p.side]-p.x)||dir(p.side);
  const dx=(q.x-p.x)*f,dy=q.y-p.y;
  const seal=clamp((281-rimDistance(p))/130);
  const width=clamp(32+(defense-65)*.37+(q.ace?12:0)-(q.tired?7:0)-leverage(p,q)*seal*10,23,61);
  return dx>14&&dx<129&&dx<abs(C.rim[p.side]-p.x)+19&&abs(dy)<width
 }
 // Hand blocks are resolved separately. This tracks body pressure through
 // the gather and the jump, so waiting under the hoop is a real defensive read.
 function rimPressure(s,p){
  const q=s.p[1-p.side],u=P[q.id];
  if(!active(s,q.side)||q.act?.kind==='stagger')return 0;
  const goal=C.rim[p.side],f=sign(goal-p.x)||dir(p.side);
  const front=(q.x-p.x)*f;
  const gap=min(dist(q,goal,0,1.48)+13,dist(q,p.x,p.y,1.5));
  const trail=q.chase||q.act?.pursuit;
  const side=front>=-18?1:front>=-63?(trail?.84:.46):trail?.49:.14;
  const defense=q.act?.kind==='steal'?.27:jump(q.act)?1.28:q.guard?1.09:.66;
  const legs=.8+.2*clamp(q.stamina/38);
  return clamp((1-(gap-48)/122)*side*defense*(.48+.0055*u.interior)*legs*(1-.25*leverage(p,q)))
 }
 function dunkOdds(s,p,a){
  const u=P[p.id],crowd=max(a.crowd||0,rimPressure(s,p));
  const talent=clamp((u.dunk-63)/37);
  const fatigue=clamp((54-a.legs)/31);
  const angle=clamp((abs(a.y)-61)/107);
  const reach=clamp((a.distance-108)/108);
  const lane=clamp((u.finish-62)/38);
  const bonus=(a.special?.035:0)+(p.hot?.027:0)+(a.putback?.02:0);
  const open=.70+talent*.19+lane*.066+bonus;
  const edge=leverage(p,s.p[1-p.side]);
  const penalty=crowd*(.63-.15*talent-.11*edge)+(a.special?.141:.093)*reach+angle*.12+fatigue*.174;
  return clamp(open-penalty,.095,.961)
 }
 function startDunk(s,p,form,special=false,putback=false){
  const cost=putback?16:special?FUEL.skill:FUEL.dunk;
  if(!fit(p,cost)||(!putback&&wall(s,p))){
   if(rimDistance(p)<=193){
    if(fit(p,cost)){use(p,10);emit(s,'stop',1-p.side,s.p[1-p.side])}
    return layup(s,p,true)
   }
   clear(p);p.stop=9;p.cd[1]=max(p.cd[1],33);
   emit(s,'stop',1-p.side,s.p[1-p.side]);return
  }
  const legs=p.stamina,crowd=rimPressure(s,p),distance=rimDistance(p);
  use(p,cost,42);
  const i=p.side,hoop=C.rim[i],f=dir(i),u=P[p.id];
  if((p.x-hoop)*f>0)form='reverse';
  const rev=form==='reverse'||form==='lob';
  const contact=clamp(round(24+abs(p.x-hoop)*.038+(rev?5:0)),25,45);
  p.face=f;
  const a=moveStart(p,'dunk',contact+25,form,hoop+(rev?53:-55)*f,0);
  const power=clamp((u.dunk-52)/50);
  const rise=clamp(114+(power-.7)*18-(u.height-1)*126+(p.hot?9:0),92,133);
  Object.assign(a,{rim:hoop,dir:f,reverse:rev,turn:round(.64*contact),contact,rise,putback,special,fromZ:p.z,legs,crowd,distance});
  p.shield=p.id===10&&p.hot?8:0;p.cd[1]=max(p.cd[1],74);
  emit(s,'takeoff',i,p,{style:form,special,putback})
 }
 function dunkStep(s,p,a){
  const t=a.t,k=clamp(t/a.contact);
  const u=1-(1-k)**1.46;
  p.x=mix(a.x,a.tx,u);p.y=mix(a.y,0,u);
  p.face=a.reverse&&t>=a.turn?-a.dir:a.dir;
  if(t<=a.contact){
   a.crowd=max(a.crowd,rimPressure(s,p));
   const z=clamp((t-3)/(a.contact-3));
   p.z=mix(a.fromZ,a.rise,1-(1-z)**2.17)+bell(z)*12;
   if(t===a.contact){
    const i=p.side;
    if(s.owner===i&&s.phase==='play'){
     s.owner=-1;
     s.stats[i].shots++;
     s.ball=Object.assign(ball(),{x:a.rim,y:0,z:C.height+12,mode:'flight',last:i,style:a.form,worth:2,id:p.id,
      vz:-9,spin:1,life:2,dunk:true,putback:a.putback,attempt:true,special:a.special});
     const chance=dunkOdds(s,p,a);
     if(dice(s)>=chance){
      // A missed finish hits the front iron. It is a normal live rebound,
      // not a silent turnover and never a made basket in the next tick.
      const b=s.ball;
      a.bricked=true;s.stats[i].dunkMisses++;
      b.x-=a.dir*(C.ring-3);b.z=C.height+5;b.rimHit=true;
      emit(s,'rim',i,b);emit(s,'iron',i,b,{tag:a.crowd>.38?'Úp rổ hụt do va chạm':'Úp rổ chạm vành'});
      rimOut(s,b,a.dir)
     }else emit(s,'slam',i,s.ball,{style:a.form})
    }
   }
  }else{
   const drop=clamp((t-a.contact-6)/19);
   p.z=a.rise*(1-drop*drop);
   p.x=boundX(a.tx-p.face*25*ease(drop));
   if(t>=a.n)clear(p)
  }
 }
 function dash(s,p,form,input={}){
  const i=p.side,f=sign(C.rim[i]-p.x)||dir(i),u=P[p.id];
  const strong=form==='freight'||form==='inferno';
  const spin=form==='spin',escape=form==='slip';
  const cross=form==='cross'||form==='snake'||spin||escape,startToRim=form==='rim';
  const q=s.p[1-i],counter=active(s,q.side)&&q.act?.kind==='steal'&&dist(p,q.x,q.y,1.5)<156;
  const agile=u.footwork==='post'||u.footwork==='pivot';
  use(p,spin?FUEL.spin:cross?FUEL.cross:FUEL.drive);
  let range=strong?(form==='inferno'?342:283):startToRim?233:165+(u.handle-75)*1.8;
  if(p.hot)range+=strong?47:18;
  if(u.id===36||u.id===32&&!cross)range+=53;
  if(cross&&[16,31,34].includes(p.id))range+=p.hot?64:31;
  if(cross&&p.hot&&p.id===20)range+=37;
  const readSpin=spin&&p.pressure>57&&q.guard&&q.stance>=16&&!counter&&P[q.id].interior>=78;
  if(spin)range=(p.id===24?198:agile?172:150)*(readSpin?.55:1);
  if(cross&&p.id===16)breathe(p,4);
  if(spin&&p.id===24){p.shield=max(p.shield,32);breathe(p,6)}
  if(escape)range*=.88;
  if(counter&&cross)range+=29;
  const beyond=abs(p.x-C.rim[i]);
  const backward=cross&&axis(input.x)*f<-.35;
  let y;
  if(cross){
   const side=abs(p.y)>C.depth-68?-sign(p.y):sign(input.y)||(abs(p.y)>95?-sign(p.y):q.y>=p.y?-1:1);
   y=p.y+(spin?95:escape?123:form==='snake'||[16,34].includes(p.id)?135:108)*side;
   if(abs(input.y)>.68&&abs(input.x)<.38)range*=.43
  }else y=p.y+clamp(-p.y,-165,165);
  const n=strong?22:spin?p.id===24?16:20:cross?p.id===31?14:p.id===38?20:17:21;
  const tx=p.x+(backward?-f*range*(p.id===19?.87:p.id===38?.8:.74):f*min(max(0,beyond-(cross?34:116)),range));
  const a=moveStart(p,'dash',n,form,tx,y);
  a.finish=strong||startToRim;a.strong=strong;a.backward=backward;
  a.escape=spin||escape;
  if(spin||escape||counter&&cross){
   p.stop=0;
   p.shield=readSpin?4:max(p.shield,counter?n+9:spin?14:n);
   if(readSpin)p.exposed=26;
   if(counter)energy(p,4);
   emit(s,'pivot',i,p,{tag:counter?'Né cướp bóng':spin?'Xoay người thoát kèm':'Đổi hướng thoát kèm'})
  }
  p.face=f;p.shield=max(p.shield,readSpin?4:strong?12:cross?12:7);
  if(cross){
   const quick=p.hot&&[5,16,22,28,29,34].includes(p.id);
   p.cd[0]=quick?(p.id===34?22:31):(u.id===16?39:74-round((u.handle-70)*.73));
   if(u.id===34||u.id===19&&p.hot)p.shield=max(p.shield,26)
  }
  else p.cd[1]=p.id===29&&p.hot?40:69;
  emit(s,'drive',i,p,{style:form})
 }
 function driveStep(s,p,d){
  const t=clamp(d.t/d.n),k=d.escape?ease(t):d.form==='snake'?.15*t+.85*t**2:1-(1-t)**1.53;
  p.x=mix(d.x,d.tx,k);p.y=mix(d.y,d.ty,ease(d.escape?t*1.45:t));
  if(d.sway)p.y=boundY(p.y+d.sway*sin(PI*t*(d.form==='flashdrive'||d.form==='greek'?2:1)));
  if(d.form==='snake')p.y=boundY(p.y-45*sign(d.ty-d.y)*sin(PI*t*2));
  const q=s.p[1-p.side];
  if(d.finish&&wall(s,p)&&d.t>1){
   p.x=boundX(q.x-p.face*min(83,max(64,(q.x-p.x)*p.face)));
   p.stop=12;clear(p);p.shield=5;p.exposed=16;emit(s,'stop',q.side,q);return
  }
  const price=d.strong?FUEL.skill:FUEL.dunk;
  const soft=P[p.id].dunk<65||!fit(p,price);
  const radius=soft?167:min(d.radius||Infinity,d.strong?airRange(p,F.slams[d.form]?.[0]||270):dunkRange(p));
  if(d.finish&&s.owner===p.side&&rimDistance(p)<=radius&&d.t>(d.sway?d.n*.65:4)){
   if(soft)return layup(s,p,P[p.id].dunk>=65);
   const form=d.specialForm||(d.strong?d.form:P[p.id].takeoff);
   startDunk(s,p,form,d.strong);return
  }
  if(d.t>=d.n){
   if(d.finish&&rimDistance(p)<186)return layup(s,p,P[p.id].dunk>=65);
   p.turn=64;if(d.backward)p.retreat=73;clear(p);
   if(d.finish)emit(s,'range',p.side,p)
  }
 }
 function pump(s,p,input){
  p.z=0;
  const a=moveStart(p,'fake',13,'fake',p.x-p.face*33,p.y+axis(input.y)*54);
  p.cd[0]=46;p.shield=max(10,p.shield);
  emit(s,'fake',p.side,p)
 }
 function skillCost(p){
  const slam=F.slams[P[p.id].off.style];
  return !slam?0:FUEL.skill+(rimDistance(p)>airRange(p,slam[0])?FUEL.drive:0)
 }
 function attackingSkill(s,p,input,buffer){
  const u=P[p.id],move=u.off;
  const style=move.style,dist=rimDistance(p);
  if(F.slams[style]&&!fit(p,skillCost(p))){
   if(dist<186)return layup(s,p,true);
   emit(s,'spent',p.side,p);return
  }
  p.cd[3]=move.cd*60;
  emit(s,'special',p.side,p,{defense:false});
  if(style==='air'&&dist<airRange(p,303)&&fit(p,FUEL.skill))return startDunk(s,p,'glider',true);
  if(shootingSkills.includes(style))return launchShot(s,p,'skill',input,buffer);
  const [base,,form,sway]=F.slams[style];
  const limit=airRange(p,base);
  if(rimDistance(p)<=limit)return startDunk(s,p,form,true);
  dash(s,p,'rim',input);
  const a=p.act;
  a.specialForm=form;a.strong=true;a.sway=sway*(sign(input.y)||(p.y>0?-1:1));
  a.n=style==='crush'?29:style==='greek'?27:style==='flashdrive'?21:25;
  a.form=style;a.radius=limit;
  p.shield=min(16,p.hot&&p.id===10?16:10);
  a.tx=boundX(p.x+p.face*clamp(abs(C.rim[p.side]-p.x)-90,0,approachRange(p)))
 }
 // Reach is evaluated in court space, using the same animated wrist as the renderer.
 function leap(s,p,form='',putback=false){
  const b=s.ball,j=1-p.side,q=s.p[j],u=P[p.id];
  const board=s.owner<0&&(!flying(s)||b.last===p.side||b.vz<=0||b.age>15);
  const special=!!form;
  const style=F.defense.block[form]?.[1]||form;
  const chase=style==='chase'||style==='shadow';
  const closeFinish=q.act?.kind==='shot'&&q.act.motion==='finish';
  const pursuing=!board&&p.chase>0&&(q.x-p.x)*dir(j)>(closeFinish?-108:-11);
  const running=pursuing&&fit(p,7);
  if(running)use(p,7);
  const paint=board||q.act?.kind==='dunk';
  const skill=board?u.board:.69*u.block+.31*defenseAt(p,q);
  const heat=p.hot?([0,10,6,3,9,14,24,25,29,36].includes(p.id)?26:11):0;
  const rx=board&&b.mode!=='free'?C.rim[b.last]:b.x;
  const isJump=q.act?.kind==='shot';
  const dest=board?rx+b.vx*(b.mode==='free'?10:0):
   s.owner===-1?b.x+b.vx*6:q.act?.kind==='dunk'?C.rim[j]+dir(j)*(q.act.reverse&&running?39:-25):
   closeFinish?q.act.tx+q.face*(62*P[q.id].height):q.x+q.face*(isJump?37:41);
  const depth=board?(b.mode==='free'?b.y+b.vy*9:0):paint?0:s.owner===-1?b.y:closeFinish?q.act.ty:q.y;
  const f=sign(dest-p.x)||p.face;
  p.face=f;
  const stride=(skill-62)*1.08+(paint?125:39)+(special?68:0)+(F.defense.block[form]?.[0]||0)+(p.id===29?35:0)+heat+(running?paint?110:64:0);
  const delta=dest-f*33-p.x,dy=depth-p.y;
  const k=min(1,stride/max(1,hypot(delta,dy*1.33)));
  const n=style==='wall'?48:style==='swat'?33:chase?39:p.id===23?27:board?35:37;
  const a=moveStart(p,board?'board':'block',n,form||'jump',p.x+delta*k,p.y+dy*k);
  a.rise=clamp(44+(skill-49)*1.1+(special?15:0)+(running?closeFinish?27:17:0)+(['skywall','leap','spring'].includes(form)?19:0)+heat*.71,44,128);
  if(p.id===6||board&&p.id===9)a.rise=min(133,a.rise+(p.id===6?9:7));
  a.pursuit=running;
  a.special=special;a.putback=putback;a.peak=style==='wall'?14:round(n*.437);
  if(!board&&!running)use(p,special?8:6,28);
  p.jumpCd=n+(style==='swat'||p.id===9&&p.hot||p.id===23||form==='spring'?2:10);
  emit(s,'leap',p.side,p,{board,style:form})
 }
 function flyStep(p,d){
  const t=d.t,n=d.n,h=d.peak;
  const k=ease(t/(n*.63));
  p.x=mix(d.x,d.tx,k);p.y=mix(d.y,d.ty,k);
  const linger=F.blockStyle(d)==='wall'?12:0;
  const rise=t<h?(t-h)/h:max(0,t-h-linger)/(n-h-linger);
  p.z=d.rise*max(0,1-rise*rise);
  if(t>=n)clear(p)
 }
 function steal(s,p,form=''){
  const q=s.p[1-p.side],i=p.side,u=P[p.id];
  const dx=q.x-p.x,dy=q.y-p.y;
  p.face=sign(dx)||p.face;
  const cut=F.defense.cut[form];
  const read=p.stance>=7,zone=defenseAt(p,q);
  const stride=24+(u.steal-50)*.47+(zone-52)*.16+(cut?.[0]||0)*.62+(p.hot?15:0);
  const k=min(1,stride/max(1,hypot(dx-p.face*67,dy)));
  const n=cut?cut[1]+6:33;
  use(p,form?7:11);
  if(!fit(p,1))p.rest=max(p.rest,49);
  const a=moveStart(p,'steal',n,form||'swipe',mix(p.x,q.x-p.face*67,k),p.y+dy*k);
  a.special=!!form;a.set=read;
  p.cd[2]=round(125-(u.steal-50)*.65);
  emit(s,'swipe',i,p)
 }
 function reachStep(s,p,d){
  const k=ease(d.t/(d.n*.37));
  p.x=mix(d.x,d.tx,k);p.y=mix(d.y,d.ty,k);
  if(d.t>=d.n)return clear(p)
 }
 // A steal gets a single read in the live part of the reach. The same wrist
 // and ball are checked on both sides. There is no blind rear steal.
 function takeaway(s,p){
  const d=p.act,j=1-p.side,q=s.p[j],u=P[p.id],opp=P[q.id],b=s.ball;
  if(d.kind!=='steal'||d.tried||d.t<d.n*.215||d.t>d.n*.54||s.owner!==j||q.shield)return;
  if(q.z>5||q.act?.kind==='dunk')return;
  const digging=q.post>0&&(q.pressure>54||abs(p.y-q.y)>31&&q.pressure>21);
  const reach=84+(u.steal-68)*.64+(digging?13:0)+(d.special?22:0)+(p.hot?12:0)+(d.form==='claw'?12:0);
  const yFactor=[4,22,35].includes(u.id)||['poke','read','dig'].includes(d.form)?1.21:1.68;
  const low=b.z<56,gather=q.act?.kind==='shot';
  if(dist(p,q.x,q.y,yFactor)>reach||b.z>(F.defense.cut[d.form]?.[2]||132))return;
  const hand=point(p,M.sample(p,false,s.frame).near);
  const gap=hypot(hand.x-b.x,(hand.y-b.y)*yFactor,(hand.z-b.z)*.53);
  const behind=(p.x-q.x)*q.face<0;
  const farSide=(b.x-q.x)*(p.x-q.x)<0&&abs(b.x-q.x)>19;
  // A straight reach through the ball handler's back cannot touch the ball.
  // A planted defender can dig at a low dribble after forcing a bad pivot.
  const openSide=(b.x-q.x)*(p.x-q.x)>0||abs(p.y-q.y)>21;
  const readGap=digging&&low&&(openSide||d.set&&q.pressure>52||q.pressure>=75);
  // The idle dribble sits behind the hip. Reaching straight through a back
  // cannot be a better bet than meeting the live ball from the side.
  const rear=behind&&!q.post;
  if(rear&&!q.exposed&&(abs(p.y-q.y)<19||!low))return;
  if(gap>max(39,65+(d.special?27:0)+(u.steal-80)*.29+(u.id===4?9:0)-(farSide?9:0)+(readGap?52:0)))return;
  d.tried=true;
  const expose=(low?.076:0)+(gather?.038:0)+(q.drive>.7?.032:0)+(q.sprinting?.036:0);
  const talent=clamp((u.steal-opp.handle)*.0029,-.085,.066);
  const protect=([8,10,30,35].includes(q.id)||q.id===19&&q.hot?.054:opp.footwork==='post'&&q.drive<.32?.032:0);
  const base=(d.special?.144:.055)+(p.hot?.036:0)-protect+(d.form==='claw'?.038:0);
  const read=(['pick','dig','clamp','hookcut'].includes(d.form)&&(low||gather)||
   ['strip','pounce','ambush','swipe'].includes(d.form)&&gather||
   ['intercept','trap'].includes(d.form)&&abs(p.y-q.y)>29)?.074:0;
  const zone=defenseAt(p,q);
  const hazard=(q.exposed?.225:0)+(readGap?.08+q.pressure*.0019:0)+(zone-76)*.0012;
  const clean=low&&openSide&&(d.set||abs(p.y-q.y)>20);
  const cap=q.exposed||readGap?.42:d.special?.33:.218;
  const odds=clamp(base+expose+talent+read+hazard+(clean?.044:0),.016,cap)
   *(rear&&!q.exposed?.47:1)*(farSide&&!readGap?.49:1)*(q.post?digging?.81:.26:1)*(p.tired?.44:1)
   *(q.id===8&&q.hot?.51:1);
  if(dice(s)>odds){
   q.shield=max(q.shield,digging?25:41);emit(s,'safe',j,q);return
  }
  const i=p.side;
  if(digging||q.exposed||q.sprinting&&abs(p.y-q.y)>18){
   // Pokes are contested on the floor. Neither player teleports into possession.
   s.stats[i].deflections++;s.owner=-1;
   clear(p);clear(q);q.stop=10;p.stop=5;
   Object.assign(b,{mode:'free',loose:true,tip:i,age:0,last:j,attempt:false,vx:p.face*2.45,vy:(q.y>=p.y?1:-1)*5.15,vz:2.4});
   s.last={frame:s.frame,side:i,kind:'tip',tag:'Cắt bóng · Tranh bóng'};
   emit(s,'tip',i,b);return
  }
  clear(p);clear(q);
  moveStart(q,'stagger',14,'loss',q.x-22*q.face,q.y);
  s.stats[i].steals++;s.stats[j].loss++;
  energy(p,19);energy(q,7);give(s,i,48);
  if(['deny','gamble','trap','poke'].includes(d.form)||p.id===22||p.id===16&&p.hot)p.burst=74;
  emit(s,'steal',i,p,{style:d.form});
  s.last={frame:s.frame,side:i,tag:d.form==='intercept'?'Cắt bóng sải dài':'Cướp bóng',kind:'steal'}
 }
 function defenseSkill(s,p){
  const move=P[p.id].def;
  p.cd[4]=move.cd*60;
  emit(s,'special',p.side,p,{defense:true});
  if(F.defense.box[move.style]&&s.owner>=0){
   p.ace=F.defense.box[move.style];p.guard=true;return
  }
  if(s.owner<0||F.defense.block[move.style])leap(s,p,move.style);
  else steal(s,p,move.style)
 }
 // The same rim plane used by advanceBall determines whether the shot can
 // still score. An air ball outside the cylinder remains a playable ball.
 function canScore(b){
  const dz=b.z-C.height,disc=b.vz*b.vz+2*C.gravity*dz;
  if(disc<0)return false;
  const t=(b.vz+sqrt(disc))/C.gravity;
  if(t<0||!Number.isFinite(t))return false;
  let x=b.x+b.vx*t;
  if(b.bank&&!b.banked&&(x-b.board)*dir(b.last)>=0)x=2*b.board-x;
  return hypot(x-C.rim[b.last],b.y+b.vy*t)<=C.ring+C.ball
 }
 // NBA rule 11, restricted to contacts supported by our court. A jump,
 // proximity or a block input by itself never triggers the whistle.
 function protection(b){
  if(b.mode==='roll')return 'Trên vành';
  // An outward bounce is still protected until it exits the cylinder.
  if((b.mode==='flight'||b.mode==='free'&&b.rimHit)&&b.z>=C.height&&hypot(b.x-C.rim[b.last],b.y)<=C.ring)return 'Trong trụ rổ';
  if(b.mode!=='flight'||!b.attempt||b.blocked)return '';
  if(!canScore(b))return '';
  if(b.banked&&(b.glassHigh||b.z>=C.height||b.vz>0))return 'Sau chạm bảng';
  return b.vz<0?'Bóng đang rơi':''
 }
 function touches(p,b,frame){
  const a=p.act;
  if(!jump(a)||a.t<3||a.t>a.n*.9||a.contact)return false;
  const pose=M.sample(p,false,frame);
  for(const key of ['near','far']){
   const hand=point(p,pose[key]);
   if(hypot(hand.x-b.x,(hand.y-b.y)*1.38,hand.z+5-b.z)<=C.ball+11)return true
  }
  return false
 }
 function interference(s){
  const b=s.ball,off=b.last,def=1-off;
  if(!jump(s.p[0].act)&&!jump(s.p[1].act))return false;
  const reason=protection(b);
  if(!reason)return false;
  const home=active(s,off)&&touches(s.p[off],b,s.frame);
  const away=active(s,def)&&touches(s.p[def],b,s.frame);
  if(!home&&!away)return false;
  for(const i of [off,def])if(i===off?home:away)s.stats[i].goaltends++;
  const tag=home&&away?'Hai bên can thiệp · Tranh bóng giữa sân':home?'Lỗi can thiệp bóng (công)':'Lỗi can thiệp bóng (thủ)';
  emit(s,'violation',home?off:def,b,{tag,reason});
  if(home&&away){
   statMiss(s,off);
   for(const p of s.p){clear(p);p.x=C.mid-dir(p.side)*92;p.y=0;p.jumpCd=p.stop=0}
   s.owner=-1;s.shotClock=C.clock;s.serial++;
   s.ball=Object.assign(ball(),{mode:'free',loose:true,x:C.mid,y:0,z:258,vz:7,last:off});
   s.last={kind:'tip',tag,frame:s.frame,side:off};return true
  }
  if(home){
   statMiss(s,off);deadBall(s,off,tag);
   if(s.mode==='gym')s.next=0
  }else{
   b.awarded=true;basket(s,off)
  }
  return true
 }
 function reject(s,p){
  const i=p.side,j=1-i,q=s.p[j],d=p.act,b=s.ball;
  const jam=s.owner===j&&q.act?.kind==='dunk';
  if(!jam&&(b.mode!=='flight'||b.last!==j||b.dunk||b.vz<=0||b.z>C.height+134||protection(b)))return;
  if(!jump(d)||d.contact||d.t<(jam?(d.pursuit?6:8):3)||d.t>=d.n*(jam?(d.pursuit?.72:.65):.81)||b.z<159||jam&&q.act.t>q.act.contact-1)return;
  const u=P[p.id],pose=M.sample(p,false,s.frame);
  const special=d.special;
  const extra=(p.hot?18:0)+(special?15:0)+(p.id===25&&p.hot?18:0);
  const rating=jam?.68*u.block+.32*u.interior:.69*u.block+.31*defenseAt(p,q);
  const radius=(jam?29:21)+(rating-55)*(jam?.86:.66)+extra+(u.id===14?6:u.id===6?4:0);
  // During a run-down the ball radius plus a real hand still provide a contact
  // window for a smaller guard. The hand itself must reach the rising ball.
  const size=b.lay&&d.pursuit?max(23,radius)+10:radius;
  let best=Infinity;
  for(const key of ['near','far']){
   const h=point(p,pose[key]);
   const dy=(h.y-b.y)*1.43,dz=h.z+3-b.z;
   if(b.z>h.z+size*(jam?.98:.77)||b.z<h.z-(jam?101:72))continue;
   // A tall rim protector can meet the ball partway up the forearm.
   const wall=u.block>=95&&u.cm>=206;
   best=min(best,hypot(h.x-b.x,dy,dz*(dz>0?jam?.42:.79:wall?.71:.97)))
  }
  const finishGuard=q.act?.kind==='shot'&&q.act?.special&&[5,16,31,33,34].includes(q.id)&&b.lay;
  const resistance=jam?max(0,P[q.id].dunk-71)*.34+(q.act.special?11:0)+(q.hot?6:0)+(q.id===10?7:0)+(q.id===15?10:0)+([15,27,31].includes(q.id)&&q.hot?11:0):finishGuard?(q.hot?17:9):0;
  const window=jam?clamp(1-abs(d.t-d.peak)/13):0;
  // A short guard chasing at full speed has one narrow window before
  // a taller finisher raises the ball above the outstretched hand.
  const reach=jam?max(d.pursuit?32+18*window:24,size-min(size*.42,resistance)+window*11+(d.pursuit?17:-9)):max(17,size-resistance);
  if(best>reach)return;
  d.contact=true;
  const caught=(F.blockStyle(d)==='snatch'||d.form==='greatwall')&&best<=size*(d.form==='greatwall'?.57:.74);
  s.stats[i].blocks++;
  if(jam){
   s.stats[j].shots++;
   q.act.fromZ=q.z;q.act.t=q.act.contact+7;q.act.tx=q.x;q.act.rise=q.z;
   q.act.blocked=true;
   b.attempt=true;b.last=j
  }
  statMiss(s,j);energy(p,21);energy(q,8);
  const reverse=F.blockStyle(d)==='snatch'||u.block>=88&&(q.x-p.x)*q.face>0;
  const tag=caught?'Bắt bóng ngược tay':d.pursuit||['shadow','chase'].includes(F.blockStyle(d))?'Chắn bóng truy cản':reverse?'Chắn ngược tay':d.form==='swat'?'Sói đầu đàn chắn bóng':'Chắn bóng';
  s.last={frame:s.frame,side:i,tag,kind:'block'};
  emit(s,'block',i,b,{tag,caught,reverse});
  if(caught){
   landWithBall(s,p,false);return
  }
  s.owner=-1;
  Object.assign(b,{mode:'free',id:q.id,age:0,blocked:true,
   vx:clamp((b.x-p.x)*.068-dir(j)*6,-10,10),vy:(dice(s)-.5)*9,vz:-5-dice(s)*3});
  if(u.id===9||F.blockStyle(d)==='swat')p.jumpCd=min(p.jumpCd,d.n-d.t+1)
 }
 function landWithBall(s,p,putback){
  const high=p.z>5,b=s.ball;
  const own=b.last===p.side;
  // A tip, a clean block or an air ball cannot buy the offense a new clock.
  const clock=!own?C.clock:b.rimHit?600:max(1,s.shotClock);
  give(s,p.side,35,clock);
  if(putback&&fit(p,16)&&P[p.id].dunk>=65&&rimDistance(p)<=dunkRange(p)+(p.id===23?56:28)){
   startDunk(s,p,P[p.id].takeoff,false,true)
  }else if(high){
   const start=p.z;
   const d=moveStart(p,'catch',clamp(round(sqrt(start)*1.65),7,18),'catch',p.x+p.face*13,p.y);
   d.rise=start
  }else clear(p)
 }
 function board(s){
  const b=s.ball;
  // A dribble poked out of a post-up must clear the bodies before a
  // recovery. Both players can move towards the loose ball immediately.
  if(b.mode!=='free'||b.age<(b.tip!=null?15:b.blocked?6:3)||protection(b))return;
  let winner=null,quality=-Infinity;
  for(const p of s.p){
   const i=p.side,u=P[p.id],q=s.p[1-i],a=p.act;
   if(!active(s,i)||a&&!jump(a))continue;
   const air=jump(a),extra=(p.hot&&[3,6,9,14,15,21,23,37].includes(p.id)?29:0)+(u.id===9?15:u.id===23?27:0)+(p.ace?29:0);
   const reach=(air?86:63)+(u.board-72)*.9+extra;
   const cap=air?p.z+(252+(u.arms-1)*57)*u.height:144+(u.board-67)*.84;
   const gap=dist(p,b.x,b.y,1.32);
   if(gap>reach||b.z>cap||b.z<p.z-5)continue;
   const box=q.guard&&active(s,q.side)&&dist(q,p.x,p.y,1.48)<125&&dist(q,b.x,b.y)<gap;
   const seal=box&&!b.loose&&!b.blocked&&q.stance>=5?leverage(q,p):0;
   const priority=u.board*.59-gap*.9+(air?42:0)+(p.guard?16:0)+(p.ace?36:0)-(box?58+seal*32:0);
   if(priority>quality){winner=p;quality=priority}
  }
  if(!winner)return;
  const p=winner,i=p.side,off=b.last===i,putback=!!p.act?.putback&&off;
  const rebound=!b.blocked&&!b.loose;
  if(b.loose&&b.tip===i&&!off){
   s.stats[i].steals++;s.stats[1-i].loss++;energy(p,16);
   emit(s,'steal',i,p,{style:'poke'})
  }
  if(rebound){
   s.stats[i].rebounds++;if(off)s.stats[i].offensive++;
   s.last={frame:s.frame,side:i,tag:off?'Rebound tấn công':'Rebound phòng thủ',kind:'board'};
   emit(s,'board',i,b,{off});energy(p,10)
  }else emit(s,'loose',i,b);
  landWithBall(s,p,putback);
  if(rebound&&[9,23,32].includes(p.id)){
   p.trait=55;breathe(p,p.id===32?19:p.id===23?15:9)
  }
  if(p.id===23&&off){p.jumpCd=0;if(p.hot)p.cd[3]=0}
  if(p.id===32){p.burst=112;if(p.hot)p.cd[1]=0}
 }
// One fixed step of the ball's ballistic trajectory. Test the continuous downward
 // intersection with the hoop plane, even if the ball crossed it between frames.
 function advanceBall(s){
  const b=s.ball,i=b.last,rx=C.rim[i],f=dir(i);
  if(b.mode==='roll'){
   b.age++;
   const k=b.age/b.span;
   const a=b.theta+b.lr*k*PI*.91;
   const r=b.r0*(1-.3*k);
   b.x=rx+r*cos(a);b.y=r*sin(a);b.z=C.height+7+sin(k*PI)*7;b.spin+=.22;
   if(b.age>=b.span){
    if(b.fall)return basket(s,i);
    return rimOut(s,b,f)
   }
   return
  }
  if(b.mode!=='free'&&b.mode!=='flight')return;
  const oz=b.z,ox=b.x,oy=b.y;
  b.age++;b.x+=b.vx;b.y+=b.vy;b.z+=b.vz-.5*C.gravity;b.vz-=C.gravity;
  b.spin-=clamp(b.vx*.025,-.25,.25)+.054*f;
  if(b.mode==='flight'){
   if(b.bank&&!b.banked&&(b.x-b.board)*f>=0){
    b.x=2*b.board-b.x;b.vx=-b.vx;b.banked=true;b.glassHigh=b.z>=C.height;
    emit(s,'bank',i,b)
   }
   if(oz>=C.height&&b.z<=C.height&&b.vz<0){
    const ratio=(oz-C.height)/max(.001,oz-b.z);
    const dx=mix(ox,b.x,ratio)-rx,y=mix(oy,b.y,ratio),r=hypot(dx,y);
    if(r<=C.ring-C.ball-3)return basket(s,i);
    if(r<=C.ring+5){
     b.rimHit=true;
     emit(s,'rim',i,b);
     if(r<=23){
      Object.assign(b,{mode:'roll',age:0,span:9+round(dice(s)*8),
       theta:Math.atan2(y,dx),lr:sign(b.vx)||f,r0:r,rattled:true,fall:r<=18});
      return
     }
     return rimOut(s,b,f)
    }
    if(dx*f>37&&abs(y)<90){
     b.banked=true;b.x=rx+f*34;b.vx=-b.vx*.66;
     emit(s,'bank',i,b)
    }
    return rimOut(s,b,f,true)
   }
   if(b.age>b.life+6||b.z<C.ball)return rimOut(s,b,f,true)
  }else{
   if(b.z<C.ball){
    b.z=C.ball;
    if(b.vz<-2.2)emit(s,'bounce',i,b,{power:clamp(abs(b.vz)/10)});
    b.vz=b.vz< -1.2?-b.vz*.556:0;
    b.vx*=.812;b.vy*=.812;b.tries++
   }
   if(b.x<78||b.x>C.width-78){b.x=clamp(b.x,78,C.width-78);b.vx*=-.64}
   if(abs(b.y)>C.depth-8){b.y=sign(b.y)*(C.depth-8);b.vy*=-.77}
   board(s);
   if(s.owner<0&&b.age>=360){
    if(s.mode==='gym')stoppage(s,'next',25,0);
    else deadBall(s,s.attack,'Tranh bóng · Đổi quyền giao')
   }
  }
 }
 function rimOut(s,b,f,wide=false){
  statMiss(s,b.last);
  b.mode='free';b.age=0;
  const kick=2.2+abs(b.vx)*.24+dice(s)*2.86;
  b.vx=wide?clamp(b.vx*.73,-7,7):(b.x*f>C.rim[b.last]*f+14&&dice(s)>.52?1:-1)*f*kick;
  b.vz=wide?min(-3,b.vz*.88):1.8+dice(s)*2.62;
  b.vy=wide?b.vy:(dice(s)-.5)*8;
  if(s.mode==='rack')return rackNext(s,0);
  if(s.mode==='gym'&&!s.gym.free)stoppage(s,'next',29,0);
  else if(b.rimHit)s.shotClock=600
 }
 function advanceAction(s,p,input){
  const d=p.act;
  if(!d)return;
  if(d.t===0&&s.owner===p.side&&['dunk','dash','shot','fake'].includes(d.kind)){
   d.origin=M.local(p,s.ball.x,s.ball.z);d.roll=s.ball.spin
  }
  d.t++;
  switch(d.kind){
   case 'shot':return shotStep(s,p,d,input);
   case 'dunk':return dunkStep(s,p,d);
   case 'block':case 'board':return flyStep(p,d);
   case 'dash':return driveStep(s,p,d);
   case 'steal':return reachStep(s,p,d);
   case 'catch':p.z=d.rise*(1-(d.t/d.n)**2);break
  }
  const t=ease(d.t/d.n);
  p.x=mix(d.x,d.tx,t);p.y=mix(d.y,d.ty,t);
  if(d.t>=d.n)clear(p)
 }
 function move(s,p,input){
  const i=p.side,u=P[p.id],carry=s.owner===i,q=s.p[1-i];
  const loose=s.owner<0;
  const f=sign((carry?C.rim[i]:loose?s.ball.x:q.x)-p.x)||p.face;
  const post=carry&&p.post>0,pressing=post&&active(s,q.side)&&dist(p,q.x,q.y,1.48)<155;
  // Keep the live dribble on the outside shoulder when a defender switches sides.
  const facing=pressing&&abs(p.x-q.x)>15?sign(p.x-q.x):pressing?p.face:-f;
  p.face=post?facing:f;p.lookUp=loose&&s.ball.z>183;
  const brace=!carry&&(input.burst||p.ace>0);
  p.guard=!!brace;
  p.stance=brace?min(60,p.stance+1):0;
  let x=axis(input.x),y=axis(input.y),analog=hypot(x,y);
  if(brace&&analog<.1&&!loose){
   // Hold to square up. Any manual steering takes priority over this assist.
   const fwd=sign(C.rim[q.side]-q.x)||dir(q.side);
   const beaten=(q.x-p.x)*fwd>10;
   const cut=beaten?clamp(rimDistance(q)/480,.22,.73):1;
   const target=q.x+fwd*min(88,abs(C.rim[q.side]-q.x)*.8),dy=q.y*cut-p.y;
   // Do not retreat from contact automatically. Take a charge until the
   // ball handler beats the outside hip or the defender steers away.
   const front=(p.x-q.x)*fwd;
   const dx=abs(dy)<39&&front>0&&front<88?0:target-p.x;
   const length=max(33,hypot(dx,dy));
   x=dx/length*.92;y=dy/length*.92;analog=hypot(x,y)
  }else if(brace&&analog<.1&&loose){
   const b=s.ball,free=b.mode==='free',goal=C.rim[b.last];
   const t=free?clamp((b.vz+sqrt(max(0,b.vz*b.vz+2*C.gravity*(b.z-119))))/C.gravity,0,22):0;
   const dx=(free?boundX(b.x+b.vx*t):goal-dir(b.last)*(i===b.last?51:95))-p.x;
   const dy=(free?boundY(b.y+b.vy*t):0)-p.y;
   const length=max(38,hypot(dx,dy));
   x=dx/length;y=dy/length;analog=hypot(x,y)
  }
  const lateral=brace&&!loose?clamp(.86+(u.perimeter-58)*.0052,.8,1.09):1;
  if(brace)y*=lateral;
  const boost=(p.id===28&&s.shotClock>=420||brace&&p.id===22||p.hot&&[0,10,16,20,32,33,36].includes(p.id))?1.115:1;
  const chase=!carry&&!loose&&(q.x-p.x)*dir(q.side)>-12&&x*dir(q.side)>.12;
  const help=chase&&brace&&analog>.35&&abs(axis(input.x))+abs(axis(input.y))<.1&&
   (q.x-p.x)*dir(q.side)>35&&p.stamina>16;
  const run=!post&&(input.sprint===true||help)&&analog>.15&&!p.tired&&!p.stop&&p.stamina>0;
  p.runTicks=run?min(60,p.runTicks+1):0;
  // Responsive first step with a short ramp instead of an abrupt top-speed jump.
  const burst=ease(p.runTicks/10);
  // Real recovery steps consume stamina. Holding guard alone cuts towards
  // the rim, manual sprint closes faster. No warping to the ball handler.
  const pursuit=1.58+.22*burst+.095*clamp((u.perimeter-68)/32);
  const surge=run?carry?1.15+.105*burst:chase?pursuit*(help?.945:1):1.26+.16*burst:1;
  const backing=post?(.27+.305*clamp((u.kg-76)/68)+(u.footwork==='post'?.054:0)):1;
  const speed=surge*backing*boost*(5.04+(u.pace-65)*.055)*(carry?1:1.055)*(p.hot?1.09:1)*(p.burst?1.12:1)
   *(p.stop?.55:1)*(brace?(p.ace?1.02:.927):1)/max(1,analog);
  // A released stick never drifts. A direction reversal changes the sign in the
  // very same simulation tick. The gait can settle without adding input latency.
  const filtered=(v,to)=>abs(to)<.005?0:v*to<0?to*.911:mix(v,to,.835);
  const sealed=carry&&wall(s,p)&&(q.x-p.x)*x>0&&abs(q.x-p.x)<90;
  const stopper=P[q.id],body=clamp((stopper.interior-60)/40);
  const mismatch=leverage(p,q);
  const force=clamp(.81+.54*mismatch-.48*body-.29*p.pressure/100+(u.footwork==='post'?.11:0),.07,1);
  const push=sealed?(post?force:.09):1;
  p.vx=filtered(p.vx,x*speed*push);p.vy=filtered(p.vy,y*speed*.847);
  const mx=boundX(p.x+p.vx)-p.x,my=boundY(p.y+p.vy)-p.y;
  p.x+=mx;p.y+=my;p.vx=mx;p.vy=my;
  p.sprinting=run&&hypot(mx,my)>.1;
  if(p.sprinting){
   const fast=carry&&(p.burst&&[0,10,20,32].includes(p.id)||p.id===28&&s.shotClock>=420);
   const drain=carry?fast?p.id===10?.59:.67:.83:p.id===22&&brace?.53:.68;
   use(p,drain);
   if(chase)p.chase=9
  }
  if(post){
   const heldUp=pressing&&q.guard&&q.stance>=5&&!q.act&&abs(q.y-p.y)<56;
   const moving=analog>.14;
   const burn=(moving?.35:.2)+(heldUp?.11+body*.107-.092*mismatch:0);
   use(p,burn*([15,8,24].includes(p.id)?.74:1));
   if(heldUp){
    const strain=(.68+body*.59-mismatch*.45+(q.ace?.26:0))*(moving?1.05:.78)*(q.tired?.56:1);
    const was=p.pressure;
    p.pressure=min(100,p.pressure+strain);
    if(was<66&&p.pressure>=66)emit(s,'pressure',i,p)
   }else p.pressure=max(0,p.pressure-1.12);
   if(p.pressure>=100||p.tired){
    leavePost(p,80);p.stop=12;p.shield=0;p.exposed=31;p.turn=0;
    emit(s,'stand',1-i,q)
   }
  }
  p.pose=p.post?'post':brace?'guard':analog>.03?'run':'idle';
  const v=hypot(p.vx,p.vy*1.34);
  p.drive=mix(p.drive,clamp(v/6.23),analog?.55:.38);
  if(p.drive<.025)p.drive=0;
  p.cycle+=v/(44*u.stride)*(brace?1.3:post?1.83:p.sprinting?.88:1);
  if(p.cycle>PI*2)p.cycle-=PI*2;
  if(carry){
   const prev=p.drib;
   p.drib=(prev+(post?.039:.031+.016*p.drive+(p.sprinting?.008:0))*(u.handle/90)**.36)%1;
   if(prev<.5&&p.drib>=.5)emit(s,'bounce',i,p,{power:.48})
  }
 }
 function spacing(s){
  if(!active(s,1))return;
  const a=s.p[0],b=s.p[1];
  const hand=p=>p.act?.kind==='steal'&&p.act.t<p.act.n*.46;
  if(a.act&&!hand(a)||b.act&&!hand(b)||a.z||b.z)return;
  const x=b.x-a.x,y=(b.y-a.y)*1.84;
  const length=hypot(x,y);
  const space=hand(a)||hand(b)?62:a.ace||b.ace?94:a.guard||b.guard?84:70;
  if(length>space)return;
  const prop=p=>{
   const u=P[p.id];
   if(hand(p))return .27;
   if(p.post){
    const power=clamp((u.kg-75)/65);
    return u.build*(1.04+power*1.43+(u.footwork==='post'?.42:0)+(p.id===15?.68:0))*(1-.34*p.pressure/100)
   }
   return (p.ace||p.hot&&[15,25].includes(p.id)?2.34:p.guard?1.07+.022*(u.interior-57):1)*u.build*(p.id===35?1.22:1)
  };
  const k=prop(a)/(prop(a)+prop(b));
  const dx=(length?x/length:1)*(space-length),dy=(length?y/length:0)*(space-length)/1.84;
  a.x=boundX(a.x-dx*(1-k));a.y=boundY(a.y-dy*(1-k));
  b.x=boundX(b.x+dx*k);b.y=boundY(b.y+dy*k);
  for(const p of [a,b])if(hand(p)){
   const d=p.act;
   d.x=p.x;d.y=p.y;
   if(d.t>=d.n*.32){d.tx=p.x;d.ty=p.y}
  }
 }
 function cool(s,p){
  for(let n=0;n<5;n++)if(p.cd[n])p.cd[n]--;
  for(const k of ['hot','fresh','jumpCd','shield','burst','stop','ace','turn','retreat'])if(p[k]>0)p[k]--;
  if(p.post===1||p.tired||s.owner!==p.side)leavePost(p,42);
  if(p.post)p.post--;
  if(p.postCd)p.postCd--;
  if(p.chase)p.chase--;
  if(p.exposed)p.exposed--;
  if(p.act)p.runTicks=0;
  if(p.trait)p.trait--;
  if(p.sprinting&&s.owner===p.side)p.brake=16;
  else if(p.brake)p.brake--;
  if(p.rest)p.rest--;
  else if(!p.act&&!p.post&&!p.sprinting)breathe(p,p.drive<.18?.56:.39);
  p.sprinting=false;
  if(s.mode==='gym'&&!p.hot)p.energy=100;
  if(s.mode==='duel'&&s.frame%30===0)energy(p,1)
 }
 function setInput(p,input){
  let bits=0;
  for(let j=0;j<buttons.length;j++)if(input[buttons[j]])bits|=1<<j;
  const presses=(bits&~p.prev)|(input.tap&63);
  p.prev=bits;
  return presses
 }
 function command(s,p,input){
  const i=p.side,carrying=s.owner===i,rack=s.mode==='rack',fresh=setInput(p,input);
  if(carrying&&!rack&&!p.act&&held(fresh,5)){
   if(p.post)leavePost(p,24);
   else if(!p.postCd&&fit(p,FUEL.post)){
    use(p,FUEL.post);p.post=180;p.shield=max(p.shield,9);p.pressure=0;
    emit(s,'pivot',i,p,{tag:'Đánh lưng che bóng'})
   }else if(!p.postCd)emit(s,'spent',i,p)
  }
  if(held(fresh,4)&&p.energy>=100&&!rack&&!p.hot){
   p.hot=540;p.energy=0;p.cd[3]=p.cd[4]=0;
   emit(s,'heat',i,p)
  }
  if(p.act?.kind==='shot'&&!p.act.released&&held(fresh,1)&&!p.cd[0]&&p.z<=0&&!rack){
   p.buffer=null;return pump(s,p,input)
  }
  // Buffer one intent across the last few recovery frames. Do not carry a shot
  // command into an opponent possession, a new check ball or a cancelled gather.
  const key=held(fresh,3)?'skill':held(fresh,0)?'shoot':held(fresh,2)?'rush':held(fresh,1)?'burst':'';
  if(key&&!rack||key==='shoot'){
   p.buffer={key,since:s.frame,serial:s.serial,up:input.up?.[key],x:axis(input.x),y:axis(input.y)}
  }
  let intent=p.buffer;
  if(intent){
   if(intent.serial!==s.serial||s.frame-intent.since>10){p.buffer=null;intent=null}
   else if(Number.isFinite(input.up?.[intent.key]))intent.up=input.up[intent.key];
  }
  // A crossover can flow straight into a pull-up, signature or drive once the
  // outside foot has planted. Keep the real release interval after the plant.
  if(carrying&&intent&&p.act?.kind==='dash'&&!p.act.strong&&p.act.t>=7&&
     (intent.key==='shoot'||intent.key==='skill'&&!p.cd[3]||intent.key==='rush'&&!p.cd[1])){
   p.turn=64;if(p.act.backward)p.retreat=73;
   clear(p)
  }
  if(!p.act&&intent){
   const {key:k,x,y}=intent,delay=s.frame-intent.since;
   const event={...input,x,y};
   if(intent.up!=null)event.up={[k]:intent.up};
   p.buffer=null;
   if(k==='skill'&&!p.cd[carrying?3:4]&&!rack){
    if(carrying)attackingSkill(s,p,event,delay);
    else if(p.id===23&&s.owner<0){p.cd[4]=360;leap(s,p,'box',true);emit(s,'special',i,p,{defense:true})}
    else defenseSkill(s,p)
   }else if(k==='shoot'){
    if(carrying)launchShot(s,p,'shoot',event,delay,!!p.post);
    else if(!p.jumpCd)leap(s,p);
    else if(p.jumpCd<9)p.buffer=intent
   }else if(k==='rush'&&!rack){
    if(carrying){
     if(canDunk(p))startDunk(s,p,P[p.id].takeoff);
     else if(rimDistance(p)<186&&(wall(s,p)||P[p.id].dunk<65||!fit(p,FUEL.dunk)))layup(s,p,P[p.id].dunk>=65);
     else if(!fit(p,FUEL.drive))emit(s,'spent',i,p);
     else if(!p.cd[1])dash(s,p,'rim',event);
     else if(p.cd[1]<9)p.buffer=intent
    }else if(s.owner<0){
     if(!p.jumpCd)leap(s,p,'',true)
    }else if(!p.cd[2])steal(s,p)
   }else if(k==='burst'&&carrying&&!p.cd[0]&&!rack){
const q=s.p[1-i],near=active(s,q.side)&&dist(p,q.x,q.y,1.66)<139;
    if(!fit(p,p.post?FUEL.spin:FUEL.cross))emit(s,'spent',i,p);
    else dash(s,p,p.post?'spin':p.id===5?'snake':near?'slip':'cross',event)
   }else if(k==='skill'&&!rack&&p.cd[carrying?3:4]<9||k==='burst'&&carrying&&p.cd[0]<9||k==='rush'&&s.owner>=0&&!carrying&&p.cd[2]<9){
    p.buffer=intent
   }
   if(p.act?.kind==='shot'&&Number.isFinite(event.up?.[k]))input=event
  }
  if(p.act)advanceAction(s,p,input);
  else if(!rack)move(s,p,input);
  else{
   p.drib=(p.drib+.034)%1;
   if(p.drib>=.5&&p.drib<.534)emit(s,'bounce',i,p,{power:.31})
  }
 }
 function step(s,a={},b={}){
  if(s.phase==='over')return s;
  s.frame++;s.events=[];
  const inputs=[a||{},b||{}];
  if(s.phase!=='play'){
   if(s.mode==='rack'&&s.time>0)s.time--;
   if(s.mode==='rack'||s.mode==='gym'&&!s.gym.lesson){
    const input=inputs[0],a=s.p[0];
    const pressed=setInput(a,input);
    if(s.wait<=10&&held(pressed,0))s.early={since:s.frame,up:input.up?.shoot};
    if(s.early&&input.up?.shoot!=null)s.early.up=input.up.shoot
   }else for(const p of s.p)setInput(p,inputs[p.side]);
   afterWhistle(s);
   if(s.phase==='play'&&s.early){
    if(s.owner===0)s.p[0].buffer={key:'shoot',serial:s.serial,since:s.early.since,up:s.early.up,x:0,y:0};
    s.early=null
   }
   return s
  }
  const timed=s.mode==='duel';
  const initialOwner=s.owner;
  if((s.mode==='rack'||timed&&s.timed)&&s.time>0&&!s.extra)s.time--;
  if(timed&&(initialOwner!==-1||s.ball.mode==='free'&&!s.ball.rimHit))
   s.shotClock=max(0,s.shotClock-1);
  const first=s.owner>=0?s.owner:s.attack;
  for(const i of [first,1-first]){
   const p=s.p[i];if(!active(s,p.side))continue;
   cool(s,p);command(s,p,inputs[i]);
   if(F.spotlight(s,p))p.trait=max(p.trait,39)
  }
  spacing(s);
  if(s.owner>=0)attach(s,s.owner);
  const opponent=s.p[1-s.attack];
  const whistle=interference(s);
  if(!whistle&&active(s,opponent.side)&&opponent.act){
   if(opponent.act.kind==='steal')takeaway(s,opponent);
   else if(jump(opponent.act))reject(s,opponent)
  }
  if(!whistle)advanceBall(s);
  if(s.mode==='gym'&&s.gym.lesson)coach(s);
  if(s.phase!=='play')return s;
  if(!s.time&&!s.extra&&(s.mode==='rack'||timed&&s.timed)&&!flying(s))finishTime(s);
  if(s.phase==='play'&&timed&&!s.shotClock&&(s.owner!==-1||s.ball.mode==='free'))
   deadBall(s,s.attack,'Hết giờ tấn công');
  if(s.phase==='play'&&s.mode==='gym'&&!s.gym.lesson&&s.gym.partner&&!s.gym.free&&s.owner===(s.gym.partner===1?1:0))stoppage(s,'next',32,0);
  return s
 }
 globalThis.Hoops=Object.freeze({create,step,resetGym,active,meter,rating,contact,dunkRange,rimDistance,canDunk,
  FUEL,canScore,protection,touches,validTarget,rules,fit,wall,approachRange,defenseAt,rimPressure,dunkOdds,airRange,skillCost,value,buttons,rackSpots,gymSpots,shootingSkills});
})();
