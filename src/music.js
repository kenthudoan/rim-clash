// A single audio clock, one decoded arena loop in memory. No engine step
// waits for audio. The optional personal playlist never enters a room packet.
'use strict';
const Deck=(()=>{
 const tracks=[
  ['Quyết đấu sân thượng','Brass rock',112],['Nhịp hoàng hôn','Funk bờ biển',108],
  ['Cổ vũ sân nhà','Hava Nagila',132],['Bám điểm đêm mưa','Hip-hop điện tử',144],
  ['Sức nóng khán đài','Mexican Hat Dance',126],['Ba điểm Giáng sinh','Jingle Bells',120],
  ['Pháo hoa rực rỡ','Dàn dây và trống',118],['Trăng trên cầu hoa','Piano điện',98],
  ['Tăng tốc không trọng lực','Dance vũ trụ',140],['Phòng thủ toàn sân','DEFENSE',100]
 ].map(([title,style,bpm],id)=>({title,style,bpm,id}));
 let ctx,output,duck,channel,player,insert,personal=[],pos=0,url='',localError='';
 let on=false,active=-1,version=0,loop,buffer,cache=-1,start=0,offset=0;
 let volume=-1,error=false,loading=false,request,basic=false,requested=0;
 function mediaOnly(){basic=!ctx}
 function connect(context,bus){
  if(ctx)return;
  ctx=context;
  output=ctx.createGain();output.gain.value=0;output.connect(bus);
  duck=ctx.createGain();duck.connect(output);
 }
 function mark(){
  if(typeof Deck.onchange==='function')Deck.onchange()
 }
 function stop(reset=false){
  if(loop){
   offset=Math.max(0,ctx.currentTime-start)%loop.loopEnd;
   const now=ctx.currentTime,old=channel;
   old.gain.cancelScheduledValues(now);
   old.gain.setTargetAtTime(0,now,.018);
   loop.onended=()=>old.disconnect();
   loop.stop(now+.13);loop=null
  }
  if(player&&!player.paused)player.pause();
  if(reset)offset=0
 }
 function startLoop(id){
  if(!on||active!==id||cache!==id||loop)return;
  const now=ctx.currentTime;
  channel=ctx.createGain();channel.gain.value=0;channel.connect(duck);
  channel.gain.setTargetAtTime(1,now,.049);
  loop=ctx.createBufferSource();loop.buffer=buffer;loop.loop=true;
  const bars=id===9?16:24;
  loop.loopEnd=Math.min(buffer.duration,bars*240/tracks[id].bpm);
  loop.connect(channel);start=now-offset;
  loop.start(now,offset);mark()
 }
 async function load(id,stamp){
  loading=true;requested=ctx.currentTime;mark();
  request=new AbortController();
  try{
   const embedded=window.rimSongs?.[id];
   let raw;
   if(embedded)raw=Uint8Array.from(atob(embedded),x=>x.charCodeAt(0)).buffer;
   else{
    const response=await fetch('assets/music'+id+'.mp3',{signal:request.signal});
    if(!response.ok)throw Error('music '+response.status);
    raw=await response.arrayBuffer()
   }
   if(stamp!==version)return;
   const decoded=await ctx.decodeAudioData(raw);
   if(stamp!==version)return;
   cache=id;buffer=decoded;loading=false;startLoop(id);mark()
  }catch{
   if(stamp!==version)return;
   loading=false;error=true;mark()
  }
 }
 function releaseLocal(){
  if(!player)return;
  player.pause();player.removeAttribute('src');player.load();
  if(url.startsWith('blob:'))URL.revokeObjectURL(url);
  url=''
 }
 function playLocal(){
  const local=active===-2;
  if(!on||(!local&&!basic)||(local&&!personal.length))return;
  if(!player){
   player=new Audio();
   player.preload='auto';player.playsInline=true;
   if(!basic)try{insert=ctx.createMediaElementSource(player);insert.connect(duck)}
   catch{localError='Trình duyệt không hỗ trợ hòa âm, hãy chọn nhạc có sẵn.';mark();return}
   player.onended=()=>{if(active===-2)nextLocal(1)};
  }
  if((!basic&&!insert)||localError)return;
  if(basic)player.volume=volume*.63;
  if(!url){
   const packed=window.rimSongs?.[active];
   url=local?URL.createObjectURL(personal[pos]):packed?
    URL.createObjectURL(new Blob([Uint8Array.from(atob(packed),x=>x.charCodeAt(0))],{type:'audio/mpeg'})):
    'assets/music'+active+'.mp3';
   player.src=url;
  }
  const current=url;
  player.loop=!local||personal.length===1;
  loading=true;
  player.play().then(()=>{if(current===url){loading=false;mark()}}).catch(e=>{
   if(current!==url||!on)return;
   loading=false;
   if(!local){
    localError=e.name==='NotAllowedError'?'Chạm tên bài để phát':'Trình duyệt không phát được âm thanh';
    mark();return
   }
   localError=e.name==='NotAllowedError'?'Chạm tên bài để phát':'Không giải mã được bài này. Hãy dùng MP3 hoặc AAC.';mark()
  })
 }
 function setLocal(list){
  const files=Array.from(list).filter(f=>f.size&&(f.type.startsWith('audio/')||/\.(mp3|m4a|aac|flac|ogg|wav|opus)$/i.test(f.name)));
  if(!files.length)return false;
  releaseLocal();personal=files;pos=0;localError='';return true
 }
 function nextLocal(dir){
  if(!personal.length)return;
  if(dir!==0){
   releaseLocal();pos=(pos+dir+personal.length)%personal.length
  }
  localError='';playLocal();mark()
 }
 function forget(){
  if(active===-2)releaseLocal();
  personal=[];pos=0;localError=''
 }
 function set(enabled,id,level){
  if(!ctx&&!basic)return false;
  if(!enabled){
   if(on){on=false;stop();mark()}
   return false
  }
  if(volume!==level){
   volume=level;
   if(basic){if(player)player.volume=volume*.63}
   else output.gain.setTargetAtTime(level,ctx.currentTime,.046)
  }
  if(id===-2&&!personal.length)id=0;
  if(active!==id){
   ++version;request?.abort();stop(true);
   if(basic)releaseLocal();
   active=id;error=loading=false;localError='';on=true;
   if(basic||id===-2)playLocal();
   else if(cache===id)startLoop(id);
   else load(id,version);
   mark()
  }else if(!on){
   on=true;
   if(basic||id===-2){localError='';playLocal()}else startLoop(id);
   mark()
  }
  // Keep the arena audible during a long first download.
  return error||(!basic&&active>=0&&loading&&ctx.currentTime-requested>.42)
 }
 function accent(amount){
  if(!ctx||!on)return;
  const t=ctx.currentTime;
  duck.gain.cancelScheduledValues(t);duck.gain.setTargetAtTime(amount,t,.012);
  duck.gain.setTargetAtTime(1,t+.132,.159)
 }
 function pulse(){
  if(!on||volume<.01||active<0||(!loop&&(!basic||!player||player.paused)))return 0;
  const beat=(basic?player.currentTime:Math.max(0,ctx.currentTime-start))*tracks[active].bpm/60;
  return (1-beat%1)**3
 }
 function info(){
  return {active,on,loading,error,volume,basic,playing:!!(on&&!loading&&!localError&&(loop||(active===-2||basic)&&player&&!player.paused)),duration:loop?.loopEnd||(basic&&player?.duration)||0,
   name:personal[pos]?.name.replace(/\.[^.]+$/,'')||'',count:personal.length,pos,localError}
 }
 function retry(){
  if(!on||loading)return;
  if(error&&active>=0&&!basic){error=false;load(active,++version)}
  else if(localError){localError='';playLocal()}
 }
 return {tracks,connect,mediaOnly,retry,set,accent,pulse,info,setLocal,nextLocal,forget,onchange:null}
})();
