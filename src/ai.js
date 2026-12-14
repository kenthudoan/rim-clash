// Decisions use the score, spacing and visible motion. No access to a future
// release or to a human's input. Each possession gets its own reproducible reads.
(() => {
 'use strict';
 const H=Hoops, P=Players, C=Court, M=Motion;
 const {abs,sign,sin,max,min,hypot,round,imul}=Math;
 const {direction:dir,distance,clamp}=M;
 function vary(n){
  n=imul(n^(n>>>16),0x7feb352d);
  n=imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296
 }
 const outsideRate=[.14,.19,.82,.06,.5,.19,.025,.85,.36,.02,.13,.31,.17,.87,.02,.005,.17,.49,.52,.71,.14,.59,.17,.005,.01,.02,.42,.21,.63,.13,.37,.13,.17,.31,.39,.42,.05,.28,.59];
 const finishingRate=[.78,.2,.28,.26,.52,.34,.84,.33,.25,.78,.87,.18,.47,.21,.58,.98,.47,.34,.28,.48,.42,.14,.72,.97,.48,.31,.11,.92,.19,.81,.14,.81,.88,.66,.55,.33,.91,.23,.23];
 // Predictable repetitions keep the drill teachable. The opponent sends
 // ordinary controls, so a player can win or lose through normal mechanics.
 function partner(s){
  const g=s.gym,t=s.frame-g.begin,p=s.p[1],a=p.act;
  if(g.lesson===1)return t===69?{rush:true}:t<69?{burst:true}:{};
  if(g.lesson===2)return {burst:true};
  if(a?.kind==='shot')return {shoot:a.t<a.center+(g.lesson===4?4:-1)};
  if(a||s.owner!==1)return {};
  if(g.lesson===4)return {shoot:t>=67};
  if(t<43)return {};
  if(H.canDunk(p))return {rush:true};
  if(H.rimDistance(p)<151||t>=143)return {shoot:true};
  return {x:-1}
 }
 function cpu(s,i=1,level=1){
  if(s.phase!=='play'||!H.active(s,i)||s.mode==='rack')return {};
  if(s.mode==='gym'&&s.gym.lesson&&i===1)return partner(s);
  const p=s.p[i],q=s.p[1-i],b=s.ball,u=P[p.id],a=p.act,d=q.act;
  const heat=p.energy>=100&&s.mode!=='gym';
  const l=clamp(level|0,0,2),normal=l===1,hard=l===2;
  const seed=s.serial*31771+i*367+u.id*117+s.seed;
  const pick=v=>vary(seed+v);
  const stride=(x,y,pace=1)=>{
   const dx=x-p.x,dy=(y-p.y)*1.08;
   const k=pace/max(27,hypot(dx,dy));
   return {x:dx*k,y:dy*k,heat}
  };
  const rim=C.rim[i],front=dir(i),gap=distance(p,q.x,q.y,1.38);
  if(a?.kind==='shot'&&!a.released){
   if(a.t<=2&&!a.special&&gap<117&&l&&pick(12)<.24&&!p.cd[0])return {burst:true};
   const late=pick(17)>.5?1:-1;
   // Time familiar shots better. This changes only the CPU's release,
   // leaving the actual timing window identical for both seats.
   const range=H.rimDistance(p);
   const rhythm=([1,3,5,8,37].includes(u.id)&&range<470)||
     (u.id===7&&Math.abs(p.y)>165)||([16,31,33,34].includes(u.id)&&range<343)||
     u.id===14&&range<278;
   const precision=l&&rhythm?(a.special?.828:.886):1;
   const arc=M.value(p)===3;
   const pace=arc?(l===0?11.8:normal?6.9:5.5)*(u.three>=88?.65:.83):l===0?16:normal?10.85:8.85;
   const error=round((pick(93)**.92)*pace*precision)*late;
   return {[a.key]:a.t<max(a.delay+11,a.center+error-1)}
  }
  if(a)return {};
  if(s.owner===-1){
   const remaining=b.life-b.age;
   const off=b.last===i;
   const target=b.mode==='free';
   const bounceX=target?clamp(b.x+b.vx*10,100,C.width-100):C.rim[b.last]-dir(b.last)*(off?75:138);
   const bounceY=target?b.y+b.vy*10:(off?-32:41);
   const close=distance(p,b.x,b.y,1.38)<154;
   const canJump=!p.jumpCd&&target&&close&&b.z>109;
   return {...stride(bounceX,bounceY,.77+.103*l),[off?'rush':'shoot']:!!canJump,burst:!canJump&&gap<106}
  }
  const spent=s.mode==='gym'?s.frame-(s.gym.begin||0):C.clock-s.shotClock;
  const ready=!p.cd[s.owner===i?3:4],roll=pick(2);
  const lane=(pick(3)<.5?1:-1);
  if(s.owner===i){
   const rimDist=H.rimDistance(p),rating=H.rating(s,p);
   // Decisions are made from the selected player's strengths. The tendency is
   // a game parameter, not a real-world shot-frequency statistic.
   const outside=outsideRate[u.id],postGame=[3,8,14,15,20,21,24,25,26,37].includes(u.id);
   const fadePost=[1,11,12].includes(u.id)&&pick(84)<(u.id===1?.6:.36);
   const mismatch=u.kg-P[q.id].kg>=15&&u.cm-P[q.id].cm>=5;
   const lowBlock=pick(36)<(u.id===15?.76:u.id===14||u.id===37?.54:postGame&&mismatch?.39:0);
   const pullUp=[13,16,28,30].includes(u.id);
   const paintMove=[5,14,16,20,24,28,30,31,34].includes(u.id);
   const urgent=s.shotClock<74||s.time<91&&!s.extra;
   const wait=round((l===0?57:normal?36:26)+pick(7)*36);
   const trailing=s.score[1-i]-s.score[i]>=3;
   const space=rating.shade<.23;
   const skill=ready&&(p.stamina>=50||H.shootingSkills.includes(u.off.style))&&(pick(5)<(u.id===36?.46:.63)||hard);
   const inRange=H.canDunk(p);
   if(s.mode==='duel'&&rimDist>705&&!urgent){
    const escape=gap<140&&p.stamina>32&&!p.cd[0];
    if(escape)return {burst:true,x:front,y:sign(p.y-q.y)||lane};
    return {...stride(rim-front*390,lane*(gap<260?131:57)),sprint:p.stamina>56}
   }
   // A shooting drill is repeatable. The selected spot, including layup and
   // block practice, should not drift away from the basket.
   if(s.mode==='gym'&&s.gym.partner===2&&!s.gym.free&&s.serial===s.gym.serve){
    if(spent<55)return {};
    if(s.gym.spot===2)return {rush:true};
    return {shoot:true}
   }
   const insideOption=[16,30,33,34].includes(u.id)&&s.mode==='duel'&&pick(58)<.57;
   const cleared=spent>105&&gap<151&&rating.shade>.36;
   const shotGoal=(roll<outside&&!insideOption&&!lowBlock&&!cleared)||
    (trailing&&s.time<660&&!s.extra&&u.three>=72);
   // Once a close-out denies a second look, take the lane or the elbow
   // before the handler backs out beyond a usable three-point range.
   if(!urgent&&s.mode==='duel'&&shotGoal&&!p.post&&spent>110&&gap>178&&rating.worth===3&&
      rating.d<582&&u.three>=89&&p.stamina>27)return p.drive>.19?{heat}:{shoot:true,heat};
   if(!urgent&&s.mode==='duel'&&!p.post&&roll<outside&&!lowBlock&&spent>110&&rating.worth===3&&spent<330&&
      (cleared||rating.d>574||p.stamina<27)){
    if(gap<144&&spent<220&&H.fit(p,H.FUEL.cross)&&!p.cd[0])return {burst:true,x:front,y:-lane};
    return {...stride(rim-front*267,-lane*63),sprint:p.stamina>42}
   }
   if(!urgent&&s.mode==='duel'&&roll<outside&&!lowBlock&&spent>115&&rating.worth===2&&rimDist<401&&!p.post){
    if(rimDist>255&&rating.shade>.45&&spent<195)return stride(rim-front*192,lane*74);
    return {shoot:true,heat}
   }
   const attack=finishingRate[u.id];
   const post=!shotGoal&&(fadePost||lowBlock||pick(13)>attack||postGame&&pick(36)<.26);
   const rush=!post&&!shotGoal;
   const early=[2,13,17,28].includes(u.id)&&shotGoal&&pick(19)<(u.id===13?.28:.64)&&spent>=(hard?8:normal?14:30)&&gap>147&&rating.worth===3&&rating.d<666;
   if(early)return ready&&u.id!==28?{skill:true,heat}:{shoot:true,heat};
   const swiping=d?.kind==='steal'&&d.t>=(hard?6:normal?14:19);
   if(p.post){
    const age=180-p.post;
    if(lowBlock&&rimDist<186&&age>14&&p.pressure<60)return {shoot:true,y:lane,heat};
    if(lowBlock&&mismatch&&rimDist>=186&&age<65&&p.pressure<52&&!swiping&&!urgent&&p.stamina>20)
     return {x:front,y:-sign(p.y)*.13,heat};
    if((p.pressure>49||(swiping&&age>=3)||(age>21&&pick(61)<(fadePost?.14:u.id===24?.48:.29)))&&p.stamina>=H.FUEL.spin&&!p.cd[0])return {burst:true,x:front*.7,y:-lane};
    if(age>(lowBlock&&mismatch?49:lowBlock?37:22)+pick(29)*19||p.stamina<12||urgent||rimDist<125)return {shoot:true,y:lane,heat};
    return {x:front,y:lane*.15,heat}
   }
   if(!urgent&&!p.shield&&swiping&&gap<145&&pick(77)<(hard?.57:normal?.33:.11)){
    if(!p.cd[0]&&H.fit(p,H.FUEL.cross))return {burst:true,x:front*.78,y:-lane};
    if(!p.postCd&&H.fit(p,16))return {post:true}
   }
   // Set up off the catch before backing out. Starting the same footwork
   // from outside the arc would add a second retreat to the signature.
   const stepper=u.id===19||u.id===38;
   if(!urgent&&shotGoal&&rating.worth===3&&rating.d<579&&spent>45&&gap>154&&p.drive>.19&&!stepper&&u.id!==7)
    return {heat};
   const sideStep=skill&&(u.id===4||u.id===8);
   if(s.mode==='duel'&&!urgent&&shotGoal&&spent<117&&(stepper||sideStep)){
    const back=p.retreat||p.turn;
    if(back&&rating.worth===3&&rating.d<622){
     if(p.drive>.19&&gap>132)return {heat};
     return {shoot:true,heat}
    }
    if(!back&&rimDist>270&&p.stamina>18){
     const shift=abs(p.y)>32?-sign(p.y):lane;
     const foot=skill&&(!stepper||pick(63)>.27)?Signatures.shooting(p,u.off.style,rating.worth,shift):null;
     const goal=u.id===19?532:u.id===38?541:559;
     if(foot){
      const look=hypot(abs(rim-p.x)-foot.reach,(p.y+foot.lane)*2.14);
      if(look>=C.line+2&&look<=goal+23&&spent>18)return {skill:true,y:shift,heat}
     }
     const cross=stepper&&!p.cd[0]&&H.fit(p,H.FUEL.cross);
     if(!foot&&cross&&rimDist<340&&spent>20)return {burst:true,x:-front,y:shift*.62,heat};
     if(foot||cross){
      const approach=goal+(foot?.reach??-183)-36;
      const depth=u.id===38?67:u.id===4?83:25;
      return {...stride(rim-front*approach,lane*depth,u.id===38?.77:1),sprint:u.id===19&&spent<20&&p.stamina>56}
     }
    }
   }
   if(s.mode==='duel'&&!urgent&&!shotGoal&&spent<99&&skill){
    // Get past the first defender before the floater, or curl back towards
    // the elbow for the pull-up instead of drifting into a corner three.
    if((u.id===30&&pick(45)<.72)||(u.id===28&&pick(45)<.57)){
     const snake=u.id===30;
     if(rimDist<=(snake?385:332)&&spent>22)return {skill:true,y:-sign(p.y)||lane,heat};
     if(rimDist>268)return {...stride(rim-front*235,lane*(snake?114:68)),sprint:!snake&&p.stamina>54}
    }
   }
   // Fade from the elbow, take bigger defenders to the low block, or turn
   // a clear lane into a transition drive. Only visible body positions count.
   if(!urgent&&lowBlock&&!shotGoal&&s.mode==='duel'&&spent<300&&!p.postCd&&!p.turn&&p.stamina>32&&rimDist<520){
    if(gap<148&&rimDist<263)return {post:true};
    if(gap<110&&rimDist<301&&H.wall(s,p))return {post:true};
    if(rimDist>174)return stride(rim-front*112,lane*37)
   }
   if(!urgent&&!shotGoal&&s.mode!=='gym'&&spent<145&&p.stamina>43&&gap<165&&!p.postCd&&!p.turn){
    if(fadePost&&rimDist<339&&rimDist>200&&rating.worth===2&&spent>min(wait,40))return {post:true};
    if(lowBlock&&rimDist<266&&spent>35)return {post:true}
   }
   if(!urgent&&!shotGoal&&postGame&&!lowBlock&&rimDist<343&&gap<157&&spent>wait&&spent<165
     &&(post||pick(36)<.38)&&!p.postCd&&p.stamina>43&&!p.turn&&s.mode!=='gym')return {post:true};
   const angle=lane*(u.id===7?231:89+pick(15)*37);
   const aim=shotGoal?rim-front*(u.id===7?174:u.id===13?495:444):post?rim-front*(lowBlock?128:fadePost?245:postGame?221+pick(8)*91:293+pick(8)*44):rim-front*105;
   const pathY=shotGoal?angle:post?lane*(lowBlock?32:fadePost?54:84):lane*(rimDist>326?95:14);
   // Vary rhythm and side without inspecting the other player's next input.
   if(!urgent&&spent<125){
    if(rush&&(u.id===0||u.id===10)&&p.burst&&rimDist>392&&gap>127&&p.stamina>62){
     return {...stride(rim-front*136,lane*42),sprint:true}
    }
    if(shotGoal&&u.id===7&&spent<102){
     if(abs(p.y)<202&&p.stamina>27)return {...stride(rim-front*226,lane*231),sprint:gap<172};
     if(abs(p.y)>=202&&rating.d<586){
      if(p.drive>.19&&gap>135)return {heat};
      if(skill&&gap<157)return {skill:true,y:sign(p.y),heat};
      if(rating.worth===3&&(space||gap>123))return {shoot:true,heat}
     }
    }
    if(shotGoal&&u.id===13&&rating.worth===3&&rating.d<670&&!p.turn&&pick(19)>=.28){
     if(spent<21&&p.stamina>55)return {...stride(rim-front*531,lane*121),sprint:true};
     if(p.brake&&rating.shade<.35)return {shoot:true,heat}
    }
    if(!shotGoal&&pullUp&&u.id!==13&&rimDist>359&&p.stamina>51&&spent<44&&pick(55)<.66){
     return {...stride(rim-front*232,lane*74),sprint:true}
    }
    if(!shotGoal&&pullUp&&p.brake&&rimDist<376&&rating.worth===2&&rating.shade<.42&&gap>91)return {shoot:true,heat};
    if(!shotGoal&&u.id===34&&p.turn&&rimDist<368){
     if(skill)return {skill:true,y:-lane,heat};
     if(rimDist<180)return {shoot:true,heat};
     return {...stride(rim-front*82,lane*33),sprint:p.stamina>37}
    }
   }
   const guard=[5,16,31,33,34].includes(u.id);
   if(!shotGoal&&guard&&p.turn&&rimDist<360&&rating.worth===2&&skill&&[5,16,33].includes(u.id))return {skill:true,y:-lane};
   if(spent>wait&&guard&&!shotGoal&&rimDist<389&&gap<177&&!p.cd[0]&&abs(p.y)<155&&!p.turn){
    return {burst:true,x:front*.36,y:sign(p.y-q.y)||lane}
   }
   let go=stride(aim,pathY,.78+l*.108);
   if(post&&abs(p.y)>118&&gap<166)go=stride(aim,-lane*57,1);
   // Feed post scorers before they drift outside, and let guards
   // flow straight from a change of direction into a pull-up.
   if(spent>wait&&!shotGoal&&rating.worth===2){
    if(lowBlock&&!p.turn&&!p.postCd&&gap<176&&p.stamina>44&&spent<105&&rimDist>258)return go;
    if(skill&&((u.id===1&&rimDist<347)||(u.id===14&&rimDist<250)||(u.id===37&&rimDist<309)))return {skill:true,y:-lane};
    if(guard&&p.turn&&rimDist<297&&rating.shade<.32)return skill?{skill:true}:{shoot:true}
   }
   // Brake before a jumper. An open shooting window may close during the stop.
   if(shotGoal&&spent>wait&&spent<200&&rating.worth===3&&rating.d<652&&!urgent){
    if(p.retreat&&rating.d<585&&(u.id===19||u.id===38)&&rating.shade<.35)return {shoot:true,heat};
    if(gap<159&&!p.cd[0]&&!p.turn&&p.stamina>=H.FUEL.cross&&spent<150&&rating.d<590){
     return {burst:true,x:-front*.45,y:abs(p.y)>135?-sign(p.y):lane}
    }
    if(p.drive>.19&&(space||spent>141))return {heat};
    if(!space&&!p.turn&&spent<104&&!skill)return go
   }
   if(urgent||spent>360||spent>wait&&shotGoal&&rating.worth===3&&rating.d<681&&space&&(u.id!==7||abs(p.y)>164)){
    if(inRange&&u.dunk>=86)return {rush:true};
    if(skill&&H.shootingSkills.includes(u.off.style)&&!urgent&&!(rating.worth===3&&paintMove))return {skill:true,y:lane};
    return {shoot:true,heat}
   }
   if(spent<min(wait,28)&&p.fresh&&rimDist<756&&!post)return {heat};
   if(!urgent&&H.wall(s,p)&&rimDist<310&&gap<136&&spent>wait&&spent<210){
    if(!p.cd[0]&&H.fit(p,H.FUEL.cross))return {burst:true,x:front*.68,y:lane};
    if(rimDist<196)return {shoot:true,heat}
   }
   if(rush&&inRange&&gap>76){
    if(rimDist<180&&roll>.58&&gap>114)return {shoot:true};
    return skill&&!H.shootingSkills.includes(u.off.style)?{skill:true}:{rush:true}
   }
   if(spent>wait){
    if((!post||u.id===27)&&skill&&!H.shootingSkills.includes(u.off.style)&&rimDist<min(440,H.approachRange(p)+H.dunkRange(p)))return {skill:true};
    if(skill&&H.shootingSkills.includes(u.off.style)&&!(shotGoal&&paintMove)&&((!shotGoal&&rimDist<(u.id===11?254:u.id===8?295:u.id===5?366:321)&&rating.worth===2)||shotGoal&&rating.d<579))return {skill:true,y:lane};
    if(!rush&&post&&rimDist<344&&rating.worth===2&&(space||spent>127||u.id===8&&spent>83))return {shoot:true};
    if(!rush&&shotGoal&&rating.worth===3&&rating.d<590&&spent>147)return {shoot:true};
    if(rush&&(inRange||rimDist<192))return u.dunk>=78?{rush:true}:{shoot:true};
    if(gap<156&&!p.cd[0]&&rimDist>173&&spent<241){
     const side=abs(p.y)>130?-sign(p.y):sign(p.y-q.y)||lane;
     return {burst:true,x:shotGoal?-front:front,y:side*.58}
    }
    if(rush&&rimDist<443&&!p.cd[1]&&gap>92&&abs(p.y)<140)return {rush:true};
    if(spent>257&&rimDist<611)return {shoot:true}
   }
   if(rimDist>696)go=stride(rim-front*312,lane*64,1);
   if(rush&&spent>wait&&p.stamina>55&&gap>118&&rimDist>310)go.sprint=true;
   return go
  }
  const qRim=C.rim[q.side],qf=sign(qRim-q.x)||dir(q.side);
  const dt=spent%(hard?127:normal?173:247);
  // Let a player react on a touchscreen: the CPU also needs time to see
  // the gather or recovery, not just the start of a possession.
  const react=hard?8:normal?17+round(4*pick(88)):25+round(5*pick(88));
  const shooting=d?.kind==='shot',jam=d?.kind==='dunk';
  const ballHawk=!!Signatures.defense.cut[u.def.style]&&u.steal>=94&&u.pace>78;
  const anchor=u.interior>=93&&u.block>=86;
  const floor=(hard?105:normal?ballHawk?121:137:181)+(anchor&&P[q.id].three<82?18:0)-(u.perimeter-78)*.37;
  const cushion=floor+(P[q.id].three<75?37:0)+22*sin(s.frame*.061+i);
  const targetX=q.x+qf*min(abs(qRim-q.x)*.8,cushion);
  const targetY=q.y*(l===0?.51:normal?.72:.91)+(l===0?45:normal?27:12)*sin(s.frame*.057);
  const follow=stride(targetX,targetY,l===0?.65:normal?.82:.97);
  const chase=(q.x-p.x)*qf>15;
  if(l&&chase&&p.stamina>12&&spent>react){
   // Cut off the path to the rim instead of following a crossover out wide.
   Object.assign(follow,stride(targetX,targetY*.55,hard?1:.94),{sprint:true})
  }
  if(spent<react+6)return {heat};
  if(shooting||jam){
   if(!hard&&d.t<react)return {...follow,burst:l>0&&gap<floor&&p.guard};
   const eta=jam?d.contact:d.center;
   const timing=round(eta-(jam?(hard?19:normal?16:12):(hard?12:normal?9:6))+(pick(6)-.5)*(hard?12:normal?22:32));
   const jump=d.t>=max(react,timing)&&gap<(jam?368:ready?286:182)&&!p.jumpCd;
   const turning=shooting&&(d.backdown||d.motion==='pivot'||d.motion==='bank');
   const step=shooting&&(q.retreat||d.motion==='double'||d.motion==='slide'||d.motion==='fake');
   // Chase a visible retreat after the reaction delay. Quick perimeter
   // defenders can spend stamina here and risk giving up the next drive.
   const closeOut=step&&pick(65)<clamp(.49+(u.pace-84)*.019+(ballHawk?.16:0),.19,.85);
   const crowd=!!l&&d.t>=react&&(turning||closeOut||M.value(q)===3&&gap<223&&u.perimeter>=91&&pick(60)<.55);
   const tryBlock=pick(81)<(jam?(hard?.732:normal?.48:.26):(hard?.413:normal?.245:.125))+(anchor&&l?.072:0)+(l&&jam&&u.block>=76&&u.block<90?.035:0)+(l&&turning?.147:0);
   if(jump&&tryBlock){
    if(ready&&Signatures.defense.block[u.def.style]&&pick(9)<.74)return {skill:true};
    return {shoot:true}
   }
   if(hard&&ready&&shooting&&d.t<11&&gap<151&&Signatures.defense.cut[u.def.style]&&!q.shield&&
     (pick(94)<.38||ballHawk&&pick(93)<.185))return {skill:true};
   const mark=jam?qRim-qf*38:q.x+qf*(tryBlock?86:crowd?107:145);
   const sprint=!!l&&(chase&&p.stamina>10||crowd&&gap>156&&p.stamina>39);
   return {...stride(mark,jam?0:q.y,l===0?.55:normal?.81:.96),burst:l>0&&gap<161,sprint}
  }
  const stealLook=pick(79+Math.floor(spent/140));
  const open=dt>react&&dt<react+(ballHawk?44:32)&&spent>40&&stealLook<(hard?.67:normal?u.id===35?.295:ballHawk?.38:.26:.12);
  if(q.post||q.exposed){
   const dig=q.exposed||q.pressure>54&&b.z<74&&pick(68)<(ballHawk?.61:.25);
   if(l&&dig&&gap<109&&!p.cd[2]&&!q.shield&&(hard||q.exposed>0&&q.exposed<18||q.pressure>65))return ballHawk&&ready?{skill:true}:{rush:true};
   return {...stride(q.x+qf*81,q.y,.86),burst:!!l||dt>72}
  }
  if(open&&!chase&&gap<122+(hard?48:normal?26:11)&&!q.shield){
   if(l&&ballHawk&&ready&&b.z<84&&Signatures.defense.cut[u.def.style])return {skill:true};
   if(ready&&(Signatures.defense.cut[u.def.style]||Signatures.defense.box[u.def.style])&&pick(29)<.64)return {skill:true};
   if(!p.cd[2]&&pick(31+Math.floor(spent/150))<.27+l*.19&&b.z<83)return {rush:true}
  }
  return {...follow,burst:gap<floor+14&&l>0&&dt>21}
 }
 globalThis.CPU=Object.freeze({cpu});
})();
