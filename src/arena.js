// A cached court in simulation coordinates. All nine venues use the same
// playable markings, including the short flat portion in each three-point corner.
(() => {
 'use strict';
 const C=Court,M=Motion;
 const {cos,sin,abs,min,max,PI,sqrt}=Math,TAU=2*PI,white='#fffbe4',ink='#0b0817';
 const back=C.base-C.depth*C.skew,front=C.base+C.depth*C.skew;
 const palette=[
  ['#0e1837','#253771','#4ebaff','#7970ff','#b0e7ff'],
  ['#092b39','#116268','#ffb450','#ff5b38','#ffd488'],
  ['#683f37','#c07d42','#ffb736','#8b42f1','#ffe5b1'],
  ['#1d103b','#373358','#ff399b','#1cd5ec','#caa3ff'],
  ['#71372d','#b5623f','#ffab41','#1b9667','#ffe5aa'],
  ['#081631','#164268','#4dfbd2','#b76eff','#adf3ff'],
  ['#341928','#a33528','#ffbf47','#ff462f','#ffe2b0'],
  ['#281638','#76457d','#ff6bac','#9f75ff','#ffe6f7'],
  ['#0a1d2d','#18514f','#25ffce','#2779ff','#b0ffd9']
 ];
 function drawTools(c){
 function line(x,y,u,v,style,width){
  c.strokeStyle=style;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
 }
 function poly(pts,fill,edge,width=1){
  c.beginPath();c.moveTo(pts[0],pts[1]);
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
  c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
 }
 function oval(x,y,w,h,fill,line,size=1){
  c.beginPath();c.ellipse(x,y,Math.max(.01,w),Math.max(.01,h),0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill()}if(line){c.strokeStyle=line;c.lineWidth=size;c.stroke()}
 }
 function light(x,y,r,col,value=1){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(1,col+'00');
  c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=value;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()
 }
 function type(text,x,y,size,fill='#fff',align='center',outline=.105,slant=.16,latin=false,maxWidth=Infinity){
  c.save();c.translate(x,y);c.transform(1,0,-slant,1,0,0);c.textAlign=align;c.textBaseline='middle';
  c.font='1000 '+size+'px '+(latin?'Impact,"Arial Black",sans-serif':'"Segoe UI",Arial,"Noto Sans","Rim Barlow",sans-serif');
  const value=String(text), measured=c.measureText(value).width;
  if(measured>maxWidth){size*=maxWidth/measured;c.font='1000 '+size+'px '+(latin?'Impact,"Arial Black",sans-serif':'"Segoe UI",Arial,"Noto Sans","Rim Barlow",sans-serif')}
  c.lineJoin='round';c.lineWidth=size*outline;c.strokeStyle=ink;c.fillStyle=fill;
  if(outline)c.strokeText(String(text),0,0);c.fillText(String(text),0,0);c.restore()
 }
  return {line,poly,oval,light,type}
 }
 function gradient(c,x1,y1,x2,y2,...colors){
  const g=c.createLinearGradient(x1,y1,x2,y2);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 const create=(w,h)=>{const can=document.createElement('canvas');can.width=w;can.height=h;return can};
 let texture=null,venue=-1;
 function plankFloor(){
  if(venue===stage&&texture)return texture;
  venue=stage;
  const pad=460,tw=C.width+pad*2,th=411,ratio=1.5;
  texture=create(tw*ratio,th*ratio);
  // Mobile browsers can lose cached drawing surfaces independently of the court.
  texture.addEventListener('contextlost',e=>{if(texture===e.target)texture=null});
  const c=texture.getContext('2d'),{line,poly,oval,light,type}=drawTools(c);
  c.scale(ratio,ratio);c.translate(pad,-back+15);
  const [dark,mid,a,b,edge]=palette[stage];
  let seed=429391;
  const dice=()=>((seed=seed*16807%2147483647)/2147483647);
  c.fillStyle=gradient(c,0,back-12,0,front+193,dark,mid,dark,'#090b1c');
  c.fillRect(-pad,back-13,tw,th);
  const wood=stage===2||stage===6||stage===4;
  for(let i=0,y=back-4;y<front+240;i++){
   const h=wood?6.7+i*.27:11+i*.3;
   for(let x=-pad-dice()*190;x<tw-pad;){
    const len=wood?110+dice()*197:138+dice()*307;
    c.fillStyle=dice()>.48?'rgba(240,244,255,'+(dice()*(wood?.11:.05))+')':'rgba(8,7,32,'+(dice()*.12)+')';
    c.fillRect(x,y,len,h);
    line(x,y,x+len,y,'#13102231',.7);line(x,y,x,y+h,'#150f3030',.78);
    line(x+1,y+h-.7,x+len-2,y+h-.7,'#ebffff17',.55);
    for(let j=0;j<9;j++){
     const pos=x+dice()*.75*len,v=y+dice()*h;
     line(pos,v,pos+len*.2*dice(),v,dice()>.45?'#faebca16':'#050c211f',.38)
    }
    x+=len
   }
   y+=h
  }
  // Coloured reflected arena lights break into narrow ripples near the sidelines.
  c.save();c.globalCompositeOperation='screen';
  for(let i=0;i<15;i++){
   const x=-250+147*i+dice()*70,r=35+69*dice(),h=95+dice()*161;
   const col=[a,b,edge,edge][i%4];
   c.save();c.translate(x,back+16);c.scale(1,h/r);light(0,0,r,col,.35);c.restore();
   for(let j=0;j<109;j++){
    const v=dice()**1.42,k=dice()-.5,w=r*1.3*(.2+v);
    c.globalAlpha=(1-abs(k)*1.8)*(1-v*.88)*.42;
    line(x+k*w,back+h*v,x+k*w+dice()*r*.47,back+h*v,col,.4+dice()**3*1.1);
    c.globalAlpha=1
   }
  }
  c.restore();
  c.fillStyle=gradient(c,0,back,0,front,'#06091558','#0707170b','#07122717');c.fillRect(0,back,C.width,front-back);
  for(const y of [back,front]){
   line(-pad,y,C.width+pad,y,dark,8);
   line(-pad,y,C.width+pad,y,edge+'c3',2);
   line(-pad,y+1.5,C.width+pad,y+1.5,a+'80',1)
  }
  c.save();c.translate(0,C.base);c.scale(1,C.skew);c.lineJoin='round';
  c.lineWidth=4;
  const lineColor='#fffaffb5';
  for(let i=0;i<2;i++){
   const f=M.direction(i),rim=C.rim[i],xb=i===0?C.width-55:55;
   c.save();c.translate(rim,0);c.scale(f,1);
   const d=sqrt(C.line**2-(C.corner*2.14)**2),edgeX=(xb-rim)*f;
   const radians=Math.asin(C.corner*2.14/C.line);
   c.beginPath();c.moveTo(edgeX,-C.corner);c.lineTo(-d,-C.corner);
   c.ellipse(0,0,C.line,C.line/2.14,0,PI+radians,PI-radians,true);
   c.lineTo(edgeX,C.corner);
   c.fillStyle=(i?b:a)+'12';c.fill();
   c.lineWidth=8;c.strokeStyle=dark+'84';c.stroke();c.lineWidth=4;c.strokeStyle='#fffff2e0';c.stroke();
   c.fillStyle=(i?b:a)+'42';c.fillRect(-271,-103,edgeX+271,206);
   c.fillStyle='#070c2326';c.fillRect(-247,-89,edgeX+247,178);
   c.strokeStyle=lineColor;c.lineWidth=3.3;
   c.strokeRect(-271,-103,edgeX+271,206);
   oval(-271,0,80,103,'#ffffff0a',lineColor,3);
   c.beginPath();c.ellipse(0,0,128,71,0,PI/2,PI*1.5);c.stroke();
   for(let j=0;j<5;j++)for(const mult of [1,-1])line(-35-j*41,103*mult,-35-j*41,120*mult,lineColor,4);
   line(edgeX,-C.depth,edgeX,C.depth,lineColor,3.4);
   c.restore()
  }
  line(C.mid,-C.depth,C.mid,C.depth,lineColor,3);
  oval(C.mid,0,111,154,dark+'cf',lineColor,4);
  oval(C.mid,0,102,143,null,edge+'5c',2);
  type('RIM',C.mid,-40,73,'#ffffffb5','center',0,.22,true);
  type('RUSH',C.mid,38,76,a+'e0','center',0,.22,true);
  c.restore();
  // Court-side LEDs and padding at the back of the stage.
  for(let i=-3;i<Math.ceil((C.width+460)/163);i++){
   const x=i*163;
   poly([x,back-11,x+159,back-11,x+161,back-2,x-2,back-2],dark,'#141324',1);
   line(x,back-11,x+159,back-11,i%2?b:a,1.45);
   for(let j=0;j<23;j++)line(x+j*7+2,back-9,x+j*7+1,back-5,edge+'67',4)
  }
  return texture
 }
 function createVenue(c,reduced){
  const {line,poly,oval,light,type}=drawTools(c);
  let clock=0,low=false;
  const show=CourtShow.create(c,reduced);
 function weather(){
  if(reduced)return;
  if(stage===3){
   for(let i=0;i<(low?35:129);i++){
    const x=(i*551+clock*2.2)%1827-225,y=(i*119+(10+i%6)*clock)%820-128;
    line(x,y,x+2.5,y+17,'#bcf1ff60',1.2);
    if(i<(low?11:27)){
     const k=(i*.107+clock*.054)%1;
     oval((i*371)%1433-65,435+(i*274)%195,k*24,k*4,null,'rgba(182,229,255,'+(.58*(1-k))+')',1.1)
    }
   }
  }
  if(stage===6){
   // Festival lanterns drift up past the bridge in the distance.
   for(let j=0;j<(low?5:10);j++){
    const y=369-(j*79+clock*(.19+j*.013))%481;
    const x=119+j*117+sin(clock*.016+j)*25;
    const r=4+(j%4);
    c.save();c.translate(x,y);c.rotate(.13*sin(clock*.028+j));
    light(0,0,r*3.9,'#ff853e',.72);
    poly([-r,-r,r,-r,r*.68,r*1.1,-r*.68,r*1.1],'#ff963d','#ffb95b',1);
    oval(0,2,r*.5,r*.65,'#ffe49a');c.restore()
   }
  }
  if(stage===7){
   for(let j=0;j<(low?16:49);j++){
    const y=(clock*(.53+j%7*.15)+j*243)%764-163;
    const x=(clock*(.74+j%5*.1)+j*577+sin(j+clock*.02)*21)%1640-165;
    c.save();c.translate(x,y);c.rotate(j+clock*.03);
    c.scale(.44+.72*abs(cos(j+clock*.041)),1);
    c.fillStyle=j%3?'#ffe4f2da':'#ff81c4de';
    c.beginPath();c.moveTo(-7,0);c.quadraticCurveTo(2,-8,6,-2);c.lineTo(4,0);c.quadraticCurveTo(9,5,-2,3);c.fill();c.restore()
   }
  }
  if(stage===8){
   for(let j=0;j<25;j++){
    const x=90+(j*263)%1057,y=(j*113)%129-40;
    const k=Math.max(0,cos(j*2.7+clock*.033))**9;
    if(k>.03){
     light(x,y,13,'#b3fbff',k);
     line(x-k*8,y,x+k*8,y,white,1.1);line(x,y-5*k,x,y+5*k,white,1.2)
    }
   }
   const t=(clock*.013)%8;
   if(t<1){
    const x=996-t*433,y=t*131-55;
    line(x,y,x+68,y-20,'#86ffc58b',2);line(x,y,x+26,y-8,'#fff',2.5);light(x,y,13,'#fff7b4')
   }
  }
  if([2,4,5].includes(stage)){
   const snow=stage===5;
   for(let j=0;j<(snow?(low?37:103):(low?12:31));j++){
    const y=(j*163+clock*(.59+(j%8)*.14))%700-125;
    const x=((j*691+clock*.47+sin(clock*.012+j*89)*52)%1547)-120;
    if(snow)oval(x,y,1+j%3*.5,1+j%3*.7,'#f1fbffaf');
    else{
     const dx=4*cos(j+clock*.06),dy=5*sin(clock*.042+j);
     poly([x,y-dy,x+dx,y-1,x-dx,y+dy,x-2*dx,y+1],stage===4?j%2?'#91bb36c0':'#f1d73dc0':j%2?'#ffca23ba':'#e29bffba')
    }
   }
  }
 }
  function backdrop(view,now,lite){
   const {x,y,w,h}=view;
   clock=now;low=lite;
   const source=getStage(stage),scene=source.complete&&source.naturalWidth?source:stagePreview(stage);
   const [night,base,neon]=palette[stage];
   c.save();c.fillStyle=night;c.fillRect(x-6,y-6,w+12,h+12);
   const roof=back-8;
   if(scene.complete&&scene.naturalWidth){
    const cut=scene.naturalHeight*[.676,.624,.679,.655,.708,.645,.667,.681,.649][stage];
    const sw=scene.naturalWidth;
    const wide=max(w+40,min(2250,w*1.24)),high=max(roof-y+36,wide*.288);
    const dx=x+.5*(w-wide)+M.clamp((C.mid-x-w*.5)*.19,(w-wide)/2+8,(wide-w)/2-8);
    c.drawImage(scene,0,0,sw,cut,dx,roof-high,wide,high+1);
    show.sky(dx,roof-high,wide,high,clock,low)
   }
   c.fillStyle=gradient(c,0,y,0,back,'#070918d6','#080b2069','#1214331d','#10182c22','#0b0c1b75');
   c.fillRect(x-7,y-7,w+14,back-y);
   const ground=plankFloor();
   c.drawImage(ground,-460,back-15,C.width+920,411);
   show.sideline(view,back);
   c.save();c.scale(C.width/1280,1);
   if(!reduced){
    weather();
   }
   c.restore();c.restore()
  }
  // The glass, steel and net take more than 90 paths per basket. Rasterize
  // them once. Go back to live geometry on contact so the net still stretches.
  const baskets=new Map(),unit=2;
  function hoop(s,i,frontPass=false,impact=0,view){
   const x=C.rim[i],dir=M.direction(i),y=C.base-C.height;
   if(view&&(x+179<view.x||x-179>view.x+view.w))return;
   c.save();c.translate(x,y);c.scale(dir,1);
   if(impact>.072||s.ball.last===i&&s.ball.mode==='net'&&s.ball.age<25){
    drawBasket(c,s,i,frontPass,impact);
   }else{
    const key=frontPass?'net':s.attack===i?i:'inactive';
    let image=baskets.get(key);
    const bx=frontPass?38:76,by=frontPass?9:126;
    const w=frontPass?76:254,h=frontPass?83:462;
    if(!image){
     image=create(w*unit,h*unit);
     const pen=image.getContext('2d');
     pen.scale(unit,unit);pen.translate(bx,by);
     drawBasket(pen,s,i,frontPass,0);
     image.addEventListener('contextlost',e=>{if(baskets.get(key)===e.target)baskets.delete(key)});
     baskets.set(key,image)
    }
    c.drawImage(image,-bx,-by,w,h)
   }
   c.restore()
  }
  function drawBasket(c,s,i,frontPass,impact){
   const {line,poly,oval,light}=drawTools(c),b=s.ball;
   const goal=s.attack===i,glow=goal?(i?'#be92ff':'#ff9141'):'#8bc6dc';
   const net=b.last===i&&b.mode==='net'?b.age:999;
   const t=M.clamp(net/24);
   const flick=sin(t*PI)*(b.dunk?1.38:1);
   const jolt=impact*(reduced?.17:1);
   const kick=3.6*jolt*sin(1.5*clock);
   c.save();
   c.lineCap='round';c.lineJoin='round';
   if(!frontPass){
    // Padded base and triangulated cantilever, behind the glass and players.
    oval(114,314,75,13,'#04061770');
    poly([89,296,147,296,169,312,74,312],'#17172b','#08091a',3);
    line(88,305,148,305,'#334062',4);
    line(116,298,116,-33,'#070c1c',24);
    line(116,298,116,-33,'#334057',17);
    line(111,298,111,-33,'#697fa3',3);
    for(const bar of [[119,24,46,-51],[115,76,50,-2],[117,-27,55,-48]]){
     line(...bar,'#11142a',12);line(...bar,'#59657a',6);line(...bar,'#aec3cf',1.3)
    }
    poly([95,149,131,149,137,298,92,298],gradient(c,93,0,135,0,'#28385d','#18203a','#070c20'),'#101124',2);
    poly([96,149,110,153,107,292,92,298],glow+'55');
    line(96,151,94,292,glow,2);line(93,279,135,279,glow+'a2',3);
    for(let j=0;j<3;j++)poly([98,181+j*13,125,169+j*13,125,176+j*13,98,188+j*13],glow+'b0');
    // A skewed see-through glass panel with a painted square.
    c.save();c.translate(51,kick*.34);c.transform(1,.24,0,1,0,0);
    c.fillStyle=gradient(c,-32,-106,42,14,'#194475cb','#7592ae9f','#304e7bb8','#0a2548d1');
    c.fillRect(-34,-102,69,118);
    c.strokeStyle='#070d20';c.lineWidth=9;c.strokeRect(-34,-102,69,118);
    c.strokeStyle=goal?'#ff5d36':'#98abc4';c.lineWidth=4.3;c.strokeRect(-34,-102,69,118);
    c.strokeStyle='#fdffff';c.lineWidth=1.2;c.strokeRect(-31,-99,63,112);
    poly([-30,-97,2,-97,-28,-38], '#ffffff24');
    poly([8,-97,16,-97,-29,-15,-29,-24], '#d9f9ff39');
    c.strokeStyle='#fafafa';c.lineWidth=3;c.strokeRect(-15,-44,30,43);
    c.fillStyle='#10192e';c.fillRect(-35,12,71,10);line(-31,13,32,13,glow,2);
    for(const xx of [-26,27])for(const yy of [-92,6])oval(xx,yy,2,2,'#ecfeff','#232946',1);
    c.restore();
    line(46,5,23,0,'#10162e',10);
    line(46,4,23,-2,'#f23c10',6);
    if(goal)light(4,5,74,glow,.226);
    oval(0,kick,C.ring,7.5,'#19213646','#331019',6.4);
    oval(0,kick,C.ring,7.5,null,'#ec4821',4.4);
    oval(0,kick,C.ring-1,7.3,null,'#ffab67',1.45)
   }
   // The front cords are redrawn over the ball as it drops through the hoop.
   c.translate(0,kick);
   const arc=(a,v)=>{
    const r=31-v*10-sin(v*PI)*6+flick*(sin(v*PI)*7+v*4);
    return [r*cos(a)+sin(v*1.8)*flick*9.5,4+v*(56+17*flick)+sin(a)*6*(1-v*.55)]
   };
   for(let j=0;j<9;j++){
    const origin=(frontPass?0:PI)+PI*j/8;
    for(const lr of [-1,1]){
     c.beginPath();
     for(let k=0;k<=6;k++){
      const v=k/6,p=arc(origin+lr*1.33*v,v);
      if(!k)c.moveTo(...p);else c.lineTo(...p)
     }
     c.strokeStyle=frontPass?'#effaffdd':'#b8cbe79b';c.lineWidth=frontPass?1.42:1;c.stroke()
    }
   }
   if(frontPass){
    const rx=C.ring;
    for(const [color,width,dy] of [['#361b32',8,1],['#ee3a0e',5.7,0],['#ffb355',2.2,-1.2]]){
     c.beginPath();c.ellipse(0,dy,rx,7.6,0,0,PI);c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
   }
   c.restore()
  }
  return {backdrop,hoop,trigger:show.trigger,clear:show.clear}
 }
 globalThis.Arena=Object.freeze({drawTools,createVenue,palette,gradient,plankFloor})
})();
