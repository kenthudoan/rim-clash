// The HUD owns its text and cooldown arcs. Never replace a button under a finger.
'use strict';
const HUD=(()=>{
 const pad=$('#pad'),hud=$('#hud'),hint=$('#tip'),practice=$('#training'),signal=$('#signal'),pause=$('#pause');
 const {ceil,floor,round,min,max}=Math;
 const H=Hoops;
 const roles=['Ném','Đổi hướng','Lao rổ','Tuyệt kỹ','Nóng tay','Đánh lưng'];
 const perk=$('#talent');
 const text=(el,t)=>{t=String(t);if(el.textContent!==t)el.textContent=t};
 const prop=(el,k,v)=>{if(el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v)};
 const flag=(el,cls,on)=>{if(el.classList.contains(cls)!==!!on)el.classList.toggle(cls,!!on)};
 const show=(el,visible)=>{if(el.hidden===!!visible)el.hidden=!visible};
 pad.innerHTML=H.buttons.map((id,i)=>{
  const key=Controls.keyLabels[id],shortcuts=key+(id==='shoot'?' Space':'');
  return '<button id="'+id+'" data-key="'+key+'" aria-keyshortcuts="'+shortcuts+'" aria-label="'+roles[i]+'">'+
   '<i></i><span></span><b></b><kbd aria-hidden="true">'+key+'</kbd></button>'
 }).join('');
 const actions=H.buttons.map(id=>{
  const el=$('#'+id);
  return {el,pic:el.querySelector('i'),label:el.querySelector('span'),number:el.querySelector('b'),graphic:null}
 });
 function button(i,name,t,limit,graphic,ready=false){
  const {el,pic,label,number}=actions[i];
  if(name!==label.textContent){
   text(label,name);el.setAttribute('aria-label',name);
   el.title=el.dataset.key+(i===0?' / Space':'')+' · '+(i===5&&name==='Đánh lưng'?'Đánh lưng khi có bóng, bấm lại để thoát':name)
  }
  if(graphic!==actions[i].graphic){
   const cols=i===4?4:3;
   actions[i].graphic=graphic;
   const svg=typeof graphic==='string';
   flag(pic,'iconOnly',svg);
   // Keep a legible vector icon until the corresponding art really decodes.
   pic.innerHTML=icon(svg?graphic:['shoot','evade','drive','dunk','bolt'][i]);
   if(!svg){
    const fallback=pic.firstChild;
    controlPicture(i===4?graphic>=12?'heat':'ultimate':'skills').then(ok=>{
     if(ok&&fallback.parentNode===pic)fallback.remove()
    })
   }
   if(i===4)flag(pic,'extra',graphic>=12);
   if(!svg)prop(pic,'--pos',i===4?heatPosition(graphic):100*(graphic%cols)/(cols-1)+'% '+floor(graphic/cols)*50+'%')
  }
  flag(el,'locked',t>0);flag(el,'charged',ready);
  if(t>0){
   prop(el,'--cd',min(100,round(t/limit*100))+'%');
   text(number,i===4?floor(100-t)+'%':t>60?ceil(t/60):(ceil(t/6)*.1).toFixed(1))
  }else text(number,'')
 }
 let teams,left,right,clock,shot,slot,balls,rackInfo;
 // The CSS grid owns all positions. Only select a fallback when the actual
 // intrinsic clock + controls + readable player card cannot share the safe row.
 // Sizes are layout coordinates even when the entire court is rotated.
 let practiceHud=null,practiceClock=null;
 function fitPractice(){
  if(!practiceHud||game.hidden||practice.hidden)return;
  const width=practiceHud.clientWidth;
  if(!width)return;
  const playerMin=ceil(min(220,max(94,width*.19)));
  prop(practiceHud,'--player-min',playerMin+'px');
  const gap=parseFloat(getComputedStyle(practiceHud).columnGap)||0;
  const required=playerMin+practiceClock.offsetWidth+practice.offsetWidth+2*gap+1;
  flag(practiceHud,'stacked',!practiceHud.classList.contains('spar')&&required>width)
 }
 const practiceObserver=new ResizeObserver(fitPractice);
 window.addEventListener('resize',fitPractice);
 function init(s){
  practiceObserver.disconnect();
  // Keep the same interactive nodes when switching between game modes.
  if(hud.contains(pause))game.append(pause);
  if(hud.contains(practice))game.append(practice,perk);
  practiceHud=practiceClock=null;
  game.dataset.mode=s.mode;flag(game,'lesson',false);
  const team=(p,i)=>'<div class="team '+(i?'right':'')+'"><img alt="" src="'+mediaUrl('h'+p.id)+'"><div>'+
   '<div class="who"><i>'+(Teams.active&&(Teams.bench||i!==seat)?i?'Tím':'Đỏ':i===seat?'Tôi':linked?'Bạn':s.mode==='gym'?'Đối tác tập':'CPU')+'</i><b>'+roster[p.id].title+'</b></div>'+
   '<div class="energy"><i></i></div><div class="fuel"><em>'+icon('bolt')+'<span>Bứt tốc</span></em>'+
   '<div><i></i></div><b>100</b></div><small></small></div></div>';
  const rightSide=s.mode==='rack'?'<div class="soloPanel"><b></b><div class="rackline">'+
   '<i></i>'.repeat(5)+'</div></div>':team(s.p[1],1);
  const scoreMarkup='<div id="score"><strong></strong><div><b id="time"></b><span id="shotclock"></span></div><strong></strong></div>';
  const leftSide=team(s.p[0],0);
  hud.innerHTML=s.mode==='gym'?'<div id="practiceHud">'+leftSide+'<div id="practiceClock">'+scoreMarkup+'</div>'+rightSide+'</div>':leftSide+scoreMarkup+rightSide;
  teams=Array.from(hud.querySelectorAll('.team'),el=>({el,info:el.querySelector('small'),energy:el.querySelector('.energy i'),
   bar:el.querySelector('.fuel'),fuel:el.querySelector('.fuel i'),fuelText:el.querySelector('.fuel span'),count:el.querySelector('.fuel b')}));
  [left,right]=hud.querySelectorAll('#score strong');
  clock=$('#time');shot=$('#shotclock');slot=$('#score');
  if(s.mode!=='gym')slot.appendChild(pause);
  balls=hud.querySelectorAll('.rackline i');rackInfo=hud.querySelector('.soloPanel b');
  show(practice,s.mode==='gym');
  show($('#delay'),linked);
  show(signal,false);show(perk,false);
  text(hint,'');
  if(s.mode==='gym'){
   practiceHud=$('#practiceHud');practiceClock=$('#practiceClock');
   practiceClock.prepend(pause);
   practiceClock.insertAdjacentHTML('beforeend','<button id="lab" title="Bài tập chuyên sâu" aria-label="Bài tập chuyên sâu">Bài tập</button>');
   practiceHud.append(practice,perk);
   wire('#lab',lessonMenu);
   const label='<span class="hudLong" aria-hidden="true"></span><span class="hudShort" aria-hidden="true"></span>';
   practice.innerHTML='<button id="nextSpot">'+label+'</button><button id="partner">'+label+'</button><button id="repeat">Làm lại</button>';
   wire('#nextSpot',()=>gymOptions.lesson?lessonMenu():train({spot:(gymOptions.spot+1)%spots.length}));
   wire('#partner',()=>train(gymOptions.lesson?{lesson:0}:{partner:(gymOptions.partner+1)%3}));
   wire('#repeat',()=>train({}));
   practiceLabel(s);
   for(const el of [practiceHud,practiceClock,practice])practiceObserver.observe(el);
   document.fonts.ready.then(fitPractice)
  }
 }
 function practiceLabel(s){
  // Use the simulation's effective practice state, not the pre-normalized
  // menu options: lessons can select their own attacking/defending partner.
  const g=s.gym,n=g.lesson;
  const label=(id,full,long,short,arrow=true)=>{
   const el=$('#'+id),suffix=arrow?' ›':'';
   text(el.querySelector('.hudLong'),long+suffix);
   text(el.querySelector('.hudShort'),short+suffix);
   el.title=full;el.setAttribute('aria-label',full)
  };
  const compactSpots=['3đ giữa','Tầm trung','Úp rổ','Lên rổ','3đ góc','3đ xa'];
  const compactLessons=['Tập tự do','Thoát cướp','Đánh lưng','Truy cản','Cản 3đ'];
  label('nextSpot',n?lessons[n][0]:spots[g.spot],n?lessons[n][0]:shortSpots[g.spot],n?compactLessons[n]:compactSpots[g.spot]);
  const partner=['Không đối tác','Tập công','Tập thủ'][g.partner];
  label('partner',n?'Tập tự do':partner,n?'Tập tự do':partner,n?'Tập tự do':g.partner?partner:'Tập đơn',!n);
  for(let i=0;i<teams.length;i++)show(teams[i].el,H.active(s,i));
  flag(practiceHud,'spar',H.active(s,1));
  flag(game,'lesson',n);
  fitPractice()
 }
 function updateTeams(s){
  const rack=s.mode==='rack',gym=s.mode==='gym',duel=s.mode==='duel';
  for(let i=0;i<teams.length;i++){
   const {el,info,energy}=teams[i],p=s.p[i],on=s.owner===i;
   show(el,H.active(s,i));
   const value=rack?s.rack.index/25:p.hot?min(1,p.hot/540):p.energy/100;
   const w='scaleX('+value.toFixed(3)+')';
   if(teams[i].last!==w){energy.style.transform=w;teams[i].last=w}
   flag(el,'hot',p.hot);flag(el,'ready',p.energy>=100);flag(el,'possession',on&&!rack);
   if(!rack){
    const {bar,fuel,fuelText,count}=teams[i],n=min(100,ceil(p.stamina));
    if(teams[i].gauge!==n){
     fuel.style.transform='scaleX('+(n*.01).toFixed(2)+')';
     text(count,n);teams[i].gauge=n
    }
    const running=p.sprinting;
    text(fuelText,p.tired?'Hồi sức':p.post?'Quay lưng'+(i===seat?' '+ceil(p.post/60)+'s':''):p.chase&&running?'Truy cản':'Bứt tốc');
    flag(bar,'spent',p.tired);flag(bar,'low',!p.tired&&n<25);flag(bar,'running',running&&!p.tired);flag(bar,'back',p.post)
   }
   const label=p.hot?'Nóng tay '+ceil(p.hot/60)+'s':p.energy>=100?'Nóng tay sẵn sàng':'Năng lượng '+floor(p.energy)+'%';
   const who=on?(i?'Rổ trái':'Rổ phải'):s.owner<0?'':'Phòng thủ';
   text(info,p.exposed>0?'Mất thăng bằng':p.post&&p.pressure>5?'Áp lực đánh lưng '+ceil(p.pressure)+'%':rack?'Trúng '+s.stats[0].made+' / '+s.stats[0].shots:(who?who+' · ':'')+label)
  }
  const sec=ceil(s.time/60);
  text(left,s.score[0]);text(right,rack?30:s.score[1]);
  text(clock,gym?'Tập':s.extra?'Hiệp phụ':duel&&!s.timed?s.target+' điểm':floor(sec/60)+':'+String(sec%60).padStart(2,'0'));
  flag(clock,'urgent',!gym&&(!duel||s.timed)&&!s.extra&&sec<=10);
  flag(shot,'urgent',duel&&s.owner>=0&&s.shotClock<=240);
  if(duel){
   text(shot,s.extra?'Bóng kế quyết định':s.owner<0?'Đạt trước '+s.target+' điểm':(s.shotClock<=240?(ceil(s.shotClock/6)/10).toFixed(1):ceil(s.shotClock/60))+'s công')
  }else if(gym){
   text(shot,s.gym.lesson?s.gym.passes+' / '+s.gym.tries+' Đạt':s.stats[0].made+' / '+s.stats[0].shots+' Trúng')
  }else{
   const n=min(24,max(0,s.rack.index-(s.phase==='next'||s.phase==='over'?1:0)));
   text(shot,'Bóng '+(n+1)+' / 25');
   const spot=floor(n/5);
   text(rackInfo,['Góc trái','Cánh trái','Chính diện','Cánh phải','Góc phải'][spot]+' · '+(spot+1)+' / 5');
   balls.forEach((el,i)=>{
    const j=spot*5+i,hit=s.rack.marks[j];
    flag(el,'made',hit>0);flag(el,'miss',hit===0);flag(el,'live',j===n&&hit==null)
   })
  }
 }
 function updateActions(s,meter,age){
  const p=s.p[seat],player=roster[p.id],b=s.ball;
  const own=s.owner===seat,rack=s.mode==='rack',loose=s.owner<0;
  const rebound=loose&&(b.mode==='free'||b.mode==='roll'||b.last===seat||b.vz<=0||b.age>15);
  const fence=own&&H.wall(s,p);
  const ready=H.canDunk(p)&&!fence,close=H.rimDistance(p)<186;
  const q=s.p[1-seat],jam=!own&&!loose&&q.act?.kind==='dunk'&&q.act.t<q.act.contact-3;
  const pursuit=jam&&(p.chase>0||(q.x-p.x)*Motion.direction(q.side)>7);
  const post=own&&p.post>0,hook=post&&close&&(player.kg>=103||player.footwork==='post');
  const tired=p.tired||p.stamina<H.FUEL.drive;
  const contact=own&&H.active(s,1-seat)&&Motion.distance(p,q.x,q.y,1.66)<139;
  const move=own?player.off:player.def;
  const cool=own?p.cd[3]:p.cd[4];
  const fake=own&&p.act?.kind==='shot'&&!p.act.released&&p.z<=0;
  const slam=own&&(ready||close&&(player.dunk<65||!H.fit(p,H.FUEL.dunk)||fence));
  const name=own?(post?hook?'Móc bóng':'Xoay ném':close&&!rack?'Lên rổ':'Ném'):rebound?'Rebound':pursuit?'Truy cản':'Chắn bóng';
  button(0,rack?'Ném':name,own||rack?0:p.jumpCd,48,rack||own?3:rebound?'atk':4);
  if(!rack){
   button(1,own?(fake?'Giả ném':post?'Xoay người':contact?'Thoát kèm':'Đổi hướng'):loose?'Box-out':'Kèm',own?p.cd[0]:0,67,own?1:'block');
   button(2,own?(ready?'Úp rổ':slam?'Lên rổ':'Lao rổ'):loose?(b.last===seat?'Úp bồi':'Bắt bóng'):'Cướp bóng',
    own?(slam?0:p.cd[1]):loose?p.jumpCd:p.cd[2],70,own||loose?2:5,own&&ready&&s.phase==='play');
   button(3,'Tuyệt kỹ',cool,move.cd*60,own?(player.id===0||player.id===10?6:Signatures.slams[move.style]?8:player.id===1||player.id===11?7:0):Signatures.defense.cut[move.style]?5:4);
   button(4,p.hot?ceil(p.hot/60)+' giây':'Nóng tay',p.hot?0:100-p.energy,100,player.id,p.hot||p.energy>=100);
   button(5,post?'Quay mặt':'Đánh lưng',own?p.postCd:0,42,'post',post);
   const pivot=actions[5].el;
   flag(pivot,'inactive',!own);flag(pivot,'active',post);
   if(pivot.disabled===own)pivot.disabled=!own;
   if(pivot.getAttribute('aria-pressed')!==String(post))pivot.setAttribute('aria-pressed',String(post));
   flag(actions[0].el,'pursuit',jam&&!p.jumpCd);
   flag(actions[1].el,'dry',own&&!fake&&!H.fit(p,post?H.FUEL.spin:H.FUEL.cross));
   flag(actions[2].el,'dry',own&&!slam&&tired);
   flag(pivot,'dry',!post&&!H.fit(p,H.FUEL.post));
   const cost=own?H.skillCost(p):0;
   flag(actions[3].el,'dry',cost>0&&!H.fit(p,cost)&&!close);
   flag(game,'empty',p.tired);
   flag(game,'posting',post);
  }
  for(const i of [0,3]){
   const a=actions[i].el,charging=meter&&meter.key===a.id;
   const fill=charging?Motion.clamp(age==null||meter.auto?meter.progress:age/meter.limit):0;
   const ideal=charging&&!meter.auto&&fill>=meter.lo&&fill<=meter.hi;
   if(ideal&&!a.classList.contains('ideal'))pulse(10);
   flag(a,'charging',charging);flag(a,'ideal',ideal);
   if(charging){
    prop(a,'--fill',round(fill*100)+'%');
    prop(a,'--lo',round(meter.lo*100)+'%');prop(a,'--hi',round(meter.hi*100)+'%')
   }
  }
 }
 function coaching(s){
  const g=s.gym,n=s.frame-g.begin,[p,q]=s.p;
  const keys=game.classList.contains('keyboard');
  const cue=(pc,touch)=>keys?pc:touch;
  if(g.result)return g.result;
  if(g.lesson===1){
   if(n<45)return 'Đợi đối tác thò tay cướp bóng';
   if(p.post)return cue('Đã che bóng · K xoay người','Đã che bóng · Chạm Xoay người');
   if(g.escape)return 'Tạo khoảng cách, giữ bóng';
   return cue('Bấm L che bóng hoặc K thoát kèm','Chạm Đánh lưng hoặc Đổi hướng để thoát')
  }
  if(g.lesson===2){
   if(p.act?.kind==='shot'||s.owner<0)return '';
   if(g.spin)return cue('Bấm J ném hoặc U lao rổ','Ném hoặc lao rổ ghi điểm');
   if(p.post)return cue('D tiến lên · J ném / K xoay','Đánh lưng sang phải, xoay ném hoặc xoay người');
   return cue('Bấm L đánh lưng che bóng','Chạm Đánh lưng để che bóng')
  }
  if(p.act?.kind==='block'||s.owner<0)return '';
  if(g.lesson===3){
   if(q.act)return cue('Bấm J truy cản!','Chạm Chắn ngay!');
   if(roster[q.id].cm-roster[p.id].cm>22&&n<=52)return 'Đối thủ cao hơn · Bật sớm khi họ gom bóng';
   if(n<=42)return 'Chuẩn bị truy cản rổ trái ←';
   return cue('Giữ Shift + A để truy cản','Đẩy cần hết sang trái để truy cản')
  }
  if(q.act)return cue('Giữ K hoặc bấm J chắn','Tiếp tục kèm hoặc chạm Chắn');
  return cue('Giữ K áp sát người ném','Giữ Kèm để áp sát người ném')
 }
 function assist(s,meter){
  if(s.mode==='gym'&&s.gym.lesson&&prefs.assist)return coaching(s);
  if(!prefs.assist||s.phase!=='play'||meter)return '';
  const p=s.p[seat],u=roster[p.id],own=s.owner===seat;
  const keys=game.classList.contains('keyboard'),q=s.p[1-seat];
  const cue=(pc,touch)=>keys?pc:touch;
  if(s.mode==='rack')return s.owner<0?'':s.rack.index%5===4?'Bóng thưởng · Trúng được 2 điểm':cue('Giữ J hoặc Space, thả ở vùng xanh','Giữ Ném, thả ở vùng xanh');
  if(s.owner<0){
   if(H.protection(s.ball))return 'Bóng được bảo vệ · Đợi bật vành mới tranh';
   if(s.mode==='gym'&&!s.gym.free||s.ball.mode!=='free')return '';
   return s.ball.last===seat?cue('Giữ K box-out, U úp bồi gần rổ','Giữ Box-out, chạm Úp bồi gần rổ'):cue('K Box-out, J bắt rebound','Giữ Box-out, chạm Rebound để bật')
  }
  if(p.act)return '';
  if(!own&&q.act?.kind==='dunk'&&q.act.t<q.act.contact-3&&!p.jumpCd)return cue('Bấm J chắn ngay!','Bật chắn ngay!');
  if(own&&s.mode==='duel'&&s.shotClock<=168)return 'Sắp hết giờ, ném ngay';
  if(own&&p.post){
   if(p.pressure>=56)return cue('Sắp mất thăng bằng · J ném / L thoát','Sắp mất thăng bằng, ném hoặc thoát đánh lưng');
   const hook=H.rimDistance(p)<186&&(u.kg>=103||u.footwork==='post');
   return cue('K Xoay người · J '+(hook?'Móc bóng':'Xoay người bật ném'),'Chạm Xoay người để thoát · '+(hook?'Móc bóng':'Xoay ném')+' để ném')
  }
  if(own&&H.wall(s,p))return cue('Đường bị chặn · K thoát / L đánh lưng','Đường bị chặn, chạm Đổi hướng hoặc Đánh lưng');
  if(own&&q.act?.kind==='steal'&&H.active(s,q.side))return cue('K Thoát kèm · L che bóng','Chạm Thoát kèm hoặc Đánh lưng che bóng');
  if(p.tired)return 'Cạn thể lực, hồi tới vạch mới bứt tốc được';
  if(!own&&(q.x-p.x)*Motion.direction(q.side)>41)return p.guard&&p.chase?
   cue('Đang truy cản · Đợi gom bóng, bấm J','Đang truy cản · Đợi gom bóng rồi chắn'):cue('Giữ K để truy cản · J chắn','Giữ Kèm để truy cản, chạm Chắn');
  if(s.mode==='gym'&&p.fresh>12)return own?'Tuyệt kỹ · '+u.off.label:'Tuyệt kỹ · '+u.def.label;
  if(!p.hot&&p.energy>=100&&s.mode!=='gym')return cue('Bấm O · ','Chạm Nóng tay · ')+u.heat.label;
  if(!own&&p.stance>=7&&H.wall(s,q))return cue('Chặn đường · Canh lúc gom bóng rồi bấm J','Chặn đường, đợi gom bóng rồi chắn');
  if(!own)return q.post?cue('Giữ K chặn đánh lưng · J chắn','Giữ Kèm để chặn đánh lưng'):p.fresh||s.frame<335||s.period<3?cue('Giữ K kèm, J chắn','Giữ Kèm, đợi ném rồi chắn'):'';
  if(H.canDunk(p))return cue('Đã vào tầm úp rổ · Bấm U','Đã vào tầm úp rổ, chạm Úp rổ');
  if(s.mode==='duel'&&s.shotClock<=210)return 'Sắp hết giờ, ném ngay';
  if(s.period<3&&s.frame<680||s.mode==='gym')return cue('Giữ J hoặc Space, thả ở vùng xanh','Giữ Ném, thả ở vùng xanh');
  return ''
 }
 function update(s,age,lag){
  const meter=H.meter(s,seat);
  updateTeams(s);if(!Teams.bench)updateActions(s,meter,age);
  const me=s.p[seat];
  const spark=!Teams.bench&&prefs.assist&&s.phase==='play'&&s.mode!=='rack'&&me.trait>0;
  show(perk,spark);
  if(spark)text(perk,'✦  '+roster[me.id].passive);
  const result=s.release;
  const timed=s.phase==='play'&&s.owner<0&&result?.side===seat&&s.frame-result.frame<67&&!s.ball.blocked;
  flag(hint,'timed',timed);
  flag(hint,'cleared',s.mode==='gym'&&s.gym.lesson&&s.gym.success);
  flag(hint,'perfect',timed&&result.perfect);
  text(hint,Teams.bench?'':timed?result.mark+' · '+result.space:assist(s,meter));
  flag(game,'not-ready',countdown>0||paused||ended);
  const stalled=linked&&lag>700&&!ended;
  show(signal,stalled);
  if(stalled)text(signal,'Đang chờ mạng đối phương…')
 }
 return {init,update,practiceLabel}
})();
