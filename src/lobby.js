'use strict';
const lobby=$('#lobby'),game=$('#game'),modal=$('#modal'),sheet=$('#sheet'),notice=$('#notice');
let choices=[0,1], editSide=0, difficulty=0, muted=false, toastTimer;

let roundSeed=1;
const newSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
let series=[0,0],matchRules=Hoops.rules(),savedRules=null;
const rulesEqual=(a,b)=>Relay.validRules(a)&&Relay.validRules(b)&&a.target===b.target&&a.timed===b.timed;
const ruleText=r=>'Chạm mốc '+r.target+' điểm'+(r.timed?' · 90 giây':' · Không giới hạn');
let conn=null, seat=0, linked=false, code='', ready=[false,false], cpuPick=1, session=0;
let playing=false, paused=false, ended=false, state=null, countdown=0;
const sound=(k,three=false)=>window.Sfx?.play(k,three);
document.addEventListener('pointerdown',()=>window.Sfx?.unlock(),{capture:true});
document.addEventListener('keydown',()=>window.Sfx?.unlock(),{capture:true});
function toast(msg){
 clearTimeout(toastTimer);notice.textContent=msg;notice.classList.add('show');
 toastTimer=setTimeout(()=>notice.classList.remove('show'),2300);
}
function wire(sel,fn){$(sel).onclick=fn}
function hide(){stopPreview();modal.close()}
function popup(title,html,exit=hide){
 stopPreview();
 sheet.innerHTML='<h2>'+title+'</h2>'+ (exit?'<button class="x" aria-label="Đóng">'+icon('close')+'</button>':'')+html;
 if(exit)wire('.x',exit);
 modal.oncancel=e=>{e.preventDefault();if(exit)exit()};
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;modal.scrollLeft=0;
}

const rateNames=[['three','3 điểm'],['mid','Tầm trung'],['finish','Dứt điểm'],['dunk','Úp rổ'],['block','Chắn bóng'],['board','Rebound'],['steal','Cướp bóng'],['handle','Giữ bóng'],['pace','Tốc độ'],['perimeter','Thủ ngoài'],['interior','Thủ trong']];
const spots=['3 điểm chính diện','Tầm trung cánh','Úp rổ dưới rổ','Lên rổ cự ly gần','3 điểm góc sân','3 điểm siêu xa'];
// Compact control labels; keep full names for accessible labels and hints.
const shortSpots=['3 điểm giữa','Tầm trung','Úp rổ','Lên rổ gần','3 điểm góc','3 điểm xa'];
const infoOf=p=>p.team+(p.no!==''?' · '+'Áo '+p.no:'')+' '+p.cm+' cm';
let drawing=0,previewCleanup=null;
function stopPreview(){
 if(drawing)cancelAnimationFrame(drawing);
 drawing=0;previewCleanup?.();previewCleanup=null
}
function preview(id){
 const p=roster[id],canvas=$('#model'),ctx=canvas.getContext('2d');
 const startTime=performance.now();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const w=canvas.width=462,h=canvas.height=668;
 const s=Hoops.create(id,0,{mode:'gym',gym:{spot:2}});
 const frame=now=>{
  if(!modal.open||!canvas.isConnected)return;
  const t=reduced?0:(now-startTime)*.06;
  const a=s.p[0];a.drib=(t/28+.04)%1;
  ctx.clearRect(0,0,w,h);
  ctx.save();ctx.translate(230,575);ctx.scale(2.05,2.05);
  ctx.fillStyle='#03091b99';ctx.beginPath();ctx.ellipse(0,1,78,12,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=p.color;ctx.lineWidth=1.6;ctx.stroke();
  Athletes.draw(ctx,a,t,faceAt(id),true);ctx.restore();
  drawing=requestAnimationFrame(frame)
 };
 drawing=requestAnimationFrame(frame)
}
function comparePlayers(side){
 const pair=choices.map(id=>roster[id]);
 const back=()=>moves(choices[side],side);
 const delta=Math.abs(pair[0].cm-pair[1].cm);
 const title=delta?'Chênh lệch chiều cao '+delta+' cm':'Hai cầu thủ cao bằng nhau';
 popup(title,'<canvas id="scale" aria-label="'+pair.map(p=>p.name+p.cm+'cm').join(', ')+'"></canvas>'+
  '<div class="buttons"><button id="backCompare" class="secondary">Hồ sơ</button>'+
  '<button id="stance" class="primary">Xem tư thế dẫn bóng</button></div>',back);
 wire('#backCompare',back);
 const canvas=$('#scale'),ctx=canvas.getContext('2d');
 const w=620,h=291,ground=247;
 canvas.width=w*3;canvas.height=h*3;
 ctx.scale(3,3);ctx.textAlign='center';ctx.textBaseline='middle';
 const s=Hoops.create(pair[0].id,pair[1].id);
 let live=false;
 const draw=now=>{
  if(!modal.open||!canvas.isConnected)return;
  ctx.clearRect(0,0,w,h);
  const f=now*.06;
  ctx.lineWidth=1;
  for(let cm=0;cm<=240;cm+=10){
   const y=ground-cm;
   ctx.fillStyle=cm%20?'#ffffff08':'#c4d6ff23';
   ctx.fillRect(14,y,w-28,.7);
   if(cm>0&&cm%20===0){
    ctx.fillStyle='#252538';ctx.fillRect(w*.5-19,y-6,38,12);
    ctx.font='bold 11px Arial';ctx.fillStyle='#bbc4dd';ctx.fillText(cm,w*.5,y)
   }
  }
  for(let i=0;i<2;i++){
   const a=pair[i],p=s.p[i],x=i?465:155,groundLine=ground-a.cm,tint=i?'#c99aff':'#ff9064';
   p.drib=((f+i*7)/29)%1;
   ctx.fillStyle=tint;ctx.fillRect(i?340:39,groundLine,241,1.35);
   ctx.fillStyle='#100e1dda';ctx.beginPath();ctx.ellipse(x,ground,77,6,0,0,Math.PI*2);ctx.fill();
   ctx.save();ctx.translate(x,ground);
   Athletes.draw(ctx,p,f,faceAt(p.id),live,live?null:Athletes.standing(p));
   ctx.restore();
   ctx.fillStyle=tint;ctx.font='italic 900 24px Arial';ctx.fillText(a.cm,i?545:74,groundLine+17);
   ctx.font='bold 12px Arial';ctx.fillText('cm',i?546:74,groundLine+35);
   ctx.fillStyle='#fff8e6';ctx.font='900 16px Arial,"Rim Barlow",sans-serif';ctx.fillText(a.title,x,ground+20,245);
   ctx.fillStyle='#cfd6f0';ctx.font='bold 11px Arial,"Rim Barlow",sans-serif';ctx.fillText(a.role+'  ·  '+a.kg+' kg',x,ground+36)
  }
  if(live)drawing=requestAnimationFrame(draw)
 };
 const update=()=>{if(!canvas.isConnected)return;stopPreview();draw(performance.now())};
 for(const a of pair)faceAt(a.id).ready.then(ok=>{if(ok)update()});
 update();
 wire('#stance',()=>{live=!live;$('#stance').textContent=live?'Xem chiều cao đứng':'Xem tư thế dẫn bóng';update()})
}
function moves(id,side=editSide){
 const p=roster[id];
 const stat=rateNames.map(([key,name])=>'<div><label>'+name+'</label><i style="--rating:'+p[key]+'%"></i><b>'+p[key]+'</b></div>').join('');
 const crest='<i class="heatMark '+(id>=12?'extra':'')+'" style="--pos:'+heatPosition(id)+'"></i>';
 const skill=(tag,label,desc,cd)=>'<div class="ability"><span>'+tag+'</span><div>'+(tag==='Nóng tay'?crest:'')+'<b>'+label+'</b>'+(cd?'<small>'+cd+' giây</small>':'')+'<p>'+desc+'</p></div></div>';
 const practice=!linked?'<button id="tryPlayer" class="primary">Luyện tập</button>':'';
 popup(p.full+(p.mask?' · '+p.mask:''),'<div class="bio" style="--team:'+p.color+'">'+
  '<div class="playerModel"><b>'+p.role+'</b><canvas id="model"></canvas><div>'+infoOf(p)+'</div></div>'+
  '<div class="insight"><div class="ratings">'+stat+'</div>'+
  skill('Thiên phú',p.passive,p.tip)+skill('Tấn công',p.off.label,p.off.description,p.off.cd)+
  skill('Phòng thủ',p.def.label,p.def.description,p.def.cd)+skill('Nóng tay',p.heat.label,p.heat.description,9)+'</div></div>'+
  '<div class="buttons"><button class="secondary" id="backBio">Chọn lại</button><button class="secondary" id="compare">So chiều cao</button><button class="secondary" id="watchPlay">'+icon('play')+'Xem tuyệt kỹ</button>'+practice+'</div>');
 wire('#backBio',hide);wire('#compare',()=>comparePlayers(side));
 wire('#watchPlay',()=>Showcase.watch(id,side));
 if(!linked)wire('#tryPlayer',()=>Showcase.trainWith(id));
 preview(id)
}
function postPractice(fromClick=true){
 if(linked||playing)return;
 hide();difficulty=3;
 Object.assign(gymOptions,{lesson:2,partner:1,free:false});
 if(fromClick)landscape();
 start()
}
function explain(){
 const match=playing&&!ended;
 if(match){controls.reset();paused=!linked}
 const done=match?resume:hide;
 const k=(key,word)=>'<kbd>'+key+'</kbd> '+word;
 const rows=[
  ['WASD','Di chuyển · Shift bứt tốc','Dùng WASD hoặc phím mũi tên. Trên điện thoại, đẩy nhẹ cần để đi bộ, đẩy hết để bứt tốc. Ba chế độ: Đi bộ, Tự động, Bứt tốc.'],
  ['J','Ném / Chắn','Có thể dùng Space. Chạm để tự ném, giữ rồi thả ở vùng xanh. Ném 3 điểm cần đứng vững và tạo khoảng trống. Khi thủ, đợi đối thủ gom bóng rồi bật chắn.'],
  ['K','Đổi hướng / Kèm','Chạm để thoát kèm, chạm trước khi bật nhảy để giả ném. Giữ Kèm để chặn đường. Nếu bị vượt, nhả hướng và giữ Kèm để tự bứt tốc truy cản, hao thể lực.'],
  ['L','Đánh lưng / Che bóng','Khi có bóng, chạm để đánh lưng; cầu thủ to khỏe có thể tì qua người nhỏ hơn. K xoay người, J xoay ném hoặc móc bóng gần rổ. Áp lực cao thì ném hoặc xoay sớm.'],
  ['U','Lao rổ / Cướp','Cần đủ thể lực, gần rổ và đường lao trống để úp rổ; cố úp có thể hụt. Khi thủ, vòng sang bên và cướp lúc bóng thấp hoặc đối thủ mất thăng bằng.'],
  ['I','Tuyệt kỹ','Tuyệt kỹ công và thủ đổi theo quyền bóng, hồi chiêu riêng. Có thể giữ nút tuyệt kỹ ném bật để canh nhịp chính xác.'],
  ['O','Nóng tay','Khi đầy năng lượng vàng, kích hoạt trong 9 giây. Thanh thể lực xanh độc lập; nếu cạn, phải hồi tới vạch mới bứt tốc lại.'],
  ['K + J','Rebound','Sau khi bóng rời tay, giữ K để box-out, chạm J để bật bắt bóng. Bên tấn công gần rổ có thể chạm U để úp bồi.']
 ];
 const title=match&&linked?'Điều khiển · Online':'Điều khiển';
 const rack=match&&state.mode==='rack';
 const item=([key,n,t])=>'<div><b>'+k(key,n)+'</b><p>'+t+'</p></div>';
 const me=roster[choices[seat]];
 const rules=rack?'Thi 3 điểm không cần di chuyển. Mỗi vị trí 5 bóng, bóng thưởng 2 điểm, 60 giây để đạt tối đa 30 điểm.':
  ruleText(match&&state.mode==='duel'?state:matchRules)+'. Mỗi lượt tấn công có 14 giây; rebound tấn công sau bóng chạm vành được 10 giây. Phòng thủ trong ảnh hưởng tì đè và bảo vệ rổ; phòng thủ ngoài ảnh hưởng kèm và gây nhiễu. Chạm bóng trên vành, trong trụ rổ hoặc đang rơi có thể vào rổ là lỗi can thiệp bóng: bên thủ phạm lỗi thì tính điểm, bên công phạm lỗi thì mất quyền bóng.';
 const extra=!rack?'<p class="nowSkill"><strong>'+me.name+' · '+me.passive+'</strong> '+me.tip+'</p>':'';
 const tabs=rack?'':'<nav id="guideTabs" aria-label="Mục hướng dẫn">'+['Di chuyển / Lưng','Kỹ năng / Rebound','Luật / Thiên phú'].map((n,i)=>
  '<button data-guide="'+i+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('')+'</nav>';
 popup(title,tabs+'<div id="guide" data-view="0">'+(rack?[['J / Space','Ném','Giữ nút ném, thả khi vạch trắng vào vùng xanh. Chạm nhẹ để tự động ném.']]:rows).map(item).join('')+'</div>'+extra+
  '<p class="keys">'+k('H','Hướng dẫn')+' '+k('Esc',linked?'Menu phòng':'Tạm dừng')+' '+rules+'</p>'+
  '<div class="buttons">'+(!match&&!linked?'<button id="tryNow" class="primary">Vào sân tập</button><button id="tryPost" class="secondary">Tập đánh lưng</button>':'')+'<button id="ok" class="'+(match?'primary':'secondary')+'">'+(match?'Tiếp tục':'Đã hiểu')+'</button></div>',done);
 document.querySelectorAll('[data-guide]').forEach(tab=>tab.onclick=()=>{
  const page=tab.dataset.guide;
  $('#guide').dataset.view=page;
  document.querySelectorAll('[data-guide]').forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
  modal.scrollTop=0
 });
 wire('#ok',done);
 if(!match&&!linked)wire('#tryPost',()=>postPractice());
 if(!match&&!linked)wire('#tryNow',()=>{hide();difficulty=3;landscape();start()})
}
function paintBackdrop(){
 const id=stage;
 const small=stagePreview(id),scene=$('.scene');
 scene.style.backgroundImage='url("'+small.src+'")';
 small.ready.then(ok=>{
  if(ok&&stage===id&&(compactArt||!stageArt[id]?.naturalWidth))scene.style.backgroundImage='url("'+small.src+'")'
 });
 if(compactArt)return;
 const art=getStage(id);
 const reveal=()=>{if(stage===id)scene.style.backgroundImage='url("'+art.src+'")'};
 if(art.complete&&art.naturalWidth)reveal();
 else art.addEventListener('load',reveal,{once:true})
}
function upgradeArt(){
 if(!compactArt)return;
 compactArt=false;previewIcons(false);
 paintBackdrop();
 document.querySelectorAll('.star img').forEach((el,i)=>{
  const large=matchupArt(choices[i],i).sprite;
  if(large.src!==el.src)large.ready.then(ok=>{if(ok&&el.isConnected)el.src=large.src})
 })
}
function pickArt(id){
 if(!compactArt)return '<img src="'+mediaUrl('h'+id)+'" alt="">';
 // One strip per page. On slow links this leaves the court and selected
 // players free to fetch without queuing every full-resolution portrait.
 const sheet=Math.floor(id/10);
 stripAt(sheet);
 return '<span class="thumb" style="background-image:var(--strip'+sheet+');background-position:'+(id%10*100/9)+'% 0"></span>'
}
function changeMap(id,send=false){
 if(!Number.isInteger(id)||!stages[id])return;
 stage=id;
 const file=mediaUrl('c'+stage);
 $('#mapPick img').src=file;
 $('#mapPick span').textContent=stages[stage];
 paintBackdrop();
 if(send&&Teams.active)Teams.change({map:stage});
 else if(send&&linked&&!seat)sendSetup()
}
function maps(){
 if(linked&&(Teams.active?!Teams.host:seat))return toast('Chủ phòng chọn sân.');
 if(ready[seat])return toast('Hãy hủy sẵn sàng trước.');
 popup('Chọn sân','<div id="maps">'+stages.map((name,i)=>'<button class="mapCard '+(stage===i?'chosen':'')+'" data-stage="'+i+'"><img alt="" src="'+mediaUrl('c'+i)+'"><b>'+name+'</b></button>').join('')+'</div>'+
 '<button id="randomMap" class="secondary">'+icon('shuffle')+'Sân ngẫu nhiên</button>');
 const set=id=>{changeMap(id,true);sound('select');hide()};
 document.querySelectorAll('.mapCard').forEach((b,i)=>b.onclick=()=>set(i));
 wire('#randomMap',()=>set((stage+1+Math.floor(Math.random()*(stages.length-1)))%stages.length))
}
wire('#mapPick',maps);

const groups=[
 ['Tất cả',p=>true],
 ['Xạ thủ',p=>p.three>=90],
 ['Hậu vệ',p=>[1,2,5,7,11,12,13,16,17,19,20,28,29,30,31,32,33,34,38].includes(p.id)],
 ['Tiền phong',p=>[0,4,8,10,12,17,18,21,22,23,26,27,35,36,38].includes(p.id)],
 ['Nội tuyến',p=>[3,6,9,14,15,23,24,25,26,36,37].includes(p.id)],
 ['Thức tỉnh',p=>p.mask]
];
let page=0,filter=0;
const pageSize=10;
const pool=()=>roster.filter(groups[filter][1]);
const pages=()=>Math.ceil(pool().length/pageSize);
function focusPlayer(){
 if(!groups[filter][1](roster[choices[editSide]]))filter=0;
 page=Math.floor(pool().findIndex(p=>p.id===choices[editSide])/pageSize);
 if(page<0)page=0
}
function cards(){
 const tags=linked?['1P','2P']:['1P','CPU'];
 const rows=pool(),n=pages();
 page=Math.max(0,Math.min(n-1,page));
 $('#categories').innerHTML=groups.map(([g],i)=>'<button aria-pressed="'+(filter===i)+'">'+g+'</button>').join('')+
  '<small>'+(page+1)+' / '+n+'</small>';
 document.querySelectorAll('#categories button').forEach((el,i)=>el.onclick=()=>{filter=i;page=0;cards();sound('tap')});
 $('#roster').innerHTML=rows.slice(page*pageSize,page*pageSize+pageSize).map(p=>{
  const a=choices[0]===p.id,b=choices[1]===p.id;
  const name=({3:'LMA',5:'SGA',14:'Yao Ming',17:'T-Mac',24:'Hakeem',26:'Dirk',32:'Russ'})[p.id]||p.name;
  const mark=a?'<i>1P</i>':'';
  return '<button data-id="'+p.id+'" aria-label="'+p.title+'" aria-pressed="'+(choices[editSide]===p.id)+'" class="pick '+(a||b?'active ':'')+
    (a&&b?'mirror ':'')+(p.mask?'special':'')+'" style="--glow:'+(a?'#ff542e':'#a46aff')+'">'+
    '<span class="crop">'+pickArt(p.id)+'<b>'+name+'</b></span>'+
    (p.mask?'<span class="awake">Thức tỉnh</span>':'')+mark+(b?'<i class="com" style="--glow:#9750ef">'+tags[1]+'</i>':'')+'</button>'
 }).join('');
 document.querySelectorAll('.pick').forEach(el=>el.onclick=()=>{
  if(performance.now()<ignorePress)return;
  const id=+el.dataset.id;
  if(id===choices[editSide])moves(id);
  else select(id)
 });
 $('#prev').disabled=$('#next').disabled=n===1
}
let swipeStart=null,ignorePress=0;
function pageBy(d){
 page=(page+pages()+d)%pages();cards();sound('tap')
}
wire('#prev',()=>pageBy(-1));wire('#next',()=>pageBy(1));
$('#roster').addEventListener('pointerdown',e=>{
 swipeStart={id:e.pointerId,axis:matchMedia('(orientation:portrait)').matches?'clientY':'clientX'};
 swipeStart.x=e[swipeStart.axis]
});
window.addEventListener('pointerup',e=>{
 if(!swipeStart||swipeStart.id!==e.pointerId)return;
 const d=e[swipeStart.axis]-swipeStart.x;swipeStart=null;
 if(Math.abs(d)>44){ignorePress=performance.now()+320;pageBy(d<0?1:-1)}
});
window.addEventListener('pointercancel',()=>swipeStart=null);
function refresh(){
 choices.forEach(faceAt);
 const tags=linked?['1P','2P']:['1P','CPU'];
 $('#heroes').innerHTML=choices.map((id,i)=>{
  const {sprite,flip}=matchupArt(id,i,compactArt);
  return '<div class="star '+(i?'right':'')+'" style="--flip:'+flip+'"><img src="'+sprite.getAttribute('src')+'" alt=""></div>'
 }).join('');
 $('#plates').innerHTML=choices.map((id,i)=>{
  const p=roster[id];return '<div class="plate '+(i?'right':'')+'"><button class="identity" aria-label="Chọn cầu thủ '+tags[i]+'"><i>'+tags[i]+'</i><b>'+p.name+'</b></button>'+
  '<div class="ename"><strong>'+(p.no!==''?'#'+p.no:p.team)+'</strong>'+p.en+'</div>'+
  '<button class="moves" aria-label="'+p.title+' · kỹ năng">'+icon('bolt')+(p.mask?'Thức tỉnh · ':'')+p.off.label+' ›</button></div>';
 }).join('');
 document.querySelectorAll('.plate').forEach((el,i)=>{
  el.querySelector('.identity').onclick=()=>chooseSide(i);
  el.querySelector('.moves').onclick=()=>moves(choices[i],i);
 });
 cards();
 $('#shootout').hidden=linked;
 $('#mine').classList.toggle('on',!editSide);$('#rival').classList.toggle('on',!!editSide);
 $('#mine').textContent=linked?(seat?'Chủ phòng':'Đội tôi 1P'):'Đội tôi';
 $('#rival').textContent=linked?(seat?'Đội tôi 2P':'Bạn'):'Đối thủ';
 $('#level span').textContent=modes[difficulty][0];
 $('#level').hidden=linked;
 $('#rules').hidden=training()&&!linked;
 $('#rules').textContent=matchRules.target+' điểm';
 $('#rules').title=ruleText(matchRules);
 $('.actions').classList.toggle('practice',!linked&&training());
 $('.actions').classList.toggle('linked',linked);
 $('#play').innerHTML=icon('play')+(linked?(ready[seat]?'Hủy sẵn sàng':'Sẵn sàng'):training()?'Luyện tập':'Chơi đơn');
 $('#online').innerHTML=icon(linked?'close':'duo')+(linked?'Rời phòng':'Đấu bạn bè');
 if(offer)$('#play').textContent='Đang đồng bộ…';
 if(linked)$('#roomFlag').textContent=(session?scoreline():code)+' '+(ready[1-seat]?'Đối thủ đã sẵn sàng':'Chờ đối thủ');
 $('#roomFlag').hidden=!linked
}
function chooseSide(side){
 if(linked&&side!==seat)return toast('Bạn bè tự chọn cầu thủ của mình.');
 editSide=side;focusPlayer();sound('tap');refresh()
}
function select(id){
 if(ready[seat])return toast('Hãy hủy sẵn sàng trước.');
 if(!linked&&choices[1-editSide]===id)choices[1-editSide]=choices[editSide];
 choices[editSide]=id;sound('select');refresh();
 document.querySelectorAll('.star')[editSide].classList.add('next');
 if(linked)conn.send({t:'pick',id})
}
wire('#help',explain);
wire('#full',async()=>{
 try{
  if(document.fullscreenElement){screen.orientation?.unlock?.();await document.exitFullscreen()}
  else if(document.documentElement.requestFullscreen){
   await document.documentElement.requestFullscreen();
   if(navigator.maxTouchPoints)await screen.orientation?.lock?.('landscape').catch(()=>{});
  }
  else toast('Dùng menu trình duyệt để bật toàn màn hình.')
 }catch{toast('Trình duyệt không cho phép toàn màn hình.')}
});

const joystick=$('#joystick');
const prefs={music:true,track:-1,musicVolume:47,fxVolume:84,haptic:false,pad:0,sensitivity:1,detail:'auto',assist:true,keyMode:'auto',pace:'auto'};
const keyModes={auto:'Tự động',on:'Luôn hiện',off:'Ẩn'};
const padSizes=['Chuẩn','Lớn','Nhỏ'];
const canBuzz=typeof navigator.vibrate==='function'&&navigator.maxTouchPoints>0;
try{
 const saved=JSON.parse(localStorage.getItem('rim-clash-settings')||'{}');
 if(Relay.validRules(saved.rules))matchRules=Hoops.rules(saved.rules);
 if(['auto','walk','sprint'].includes(saved.pace))prefs.pace=saved.pace;
 muted=saved.muted===true;prefs.music=saved.music!==false;prefs.haptic=canBuzz&&saved.haptic===true;

  if(Number.isInteger(saved.track)&&Deck.tracks[saved.track])prefs.track=saved.track;
  for(const k of ['musicVolume','fxVolume']){
   if(Number.isInteger(saved[k])&&saved[k]>=0&&saved[k]<=100)prefs[k]=saved[k]
  }
  if([.8,1,1.25].includes(saved.sensitivity))prefs.sensitivity=saved.sensitivity;
  if(['auto','economy','high'].includes(saved.detail))prefs.detail=saved.detail;
  if(saved.assist===false)prefs.assist=false;
 if(['on','off'].includes(saved.keyMode))prefs.keyMode=saved.keyMode;
 if([1,2].includes(saved.pad))prefs.pad=saved.pad
}catch{}
if(new URLSearchParams(location.search).get('keys')==='1'){
 prefs.keyMode='on';remember();
 // Apply a shared keyboard link once, then respect changes made in settings.
 const here=new URL(location.href);here.searchParams.delete('keys');
 try{history.replaceState(history.state,'',here.href)}catch{}
}
game.dataset.pad=String(prefs.pad);
function remember(){
 try{localStorage.setItem('rim-clash-settings',JSON.stringify({...prefs,rules:savedRules||matchRules,track:prefs.track===-2?-1:prefs.track,muted}));return true}catch{return false}
}
function setMute(value){
 muted=value;window.Sfx?.mute(muted);
 $('#sound').innerHTML=icon(muted?'mute':'sound');
 $('#sound').setAttribute('aria-pressed',String(!muted));
 Deck.onchange?.();
 remember()
}
if(muted)setMute(true);
wire('#sound',()=>{setMute(!muted);sound('tap')});
let nextPulse=0;
function pulse(duration){
 if(!prefs.haptic||document.hidden||performance.now()<nextPulse)return;
 nextPulse=performance.now()+75;
 try{navigator.vibrate(duration)}catch{}
}

Renderer.tune(prefs.detail);
function settingsRow(){
 return '<div id="feedback"><button id="allSound"></button><button id="bgm"></button><button id="tunes" title="Chọn nhạc và chỉnh âm lượng">Nhạc / Âm lượng</button>'+
  (canBuzz?'<button id="buzz"></button>':'')+
  '<button id="padSize"></button><button id="joystickSpeed"></button><button id="quality"></button><button id="helpTip"></button><button id="keyMode"></button></div>'
}
function feedbackMenu(){
 const head=sheet.querySelector('h2');
 head.insertAdjacentHTML('beforeend','<button id="layoutButton">'+icon('gear')+'Tùy chỉnh nút</button>');
 wire('#layoutButton',()=>TouchLayout.open());
 const update=(key,label,on)=>{
  const b=$(key);
  b.textContent=label+' '+(on?'Bật':'Tắt');b.setAttribute('aria-pressed',String(on))
 };
 function sync(){
  update('#allSound','Âm thanh',!muted);update('#bgm','Nhạc',prefs.music&&!muted);
  if(canBuzz)update('#buzz','Rung',prefs.haptic);

   update('#helpTip','Gợi ý',prefs.assist);
   $('#keyMode').textContent='Phím '+keyModes[prefs.keyMode];
   $('#keyMode').title='Đổi cách hiển thị phím máy tính';
   $('#keyMode').setAttribute('aria-pressed',String(game.classList.contains('keyboard')));
   const sensitivity=prefs.sensitivity===1?'Chuẩn':prefs.sensitivity>1?'Nhạy':'Mượt';
   $('#joystickSpeed').textContent='Cần: '+sensitivity;
   $('#joystickSpeed').title='Cần di chuyển: '+sensitivity;
   $('#joystickSpeed').setAttribute('aria-label','Độ nhạy cần di chuyển: '+sensitivity);
   $('#quality').textContent='Đồ họa '+({auto:'Tự động',economy:'Mượt',high:'Cao'})[prefs.detail];
  if($('#padSize')){
   const v=padSizes[prefs.pad];
   $('#padSize').textContent='Nút '+v;
   $('#padSize').setAttribute('aria-label','Cỡ nút hiện tại:'+v+', chạm để đổi cỡ')
  }
 }
 wire('#allSound',()=>{setMute(!muted);sync();sound('tap')});
 wire('#bgm',()=>{prefs.music=muted||!prefs.music;if(prefs.music&&muted)setMute(false);remember();sync();Deck.onchange?.();sound('tap')});
 wire('#tunes',()=>musicMenu(()=>{
  hide();
  if(playing&&!ended)pauseMenu();else if(!playing)settingsMenu()
 }));
 if($('#padSize'))wire('#padSize',()=>{
  prefs.pad=(prefs.pad+1)%padSizes.length;
  game.dataset.pad=String(prefs.pad);TouchLayout.apply();
  remember();sync();sound('tap')
 });
 if(canBuzz)wire('#buzz',()=>{prefs.haptic=!prefs.haptic;remember();sync();pulse(32)});

 wire('#quality',()=>{prefs.detail=({auto:'economy',economy:'high',high:'auto'})[prefs.detail];Renderer.tune(prefs.detail);if(prefs.detail==='high')upgradeArt();remember();sync()});
 wire('#joystickSpeed',()=>{prefs.sensitivity=prefs.sensitivity===1?1.25:prefs.sensitivity>1?.8:1;remember();sync()});
 wire('#keyMode',()=>{
  prefs.keyMode=({auto:'on',on:'off',off:'auto'})[prefs.keyMode];
  controls.setKeyMode(prefs.keyMode);remember();sync();sound('tap')
 });
 wire('#helpTip',()=>{prefs.assist=!prefs.assist;remember();sync()});
 sync()
}
let offlineNote=window.rimArt?'Bản một tệp':Rooms.lan?'Bản LAN':'Bản xem thử';
let offlineAction=null;
function updateOfflineLabel(){
 const label=$('#offlineNote');
 if(!label)return;
 label.textContent=offlineNote;label.disabled=!offlineAction;label.onclick=offlineAction
}
function settingsMenu(){
 popup('Cài đặt',settingsRow()+'<p>Cần di chuyển: Đi bộ, Tự động, Bứt tốc. Ở chế độ Tự động, đẩy nhẹ để đi bộ, đẩy hết để bứt tốc. Đồ họa không ảnh hưởng tốc độ trận đấu.<br>'+$('#releaseVersion').textContent+' · <button id="offlineNote"></button></p><button class="primary" id="doneSettings">Xong</button>');
 feedbackMenu();updateOfflineLabel();wire('#doneSettings',hide)
}
wire('#settings',settingsMenu);
wire('#mine',()=>chooseSide(0));wire('#rival',()=>chooseSide(1));
wire('#random',()=>{
 const ids=pool().filter(p=>p.id!==choices[editSide]);
 if(!ids.length)return;
 const id=ids[Math.floor(Math.random()*ids.length)].id;
 select(id);focusPlayer();cards()
});
const modes=[
 ['Dễ','Đối thủ phản ứng chậm, phù hợp tập canh nhịp ném.'],
 ['Chuẩn','Đối thủ biết kèm, bắt rebound và dùng tuyệt kỹ.'],
 ['Khó','Đối thủ áp sát cướp và truy cản, hãy đổi hướng và giả động tác.'],
 ['Sân tập','Không giới hạn giờ, đổi vị trí để tập ném, úp rổ hoặc chắn bóng.']
];
const training=()=>!linked&&difficulty===3;
const gymOptions={spot:0,partner:0,free:false,lesson:0};
const lessons=[
 ['Tập tự do','Chọn vị trí và đối tác để tự do tập ném.'],
 ['Thoát cướp bóng','Khi đối thủ thò tay, đánh lưng che bóng hoặc đổi hướng tạo khoảng cách.'],
 ['Ghi điểm đánh lưng','Tì lưng tiến tới rổ, xoay ném hoặc xoay vượt người rồi ghi điểm.'],
 ['Bứt tốc truy cản','Đuổi từ sau về rổ trái, bật chắn sau khi đối thủ gom bóng.'],
 ['Cản ném 3 điểm','Giữ nút kèm để thu hẹp khoảng cách, gây nhiễu mạnh hoặc chắn lúc đối thủ ném.']
];
function levelMenu(){
 popup('Chế độ chơi đơn','<div class="modes">'+modes.map(([name,hint],i)=>
  '<button data-level="'+i+'" aria-pressed="'+(difficulty===i)+'"><b>'+name+'</b><span>'+hint+'</span></button>').join('')+'</div>');
 document.querySelectorAll('.modes button').forEach((b,i)=>b.onclick=()=>{
  difficulty=i;hide();sound('select');refresh()
 })
}
wire('#level',levelMenu);
function sendSetup(){
 ready=[false,false];offer=null;
 conn.send({t:'setup',stage,rules:matchRules});refresh()
}
function openRules(){
 const locked=linked&&(Teams.active?!Teams.host:seat!==0);
 if(locked)return toast('Chủ phòng thiết lập · '+ruleText(matchRules));
 if(offer)return toast('Đang đồng bộ luật trận');
 const list=[3,5,7,11,15,21];
 popup(Teams.active?'Điểm mỗi vòng':'Luật trận','<div id="ruleForm">'+
  '<div class="ruleChoices">'+list.map(n=>'<button data-goal="'+n+'">'+n+' điểm</button>').join('')+'</div>'+
  '<label class="ruleRow" for="goal"><span class="ruleLabel"><b>Điểm mục tiêu</b><small>1 – 99 điểm</small></span><input type="number" step="1" inputmode="numeric" min="1" max="99" id="goal" value="'+matchRules.target+'"></label>'+
  '<label class="ruleRow" for="timed"><b>Giới hạn 90 giây</b><input type="checkbox" id="timed"></label>'+
  '<p id="ruleInfo"></p><button class="primary" id="applyRules">Xác nhận luật</button></div>');
 const input=$('#goal'),time=$('#timed'),apply=$('#applyRules');
 time.checked=matchRules.timed;
 const show=()=>{
  const n=input.valueAsNumber;
  apply.disabled=!Hoops.validTarget(n);
  for(const b of sheet.querySelectorAll('[data-goal]'))b.setAttribute('aria-pressed',Number(b.dataset.goal)===n);
  $('#ruleInfo').textContent=apply.disabled?'Nhập số nguyên từ 1 đến 99.':
   (Teams.active?'Mỗi vòng đạt trước ':'Đạt trước ')+n+' điểm để thắng. '+(time.checked?'Hết giờ, bên dẫn điểm thắng. Nếu hòa, đấu thêm một bóng.':'Không giới hạn tổng thời gian, mỗi lượt tấn công 14 giây.')+
   (linked?' Sau khi đổi luật, cần sẵn sàng lại.':'')
 };
 input.oninput=()=>{time.checked=false;show()};
 for(const b of sheet.querySelectorAll('[data-goal]'))b.onclick=()=>{
  input.value=b.dataset.goal;time.checked=false;show()
 };
 time.onchange=show;show();
 apply.onclick=()=>{
  if(!Hoops.validTarget(input.valueAsNumber))return;
  const r=Hoops.rules({target:input.valueAsNumber,timed:time.checked});
  hide();sound('select');
  if(Teams.active)return Teams.change({rules:r});
  const changed=!rulesEqual(matchRules,r);
  matchRules=r;
  if(linked&&changed)sendSetup();else refresh();
  if(!linked)remember()
 };
 input.onkeydown=e=>{if(e.key==='Enter')apply.click()}
}
wire('#rules',openRules);
function landscape(){
 if(!navigator.maxTouchPoints||!document.fullscreenEnabled||document.fullscreenElement)return;
 document.documentElement.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{});
}
wire('#play',()=>{landscape();if(linked)toggleReady();else start()});

wire('#shootout',()=>{landscape();start('rack')});
wire('#online',()=>{if(linked)leaveRoom();else roomMenu()});
// Fetch the QR encoder only when a room can display one.
let qrLibrary;
function requestQR(){
 if(window.qrcode)return Promise.resolve(true);
 if(!qrLibrary)qrLibrary=new Promise(resolve=>{
  const script=document.createElement('script');
  script.src=$('script[data-qr]').dataset.qr;
  script.onload=script.onerror=()=>{
   if(!window.qrcode){script.remove();qrLibrary=null}
   resolve(!!window.qrcode)
  };
  document.head.appendChild(script)
 });
 return qrLibrary
}
async function drawCode(box,link,label){
 if(!await requestQR()||!box.isConnected)return;
 const qr=qrcode(0,'M');qr.addData(link);qr.make();
 box.hidden=false;
 box.innerHTML=qr.createSvgTag({cellSize:5,margin:20,scalable:true})+'<b></b>';
 box.querySelector('b').textContent=label
}
function phoneWelcome(){
 const base=new URL('.',location.href).href;
 popup('Quét QR để chơi trên điện thoại','<div id="phones"><div class="column">'+
  '<p><strong>Đấu giữa hai điện thoại</strong><br>Kết nối hai điện thoại và máy tính cùng Wi-Fi, quét mã QR bên phải để vào game.</p>'+
  '<p>Chọn Đấu bạn bè. Một người tạo phòng, người kia nhập mã phòng. Cả hai sẵn sàng để bắt đầu.</p>'+
  '<div id="wifiAddress"></div>'+
  '<button class="primary" id="wifiHost">Máy tính làm chủ phòng</button>'+
  '<button class="secondary" id="wifiHere">Vào chọn cầu thủ</button></div>'+
  '<div id="inviteQR"></div></div>');
 $('#wifiAddress').textContent=base;
 drawCode($('#inviteQR'),base,'Giữ cửa sổ khởi động mở');
 wire('#wifiHost',()=>connect(''));wire('#wifiHere',hide)
}
// Keep the public signaling library off the initial path. The local relay
// never uses it. A cancelled join must stay cancelled if loading finishes late.
// Keep the relay UI off the first-paint path on metered mobile links.
globalThis.Teams={active:false,bench:false};
let teamLibrary=null;
function requestTeams(){
 if(Teams.enter)return Promise.resolve(true);
 if(!teamLibrary)teamLibrary=new Promise(resolve=>{
  const script=document.createElement('script');
  script.src=$('script[data-room]').dataset.room;
  script.onload=script.onerror=()=>{
   if(!Teams.enter){script.remove();teamLibrary=null}
   resolve(!!Teams.enter)
  };
  document.head.appendChild(script)
 });
 return teamLibrary
}
let peerLibrary=null;
function requestPeer(){
 if(Rooms.lan||window.Peer)return Promise.resolve(true);
 if(!peerLibrary)peerLibrary=new Promise(resolve=>{
  const script=document.createElement('script');
  script.src='vendor/peerjs.min.js';script.fetchPriority='high';
  script.onload=script.onerror=()=>{
   if(!window.Peer){script.remove();peerLibrary=null}
   resolve(!!window.Peer)
  };
  document.head.appendChild(script)
 });
 return peerLibrary
}
function roomMenu(initial='',msg=''){
 requestPeer();if(location.protocol!=='file:')requestQR();
 const touch=navigator.maxTouchPoints>0;
 const numberPad=touch?'<div id="digits" aria-label="Bàn phím mã phòng">'+
   ['1','2','3','4','5','6','7','8','9','Xóa hết','0','Xóa'].map(k=>'<button type="button">'+k+'</button>').join('')+'</div>':'';
 popup(Rooms.lan?'Đấu qua Wi-Fi':'Đấu bạn bè','<div id="roomForm"><div class="column"><p id="hint"></p>'+
  '<div id="format" aria-label="Số người"><button data-size="1" aria-pressed="true">1v1</button><button data-size="3" aria-pressed="false">3v3 Đấu loại</button><button data-size="5" aria-pressed="false">5v5 Đấu loại</button></div>'+
  '<button class="primary" id="create">Tạo phòng</button><label for="number">Đã có mã phòng</label>'+
  '<input id="number" aria-label="Mã phòng 6 chữ số" inputmode="'+(touch?'none':'numeric')+'" maxlength="6" placeholder="Nhập mã 6 chữ số" autocomplete="off">'+
  '<button class="secondary" id="join">Vào phòng</button></div>'+numberPad+'</div>');
 const field=$('#number');
 const hint=Rooms.lan?'Cùng Wi-Fi, mở cùng địa chỉ và nhập mã phòng để tham gia.':
  location.protocol==='file:'?'Mở cùng phiên bản, kết nối mạng và nhập mã phòng 6 chữ số.':'Chọn thể thức để tạo phòng hoặc nhập mã để tham gia. Có thể quét QR hay chia sẻ liên kết.';
 $('#hint').textContent=msg||(initial?'Đã nhận lời mời. Chọn Vào phòng để tham gia.':hint);
 if(msg&&/Khác phiên bản|cập nhật game/.test(msg)&&!Rooms.lan){
  const refreshBuild=document.createElement('a');
  refreshBuild.textContent='Kiểm tra cập nhật';refreshBuild.href=updateLink(initial);
  $('#hint').append(' ',refreshBuild)
 }
 field.value=initial;
 const show=()=>$('#join').classList.toggle('ready',field.value.length===6);
 field.oninput=()=>{field.value=field.value.replace(/\D/g,'').slice(0,6);show()};
 field.onpaste=e=>{
  const n=e.clipboardData?.getData('text')?.trim().match(/(?:^|#room=)(\d{6})$/);
  if(n){e.preventDefault();field.value=n[1];show()}
 };
 for(const b of document.querySelectorAll('#digits button'))b.onclick=()=>{
  const k=b.textContent;
  field.value=k==='Xóa hết'?'':k==='Xóa'?field.value.slice(0,-1):(field.value+k).slice(0,6);
  sound('tap');show()
 };
 show();
 let size=1;
 for(const b of document.querySelectorAll('#format button'))b.onclick=()=>{
  size=Number(b.dataset.size);
  if(size>1)requestTeams();
  for(const el of document.querySelectorAll('#format button'))el.setAttribute('aria-pressed',el===b);
  $('#hint').textContent=size===1?hint:'Chọn đội và luân phiên đấu 1v1, người thắng ở lại sân. Chủ phòng có thể bật CPU lấp chỗ trống.'
 };
 wire('#create',()=>connect('',size));
 wire('#join',()=>{
  const n=field.value.trim();
  if(!/^\d{6}$/.test(n)){$('#hint').textContent='Nhập đúng 6 chữ số';if(!touch)field.focus();return}
  connect(n)
 });
 field.onkeydown=e=>{if(e.key==='Enter')$('#join').click()};
 if(initial)$('#join').focus()
}
let probe=0,roundtrip=0,netTimer=0;
function latencyText(){
 return roundtrip?Math.min(9999,Math.round(roundtrip))+' ms':''
}
function ping(){
 if(!linked||!conn)return;
 probe=performance.now();
 conn.send({t:'ping',probe})
}
function meterPing(stamp){
 if(stamp!==probe||!probe)return;
 const time=Math.max(1,performance.now()-probe);probe=0;
 roundtrip=roundtrip?roundtrip*.65+time*.35:time;
 const el=$('#delay');el.textContent=latencyText();
 el.dataset.level=roundtrip>220?'poor':roundtrip>100?'fair':'good'
}
function leaveRoom(msg){
 clearInterval(netTimer);probe=roundtrip=0;$('#delay').hidden=true;$('#delay').textContent='';
 conn?.close();conn=null;
 const room=seat?code:'';
 const mine=Teams.active?Teams.exit():choices[seat];
 if(savedRules)matchRules=savedRules;
 savedRules=null;
 if(linked){choices=[mine,cpuPick];if(choices[1]===choices[0])choices[1]=choices[0]?0:1}
 linked=false;seat=editSide=0;ready=[false,false];code='';
 home();if(msg)roomMenu(room,msg)
}
function invitation(){
 if(location.protocol==='file:')return code;
 if(!Rooms.lan)return updateLink(code);
 const url=new URL('./',location.href);
 url.search='';url.hash='room='+code;
 return url.href
}
async function connect(n,size=1){
 const form=$('#roomForm');
 if(form){
  if(form.inert)return;
  form.inert=true;
  const updating=await checkRelease(form,n);
  form.inert=false;
  if(updating||!form.isConnected||!modal.open)return
 }
 const localFile=location.protocol==='file:';
 code=n;seat=n?1:0;cpuPick=choices[1];
 const roomLink=invitation;
 popup(n?'Vào phòng':'Tạo phòng','<div id="waiting"><div class="column"><div id="roomCode" class="big"></div><p id="linkStatus">Đang kết nối dịch vụ phòng…</p>'+
  '<button id="copy" hidden class="primary">'+icon('copy')+(localFile?'Sao chép mã':'Sao chép lời mời')+'</button><button id="cancel" class="secondary">Hủy</button>'+
  '</div><div id="inviteQR" hidden></div></div>',()=>leaveRoom());
 wire('#cancel',()=>leaveRoom());
 wire('#copy',async()=>{
  const v=roomLink();
  try{
   if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(v);
   else{
    const field=document.createElement('input');field.readOnly=true;field.value=v;
    field.style.cssText='opacity:0;position:absolute;left:0;top:0';
    sheet.appendChild(field);field.select();field.setSelectionRange(0,v.length);
    const ok=document.execCommand('copy');field.remove();if(!ok)throw Error('copy')
   }
   if($('#copy'))$('#copy').textContent=localFile?'Đã sao chép mã phòng':'Đã sao chép lời mời'
  }catch{if($('#linkStatus'))$('#linkStatus').textContent='Không sao chép được, hãy chia sẻ mã phòng ở trên.'}
 });
 if((!Rooms.lan&&!window.Peer)||((size>1||n)&&!Teams.enter)){
  const entry=$('#waiting');
  $('#linkStatus').textContent='Đang tải module chơi mạng…';
  const loaded=await Promise.all([requestPeer(),size>1||n?requestTeams():true]);
  if(!entry.isConnected||!modal.open)return;
  if(!loaded.every(Boolean)){leaveRoom(Teams.stale?'Khác phiên bản game. Hãy cập nhật game rồi tạo phòng.':'Không tải được module chơi mạng. Kiểm tra mạng rồi tạo hoặc vào lại phòng.');return}
 }
 let handle;
 try{
  handle=Rooms.open({code:n,size,onStatus(msg,num){
   if(!$('#linkStatus'))return;
   $('#linkStatus').textContent=msg;
   if(num&&!n){
    code=num;$('#roomCode').textContent=num;$('#copy').hidden=false;
    if(!localFile)drawCode($('#inviteQR'),roomLink(),'Bạn bè quét mã để vào')
   }
  },onOpen(num,count,id){
   code=num;linked=true;editSide=seat;ready=[false,false];session=0;series=[0,0];
   savedRules=matchRules;
   if(count>1){Teams.enter(count,id);return}
   if(seat)choices=[0,choices[0]];
   hide();focusPlayer();refresh();sound('select');
   clearInterval(netTimer);netTimer=setInterval(ping,2400);queueMicrotask(ping);
   queueMicrotask(()=>{handle.send({t:'pick',id:choices[seat]});if(!seat)sendSetup()})
  },onJoin:id=>Teams.join(id),onPart:id=>Teams.part(id),onClose(msg){if(!handle||conn===handle)leaveRoom(msg)},onData:receive});
  conn=handle
 }catch{leaveRoom('Không khởi động được chế độ mạng. Hãy thử bằng trình duyệt mới.')}
}
// Commit a round only after the guest acknowledges the exact picks. A last
// moment cancellation can otherwise leave one browser on the selection screen.
let offer=null, offerNo=0;
function toggleReady(){
 if(offer)return;
 ready[seat]=!ready[seat];
 conn.send({t:'ready',on:ready[seat],id:choices[seat],rules:matchRules,stage});
 refresh();sound('tap');checkStart()
}
function checkStart(){
 if(seat||!ready.every(Boolean)||playing||offer)return;
 offer={no:++offerNo,pair:choices.slice(),session:session+1,stage,rules:matchRules,seed:newSeed()};
 $('#play').textContent='Đang đồng bộ…';
 conn.send({t:'offer',...offer})
}
function startMessage(m){
 if(seat&&m.t==='offer'&&Number.isSafeInteger(m.no)&&m.session===session+1){
  const ok=ready[1]&&Array.isArray(m.pair)&&m.pair.length===2&&m.pair.every(validId)&&
   Number.isInteger(m.seed)&&m.seed>0&&m.seed<=4294967295&&rulesEqual(m.rules,matchRules)&&m.stage===stage&&m.pair[1]===choices[1]&&Number.isInteger(m.stage)&&!!stages[m.stage];
  if(ok){offer=m;$('#play').textContent='Đang đồng bộ…'}
  conn.send({t:'ack',no:m.no,ok,session:m.session,id:choices[1],ready:ready[1]});
 }
 if(!offer||m.session!==offer.session||m.no!==offer.no)return;
 if(!seat&&m.t==='ack'){
  if(!m.ok||!ready.every(Boolean)){
   if(!m.ok){
    const changed=validId(m.id)&&m.id!==offer.pair[1];
    ready[1]=changed&&m.ready===true;
    if(changed)choices[1]=m.id
   }
   offer=null;refresh();checkStart();return
  }
  if(!conn.send({t:'start',no:offer.no,session:offer.session}))return
 }else if(!seat||m.t!=='start')return;
 roundSeed=offer.seed;choices=offer.pair;matchRules=Hoops.rules(offer.rules);session=offer.session;changeMap(offer.stage);offer=null;start()
}

const validId=v=>Number.isInteger(v)&&v>=0&&v<roster.length;
function commonMessage(m){
 if(m.t==='ping'&&Number.isFinite(m.probe)){conn.send({t:'pong',probe:m.probe});return true}
 if(m.t==='pong'){meterPing(m.probe);return true}
 if(!playing){
  if(seat&&m.t==='setup'&&Relay.validRules(m.rules)&&Number.isInteger(m.stage)&&stages[m.stage]){
   ready=[false,false];offer=null;matchRules=Hoops.rules(m.rules);changeMap(m.stage);refresh()
  }
  if((m.t==='pick'||m.t==='ready'&&rulesEqual(m.rules,matchRules)&&m.stage===stage)&&validId(m.id)){
   choices[1-seat]=m.id;ready[1-seat]=m.t==='ready'&&m.on===true;refresh();checkStart()
  }
  if(['offer','ack','start'].includes(m.t))startMessage(m);
  return true
 }
 return false
}
function scoreline(){return 'Loạt trận '+series[0]+' ∶ '+series[1]}
