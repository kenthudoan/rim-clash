// Screen coordinates below are in the landscape court, including on a rotated phone.
// Only local UI settings are persisted. Match state and room packets are untouched.
'use strict';
const TouchLayout=(()=>{
 const touch=$('#touch'),gears=$('#pace'),help=$('#keyHelp');
 const compact=matchMedia('(pointer:coarse),(any-pointer:coarse),(max-width:900px),(max-height:530px)');
 const labels={joystick:'Cần di chuyển',shoot:'Ném',burst:'Đổi hướng',rush:'Lao rổ',skill:'Tuyệt kỹ',heat:'Nóng tay',post:'Đánh lưng'};
 const keys=Object.keys(labels);
 const columns=[['shoot','skill'],['burst','rush'],['post','heat']];
 const sizes={shoot:1.29,skill:1.06,burst:1,rush:1,post:.95,heat:.95};
 const {max,min,round,hypot}=Math;
 const clamp=(n,l,h)=>max(l,min(n,h));
 const copy=v=>JSON.parse(JSON.stringify(v));
 function read(){
  let stored={};
  try{stored=JSON.parse(localStorage.getItem('rim-rush-settings'))?.layout}catch{}
  const result={};
  for(const id of keys){
   const item=stored?.[id];
   if(!item)continue;
   const entry={size:Number.isFinite(item.size)?clamp(round(item.size),75,145):100};
   if(Number.isFinite(item.x)&&Number.isFinite(item.y)){
    entry.x=clamp(item.x,0,1);entry.y=clamp(item.y,0,1)
   }
   result[id]=entry
  }
  return result
 }
 prefs.layout=read();
 const custom=()=>Object.keys(prefs.layout).length>0;
 function measure(area){
  const css=getComputedStyle(area),w=area.clientWidth,h=area.clientHeight;
  const left=parseFloat(css.paddingLeft),right=w-parseFloat(css.paddingRight);
  const bottom=h-parseFloat(css.paddingBottom),top=parseFloat(css.paddingTop);
  return {w,h,left,right,top,bottom}
 }
 // Keep the home indicator and side gestures outside the full throw, not just
 // outside the stick centre. Reserve an extra row for the speed selector.
 function geometry(view,items,preset){
  const {w,h,left,right,top,bottom}=view,span=right-left,space=bottom-top;
  const scale=[1,1.12,.885][preset],factor=id=>(items[id]?.size||100)/100;
  const gap=clamp(h*.028,9,19),bar=clamp(h*.08,28,44)+8;
  const stick=clamp(clamp(min(w*.176,h*.315),94,198)*scale*factor('joystick'),
   min(82,space-bar-gap),min(space-bar-gap,span*.365));
  const divider=left+span*.422;
  const bounds={},circles={};
  function place(id,x,y,d,l,r,t,b){
   bounds[id]={l,r,t,b};
   circles[id]={x:clamp(x,l,r),y:clamp(y,t,b),d}
  }
  const half=stick/2,extent=max(1.5*clamp(.1*h,38,66)+7,half);
  place('joystick',left+max(extent,half+min(.024*w,26)),bottom-half-h*.013,stick,
   left+extent,divider-extent,top+bar+gap+half,bottom-half);
  const d=clamp(min(.081*w,.152*h),47,104)*scale;
  // Compute separate column widths so enlarging one button makes space for
  // the other five. Compact screens cap the pair before it can cover the HUD.
  const radius={},rowGap=gap+4;
  const maxPair=space-rowGap;
  for(const [a,b] of columns){
   const first=max(41,d*sizes[a]*factor(a)),second=max(41,d*sizes[b]*factor(b));
   const total=min(maxPair,first+second);
   radius[a]=clamp(first*total/(first+second),40,total-40);
   radius[b]=total-radius[a]
  }
  const width=()=>columns.reduce((sum,[a,b])=>sum+max(radius[a],radius[b]),0);
  const available=right-divider-3*gap;
  if(width()>available){
   const fit=max(0,(available-120)/max(1,width()-120));
   for(const id in radius)radius[id]=40+(radius[id]-40)*fit
  }
  let edge=right;
  for(const [a,b] of columns){
   const m=max(radius[a],radius[b]),cx=edge-m/2;
   for(const id of [a,b]){
    const half=radius[id]/2;
    place(id,cx,bottom-half-(id===b?radius[a]+rowGap:0),2*half,
     divider+gap+half,right-half,top+half,bottom-half)
   }
   edge-=m+gap
  }
  // Reapply saved positions in the new safe rectangle, never in device pixels.
  // The last moved button gets the last free space, even after a rotation.
  function move(id,x,y){
   const c=circles[id],{l,r,t,b}=bounds[id];
   const tx=clamp(x,l,r),ty=clamp(y,t,b);
   if(id!=='joystick'){
    for(const other of keys){
     if(other===id||other==='joystick')continue;
     const q=circles[other];
     if(hypot(q.x-tx,q.y-ty)<(c.d+q.d)/2+min(8,gap)-.1)return false
    }
   }
   c.x=tx;c.y=ty;return true
  }
  for(const id of Object.keys(items)){
   const item=items[id],{l,r,t,b}=bounds[id];
   if(item.x!=null)move(id,l+item.x*(r-l),t+item.y*(b-t))
  }
  return {circles,bounds,move,gap}
 }
 function position(el,c){
  el.style.left=(c.x-c.d/2)+'px';el.style.top=(c.y-c.d/2)+'px';
  el.style.setProperty('--size',c.d+'px')
 }
 function above(el,c,g){
  el.style.left=c.x+'px';el.style.top=(c.y-c.d/2-g.gap)+'px'
 }
 const nodes=Object.fromEntries(keys.map(k=>[k,$('#'+k)]));
 function apply(){
  if(game.hidden)return;
  const full=compact.matches||custom();
  if(!full){
   if(touch.classList.contains('arranged')){
    touch.classList.remove('arranged');
    for(const el of [...Object.values(nodes),gears,help]){
     for(const name of ['left','top','--size'])el.style.removeProperty(name)
    }
   }
   return
  }
  touch.classList.add('arranged');
  const g=geometry(measure(touch),prefs.layout,prefs.pad);
  for(const id of keys)position(nodes[id],g.circles[id]);
  above(gears,g.circles.joystick,g);
  above(help,g.circles.joystick,g)
 }
 compact.addEventListener?.('change',apply);
 new ResizeObserver(apply).observe(touch);
 window.addEventListener('resize',apply);
 function open(){
  const inMatch=playing,back=inMatch?pauseMenu:settingsMenu;
  controls.reset();
  let draft=copy(prefs.layout),preset=prefs.pad,mode=prefs.keyMode;
  let selected='shoot',drag=null,view,g;
  const art={shoot:3,burst:1,rush:2,skill:6};
  const actions={shoot:'Ném / Chắn',rush:'Lao rổ / Cướp',burst:'Đổi hướng / Kèm',post:'Đánh lưng / Quay mặt'};
  const buttons=keys.map(id=>{
   const n=art[id]||0;
   const pos=(n%3*50)+'% '+(Math.floor(n/3)*50)+'%';
   return '<button type="button" data-control="'+id+'" aria-label="'+labels[id]+'" aria-pressed="false">'+
    '<i style="background-position:'+pos+'">'+(id==='post'?icon('post'):'')+'</i>'+
    '<span>'+labels[id]+'</span>'+(id==='joystick'?'':'<kbd>'+Controls.keyLabels[id]+'</kbd>')+'</button>'
  }).join('');
  const leave=()=>{
   hide();
   if(playing===inMatch)back()
  };
  popup('Tùy chỉnh nút','<div id="layoutPanel">'+
   '<canvas aria-hidden="true"></canvas><div class="bound" aria-hidden="true"></div>'+
   '<div class="layoutBar"><div><strong>Tùy chỉnh nút</strong><small>'+(linked&&playing?'Trận online vẫn tính giờ':'Kéo để đổi vị trí, chạm để chỉnh cỡ')+'</small>'+
   '<button id="layoutReset">Mặc định</button><button id="layoutCancel">Hủy</button><button id="layoutSave">Lưu</button></div>'+
   '<div><label for="layoutSize">Ném</label><button id="smaller" aria-label="Thu nhỏ">−</button>'+
   '<div id="layoutTrack"><input type="range" min="75" max="145" step="5" id="layoutSize" aria-label="Cỡ nút"></div>'+
   '<button id="bigger" aria-label="Phóng to">+</button><output for="layoutSize"></output><button id="layoutKeys"></button></div></div>'+
   '<div class="layoutGear" aria-hidden="true"></div>'+buttons+
   '<div class="layoutHint" role="status"></div></div>',leave);
  modal.classList.add('layoutOpen');
  const panel=$('#layoutPanel'),canvas=panel.querySelector('canvas'),range=$('#layoutSize');
  const pieces=Object.fromEntries(keys.map(k=>[k,panel.querySelector('[data-control="'+k+'"]')]));
  const gear=panel.querySelector('.layoutGear'),hint=panel.querySelector('.layoutHint');
  const icons=document.createElement('div');
  icons.className='paceIcons';
  for(const b of gears.querySelectorAll('button')){
   const slot=document.createElement('span');
   slot.classList.toggle('chosen',b.getAttribute('aria-pressed')==='true');
   slot.append(b.querySelector('svg').cloneNode(true));icons.append(slot)
  }
  gear.append(icons);
  if(inMatch){
   const court=$('#court');
   canvas.width=court.width;canvas.height=court.height;
   canvas.getContext('2d').drawImage(court,0,0)
  }
  function panelPoint(e){
   const rect=panel.getBoundingClientRect();
   return matchMedia('(orientation:portrait)').matches?
    {x:e.clientY-rect.top,y:rect.right-e.clientX}:{x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  function repaint(){
   const show=mode==='on'||mode==='auto'&&controls.autoKeys();
   panel.classList.toggle('showLabels',show);
   $('#layoutKeys').textContent='Phím '+keyModes[mode];
   const v=draft[selected]?.size||100;
   range.value=v;
   range.style.setProperty('--fill',(v-75)/.7+'%');
   panel.querySelector('output').textContent=v+'%';
   panel.querySelector('label').textContent=actions[selected]||labels[selected];
   $('#smaller').disabled=v<=75;$('#bigger').disabled=v>=145;
   for(const id of keys){
    const el=pieces[id];
    position(el,g.circles[id]);
    el.setAttribute('aria-pressed',String(id===selected));
    if(id!=='joystick')el.querySelector('kbd').hidden=!show
   }
   above(gear,g.circles.joystick,g)
  }
  function resize(){
   drag=null;
   view=measure(panel);
   g=geometry(view,draft,preset);
   repaint()
  }
  function size(percent){
   const was=g.circles[selected].d;
   const item=draft[selected]??={};
   item.size=clamp(percent,75,145);
   g=geometry(view,draft,preset);
   repaint();
   hint.textContent=Math.abs(g.circles[selected].d-was)<.01?'Đã đạt giới hạn kích thước màn hình':''
  }
  for(const id of keys){
   const el=pieces[id];
   el.onclick=()=>{selected=id;repaint()};
   el.onpointerdown=e=>{
    if(drag||e.button>0)return;
    e.preventDefault();el.setPointerCapture(e.pointerId);
    selected=id;
    const p=panelPoint(e),c=g.circles[id];
    drag={id:e.pointerId,x:p.x-c.x,y:p.y-c.y};
    hint.textContent='';repaint()
   };
   el.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    const p=panelPoint(e);
    if(!g.move(id,p.x-drag.x,p.y-drag.y)){
     hint.textContent='Chừa khoảng trống cho nút bên cạnh';return
    }
    const c=g.circles[id],{l,r,t,b}=g.bounds[id];
    const item=draft[id]||{size:100};
    item.x=clamp((c.x-l)/max(1,r-l),0,1);item.y=clamp((c.y-t)/max(1,b-t),0,1);
    delete draft[id];draft[id]=item;
    position(el,c);
    if(id==='joystick')above(gear,c,g);
    hint.textContent=''
   };
   el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
    if(e.pointerId===drag?.id){drag=null;hint.textContent=''}
   }
  }
  // Native range drags can still follow the physical x-axis after the
  // portrait fallback rotates the whole dialog. Keep keyboard input native.
  const track=$('#layoutTrack');
  function adjust(e){
   const rect=track.getBoundingClientRect(),start=panelPoint({clientX:rect.left,clientY:rect.top}).x;
   const radius=parseFloat(getComputedStyle(range).fontSize)*.77;
   const ratio=clamp((panelPoint(e).x-start-radius)/(track.clientWidth-2*radius),0,1);
   const step=+range.step,lo=+range.min;
   const value=lo+round(ratio*(+range.max-lo)/step)*step;
   if(+range.value!==value)size(value)
  }
  track.onpointerdown=e=>{
   if(e.button>0||drag)return;
   e.preventDefault();track.setPointerCapture(e.pointerId);adjust(e)
  };
  track.onpointermove=track.onpointerup=e=>{
   if(track.hasPointerCapture(e.pointerId))adjust(e)
  };
  range.oninput=()=>size(+range.value);
  wire('#smaller',()=>size(+range.value-5));wire('#bigger',()=>size(+range.value+5));
  wire('#layoutReset',()=>{draft={};preset=0;mode='auto';resize();hint.textContent='Đã khôi phục mặc định, bấm Lưu để áp dụng'});
  wire('#layoutKeys',()=>{mode=({auto:'on',on:'off',off:'auto'})[mode];repaint()});
  wire('#layoutCancel',leave);
  wire('#layoutSave',()=>{
   prefs.layout=draft;prefs.pad=preset;prefs.keyMode=mode;
   game.dataset.pad=String(preset);controls.setKeyMode(mode);
   const saved=remember();
   apply();leave();toast(saved?'Đã lưu bố cục nút':'Trình duyệt không cho lưu; chỉ áp dụng lần này')
  });
  const watch=new ResizeObserver(resize);
  watch.observe(panel);
  previewCleanup=()=>{watch.disconnect();modal.classList.remove('layoutOpen')};
  resize()
 }
 return {open,apply}
})();
