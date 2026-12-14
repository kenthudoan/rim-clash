// Render with "node tools/score.cjs" (Node and ffmpeg with libmp3lame).
// No samples are read. Brass, guitars, drawbar organ, strings, tuned percussion
// and the entire drum kit are synthesized here. A circular mix keeps room tails
// and echoes across the loop seam. The browser only has to decode one track.
'use strict';
const {spawnSync}=require('node:child_process'),path=require('node:path');
const {abs,ceil,min,max,PI,sin,cos,pow,exp,tanh,round,floor,sqrt}=Math;
const sr=32000,tau=PI*2;
const hz=key=>440*pow(2,(key-69)/12);
const scale=(notes,by)=>notes.map(x=>x+by);
const flat=t=>min(1,max(0,t));
const wave=t=>sin(t*tau);
const tri=t=>4*abs(t-floor(t)-.5)-1;
const library=[
 ['Quyết đấu sân thượng',112,'drive'],
 ['Nhịp hoàng hôn',108,'coast'],
 ['Cổ vũ sân nhà',132,'organ'],
 ['Bám điểm đêm mưa',144,'neon'],
 ['Sức nóng khán đài',126,'clave'],
 ['Ba điểm Giáng sinh',120,'bells'],
 ['Pháo hoa rực rỡ',118,'drum'],
 ['Trăng trên cầu hoa',98,'soul'],
 ['Tăng tốc không trọng lực',140,'orbit'],['Phòng thủ toàn sân',100,'defense']
];
function studio(id,bars=24){
 const [title,bpm,style]=library[id];
 const unit=15/bpm,N=round(sr*unit*16*bars);
 let seed=73453+id*92440;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const white=()=>rand()*2-1;
 const buf=()=>new Float32Array(N);
 const kick=buf(),left=buf(),right=buf(),room=buf(),echo=buf(),pump=buf().fill(1);
 function mix(at,dur,vol,pan,verb,delay,generate){
  const start=round(at*N/(16*bars));
  const a=vol*sqrt(1-pan),b=vol*sqrt(1+pan),r=vol*verb,d=vol*delay;
  for(let i=0,n=ceil(dur*sr);i<n;i++){
   const j=(N+start+i)%N,t=i/sr;
   const amp=generate(t,i)*min(1,(n-i)/76);
   left[j]+=amp*a;right[j]+=amp*b;room[j]+=amp*r;echo[j]+=amp*d;
  }
 }
 function drum(kind,at,amp=1,pan=0){
  let lo=0,slow=0,m=0,res=0;
  const click=white();
  if(kind==='fans'){
   // A two-syllable terrace call, synthesized as a small crowd. Each
   // voice has separate pitches, vocal formants, timing and breath noise.
   const syllable=(start,f,len,bands,pan,amount,shake)=>{
    const harmonics=[];
    for(let j=1;j*f<3900;j++){
     const x=j*f;
     let g=.59/j;
     for(const [p,w,r] of bands)g+=r*exp(-((x-p)**2)/(2*w*w));
     if(g>.068)harmonics.push([j,g,rand()*.05])
    }
    const vib=rand()*.23+.075;
    let p=0;
    mix(start,len,amount,pan,1.12,.2,(t,i)=>{
     const phase=t/len;
     p+=f/sr*(1-shake*phase**3+.017*wave(6.2*t+vib)+white()*.016);
     let v=0;
     for(let j=0;j<harmonics.length;j++){
      const a=harmonics[j];v+=a[1]*wave(p*a[0]+a[2])
     }
     return (v+white()*.21)*min(1,t*65)*min(1,(1-phase)*4)
    })
   };
   for(let j=0;j<24;j++){
    const pan=white()*.86,t0=at+white()*.34;
    const f=(j%3?172:273)*(1+white()*.128),g=amp*.030;
    syllable(t0,f,.282+rand()*.071,[[358,126,1.2],[2180,179,.48],[2910,230,.34]],pan,g,.104);
    syllable(t0+4.07,f*.857,.253+rand()*.056,[[612,166,1],[1810,172,.52],[2710,232,.32]],pan,g,.164);
    syllable(t0+5.65,f*.79,.119+rand()*.052,[[315,138,1.2],[1380,216,.31]],pan,g*.67,.16)
   }
   mix(at-.084,.064,.126*amp,.1,.5,0,t=>white()*exp(-61*t));
   mix(at+3.29,.115,.071*amp,-.09,.61,0,t=>white()*sin(PI*t/.115));
   mix(at+6.51,.191,.097*amp,.1,.61,.18,t=>{const n=white();slow+=.4*(n-slow);return (n-slow)*sin(PI*t/.191)});
   return
  }
  if(kind==='k'){
   const freq=style==='neon'||style==='orbit'?50:54;
   const start=round(at*N/(16*bars));
   for(let i=0;i<sr*.49;i++){
    const t=i/sr;
    const k=(N+start+i)%N;
    const body=1.52*wave(freq*t+1.83*(1-exp(-t*26))+.31*(1-exp(-t*287)));
    const hit=(white()*.52+wave(t*3270)*.15+click*.4)*exp(-t*588);
    kick[k]+=tanh(body+hit)*exp(-t*10.7)*amp*min(1,t*3300);
    pump[k]=min(pump[k],1-(style==='orbit'||style==='neon'?.56:.31)*amp*exp(-t*13))
   }
   return
  }
  if(kind==='s'||kind==='clap'){
   const snare=kind==='s',f=172+white()*7;
   mix(at,.42,amp,pan,.31,0,t=>{
    const n=white();lo+=.58*(n-lo);slow+=.23*(lo-slow);
    const body=wave(f*t+.54*(1-exp(-75*t)))+.29*wave(t*f*1.69);
    const wire=(lo-slow)*1.2+(n-lo)*.52;
    const flam=.54*exp(-104*(t%.0135))*Number(t<.041);
    return tanh(wire*1.72*(exp(-t*14)+flam)+(snare?body*.67*exp(-t*23):0))*min(1,t*5300)
   });return
  }
  if(kind==='cl'||kind==='tom'){
   const f=kind==='cl'?562:121;
   mix(at,.34,amp,pan,.27,.09,t=>(wave(f*t+.48*(1-exp(-72*t)))+.32*wave(1.51*f*t)+white()*.26*exp(-107*t))*exp(-t*(f>200?39:13))*min(1,t*4500));
   return
  }
  const crash=kind==='cr',hiss=kind==='sweep',open=kind==='open';
  const length=crash?1.96:hiss?unit*8:open?.5:kind==='shake'?.21:.108;
  mix(at,length,amp,pan,.12,0,(t,i)=>{
   const n=white();lo+=.78*(n-lo);slow+=.59*(lo-slow);
   const metal=tri(t*5229)*tri(t*3321)+.52*tri(t*7991)*tri(t*5403);
   const high=(n-slow)*.98+metal*.13;
   const e=hiss?(t/length)**2.6:exp(-t*(crash?2.42:open?10.2:kind==='shake'?33:55));
   const fuzz=crash?slow*.41:0;
   m+=.31*(n-m);res+=.058*(m-res);
   return (high+fuzz+(hiss?m+res:0))*e*min(1,t*(kind==='shake'?98:1200))
  })
 }
 function note(kind,k,at,len,vol,pan=0,send=.15,trail=0){
  const f=hz(k),gate=len*unit;
  const pluck=['keys','harp','mallet','bell'].includes(kind);
  const rel=pluck?(kind==='bell'?.79:.38):kind==='pad'?.36:.088;
  const color=rand()*.36+.76;
  let low=0,mid=0,fc=0,box=0;
  const g0=kind==='lead'?.026:kind==='pad'?.083:kind==='brass'?.021:kind==='low'?.004:.003;
  mix(at,gate+rel,vol,pan,send,trail,t=>{
   const attack=min(1,t/g0);
   const env=attack*(t<gate?1:exp(-(t-gate)*6/rel));
   const x=t*f;
   let s=0;
   switch(kind){
    case 'low': {
     const p=x+.056*(1-exp(-67*t));
     const ringing=exp(-t*11);
     const sound=wave(p)+(.36+ringing*.33)*wave(2*p)+.19*wave(3*p)+.19*ringing*wave(5*p)+.12*ringing*tri(p*2.009);
     s=tanh(1.63*sound)*(.82+.18*ringing);break
    }
    case 'pad': {
     const a=x*1.003+.19+.037*wave(1.4*t+pan),b=x*.997+.009*wave(2.66*t);
     s=(wave(a)+wave(b))*.46+.18*wave(x*2.003)+.08*wave(x*3.013)+.11*tri(x*1.99);
     break
    }
    case 'pipe': {
     const a=x+.027*wave(t*5.7);
     s=(wave(a)+.53*wave(a*2)+.43*wave(3*a)+.39*wave(a*.5001)+.17*wave(a*4)+.31*wave(a*3.995)*exp(-22*t))*(.82+.17*wave(6.2*t));
     break
    }
    case 'brass':case 'lead': {
     const horn=kind==='brass',vib=.009*wave(5.65*t)*min(1,t*6);
     const p=x+vib-(horn?.127:.071)*(1-exp(-t*67));
     const saw=a=>wave(a)+.51*wave(a*2)+.32*wave(a*3)+.22*wave(a*4)+.154*wave(a*5)+.114*wave(a*6);
     const raw=horn?saw(p)+saw(p*.996+.14)*.52+saw(p*1.005)*.49:
        saw(p)+.4*saw(p*1.007)+.49*tri(p*.994)+.3*wave(p*2);
     const cut=min(.87,(.133+f/2830)*(.63+.58*attack+.84*exp(-11*t)));
     low+=cut*(raw-low);
     s=tanh(low*1.08)*(.75+.31*exp(-6*t));break
    }
    case 'amp': {
     // Double-tracked fifths, pick transients and a cabinet roll-off.
     const d=1+pan*.004,x1=x*d+.037*(1-exp(-19*t));
     const strings=wave(x1)+.63*wave(x1*1.501)+.24*wave(x1*2.003)+.13*wave(x1*4.01)+tri(x1*2)*.11;
     const pick=white()*.45*exp(-105*t);
     const raw=tanh(4.7*(strings+pick));
     low+=.38*(raw-low);mid+=.57*(low-mid);fc+=.043*(mid-fc);box+=.013*(fc-box);
     s=(mid-.92*fc+.18*box)*exp(-.77*t);break
    }
    case 'bell':case 'keys':case 'mallet':case 'harp': {
     const bell=kind==='bell',harp=kind==='harp',mallet=kind==='mallet';
     const mod=wave(x*(bell?2.41:harp?2.003:mallet?3.008:1.003));
     const fundamental=sin(tau*x+(harp?2.17:bell?1.46:1.09)*color*mod*exp(-t*(bell?7:harp?13:9)));
     const high=wave(x*(bell?3.53:harp?3.01:4.01))*exp(-14*t);
     s=(fundamental+(bell?.52:.28)*high+.2*wave(x*(bell?2.08:2.003)))*exp(-(bell?2.6:harp?5.1:mallet?6.6:2.22)*t);
     break
    }
    default:throw Error('instrument '+kind)
   }
   return s*env
  })
 }
 function chord(instrument,keys,t,n,v,spread=.53,verb=.19,strum=.014){
  keys.forEach((key,i)=>note(instrument,key,t+strum*i,n,v/(1+i*.059),spread*(2*i/(keys.length-1)-1),verb))
 }
 function finish(){
  // Ten differently damped early reflections and diffuse reverb taps.
  for(let z=0;z<2;z++){
   const out=z?right:left;
   for(let n=0;n<24;n++){
    const t=.019+n*.015+rand()*.011,offset=round(t*sr);
    const gain=(n%3===0?-1:1)*.24*exp(-5.9*t);
    let lp=0;
    for(let i=0,j=N-offset;i<N;i++){
     lp+=.42*(room[j]-lp);out[i]+=lp*gain;
     if(++j===N)j=0
    }
   }
   for(let n=0;n<3;n++){
    const delay=round(sr*unit*((z?4:3)+n*4)),gain=.68*pow(.45,n);
    let lp=0;
    for(let i=0,j=N-delay;i<N;i++){
     lp+=.27*(echo[j]-lp);out[i]+=lp*gain;
     if(++j===N)j=0
    }
   }
  }
  const pcm=new Float32Array(N*2);
  let sum=0,maxPeak=0;
  for(let i=0;i<N;i++){
   for(let ch=0;ch<2;ch++){
    const sample=(ch?right:left)[i]*pump[i]+kick[i]*.9;
    pcm[i*2+ch]=sample;sum+=sample*sample;
   }
  }
  const gain=.21/sqrt(sum/(N*2));
  for(let i=0;i<pcm.length;i++){
   pcm[i]=tanh(pcm[i]*gain)*.934;
   maxPeak=max(maxPeak,abs(pcm[i]))
  }
  if(!Number.isFinite(maxPeak)||maxPeak<.3)throw Error('Invalid score '+title);
  const file=path.join(__dirname,'..','assets','music'+id+'.mp3');
  const result=spawnSync('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar',String(sr),'-ac','2','-i','pipe:0',
    '-map_metadata','-1','-id3v2_version','0','-codec:a','libmp3lame','-b:a','112k',file],{input:Buffer.from(pcm.buffer)});
  if(result.status!==0)throw result.error||Error(String(result.stderr));
  console.log(id,title,bpm+' BPM',(N/sr).toFixed(2)+'s',maxPeak.toFixed(3))
 }
 return {drum,note,chord,finish,bars,bpm,style}
}

// MIDI pitches, offsets and lengths in sixteenth notes. Each court has
// independent changes, drums, lead and a contrasting middle eight.
const changes=[
 [[38,57,62,65,69],[34,53,58,62,65],[41,53,60,65,69],[36,55,60,64,67]],
 [[33,55,60,64,71],[38,54,60,64,69],[31,55,59,62,69],[36,55,59,64,67]],
 [[40,56,59,64,68],[40,56,59,64,68],[33,57,60,64,69],[40,56,59,62,68]],
 [[41,56,60,65,68],[37,56,61,65,68],[32,56,60,63,68],[39,55,58,63,67]],
 [[36,55,60,64,67],[36,55,60,64,67],[31,55,59,62,65],[31,55,59,62,65]],
 [[31,55,59,62,67],[31,55,59,62,67],[36,55,60,64,67],[38,54,57,60,62]],
 [[38,53,57,62,65],[41,53,60,65,69],[36,55,60,64,67],[33,52,57,60,64]],
 [[32,55,60,63,67],[34,56,62,65,68],[39,55,58,63,67],[36,55,58,63,70]],
 [[35,54,59,62,66],[31,55,59,62,66],[38,54,57,62,69],[33,52,57,61,64]]
];
const hooks=[
 // Brass call and answer over octave guitars
 [
 [0,69,3,3,69,1,4,74,5,10,77,2,12,76,3],
 [0,74,5,7,69,2,10,70,2,12,74,3],
 [0,72,3,3,72,1,4,77,5,10,76,2,12,72,3],
 [0,67,3,4,72,3,7,76,3,10,79,2,14,76,2],
 [0,81,4,6,81,2,8,77,3,12,74,3],
 [2,70,2,4,74,4,10,77,3,14,76,2],
 [0,72,6,7,69,3,10,72,4],
 [0,79,5,7,76,3,10,72,2,12,69,2,14,72,2]],
 // Sunset pickup
 [
 [2,72,3,6,76,3,9,79,3,13,76,2],
 [0,81,4,6,78,2,8,76,3,12,74,2],
 [2,71,3,5,74,2,9,79,2,11,81,2,13,79,2],
 [0,76,4,6,72,2,9,71,4,14,67,1]],
 // Hava Nagila, traditional melodic refrain, instrumental
 [
 [0,64,3,3,64,1,4,68,2,6,65,2,8,64,3,11,68,1,12,68,2,14,71,2],
 [0,69,2,2,68,2,4,69,3,7,69,1,8,72,2,10,71,2,12,69,2,14,68,2],
 [0,65,2,2,68,2,4,65,2,6,64,4,12,64,2,14,65,2],
 [0,68,2,2,69,2,4,71,4,10,68,2,12,64,3],
 [0,76,3,3,76,1,4,80,2,6,77,2,8,76,3,11,80,1,12,80,2,14,83,2],
 [0,81,2,2,80,2,4,81,3,7,81,1,8,84,2,10,83,2,12,81,2,14,80,2],
 [0,77,2,2,80,2,4,77,2,6,76,4,12,76,2,14,77,2],
 [0,80,2,2,77,2,4,76,4,10,71,2,12,76,3]],
 [
 [0,77,3,3,77,2,6,80,2,8,77,5,14,75,2],
 [0,73,5,6,72,3,10,73,2,12,68,3],
 [0,72,3,3,72,2,6,75,2,8,80,3,11,79,2,13,75,3],
 [0,70,5,6,67,2,8,70,2,12,75,2,14,79,2]],
 // Jarabe tapatío (Mexican Hat Dance), traditional arena organ break
 [
 [0,79,1,1,78,1,2,79,1.8,4,76,1,5,75,1,6,76,1.8,8,72,1,9,71,1,10,72,2,12,67,1,13,64,1,14,60,2],
 [0,64,2,2,67,2,4,72,2,6,76,2,8,74,3,12,67,3],
 [0,77,1,1,76,1,2,77,1.8,4,74,1,5,73,1,6,74,1.8,8,71,1,9,70,1,10,71,1.8,12,67,1,13,65,1,14,62,2],
 [0,62,2,2,65,2,4,67,2,6,71,2,8,72,3,12,60,3]],
 // J. Pierpont, Jingle Bells (1857); half-time rim and bell arrangement
 [
 [0,71,3,4,71,3,8,71,6],
 [0,71,3,4,71,3,8,71,6],
 [0,71,3,4,74,3,8,67,5,14,69,2],
 [0,71,9,12,67,2,14,69,2],
 [0,72,3,4,72,3,8,72,4,12,72,3],
 [0,72,3,4,71,3,8,71,3,12,71,2,14,71,1.5],
 [0,71,3,4,69,3,8,69,3,12,71,3],
 [0,69,6,8,74,6],
 [0,71,3,4,71,3,8,71,6],
 [0,71,3,4,71,3,8,71,6],
 [0,71,3,4,74,3,8,67,5,14,69,2],
 [0,71,9,12,74,4],
 [0,72,3,4,72,3,8,72,4,12,72,3],
 [0,72,3,4,71,3,8,71,3,12,71,2,14,71,1.5],
 [0,74,3,4,74,3,8,72,3,12,69,3],
 [0,67,10,12,62,2,14,66,2]],
 [
 [0,74,2,2,77,2,4,81,3,8,84,2,10,81,1,11,79,1,12,77,3],
 [0,72,3,3,74,1,4,77,2,6,79,1.5,8,81,5,14,79,2],
 [0,72,4,4,67,2,6,72,2,8,74,3,12,79,2,14,77,2],
 [0,76,3,3,72,1,4,69,2,6,67,2,8,69,4,12,72,2,14,74,2]],
 [
 [2,67,3,6,70,3,9,72,5,14,75,2],
 [0,74,6,7,70,2,10,68,4],
 [0,67,4,4,63,2,6,67,2,8,70,4,13,75,2],
 [0,74,4,6,70,2,8,72,5]],
 [
 [0,78,3,3,78,3,6,83,3,10,81,2,12,78,2],
 [0,79,4,4,78,2,6,74,2,8,71,5,14,74,2],
 [0,78,3,3,78,3,6,81,3,10,78,2,12,74,2],
 [0,76,4,4,73,2,6,69,2,8,76,3,12,81,3]]
];
const beats=[
 [[0,3,7,10,14],[4,12]],[[0,6,9,11],[4,12]],[[0,6,8,10,14],[4,12]],
 [[0,3,6,11,14],[8]],[[0,4,8,12],[3,6,11,14]],[[0,6,10,14],[4,12]],
 [[0,3,6,8,14],[4,12]],[[0,6,9,14],[4,12]],[[0,4,8,12],[4,12]]
];
function rally(){
 const {finish,drum,note,chord}=studio(9,16);
 for(let bar=0;bar<16;bar++){
  const t=bar*16,i=bar%4;
  const root=[38,38,34,36][i],minor=i<2;
  const chordNotes=[root+12,root+(minor?15:16),root+19,root+24];
  if(bar<4||bar===8||bar===10||bar===15)drum('fans',t+.34,1.09);
  if(!i)drum('cr',t,.59,-.48);
  if(i===3)drum('sweep',t+8,.34,.48);
  for(const x of [0,4,8,11,14]){
   if(x===4||x===14){
    drum('s',t+x,.95);drum('clap',t+x+.12,.78,-.28);drum('clap',t+x-.03,.46,.57)
   }
   drum('k',t+x,.88);
   drum('tom',t+x+.08,.61,x%2?.5:-.48);
   note('low',root,t+x,x===0?3.22:1.58,.426);
   for(const pan of [-.72,.72])note('amp',root,t+x+(pan>0?.046:0),x===0?3.22:1.67,.47,pan,.151)
  }
  for(let x=0;x<16;x+=2)drum(x%4===2?'open':'h',t+x,.192,.37);
  for(const x of [0,4])chord('pipe',chordNotes,t+x,2.38,.153,.63,.32);
  for(const x of [8,11,14])chord('brass',x===11?scale(chordNotes,minor?3:2):chordNotes,t+x,1.42,.174,.48,.29);
  if(bar>=4&&bar<8||bar>=12){
   for(const [x,n,d] of [[0,7,3],[3,10,1],[4,12,3],[7,7,1],[8,5,3],[11,7,2],[14,7,2]]){
    note('lead',root+24+n,t+x,d*.89,.243,.033,.25,.16)
   }
  }
  if(i===3)for(let j=0;j<7;j++)drum('s',t+12+j*.5,.23+j*.073,j*.16-.42)
 }
 finish()
}
function compose(id){
 if(id===9)return rally();
 const {drum,note,chord,finish,bars,style}=studio(id);
 const lead=['brass','mallet','pipe','lead','pipe','bell','harp','keys','lead'][id];
 const swing=style==='coast'||style==='soul'?.14:.025;
 for(let b=0;b<bars;b++){
  const t=b*16,j=b%8,a=b%4,bridge=b>=8&&b<16,peak=b>=16;
  const light=bridge&&j<4,fill=a===3;
  const keys=changes[id],mel=hooks[id];
  const index=id===5?[0,0,0,0,2,0,3,3][j]:a;
  const [base,...voicing]=keys[id===5&&j===7&&b===23?0:index];
  const [kicks,snares]=beats[id];
  const beat=(which,arr,v,pan=0)=>arr.forEach((step,i)=>drum(which,t+step,v*(i===0?1:.9),pan));
  if(!light){
   beat('k',kicks,1);
   if(b%2&&id!==8&&id!==4)drum('k',t+(id===1?14:12),.67);
   beat('s',snares,id===0||id===3?.69:id===7?.49:.644);
   if(id!==4&&id!==6)beat('clap',snares.map(x=>x+.066),.38,.21);
  }else{
   beat('k',[0,10],.76);beat('cl',[4,12],.47,.19);beat('clap',[12],.41,-.3)
  }
  if(!j||b===12)drum('cr',t,.45,-.36);
  if(j===7||b===15)drum('sweep',t+8,.35,.22);
  for(let i=0;i<16;i++){
   const s=t+i+(i%2?swing:0);
   if(i%2===0&&(!light||i%4===2)){
    const open=(i===6||i===14)&&!fill||id===8&&i%4===2;
    drum(open?'open':'h',s,open?.243:i%4?.245:.17,-.32)
   }else if((i%2&&(peak||id===3||id===4||id===1))||fill&&i>=12){
    drum(id===1||id===4?'shake':'h',s,.142,.37)
   }
  }
  if(fill){
   const roll=peak||j===7?[11,12,13.5,14,14.5,15,15.5]:[10,13,14.5];
   roll.forEach((x,k)=>drum(k>3||id===3?'s':'tom',t+x,.25+.041*k,(k-2)*.19))
  }
  if(id===6||id===4||id===1){
   beat('cl',id===4?[2,5,13,15]:[3,7,11],.27,.36);
   beat('tom',id===6?[0,6,10,14]:[3,10],id===6?.48:.3,-.21)
  }
  // Separate bass patterns leave room for the kick.
  const bass=light?[[0,6,0],[8,6,0]]:
    id===8?[[0,1.74,0],[2,1.8,0],[6,1.8,0],[10,1.8,12],[14,1.8,0]]:
    id===1||id===7?[[0,4.8,0],[6,1.5,7],[9,1.6,12],[11,2.4,0],[14,1.4,7]]:
    id===2||id===4?[[0,2.6,0],[4,2.8,7],[8,2.8,12],[12,2.6,7]]:
    [[0,2.64,0],[3,2.45,0],[6,1.5,12],[8,2.7,0],[11,1.8,7],[14,1.65,0]];
  for(const [x,len,d] of bass)note('low',base+d,t+x,len,.516,0,.025);
  chord('pad',voicing,t,15.4,light?.146:.091,.83,.25);
  if(id===0||id===3&&peak){
   if(!light)for(const stereo of [-.67,.67]){
    for(const x of [0,3,6,8,10,14]){
     note('amp',base,t+x+(stereo>0?.043:0),x===8?1.83:1.49,id===0?.322:.212,stereo,.133);
    }
   }
  }
  const stabs=bridge?[0,6,10,14]:id===4?[2,6,10,14]:[2,7,10,14];
  const inst=id===0||id===2||id===4?'pipe':id===8||id===3?'mallet':'keys';
  for(const step of stabs){
   chord(inst,voicing,t+step+(step%2?.1:0),id===7?1.81:1.23,light?.17:.115,.57,.13,.025)
  }
  if(id===5||id===8||id===3||bridge){
   for(let i=0;i<8;i++){
    const which=[0,1,2,3,1,3,2,1][i];
    note(id===8?'lead':id===3?'harp':'mallet',voicing[which]+(bridge||id===5?12:0),t+2*i,1.18,id===8?.142:.131,i%2?.57:-.47,.14,.21)
   }
  }
  if(!bridge){
   const melody=mel[id===5?(b>=16?8:0)+j:b%mel.length];
   for(let m=0;m<melody.length;m+=3){
    const pitch=melody[m+1],time=t+melody[m],n=melody[m+2];
    note(lead,pitch,time,n*.91,id===2||id===4?.295:id===0?.373:id===5?.41:id===3?.305:.352,-.083,.275,id===4?.074:.179);
    if(peak||id===0||id===5)note(id===0?'brass':id===6?'mallet':'keys',pitch-12,time+.044,n*.88,.178,.23,.18,.14)
   }
  }else{
   const phrase=[voicing[1],voicing[3],voicing[2],voicing[0]];
   for(const [k,step] of [0,5,8,12].entries()){
    note(j>=4?'brass':'keys',phrase[k]+12,t+step,j<4?2.36:1.84,j<4?.312:.253,-.18,.27,.34)
   }
   if(j>=4)beat('clap',[0,3,6,9,12,14],.37,.25);
  }
  if((id===0&&a===3)||(id===2&&b%2)||(id===4&&a===1)){
   for(const x of [10,13.5])chord('brass',voicing.slice(0,3),t+x,1.18,.171,.42,.22)
  }
 }
 finish()
}
const selected=process.argv.slice(2).map(Number);
for(const id of selected.length?selected:library.keys())compose(id);
