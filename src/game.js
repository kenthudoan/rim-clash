'use strict';
const STEP=Controls.STEP;
let lastTime=0,accum=0,previous=null,link=null,finishTimer=0;
let errors=null,clockAlert=0;
const controls=Controls.install({
 game,joystick,pad:$('#pad'),keyMode:prefs.keyMode,paceMode:prefs.pace,
 paceChanged:mode=>{prefs.pace=mode;remember();sound('tap')},
 ready:()=>playing&&!Teams.bench&&!paused&&!ended&&!modal.open,
 enabled:key=>(state?.mode!=='rack'||key==='shoot')&&(key!=='post'||state?.owner===seat),
 help:()=>{
  if(ended)return false;
  if(modal.open&&$('#guide')){$('#ok').click();return true}
  if(modal.open&&!$('#resume'))return false;
  explain();return true
 },
 escape:()=>{
  if(!playing||ended||modal.open)return false;
  pauseMenu();return true
 },
 unlock:()=>window.Sfx?.unlock(),
 sensitivity:()=>prefs.sensitivity
});
function start(mode){
 if(prefs.detail==='high')upgradeArt();
 hide();controls.reset();clearTimeout(finishTimer);
 playing=true;paused=ended=false;previous=errors=null;clockAlert=0;
 lobby.hidden=true;game.hidden=false;document.body.classList.add('in-game');
 const now=performance.now();
 link=Teams.active?Teams.begin(now):linked?(seat?new RoomSync.Guest(session,choices,now):new RoomSync.Host(session,now)):null;
 if(linked)mode='duel';
 else mode=mode==='rack'?'rack':training()?'gym':'duel';
 const seed=linked?roundSeed:Math.floor(Math.random()*4294967295);
 state=Hoops.create(...choices,{...matchRules,mode,first:Teams.active?Teams.first:linked?(session-1)%2:0,gym:gymOptions,seed});
 state.cpu=!linked;
 countdown=mode==='gym'?0:108;
 HUD.init(state);TouchLayout.apply();Renderer.reset();
 HUD.update(state,null,0);
 Renderer.paint(Teams.bench?{...state,observing:true}:state,0,seat,countdown);
 accum=0;lastTime=performance.now();sound('start')
}
function home(){
 clearTimeout(finishTimer);playing=paused=ended=false;ready=[false,false];offer=null;
 controls.reset();previous=errors=link=null;Renderer.clearFX();hide();
 lobby.hidden=false;game.hidden=true;document.body.classList.remove('in-game');
 focusPlayer();refresh()
}
function train(opts){
 if(!playing||state.mode!=='gym')return;
 controls.reset();Object.assign(gymOptions,opts);Hoops.resetGym(state,gymOptions);
 previous=errors=null;
 HUD.practiceLabel(state);Renderer.clearFX();sound('tap')
}
function lessonMenu(){
 if(!playing||state.mode!=='gym'||linked||ended||modal.open)return;
 controls.reset();paused=true;
 popup('Bài tập chuyên sâu','<div id="lessonGrid">'+lessons.slice(1).map(([name,hint],i)=>
  '<button data-lesson="'+(i+1)+'" aria-pressed="'+(gymOptions.lesson===i+1)+'"><b>'+name+'</b><span>'+hint+'</span></button>').join('')+
  '</div><div class="buttons"><button class="secondary" data-lesson="0">Tập tự do</button><button class="primary" id="backCourt">Tiếp tục tập</button></div>',resume);
 for(const button of document.querySelectorAll('[data-lesson]'))button.onclick=()=>{
  train({lesson:Number(button.dataset.lesson)});resume()
 };
 wire('#backCourt',resume)
}
function gameEvent(e){
 const who=e.side===seat;
 switch(e.type){
  case 'bounce':sound('bounce');break;
  case 'release':
   sound(e.perfect?'green':'shot');
   if(who)pulse(e.perfect?19:8);
   break;
  case 'board':case 'loose':sound('catch');if(who)pulse(13);break;
  case 'swipe':case 'leap':case 'takeoff':sound('swing');break;
  case 'pivot':case 'drive':case 'fake':sound('evade');if(who)pulse(9);break;
  case 'heat':sound('ult');if(who)pulse(26);break;
  case 'special':sound('cast');break;
  case 'block':case 'steal':sound('block');pulse(27);break;
  case 'bank':sound('bank');break;
  case 'rim':sound('rim');pulse(10);break;
  case 'slam':sound('land');pulse(36);break;
  case 'basket':sound(e.swish?'swish':'basket',e.three);if(who&&!e.dunk)pulse(22);break;
  case 'overtime':toast('Hiệp phụ · Bóng kế quyết định');sound('start');break;
  case 'tip':sound('catch');break;
  case 'turn':case 'violation':sound('whistle');break
 }
 Renderer.event(e,state)
}
function recordRack(points){
 const key='rim-clash-best-3';
 try{
  const old=Motion.clamp(Number(localStorage.getItem(key))||0,0,30);
  if(points>old)localStorage.setItem(key,String(points));
  return points>old?'Kỷ lục mới':'Kỷ lục cá nhân '+old+' điểm'
 }catch{return 'Ném 5 vị trí'}
}
function finish(){
 if(ended||!playing||state.winner===null)return;
 ended=true;controls.reset();game.classList.add('not-ready');$('#signal').hidden=true;
 if(Teams.active)return Teams.finishRound();
 const rack=state.mode==='rack',win=state.winner;
 const won=win===seat;
 if(linked)series[win]++;
 const best=rack?recordRack(state.score[0]):'';
 sound(won?'win':'lose');
 finishTimer=setTimeout(()=>{
  if(!playing||!ended)return;
  // Reuse the displayed jersey without fetching an opposite view at the buzzer.
  const id=choices[win],{sprite,flip}=matchupArt(id,win,compactArt);
  const photo=sprite.complete&&sprite.naturalWidth?sprite:faceAt(id);
  const text=rack?state.score[0]+' / 30 điểm':won?'Chiến thắng':'Thất bại';
  const end=rack?'Thi 3 điểm':state.extra?'Quyết thắng hiệp phụ':state.score[win]>=state.target?'Đạt mục tiêu trước':'Hết trận';
  const score=rack?best+' '+roster[id].title:linked?scoreline():stages[stage]+' · '+modes[difficulty][0];
  const st=state.stats[seat];
  const info=rack?[[st.made+' / '+st.shots,'Trúng / Ném'],[st.perfect,'Ném hoàn hảo'],[st.best,'Chuỗi trúng dài nhất']]:
   [[st.made+'/'+st.shots,'Số lần trúng'],[st.threes+'/'+st.dunks,'3 điểm / Úp rổ'],[st.blocks+' / '+st.steals+' / '+st.rebounds,'Chắn / Cướp / Rebound']];
  const details=rack?
   '<div class="rackcard">'+Array.from({length:5},(_,i)=>'<div><b>'+['Góc trái','Cánh trái','Chính diện','Cánh phải','Góc phải'][i]+'</b><span>'+Array.from({length:5},(_,j)=>{
    const v=state.rack.marks[i*5+j];return '<i class="'+(v===0?'miss':v?'made':'')+'">'+(v==null?'·':v||'×')+'</i>'
   }).join('')+'</span></div>').join('')+'</div>':
   '<div class="survivors">'+state.p.map((p,i)=>'<span><em>'+(i===seat?'Tôi':linked?'Bạn':'CPU')+'</em> '+roster[p.id].title+' '+state.score[i]+' điểm</span>').join('')+'</div>';
  const body='<div id="recap" class="'+(won?'won':'lost')+'" style="--accent:'+roster[id].color+'">'+
   '<div class="podium"><img src="'+photo.getAttribute('src')+'" style="transform:scaleX('+flip+')" alt="">'+
   '<div><small>'+end+(rack?' / Bóng thưởng trúng '+st.bonus:(' / '+state.score.join(' : ')))+'</small>'+
   '<b>'+text+'</b><span>'+score+'</span></div></div>'+details+
   '<div class="figures">'+info.map(([v,n])=>'<div><b>'+v+'</b><span class="figureLabel">'+n+'</span></div>').join('')+'</div>'+
   '<div class="buttons"><button class="primary" id="again">'+(linked?'Về phòng':'Chơi lại')+'</button><button class="secondary" id="out">'+(linked?'Rời phòng':'Chọn lại')+'</button></div></div>';
  popup(text,body,null);
  if(photo!==sprite){
   const card=$('.podium img');
   card.style.height='97%';
   sprite.decode().then(()=>{
    if(card.isConnected){card.src=sprite.src;card.style.height=''}
   }).catch(()=>{})
  }
  wire('#again',()=>{if(linked){conn.send({t:'back',session});home()}else start(rack?'rack':'duel')});
  wire('#out',()=>linked?leaveRoom():home())
 },425)
}
function pauseMenu(){
 if(ended||!playing||modal.open)return;
 controls.reset();paused=!linked;
 const gym=state.mode==='gym',rack=state.mode==='rack';
 const me=roster[choices[seat]];
 const extra=gym?'<div class="drillbar">'+spots.map((s,i)=>'<button data-spot="'+i+'" title="'+s+'" aria-label="'+s+'" aria-pressed="'+(gymOptions.spot===i)+'">'+shortSpots[i]+'</button>').join('')+
  '<button id="free" aria-pressed="'+gymOptions.free+'"></button><button id="newStats" title="Đặt lại thống kê" aria-label="Đặt lại thống kê">Đặt lại</button></div>':
  rack?'<p>Trong 60 giây, mỗi vị trí ném 5 bóng, bóng thưởng 2 điểm. Giữ nút ném rồi thả khi vạch trắng vào vùng xanh.</p>':
  '<p class="mySkill"><strong>'+me.off.label+'</strong> '+me.off.description+'<br><strong>'+me.def.label+'</strong> '+me.def.description+'</p>';
 popup(linked?'Đấu bạn bè':gym?'Sân tập':rack?'Thi 3 điểm':'Đã tạm dừng',
  (Teams.active?'<p>'+Teams.caption()+' · '+ruleText(state)+'. '+(Teams.host?'Chủ phòng thoát sẽ giải tán phòng.':'Thoát sẽ mất vị trí.')+'</p>':linked?'<p>'+scoreline()+' '+latencyText()+' Trận online vẫn tiếp diễn. Thoát sẽ kết thúc trận của cả hai.</p>':'')+extra+settingsRow()+
  '<div class="buttons"><button class="primary" id="resume">Tiếp tục</button><button class="secondary" id="how">Điều khiển</button><button class="secondary" id="quit">'+(linked?'Rời phòng':'Chọn lại')+'</button></div>',resume);
 feedbackMenu();
 if(gym){
  document.querySelectorAll('[data-spot]').forEach((b,i)=>b.onclick=()=>{train({spot:i,lesson:0});resume()});
  const free=$('#free');
  free.textContent=gymOptions.free?'Tự trả bóng':'Tranh bóng';
   free.title=gymOptions.free?'Tự trả bóng sau cú ném':'Tự do tranh bóng bật rổ (rebound)';
   free.setAttribute('aria-label',free.title);
  free.onclick=()=>{train({free:!gymOptions.free,lesson:0});resume();toast(gymOptions.free?'Đã bật tranh rebound tự do':'Chơi đơn tự trả bóng khi ném trượt')};
  wire('#newStats',()=>start())
 }
 wire('#how',explain);wire('#resume',resume);wire('#quit',()=>linked?leaveRoom():home())
}
function resume(){paused=false;hide();controls.reset();if(!linked){lastTime=performance.now();accum=0}}
$('#pause').onpointerup=e=>{
 if(e.pointerType==='touch'&&!modal.open){e.preventDefault();pauseMenu()}
};
wire('#pause',pauseMenu);
wire('#keyHelp',()=>{if(playing&&!ended&&!modal.open)explain()});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  window.Sfx?.backing?.(false);
  if(playing&&!linked&&!paused&&!ended)pauseMenu()
 }else{lastTime=performance.now();accum=0;previous=errors=null}
});

// Interpolate only visual coordinates between fixed ticks. Never smooth the input
// vector, the shot meter, an official score or the simulation's collision bodies.
function capture(s){
 const pose=p=>({...p,act:p.act&&{...p.act}});
 return {period:s.period,frame:s.frame,ball:{...s.ball},p:[pose(s.p[0]),pose(s.p[1])]}
}
function delta(a,b,old){
 const x=a.x-b.x+(old?.x||0),y=a.y-b.y+(old?.y||0),z=a.z-b.z+(old?.z||0);
 if(Math.abs(x)>133||Math.abs(y)>100||Math.abs(z)>112)return null;
 return {x,y,z}
}
function correct(a,b){
 if(a.period!==b.period)return null;
 const p=b.p.map((v,i)=>delta(a.p[i],v,errors?.p[i]));
 const ball=b.ball.mode===a.ball.mode?delta(a.ball,b.ball,errors?.ball):null;
 return {p,ball}
}
function present(s,k,dt){
 const prev=previous?.period===s.period?previous:null;
 if(!prev&&!errors)return s;
 const decay=Math.exp(-dt/48);
 function blend(a,b,offset){
  if(!offset&&(!a||k>=1))return b;
  const v={...b};
  for(const key of ['x','y','z']){
   if(a)v[key]=Motion.mix(a[key],b[key],k);
   if(offset){offset[key]*=decay;v[key]+=offset[key]}
  }
  return v
 }
 const p=s.p.map((v,i)=>{
  let a=prev?.p[i];
  if(a&&Math.abs(a.x-v.x)>120)a=null;
  const b=blend(a,v,errors?.p[i]);
  if(!a||b===v)return v;
  b.drive=Motion.mix(a.drive,v.drive,k);
  b.cycle=Motion.mix(a.cycle,v.cycle+(v.cycle<a.cycle-3?Math.PI*2:0),k);
  b.drib=Motion.mix(a.drib,v.drib+(v.drib<a.drib-.5?1:0),k)%1;
  if(v.act&&a.act&&a.act.kind===v.act.kind&&a.act.form===v.act.form&&a.act.t<=v.act.t){
   const d=b.act={...v.act,t:Motion.mix(a.act.t,v.act.t,k)};
   if(v.act.after>0)d.after=Motion.mix(a.act.after||0,v.act.after,k)
  }
  return b
 });
 const ball=blend(prev?.ball.mode===s.ball.mode?prev.ball:null,s.ball,errors?.ball);
 return {...s,p,ball,visualFrame:prev?Motion.mix(prev.frame,s.frame,k):s.frame}
}
function receive(m,from){
 if(!linked||!m||typeof m!=='object')return;
 if(Teams.active)return Teams.receive(m,from);
 if(commonMessage(m))return;
 if(!playing||m.session!==session)return;
 if(m.t==='back'&&ended){home();return}
 if(ended||!link)return;
 const now=performance.now();
 if(!seat){link.receive(m,now);return}
 if(!rulesEqual(m.s,matchRules))return;
 const data=link.receive(m,now);
 if(!data)return;
 const before=state;
 state=data.s;
 countdown=Math.min(countdown,m.cd);
 errors=correct(before,state);previous=null;
 for(const ev of data.fx)gameEvent(ev);
 if(state.winner!==null)finish()
}
function step(at){
 const held=controls.read(at);
 if(Teams.active)return Teams.step(at,held);
 if(countdown>0){
  countdown--;
  if(countdown===72||countdown===36)sound('timer');
  if(countdown===0)controls.rebase?.(at);
  if(linked){
   if(seat)conn.send(link.input({},true));
   else{
    link.next(at);
    const m=link.frame(state,countdown,{});
    if(m)conn.send(m)
   }
  }
  return
 }
 previous=capture(state);
 if(!seat){
  const remote=linked?link.next(at):CPU.cpu(state,1,state.mode==='gym'?1:difficulty);
  Hoops.step(state,held,remote);
  for(const e of state.events)gameEvent(e);
  if(linked){
   const m=link.frame(state,0,held);
   if(m)conn.send(m)
  }
 }else{
  const m=link.input(held,false);
  if(!conn.send(m)||!link)return;
  if(at-link.at<380){
   link.advance(held);
   state=link.view()||state
  }
 }
 if(previous.period!==state.period)errors=null;
 if(!ended&&state.winner!==null)finish()
}
let lastWatch=0;
function loop(){
 requestAnimationFrame(loop);
 mixAudio();
 if(!playing||paused||ended&&modal.open)return;
 const now=performance.now();
 const elapsed=Math.max(0,Math.min(now-lastTime,150));lastTime=now;accum+=elapsed;
 while(accum>=STEP&&!ended&&playing){
  accum-=STEP;
  step(now-accum)
 }
 if(!playing)return;
 if(Teams.bench&&now-lastWatch<1000/24)return;
 const drawMs=Teams.bench?Math.min(160,now-lastWatch):elapsed;
 lastWatch=now;
 const act=state.p[seat].act;
 let age=null;
 if(act?.kind==='shot'&&!act.released&&act.chosen<0){
  const real=controls.age(act.key,now);
  if(real!=null)age=Math.max(0,real-act.buffer)
 }
 const alert=state.mode==='duel'&&state.owner===seat&&state.phase==='play'?Math.ceil(state.shotClock/60):0;
 if(alert>0&&alert<=3&&alert!==clockAlert)sound('timer');
 clockAlert=alert;
 const s=present(state,Math.min(1,accum/STEP),drawMs);
 if(Teams.bench)s.observing=true;
 Renderer.paint(s,drawMs,seat,countdown,ended,age);
 HUD.update(state,age,link?now-link.at:0)
}
if(compactArt)previewIcons(true);
changeMap(stage);refresh();requestAnimationFrame(loop);
const invite=location.hash.match(/^#room=(\d{6})$/);
if(location.hash==='#backdown'){
 try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
 postPractice(false)
}else if(invite||Rooms.lan&&location.hash==='#phones'){
 try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
 if(invite)roomMenu(invite[1]);else phoneWelcome()
}
function setInstallNote(label,action=null){
 offlineNote=label;offlineAction=action;updateOfflineLabel()
}
let packStopped=false,packSerial=0;
try{packStopped=localStorage.getItem('rim-clash-cache-paused')==='1'}catch{}
function askCache(worker,what){
 return new Promise((resolve,reject)=>{
  const pipe=new MessageChannel();
  const close=()=>{clearTimeout(timer);pipe.port1.close()};
  const timer=setTimeout(()=>{close();reject(Error('cache timeout'))},what==='rim:count'?16000:218000);
  pipe.port1.onmessage=e=>{close();resolve(e.data)};
  try{worker.postMessage(what,[pipe.port2])}catch(e){close();reject(e)}
 })
}
function pauseCache(on){
 packStopped=on;
 try{localStorage.setItem('rim-clash-cache-paused',on?'1':'0')}catch{}
 if(on){++packSerial;setInstallNote('Tiếp tục tải gói offline',()=>pauseCache(false))}
 else fillCache()
}
async function fillCache(){
 const worker=navigator.serviceWorker.controller;
 if(!worker)return;
 const key=++packSerial;
 let op='rim:count',failures=0;
 try{
  while(key===packSerial){
   const result=await askCache(worker,op);
   if(key!==packSerial)return;
   const {done,total,failed}=result;
   if(!Number.isInteger(total)||!Number.isInteger(done))throw Error('cache unavailable');
   if(done===total){
    setInstallNote('Đã có thể chơi đơn offline');upgradeArt();return
   }
   const status=done+' / '+total;
   if(packStopped||!navigator.onLine){setInstallNote('Tiếp tục tải '+status,()=>pauseCache(false));return}
   if(failed&&++failures>2)throw Error('network failure');
   if(!failed)failures=0;
   setInstallNote('Đang tải '+status+' · Chạm để tạm dừng',()=>pauseCache(true));
   op='rim:more';
   if(failed)await new Promise(resolve=>setTimeout(resolve,1500))
  }
 }catch{
  if(key===packSerial)setInstallNote('Tiếp tục tải gói offline',()=>pauseCache(false))
 }
}
async function installOffline(){
 setInstallNote('Đang kiểm tra gói offline');
 try{
  const sw=await navigator.serviceWorker.register('./sw.js?rr='+Rooms.revision,{updateViaCache:'none'})
   .catch(()=>navigator.serviceWorker.getRegistration());
  if(!sw)throw Error('No active worker');
  function check(){
   if(sw.waiting?.state==='installed'){++packSerial;setInstallNote('Có bản mới · Chạm để cập nhật',()=>location.assign(updateLink(code)))}
   else if(sw.installing)setInstallNote(sw.active?'Đang cập nhật game':'Đang chuẩn bị gói offline');
   else if(navigator.serviceWorker.controller)fillCache();
   else if(!sw.active)setInstallNote('Thử tải lại gói offline',installOffline)
  }
  const watch=()=>{sw.installing?.addEventListener('statechange',check);check()};
  sw.addEventListener('updatefound',watch);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{check();checkedAt=0;checkRelease()});
  watch()
 }catch{setInstallNote('Thử tải lại gói offline',installOffline)}
}
window.finishOpening?.();
addEventListener('load',()=>{
 const metered=coldStart&&slowLink();
 if((coldStart&&!metered)||prefs.detail==='high')upgradeArt();
 if(window.rimArt||location.protocol==='file:'||Rooms.lan||!window.isSecureContext||!('serviceWorker' in navigator))return;
 // The full pack is optional on a slow or metered first visit.
 if(metered)setInstallNote('Tải gói offline · Khoảng 21 MB',installOffline);
 else installOffline()
},{once:true});
