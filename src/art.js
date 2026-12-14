'use strict';
const $ = s => document.querySelector(s);
const roster=Players;
const mediaUrl=name=>window.rimArt?.[name]||'assets/'+name+'.webp';
// Pages may reset individual image requests on a slow connection. Keep the
// thumbnail or SVG live during bounded retries. An old timer must never
// replace a freshly selected venue or a different player.
function retryArt(img,attached=false){
 const src=img.src;
 if(!/^https?:/.test(src))return false;
 const url=new URL(src),n=Number(url.searchParams.get('artTry')||0);
 const delay=[550,1600,4300][n];
 if(!delay||url.origin!==location.origin||!url.pathname.endsWith('.webp'))return false;
 url.searchParams.set('artTry',n+1);
 setTimeout(()=>{
  if(img.src===src&&(!attached||img.isConnected)&&!img.naturalWidth)img.src=url.href
 },delay);
 return true
}
document.addEventListener('error',event=>{
 if(event.target instanceof HTMLImageElement)retryArt(event.target,true)
},true);
function imageAt(name,priority='auto'){
 const img=new Image();
 img.fetchPriority=priority;
 img.ready=new Promise(resolve=>{
  img.onload=()=>resolve(true);
  img.onerror=()=>{if(!retryArt(img))resolve(false)}
 });
 img.src=mediaUrl(name);
 return img
}
const stages=['Sân thượng đêm','Hoàng hôn ven biển','Sân nhà vô địch','Phố mưa neon','Phố dưới cầu','Cực quang núi tuyết','Phố núi lên đèn','Cầu hoa anh đào','Quỹ đạo Trái Đất'];
const stageArt=[],thumbs=[];
let stage=0;
const getStage=id=>stageArt[id]||(stageArt[id]=imageAt('court'+(id||''),'low'));
const stagePreview=id=>thumbs[id]||(thumbs[id]=imageAt('c'+id));
// Do not queue full court panoramas in front of controls and the roster.
// An installed worker may still have a partial game pack. Use the lightweight
// graphics until the worker confirms a complete copy.
const coldStart=(()=>{
 if(location.protocol==='file:'||Rooms.lan||window.rimArt)return false;
 try{return !navigator.serviceWorker?.controller}catch{return true}
})();
let compactArt=location.protocol!=='file:'&&!Rooms.lan&&!window.rimArt;
function slowLink(){
 const net=navigator.connection;
 const elapsed=performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||performance.now();
 return !!(net?.saveData||net?.effectiveType?.includes('2g')||net?.downlink&&net.downlink<.85||elapsed>5700)
}
function previewIcons(on){
 const root=document.documentElement;
 for(const name of ['skills','ultimate','heat']){
  if(on)root.style.setProperty('--art-'+name,'url("'+mediaUrl('mini'+name)+'")');
  else root.style.removeProperty('--art-'+name)
 }
}
const faces=[],portraits=[],openers=[],alternates=[],sheets=[];
function stripAt(id){
 if(!sheets[id]){
  const strip=sheets[id]=imageAt('picks'+id,'high');
  const sync=()=>document.documentElement.style.setProperty('--strip'+id,'url("'+strip.src+'")');
  sync();strip.ready.then(ok=>{if(ok)sync()})
 }
 return sheets[id]
}
function faceAt(id){
 if(!faces[id]){
  const img=faces[id]=imageAt('h'+id,'high');
  if(compactArt)img.strip=stripAt(Math.floor(id/10))
 }
 return faces[id]
}
const iconSheets=new Map();
function controlPicture(name){
 const asset=compactArt?'mini'+name:name;
 if(!iconSheets.has(asset)){
  const im=imageAt(asset,'high');
  iconSheets.set(asset,im.ready.then(ok=>{
   if(ok&&im.src.includes('artTry=')&&asset===(compactArt?'mini'+name:name)){
    document.documentElement.style.setProperty('--art-'+name,'url("'+im.src+'")')
   }
   return ok
  }))
 }
 return iconSheets.get(asset)
}
// The two sides use separately lettered jerseys. Only the unmarked purple practice shirt is reversible.
function matchupArt(id,side,early=false){
 const reverse=roster[id].left!==!!side;
 const sprite=reverse&&id!==4?(alternates[id]||(alternates[id]=imageAt('q'+id))):
  early&&id<2?(openers[id]||(openers[id]=imageAt('opening'+id,'high'))):
  (portraits[id]||(portraits[id]=imageAt('p'+id)));
 return {sprite,flip:reverse&&id===4?-1:1}
}
function heatPosition(id){
 const cell=id<12?id:id-12;
 return 100*(cell%4)/3+'% '+(100*Math.floor(cell/4)/(id<12?2:6))+'%'
}
const paths={
 note:'M9 17V6l12-3v12M9 10l12-3M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 gear:'M9 4 10 2h4l1 2 2 1 2-.4 2 3.5-1.5 2L20 13l1 2-2 3.5-2.6-.2-1.8 1.2-.6 2.4h-4L9 20l-2-1-2 .1L3 15l1.4-1.9v-2.4L3 9l2-4 2 .3ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 return:'M5 12h14M11 6l-6 6 6 6',
 book:'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1Z M12 5v15',
 sound:'M3 9h4l5-5v16l-5-5H3Z M16 8q4 4 0 8 M19 4q8 8 0 16',
 mute:'M3 9h4l5-5v16l-5-5H3Z M16 9l6 6m0-6-6 6',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 play:'M5 4Q5 2 7 3l14 8q2 1 0 2L7 21q-2 1-2-1Z',
 pause:'M8 5v14m8-14v14',
 duo:'M15 20v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M8.5 3a3.7 3.7 0 100 7.4 3.7 3.7 0 000-7.4M16 3a3.7 3.7 0 010 7.4m1 2.6q5 1 5 6v1',
 cpu:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2M8 12v2m8-2v2M12 3v4m-1-4h2M1 12v3m22-3v3',
 shuffle:'M3 6h3c5 0 6 12 12 12h3l-3-3m3 3-3 3M3 18q4 0 6-3m5-6q2-3 4-3h3l-3-3m3 3-3 3',
 bolt:'M14 1 3 14h7l-1 9L21 9h-8Z',
 close:'M5 5l14 14M19 5 5 19',
 drive:'M2 7h9L9 4l12 8-12 8 2-4H2m1-4h10',
 dunk:'M3 8h18M4 9l3 11h10l3-11M7 9l9 11m1-11L8 20M8 4l4 3 4-3M12 2v4',
 shoot:'M3 21Q5 0 21 5m-4-3 4 3-3 4M16 12a4 4 0 100 8 4 4 0 000-8',
 block:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM7 11l4 4 6-7',
 evade:'M4 15v-5h5M4 10l6 6m10-7v5h-5m5 0-6-6M3 6q7-7 15-1M6 19q8 6 15-1',
 atk:'M2 12a10 10 0 1020 0 10 10 0 10-20 0M6 4l13 15M4 19 20 6M2 8q9 3 12-6M10 22q3-9 12-6',
 copy:'M8 8h12v13H8zM4 16H3V3h12v1'
};
const postMark='<svg viewBox="0 0 100 100" aria-hidden="true">'+
 '<defs><linearGradient id="armor" x1="0" y1="0" x2=".8" y2=".95"><stop stop-color="#fff7b8"/><stop offset=".3" stop-color="#ffce75"/><stop offset=".55" stop-color="#faf3c6"/><stop offset=".77" stop-color="#e09e44"/><stop offset="1" stop-color="#fff3ae"/></linearGradient>'+
 '<radialGradient id="leather" cx=".29" cy=".24" r=".79"><stop stop-color="#ffec89"/><stop offset=".35" stop-color="#ff9228"/><stop offset=".81" stop-color="#ed430e"/><stop offset="1" stop-color="#961719"/></radialGradient></defs>'+
 '<path fill="#21efc8" opacity=".76" d="M0 61 24 50 7 41 21 44 5 22 36 38 30 14 57 44 95 20 74 47 94 39 71 62 97 55 72 70 77 89 50 78 21 92 26 66Z"/>'+
 '<path d="M50 9 88 23Q88 69 50 90 12 69 12 23Z" fill="#051e34" stroke="#14112d" stroke-width="9"/>'+
 '<path d="M50 9 88 23Q88 69 50 90 12 69 12 23Z" fill="#0f8989" stroke="url(#armor)" stroke-width="5"/>'+
 '<path fill="#064459" d="M50 15 81 27Q81 62 50 83Z"/>'+
 '<circle cx="50" cy="46" r="25" fill="url(#leather)" stroke="#2e111d" stroke-width="3"/>'+
 '<g fill="none" stroke="#4e1721" stroke-width="3.4"><path d="M25 49Q51 38 70 31M40 23Q44 47 60 69M28 35Q45 36 39 68M56 22Q49 55 75 51"/></g>'+
 '<path fill="none" d="M19 65Q38 84 72 55" stroke="#feffe5" stroke-width="3"/><path fill="#fffbc5" d="m61 59 17-11-5 21-4-8Z"/>'+
 '<path fill="#fff" d="m24 11 2 8 10 3-9 2-4 10-2-10-8-3 8-1Z"/></svg>';
const icon=k=>k==='post'?postMark:'<svg viewBox="0 0 24 24" fill="'+(['play','bolt'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='pause'?4:2)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
function paintScene(){
 const el=$('#rays'),w=el.width=Math.round(el.clientWidth*1.4),h=el.height=Math.round(el.clientHeight*1.4),g=el.getContext('2d');
 if(!w||!h)return;
 let seed=73;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 g.translate(w/2,h*.54);
 for(let j=0;j<2;j++){
  const hue=j?265:16;
  g.save();if(!j)g.scale(-1,1);
  g.globalCompositeOperation='screen';
  for(let n=0;n<145;n++){
   const a=(rand()-.5)*3.15,r=(.1+rand()**2*.7)*h,d=r+h*rand()*.6;
   g.save();g.rotate(a);g.fillStyle='hsla('+hue+',100%,66%,'+rand()*.49+')';
   g.beginPath();g.moveTo(r,0);g.lineTo(d,rand()*h*.022);g.lineTo(d,-rand()*h*.01);g.fill();g.restore();
  }
  for(let n=0;n<400;n++){
   const x=rand()*w/2,y=(rand()-.5)*h,r=rand()**4*h*.006+1;
   g.fillStyle='hsla('+(hue+rand()*19)+',100%,75%,'+rand()+')';
   g.save();g.translate(x,y);g.rotate(Math.atan2(y,x));g.fillRect(0,0,r*(.7+rand()*7),r);g.restore();
  }
  g.restore();
 }
 g.rotate(.235);g.shadowColor='#ffbc43';g.shadowBlur=12;
 g.beginPath();g.moveTo(0,-h*.66);for(let y=-.64;y<.65;y+=.026)g.lineTo((rand()-.5)*h*.032,h*y);
 g.strokeStyle='#ff922b';g.lineWidth=h*.011;g.stroke();g.strokeStyle='#fff9b8';g.lineWidth=h*.004;g.stroke()
}
new ResizeObserver(paintScene).observe($('#arena'));
