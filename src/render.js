// A free-running presentation clock. No impacts, overlays or replays can pause
// the simulation or the input sampler.
'use strict';
function createRenderer(canvas,demo=false){
 const c=canvas.getContext('2d',{alpha:false});
 const C=Court,M=Motion,P=Players,H=Hoops,A=Athletes;
 const {min,max,round,sin,cos,hypot,sign,abs,random,PI,sqrt,exp}=Math;
 const {clamp,mix,ease,bell,direction:dir}=M,TAU=2*PI;
 const {line,poly,oval,light,type}=Arena.drawTools(c);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const venue=Arena.createVenue(c,reduced),flair=Flair.create(c,reduced);
 const white='#f9feff',ink='#090c1f',yellow='#ffcf35',mint='#5afcac',sides=['#ff663d','#b697ff'];
 const floor=p=>C.base+p.y*C.skew,sy=p=>floor(p)-p.z;
 let clock=0,W=0,B=0,zoom=0,cameraX=0,anchorY=0,dpr=1;
 const pad=$('#pad'),stick=$('#joystick');
 let touch=false,lo=.26,hi=.67;
 let slow=0,fast=0,ratio=1,lite=false,detail='auto',vibration=0,view=null;
 let dots=[],waves=[],paths=[],badges=[],ghosts=[],last=-1,period=0,net=[0,0],announce=null;
 let tails=[[],[]],resizeAtPaint=true,renderMs=0,aim=null;
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  resizeAtPaint=false;
  touch=!demo&&!!stick.offsetWidth;
  if(touch){
   lo=clamp((stick.offsetLeft+stick.offsetWidth+20)/w,.217,.346);
   hi=clamp((pad.offsetLeft-11)/w,.55,.719)
  }
  const cap=detail==='economy'?.73:detail==='high'?1:ratio;
  const high=detail==='high';
  const native=min(window.devicePixelRatio||1,high?2.6:1.93,(high?2520:1952)/w,(high?1536:1232)/h);
  dpr=min(native,max(min(1,native),native*cap));
  const width=round(w*dpr),height=round(h*dpr);
  if(W===width&&B===height)return;
  // A canvas size assignment clears the surface. Resize before drawing only,
  // never at the end of an adaptive-quality frame or in an observer callback.
  const sameShape=W&&B&&abs(width/height-W/B)<.02;
  if(sameShape){zoom*=height/B;anchorY*=height/B}
  else{zoom=0;aim=null}
  W=canvas.width=width;B=canvas.height=height
 }
 const observer=new ResizeObserver(()=>{resizeAtPaint=true});
 observer.observe(canvas);
 if(!demo){observer.observe(pad);observer.observe(stick)}
 function clearFX(){
  dots=[];waves=[];paths=[];ghosts=[];badges=[];tails=[[],[]];
  net=[0,0];vibration=0;announce=null;last=-1;aim=null;venue.clear();flair.clear()
 }
 function reset(){
  zoom=clock=period=0;slow=fast=0;clearFX();resize();Arena.plankFloor()
 }
 function tune(value){
  if(detail===value)return;
  detail=value;ratio=1;lite=value==='economy';slow=fast=0;resizeAtPaint=true
 }
 function adaptive(dt,cost){
  renderMs=mix(renderMs,cost,.054);
  if(detail!=='auto'||dt<=0||dt>=110)return;
  if(dt>22.5||renderMs>12){slow++;fast=0}
  else if(dt<18.7&&cost<9){fast++;slow=max(0,slow-.37)}
  if(slow>15){
   slow=fast=0;lite=true;
   if(ratio>.58){ratio=max(.58,ratio-.16);resizeAtPaint=true}
  }else if(fast>327){
   slow=fast=0;
   if(ratio<1){ratio=min(1,ratio+.105);resizeAtPaint=true}
   if(ratio>.93)lite=false
  }
 }
 function frame(s,ms,seat){
  const b=s.ball,a=s.p[s.attack],q=s.p[1-s.attack];
  const goal=C.rim[s.attack],branch=s.mode==='rack';
  // After a rebound the basket can be a full court away. Leave space
  // for both thumbs while running the break, then frame the whole shot.
  const travel=abs(a.x-goal);
  const breakaway=!demo&&!branch&&s.owner>=0&&s.phase==='play'&&a.act?.kind!=='shot';
  const pull=breakaway?ease((travel-644)/417):0;
  const target=mix(goal,a.x+dir(s.attack)*314,pull);
  const points=[a.x,target,b.x];
  if(H.active(s,q.side))points.push(q.x);
  const left=min(...points),right=max(...points),span=right-left;
  // Predict the apex while the shooter gathers and give the arc room above the HUD.
  let elevation=393;
  if(b.mode==='flight'||b.mode==='free'){
   elevation=max(elevation,b.z+max(0,b.vz)**2/(2*C.gravity)-b.y*C.skew+22)
  }
  if(a.act?.kind==='shot'&&!a.act.released){
   const jump=a.act;
   const len=abs(goal-a.x);
   const travel=clamp(34+len*.058+(jump.loft||0),34,86);
   const targetElevation=315+travel*travel*C.gravity/8-a.y*C.skew*.58+18;
   const prepare=ease((jump.t-jump.delay)/jump.center);
   elevation=max(elevation,mix(393,targetElevation,prepare*.72))
  }
  if(a.act?.kind==='dunk')elevation=max(elevation,411-min(0,a.y*.26));
  if(b.mode==='carry')elevation=max(elevation,b.z-b.y*C.skew+20);
  if(branch)elevation=max(460,elevation);
  const h0=branch?756:demo?555:701;
  const close=clamp((670-span)/350);
  const fill=branch?.73:demo?.763:.726;
  const scale=min(B/(h0-close*(branch?0:31)),W/(span+385),B*(fill-(demo?.076:.115))/elevation);
  const desiredZoom=max(W/2840,scale);
  let targetX=(left+right)/2;
  if(!branch)targetX+=clamp((s.p[seat].x-targetX)*.19,-59,59);
  const width=W/desiredZoom;
  if(branch)targetX=C.rim[0]-265;
  else if(touch&&s.phase==='play'&&s.owner>=0){
   const boxLeft=min(a.x,b.x),boxRight=max(a.x,b.x);
   const focusOther=H.active(s,q.side)&&abs(a.x-q.x)<width*(hi-lo-.074);
   const first=focusOther?min(boxLeft,q.x):boxLeft;
   const last=focusOther?max(boxRight,q.x):boxRight;
   targetX=clamp(targetX,last+(.5-hi)*width,first+(.5-lo)*width)
  }
  const limit=max(0,C.mid+417-width*.5);
  targetX=clamp(targetX,C.mid-limit,C.mid+limit);
  if(s.period!==period||!zoom){
   if(s.period!==period){period=s.period;clearFX()}
   zoom=desiredZoom;cameraX=targetX;anchorY=B*fill
  }
  const follow=1-exp(-ms/136);
  const shooting=a.act?.kind==='shot'&&!a.act.released;
  zoom=mix(zoom,desiredZoom,1-exp(-ms/(zoom>desiredZoom?(shooting?248:138):356)));
  cameraX=mix(cameraX,targetX,follow);
  const capY=B*.816;
  anchorY=mix(anchorY,clamp(max(B*fill,B*.137+elevation*zoom),B*.66,capY),follow);
  // Keep the real ball in frame on unusually deep shots or very short viewports.
  const edgeHeight=b.z-b.y*C.skew+15;
  if(edgeHeight*zoom>B*.7)zoom=B*.7/edgeHeight;
  anchorY=max(anchorY,B*.138+edgeHeight*zoom);
  const w=W/zoom,h=B/zoom;
  // Keep the live ball in frame without snapping toward the distant hoop.
  const edge=min(w*.12,122),bounds=max(0,2052-w*.5);
  cameraX=clamp(cameraX,max(b.x-w*.5+edge,C.mid-bounds),min(b.x+w*.5-edge,C.mid+bounds));
  const pulse=reduced?0:vibration;
  const x=cameraX-w*.5+sin(clock*1.42)*pulse,y=C.base-anchorY/zoom+cos(clock*1.18)*pulse*.71;
  view={x,y,w,h,z:zoom};c.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom)
 }
 function scatter(x,y,n,col,v){
  if(reduced)return;
  for(let j=0;j<(lite?n*.53:n);j++){
   if(dots.length>141)dots.shift();
   const a=random()*TAU,s=(.28+random()*.93)*v;
   dots.push({x,y,dx:cos(a)*s,dy:sin(a)*s*.81-1.45,col:j%4?col:white,t:0,n:9+random()*17,w:1.2+random()*3})
  }
 }
 function ring(x,y,col,r,n=21,flat=1){waves.push({x,y,col,r,n,t:0,flat})}
 function badge(s,i,label,col,n=49,major=false){
  badges=badges.filter(b=>b.i!==i);
  badges.push({i,label,col,t:0,n,major})
 }
 function event(e,s){
  venue.trigger(e);flair.event(e,s);
  const i=e.side,p=s.p[i],u=P[p.id],color=u.color;
  const x=e.x,y=sy(e);
  switch(e.type){
   case 'drive':case 'fake':
    ring(x,y,color,71,14,.22);scatter(x,y,10,color,3.2);break;
   case 'leap':case 'takeoff':
    ring(x,y,color,e.type==='leap'?86:117,17,.24);scatter(x,y,15,color,6);break;
   case 'release':
    if(e.perfect){ring(x,y,mint,58,17);scatter(x,y,19,mint,5)}
    break;
   case 'heat':
    ring(x,y-123,color,191,27);ring(x,y,color,218,32,.27);
    scatter(x,y-135,36,color,12);badge(s,i,u.heat.label,yellow,59,true);break;
   case 'special':badge(s,i,e.defense?u.def.label:u.off.label,color,44,true);break;
   case 'steal':case 'block':
    vibration=e.type==='block'?5:2.4;
    scatter(x,y,25,color,9);ring(x,y,color,99);
    ring(x,y,white,65,11);badge(s,i,e.tag||'Cướp bóng',mint,52,true);break;
   case 'board':badge(s,i,e.off?'Rebound công':'Rebound',mint,31);ring(x,y,color,41,14);break;
   case 'stop':badge(s,i,'Chặn đường',yellow,31);break;
   case 'pivot':
    ring(x,y,'#50efdb',84,15,.24);
    badge(s,i,e.tag,'#83ffe7',37);break;
   case 'tip':badge(s,i,'Cắt bóng · Tranh bóng sàn',mint,40);break;
   case 'iron':badge(s,i,e.tag,'#ffb678',42);break;
   case 'pressure':badge(s,i,'Bị tì · Ném nhanh','#ffaa64',35);break;
   case 'stand':badge(s,i,'Đã chặn',mint,38);break;
   case 'violation':badge(s,i,e.tag+' · '+e.reason,'#ffca69',60);break;
   case 'spent':badge(s,i,'Thiếu thể lực','#ffa779',37);break;
   case 'safe':badge(s,i,'Che bóng',white,23);break;
   case 'rim':case 'bank':
    net[i]=.71;scatter(x,y,8,yellow,4);break;
   case 'slam':
    net[i]=1.9;vibration=7;ring(x,y,color,127,19);ring(x,y,white,172,21,.51);scatter(x,y,42,color,13);break;
   case 'basket':
    net[i]=e.dunk?2:e.swish?.14:.55;
    if(!e.dunk){ring(x,y,e.perfect?mint:yellow,80,21,.34);scatter(x,y,21,e.perfect?mint:yellow,6)}
    announce={...e,t:0};paths=[];badges=[];break;
   case 'turn':case 'overtime':announce={...e,t:0};break
  }
 }
 // Freeze a silhouette once per afterimage. Replaying the complete arm and
 // jersey geometry at a different sub-pixel offset each frame is costly,
 // and can make some accelerated 2D canvases lose their drawing surfaces.
 const echoes=[];
 function afterimage(p,frame){
  if(ghosts.length===5)ghosts.shift();
  let sprite=echoes.find(img=>!ghosts.some(g=>g.img===img));
  if(!sprite){
   sprite=document.createElement('canvas');
   sprite.width=368;sprite.height=384;
   echoes.push(sprite)
  }
  const pen=sprite.getContext('2d');
  pen.clearRect(0,0,sprite.width,sprite.height);
  pen.save();pen.translate(184,336);
  A.draw(pen,p,frame,faceAt(p.id),false);
  pen.restore();
  pen.save();pen.globalCompositeOperation='source-atop';
  pen.fillStyle=P[p.id].color;pen.globalAlpha=.42;
  pen.fillRect(0,0,sprite.width,sprite.height);pen.restore();
  ghosts.push({img:sprite,x:p.x-184,y:sy(p)-336,t:0,n:p.act.form==='phantom'?16:10})
 }
 function advance(s,k){
  clock+=k;vibration*=.83**k;
  for(let i=0;i<2;i++)net[i]*=.89**k;
  for(const item of dots){
   item.x+=item.dx*k;item.y+=item.dy*k;item.dy+=k*.21;item.dx*=.963**k;item.t+=k
  }
  if(dots.length)dots=dots.filter(d=>d.t<d.n);
  for(const group of [waves,badges,ghosts])for(const o of group)o.t+=k;
  if(waves.length)waves=waves.filter(d=>d.t<d.n);
  if(badges.length)badges=badges.filter(d=>d.t<d.n);
  if(ghosts.length)ghosts=ghosts.filter(d=>d.t<d.n);
  if(announce)announce.t+=k;
  if(s.frame===last)return;
  last=s.frame;
  const b=s.ball,d=s.p[b.last]?.act;
  const flight=b.mode==='flight',carry=b.mode==='carry'&&d?.kind==='dunk';
  if((flight||carry||b.blocked&&b.age<9)&&!reduced){
   paths.unshift({x:b.x,y:sy(b),frame:s.frame});
   while(paths.length>15||s.frame-paths.at(-1).frame>16)paths.pop()
  }else paths=[];
  for(const p of s.p){
   const a=p.act,i=p.side;
   if(reduced||!a||!['dash','dunk','shot','steal'].includes(a.kind)){tails[i]=[];continue}
   tails[i].unshift({x:p.x,y:sy(p)-113,frame:s.frame});
   while(tails[i].length>8||s.frame-tails[i].at(-1).frame>9)tails[i].pop();
   if(lite||Math.floor(a.t)%4||a.kind==='shot'&&(!a.special||a.released)||a.kind==='dunk'&&a.t>a.contact)continue;
   const prev=tails[i][3];
   if(!prev||hypot(p.x-prev.x,sy(p)-113-prev.y)<15)continue;
   afterimage(p,s.visualFrame??s.frame)
  }
 }
 function particlePaint(){
  for(const r of waves){
   const k=r.t/r.n,radius=r.r*(1-(1-k)**2);
   c.globalAlpha=(1-k)**1.24;
   oval(r.x,r.y,radius,radius*r.flat,null,r.col,1+6*(1-k))
  }
  for(const d of dots){
   const k=d.t/d.n;
   c.globalAlpha=1-k;
   line(d.x,d.y,d.x-d.dx*1.4,d.y-d.dy*1.4,d.col,max(.3,d.w*(1-k)))
  }
  c.globalAlpha=1
 }
 function trail(nodes,col,r,heated,extra){
  if(nodes.length<2)return;
  for(let i=nodes.length-1;i>0;i--){
   const a=nodes[i-1],b=nodes[i],k=1-i/nodes.length;
   if(hypot(a.x-b.x,a.y-b.y)>100)continue;
   c.globalAlpha=k*.39;line(a.x,a.y,b.x,b.y,col,r*k*1.8);
   c.globalAlpha=k*.63;line(a.x,a.y,b.x,b.y,heated?'#ffdf59':white,r*k*.5);
   if(extra&&i%3===0){
    c.globalAlpha=.76*k;
    oval(a.x+sin(clock*.23+i)*19,a.y+sin(clock*.41+i)*16,2,2,white);
    if(!lite)line(a.x,a.y+cos(i)*14,b.x,b.y+sin(i)*15,col,2)
   }
  }
  c.globalAlpha=1
 }
 function ballPath(s){
  const b=s.ball,p=s.p[b.last],col=b.perfect?mint:P[p.id].color;
  if(paths.length){
   const hot=b.special||b.perfect||p.act?.special||p.hot;
   trail(paths,col,hot?23:13,p.hot,hot);
   if(hot){flair.flight(paths,p,b,clock,lite);light(b.x,sy(b),49,col,.59)}
  }
 }
 function pin(x,y,col,label,sz=17){
  c.save();c.font='1000 '+sz+'px "Segoe UI",Arial,"Noto Sans","Rim Barlow",sans-serif';
  const measured=c.measureText(String(label)).width;c.restore();
  const width=clamp(measured+18,38,300),h=sz*1.6;
  c.beginPath();c.roundRect(x-width*.5,y-h*.5,width,h,5);
  c.fillStyle='#0b1028df';c.fill();c.lineWidth=1.6;c.strokeStyle=col;c.stroke();
  type(label,x,y+.4,sz,col,'center',0,.065,false,width-14)
 }
 function footwork(s,p,x,y,r){
  const carrying=s.owner===p.side;
  const seal=s.owner>=0&&!carrying&&H.wall(s,s.p[s.owner]);
  if(carrying&&p.post||seal){
   // A low arc shows which shoulder protects the ball or where the lane is
   // sealed. The outside ring counts down a back-down without covering the ball.
   const f=seal?p.face:-p.face,col=seal?'#ffd56a':'#63ffed';
   c.save();c.translate(x,y);c.scale(f,.34);
   c.beginPath();c.arc(0,0,r+14,-.88,.88);
   c.strokeStyle='#061332ab';c.lineWidth=12;c.stroke();
   c.lineWidth=6;c.strokeStyle=col;c.stroke();
   if(p.post){
    c.beginPath();c.arc(0,0,r+17,.94,.94+4.38*p.post/180);
    c.lineWidth=3;c.strokeStyle='#80fff9';c.stroke()
   }
   c.restore()
  }
  if(!p.sprinting||reduced)return;
  const vx=p.vx,vy=p.vy*C.skew,mag=hypot(vx,vy);
  if(mag<.4)return;
  const v=clamp(hypot(vx,p.vy)/10);
  const col=p.hot?yellow:p.chase?'#aaddff':'#50efdb';
  c.save();c.translate(x,y);c.rotate(Math.atan2(vy,vx));c.scale(1,.35);
  for(let i=0;i<(lite?3:6);i++){
   const k=(clock*.104+i*.381)%1,dy=(i%2?1:-1)*(21+i*6);
   const back=-(r*.38+55*k);
   c.globalAlpha=bell(k)*.85;
   poly([back,dy-4,back,dy+4,back-92*v,dy],i===1||i===4?white:col);
  }
  c.restore()
 }
 function groundMark(s,p,seat){
  const i=p.side,x=p.x,y=floor(p),j=s.owner===i,us=seat===i;
  const team=sides[i],col=p.hot?yellow:team;
  const r=64*P[p.id].height;
  oval(x,y+3,r+4,14,'#04021ab0');
  oval(x,y+2,r*.72,8,'#030519bc');
  if(p.hot){
   c.save();c.translate(x,y);c.scale(1,.39);light(0,0,117,P[p.id].color,.45);c.restore()
  }
  oval(x,y+3,r,13,col+'27',col+(us?'ee':'9e'),us?3.7:2.4);
  if(s.phase==='play'&&s.mode!=='rack')footwork(s,p,x,y+3,r);
  if(us||j){
   c.save();c.translate(x,y+3);c.scale(1,.247);
   c.beginPath();c.arc(0,0,r+8,.29,2.93);c.strokeStyle=us?'#fffdf4':col;c.lineWidth=5;c.stroke();
   if(j){
    const f=sign(C.rim[i]-x)||dir(i);
    for(let k=0;k<2;k++){
     const edge=f*(r+20+k*15);
     poly([edge-f*9,-30,edge,-30,edge+f*15,0,edge,30,edge-f*9,30,edge+f*5,0],k===0?col:white,ink,1.6)
    }
   }
   c.restore()
  }
 }
 function aura(p){
  const a=p.act,col=P[p.id].color;
  if(p.hot){
   const x=p.x,y=sy(p);
   light(x,y-107,154,col,.22+.077*sin(clock*.13));
   if(!lite&&!reduced){
    for(let k=0;k<11;k++){
     const f=(clock*.035+k*.431)%1,px=x+sin(k*4.91)*60+12*f;
     c.globalAlpha=bell(f)*.9;
     poly([px-3,y-f*201,px+3,y-f*201,px+5,y-f*201-17],k%3?col:white)
    }
    c.globalAlpha=1
   }
  }
  if(a?.kind==='dash'||a?.kind==='dunk'||a?.special)trail(tails[p.side],col,24,p.hot,true);
  if(a?.special&&a.kind==='block'&&a.t>4&&a.t<a.n-6){
   const hand=M.point(p,M.sample(p,false,clock).near);
   light(hand.x,sy(hand),58,col,.59)
  }
 }
 function drawPlayer(s,p,seat){
  aura(p);
  c.save();c.translate(p.x,sy(p));A.draw(c,p,s.visualFrame??s.frame,faceAt(p.id),s.owner===p.side);c.restore()
 }
 function meters(s,seat,age){
  const mobile=canvas.clientHeight<535;
  const size=clamp(view.h*(mobile?.031:.0225),15,25),roof=view.y+view.h*.18;
  const goal=(C.rim[s.attack]-view.x)/view.w;
  if(s.phase==='play'&&s.owner>=0&&(goal<.016||goal>.984)){
   const side=goal<.5?-1:1;
   const x=view.x+view.w*(.5+.395*side),y=view.y+view.h*.408;
   pin(x,y,s.attack===seat?yellow:'#b0e4ff',side===1?'Rổ phải →':'← Rổ trái',size*.95)
  }
  if(!H.meter(s,seat))aim=null;
  for(const p of s.p){
   const i=p.side,j=seat===i,own=s.owner===i;
   if(!H.active(s,i))continue;
   const u=P[p.id],a=p.act;
   const badge=badges.find(k=>k.i===i);
   const meter=own?H.meter(s,i):null;
   const py=sy(p)-u.height*205;
   const top=max(roof,py-17);
   const stack=H.active(s,1-i)&&abs(s.p[1-i].x-p.x)<119;
   const side=stack?sign(p.x-s.p[1-i].x)||dir(i):0;
   let x=p.x+side*42;
   if(badge&&!meter){
    c.globalAlpha=clamp((badge.n-badge.t)*.15);
    const y=max(roof,top-16-10*ease(badge.t/20));
    const ball=s.ball;
    if(a?.kind==='dunk'||a?.kind==='block'||abs(x-ball.x)<108&&abs(y-sy(ball))<53){
     const away=a?.kind==='dunk'?-dir(i):sign(p.x-ball.x)||-dir(i);
     x=clamp(p.x+away*128,view.x+.102*view.w,view.x+.898*view.w)
    }
    pin(x,y,badge.col,badge.label,badge.major?size*1.1:size*.92);
    c.globalAlpha=1
   }else if(!a||['dash','guard','fake','catch'].includes(a.kind)){
    const tint=p.hot?yellow:sides[i];
    const label=s.observing?(i?'Đội Tím':'Đội Đỏ'):j?(demo?P[p.id].name:'Tôi'):s.mode==='gym'?'Đối tác tập':s.cpu?'CPU':i?'2P':'1P';
    const extra=demo&&j?max(0,(label.length-2)*size*.45):0;
    c.save();c.translate(x,top-5);
    poly([-25-extra,-size*.68,23+extra,-size*.68,18+extra,size*.54,-20-extra,size*.54],tint,ink,1.9);
    type(label,0,0,size*.86,ink,'center',0,.085);
    poly([-8,size*.56,8,size*.56,0,size*.96],tint,ink,1.5);c.restore()
   }
   if(j&&own&&s.mode!=='rack'&&!meter&&(!a||a.kind==='dash')){
    const info=H.rating(s,p),blocked=H.wall(s,p),dunk=H.canDunk(p)&&!blocked;
    const text=p.post?'Quay lưng':blocked?'Bị chặn':dunk?'Có thể úp':info.close?'Lên rổ':info.worth+' điểm';
    const col=p.post?'#70ffde':blocked||info.shade>.5?'#ff9f5a':dunk?yellow:info.d>720?'#ffc385':mint;
    const yy=clamp(floor(p)+41,roof,view.y+view.h*.92);
    pin(x,yy,col,text,size*.86)
   }
   if(!meter||!j)continue;
   // Freeze the side and vertical reference as soon as the gather begins. The
   // marker then travels in screen pixels, even while the camera follows a fade.
   const relative=(p.x-view.x)/view.w;
   if(!aim||aim.key!==meter.key||aim.period!==s.period){
    let side=H.active(s,1-i)?sign(p.x-s.p[1-i].x)||-p.face:-p.face;
    const off=clamp(view.h/view.w*.16,.071,.145);
    if(relative+side*off<.052||relative+side*off>.948)side*=-1;
    aim={key:meter.key,period:s.period,side,off,start:relative,
     y:clamp((floor(p)-view.y)/view.h-.395,.307,.475)}
   }
   const offset=aim.off*aim.side;
   const drift=clamp(relative-aim.start,-.081,.081);
   const h=view.h*.243,w=clamp(view.h*.026,14,27);
   const y=view.y+aim.y*view.h;
   const mx=view.x+clamp(aim.start+offset+drift*.75,.048,.952)*view.w;
   const progress=age!=null&&!meter.auto?clamp(age/meter.limit):meter.progress;
   const hit=progress>=meter.lo&&progress<=meter.hi;
   c.save();c.translate(mx,y);
   c.beginPath();c.roundRect(-w*.5-3,-4,w+6,h+8,7);
   c.fillStyle='#080b1bee';c.fill();c.strokeStyle=hit?mint:'#dae1f0';c.lineWidth=2.1;c.stroke();
   c.fillStyle='#35374c';c.fillRect(-w/2,0,w,h);
   c.fillStyle=progress>meter.hi?'#ff694b':meter.auto?'#9ec5ff':yellow;
   c.fillRect(-w/2,h*(1-progress),w,h*progress);
   c.fillStyle=hit?'#75ffc1':'#18cb7a';c.fillRect(-w/2,h*(1-meter.hi),w,max(3,h*(meter.hi-meter.lo)));
   line(-w/2,h*(1-meter.hi),w/2,h*(1-meter.hi),'#baffe2',1.75);
   line(-w/2,h*(1-meter.lo),w/2,h*(1-meter.lo),'#baffe2',1.75);
   const marker=h*(1-progress);
   if(hit)light(0,marker,w*1.68,mint,.69);
   line(-w*.5-7,marker,w*.5+7,marker,ink,6.2);
   line(-w*.5-7,marker,w*.5+7,marker,white,3.8);
   const msg=meter.auto?'Chạm ném':hit?'Thả':meter.shade>.48?'Gây nhiễu':meter.worth+' điểm';
   type(msg,0,-24,size,hit?mint:meter.shade>.48?'#ff9569':white,'center',.24,.06);
   c.restore()
  }
 }
 function overlay(s,count,done,seat){
  c.save();
  const ui=min(B/490,W/930);
  c.setTransform(ui,0,0,ui,W/2,0);
  const h=B/ui;
  if(count>0){
   const n=Math.ceil(count/36),k=(count%36)/36;
   const rack=s.mode==='rack';
   c.save();c.translate(0,h*.396);c.scale(1+k*.14,1+k*.14);
   type(n<2?'Giao bóng':n-1,0,0,n<2?51:77,yellow,'center',.14);
   c.restore();
   const how=s.observing?'Xem đấu đội · '+(s.owner?'Đội Tím':'Đội Đỏ')+' tấn công trước':rack?'Ném 5 vị trí · Bóng cuối mỗi nhóm gấp đôi điểm':seat===s.owner?(seat?'← Tấn công rổ trái':'Tấn công rổ phải →'):'Thủ trước · Giữ Kèm';
   pin(0,h*.535,white,how,18)
  }
  const e=announce;
  if(e&&e.t<65&&s.phase!=='play'&&s.phase!=='next'&&!done){
   const k=ease(e.t/11);c.globalAlpha=clamp((65-e.t)/13);
   const drift=e.type==='basket'?(e.side?1:-1)*min(192,W/ui*.183):0;
   c.translate(drift,h*.271);c.scale(.9+.1*k,.9+.1*k);
   const headline=e.type==='overtime'?'Quyết thắng hiệp phụ':e.type==='turn'?e.tag:e.tag+'  +'+e.points;
   const tint=e.type==='turn'?white:e.perfect?mint:yellow;
   poly([-155,-28,167,-28,137,28,-173,28],'#090c1ce5');
   line(-135,-30,162,-30,tint,2);line(-168,30,137,30,tint,2);
   type(headline,0,1,35,tint,'center',.11,.12,false,285);c.globalAlpha=1
  }
  c.restore()
 }
 function paint(s,ms,seat=0,count=0,done=false,age=null){
  if(resizeAtPaint||!W||!B)resize();
  if(!W||!B)return;
  const start=performance.now();
  frame(s,ms,seat);
  advance(s,min(ms*.06,4));
  c.lineCap='round';c.lineJoin='round';c.globalAlpha=1;
  venue.backdrop(view,clock,lite);
  flair.paint(min(ms*.06,4),lite);
  for(let i=0;i<2;i++)venue.hoop(s,i,false,net[i],view);
  const order=s.p[0].y>s.p[1].y?[1,0]:[0,1];
  if(abs(s.p[0].y-s.p[1].y)<19&&s.owner>=0)order.sort((a,b)=>Number(a===s.owner)-Number(b===s.owner));
  const b=s.ball;
  if(b.mode!=='dead'){
   const r=18+clamp(b.z/400)*12;
   c.globalAlpha=1-clamp(b.z/695);
   oval(b.x,floor(b)+3,r,5,'#000014a5');
   c.globalAlpha=1
  }
  for(const i of order)if(H.active(s,i))groundMark(s,s.p[i],seat);
  for(const g of ghosts){
   c.globalAlpha=.29*(1-g.t/g.n);c.drawImage(g.img,g.x,g.y)
  }
  c.globalAlpha=1;ballPath(s);
  for(const i of order)if(H.active(s,i))drawPlayer(s,s.p[i],seat);
  if(s.owner===-1&&b.mode!=='dead')A.ball(c,b.x,sy(b),C.ball,b.spin);
  for(let i=0;i<2;i++)venue.hoop(s,i,true,net[i],view);
  particlePaint();
  if(!count&&!done)meters(s,seat,age);
  overlay(s,count,done,seat);
  adaptive(ms,performance.now()-start)
 }
 return {paint,event,reset,tune,clearFX,dispose:()=>observer.disconnect(),get view(){return view},
  metrics:()=>({width:W,height:B,ratio:round(dpr*100)/100,lite,renderMs})}
}
const Renderer=createRenderer($('#court'));
