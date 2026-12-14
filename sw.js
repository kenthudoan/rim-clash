'use strict';
const BUILD='3.0.4-4cec3c1d5bd2';
importScripts('./bundle-version.js?rr='+BUILD);
if(BUNDLE_BUILD!==BUILD)throw Error('Waiting for matching Pages deployment');
const root=self.registration.scope;
const prefix='rim-clash:'+root+':';
const store=prefix+RELEASE;
const urls=FILES.map(name=>new URL(name,root).href);
const allowed=new Set(urls);

// Reject a mixture of files from two Pages deployments. Text files on a
// Windows development checkout can use CRLF. Match the build's normalization.
async function verified(response,i){
 if(!response||response.status!==200)return false;
 let data=await response.clone().arrayBuffer();
 if(!/\.(?:mp3|webp|png|ttf)$/.test(FILES[i])){
  const str=new TextDecoder('utf-8',{ignoreBOM:true}).decode(data);
  data=new TextEncoder().encode(str.replaceAll('\r\n','\n'))
 }
 const digest=await crypto.subtle.digest('SHA-256',data);
 return btoa(String.fromCharCode(...new Uint8Array(digest)))===SUMS[i]
}
// Install just the shell and reuse existing media. Multi-minute downloads
// can exceed the browser's time limit for a single install event.
const core=i=>!FILES[i].startsWith('assets/')||
 FILES[i].endsWith('.ttf')||/^assets\/(?:c0|h[01]|picks\d|opening\d|mini\w+|icon192|logo|versus)\./.test(FILES[i]);
async function download(dest,i){
  const url=urls[i];
  for(let attempt=0;attempt<3;attempt++){
   let response;
   // A stale CDN response can survive reload. Retry under this build's URL.
   const source=attempt?url+'?rr='+BUILD+(attempt===2?'&retry='+Date.now():''):url;
   try{response=await fetch(source,{cache:attempt?'no-store':'force-cache',priority:'low'})}
   catch(e){if(attempt===2)throw e}
   if(await verified(response,i))return dest.put(url,response);
   if(attempt===1)await new Promise(resolve=>setTimeout(resolve,850))
  }
  throw Error('Incomplete release: '+FILES[i])
}
async function install(){
 const dest=await caches.open(store);
 const previous=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==store);
 const prior=previous.length?await caches.open(previous[previous.length-1]):null;
 let cursor=0;
 async function copy(i){
  const url=urls[i];
  // Reuse successful partial downloads and unchanged pictures or music.
  if(await verified(await dest.match(url),i))return;
  if(prior){
   const old=await prior.match(url);
   if(await verified(old,i))return dest.put(url,old)
  }
  if(core(i))await download(dest,i)
 }
 // Limit concurrency so a running match can still load its artwork.
 async function worker(){
  while(cursor<urls.length)await copy(cursor++)
 }
 await Promise.all(Array.from({length:5},worker));
 // 2.x tabs may stay open indefinitely. Activate only after verification.
 // Do not navigate clients here. A live match keeps its in-memory rules.
 await self.skipWaiting()
}
self.addEventListener('install',e=>e.waitUntil(install()));
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==store).map(k=>caches.delete(k)));
  await self.clients.claim()
 })())
});

// Each message is a separate short job. Cached files are the checkpoint
// across interruptions. Concurrent tabs share the same work.
let work=null;
async function batch(readOnly){
 const dest=await caches.open(store);
 const stored=new Set((await dest.keys()).map(r=>r.url));
 const missing=[];
 for(let i=0;i<urls.length;i++)if(!stored.has(urls[i]))missing.push(i);
 let done=urls.length-missing.length,failed=false;
 if(!readOnly&&missing.length){
  const rank=i=>FILES[i].endsWith('.mp3')?2:FILES[i].includes('/court')?1:0;
  missing.sort((a,b)=>rank(a)-rank(b));
  const jobs=missing.slice(0,rank(missing[0])?2:4);
  await Promise.all(jobs.map(async i=>{
   try{await download(dest,i);done++}catch{failed=true}
  }))
 }
 return {done,total:urls.length,failed}
}
self.addEventListener('message',event=>{
 const port=event.ports[0],op=event.data;
 if(op==='rim:build'&&port&&event.source?.url?.startsWith(root)){
  port.postMessage(BUILD);return
 }
 if(!port||!event.source?.url?.startsWith(root)||!['rim:count','rim:more'].includes(op))return;
 let job;
 if(op==='rim:count')job=batch(true);
 else job=work||(work=batch(false).finally(()=>{work=null}));
 event.waitUntil(job.then(data=>port.postMessage(data),()=>port.postMessage({failed:true})))
});

// Some mobile audio elements check that partial MP3 reads are available.
async function sliceAudio(response,range){
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!match||(!match[1]&&!match[2]))return response;
 const data=await response.arrayBuffer(),size=data.byteLength;
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
 const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 return new Response(data.slice(start,end+1),{status:206,headers:{
  'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(end-start+1),
  'Content-Range':'bytes '+start+'-'+end+'/'+size
 }})
}
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(root))return;
 const url=new URL(event.request.url);url.hash='';url.search='';
 const resource=url.href===root?root+'index.html':url.href;
 if(!allowed.has(resource))return;
 event.respondWith((async()=>{
  if(resource===root+'start.html'||resource===root+'play.html'){
   try{
    const live=await fetch(event.request,{cache:'no-store'});
    if(live.ok)return live
   }catch{}
  }
  const cached=await caches.match(resource,{cacheName:store});
  if(!cached)return fetch(event.request);
  const range=event.request.headers.get('range');
  return range&&resource.endsWith('.mp3')?sliceAudio(cached,range):cached
 })())
});
