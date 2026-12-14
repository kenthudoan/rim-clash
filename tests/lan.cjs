// Only bind loopback here. Exercise the optional Wi-Fi relay without a cloud dependency.
const test=require('node:test'),assert=require('node:assert/strict');
const {once}=require('node:events');
const {WebSocket}=require('../tools/ws');
const {openLan,monitorPeer}=require('../tools/lan.cjs');
const create=async (endpoint,first)=>{
 const client=new WebSocket(endpoint+'/duel',{origin:endpoint.replace('ws:','http:')});
 await once(client,'open');
 const ready=once(client,'message');
 client.send(JSON.stringify(Array.isArray(first)?first:[first==='open'?'host':'join',first==='open'?1:first,'build']));
 const [reply]=await ready;
 return [client,JSON.parse(reply)]
};
test('Wi-Fi relay pairs two guests, preserves order, rejects extra joins and releases rooms',{timeout:10000},async t=>{
 const relay=openLan('127.0.0.1',0);t.after(()=>relay.stop());
 await once(relay,'listening');
 const endpoint='ws://127.0.0.1:'+relay.address().port;
 const homepage=endpoint.replace('ws:','http:')+'/rim-clash/';
 assert.match(await(await fetch(homepage)).text(),/data-lan/);
 assert.equal((await fetch(homepage+'vendor/qrcode.js')).status,200);
 assert.equal((await fetch(homepage+'README.md')).status,404);
 const [a,[r,code]]=await create(endpoint,'open');
 assert.equal(r,'room');assert.match(code,/^[1-9]\d{5}$/);
 const pair=once(a,'message');
 const [b,[guest,res]]=await create(endpoint,code);
 assert.equal(guest,'paired');assert.equal(res,code);
 assert.deepEqual(JSON.parse((await pair)[0]),['paired',code,1,0,'build']);
 const [,busy]=await create(endpoint,code);assert.match(busy[1],/đã đầy/);
 const messages=[];
 let resolve;
 const complete=new Promise(done=>resolve=done);
 b.on('message',data=>{messages.push(JSON.parse(data)[1].tick);if(messages.length===150)resolve()});
 for(let i=0;i<150;i++)a.send(JSON.stringify(['play',{tick:i}]));
 await complete;
 assert.deepEqual(messages,Array.from({length:150},(_,i)=>i));
 const answer=once(a,'message');b.send(JSON.stringify(['play',{t:'input'}]));
 assert.deepEqual(JSON.parse((await answer)[0]),['play',{t:'input'},1]);
 const depart=once(a,'close');b.close();await depart;
 const [,late]=await create(endpoint,code);
 assert.match(late[1],/không tồn tại/)
});

test('Wi-Fi tolerates delayed pongs and accepts regular game traffic as a heartbeat',()=>{
 const {EventEmitter}=require('node:events');
 const client=new EventEmitter();
 let closed=0,pings=0;
 Object.assign(client,{readyState:WebSocket.OPEN,ping(){pings++},terminate(){closed++}});
 const pulse=monitorPeer(client);
 pulse();pulse();
 client.emit('message','input');
 pulse();pulse();
 client.emit('pong');
 pulse();pulse();pulse();
 assert.equal(pings,7);
 assert.equal(closed,0);
 pulse();
 assert.equal(closed,1);
 client.readyState=WebSocket.CLOSED;
 pulse();assert.equal(closed,1)
});

test('Teams bind players to sockets, enforce versions and isolate recipients',{timeout:10000},async t=>{
 const relay=openLan('127.0.0.1',0);t.after(()=>relay.stop());
 await once(relay,'listening');
 const url='ws://127.0.0.1:'+relay.address().port;
 const host=new WebSocket(url+'/duel',{origin:url.replace('ws:','http:')});
 await once(host,'open');
 const inbox=[];
 host.on('message',msg=>inbox.push(JSON.parse(msg)));
 let next=once(host,'message');host.send(JSON.stringify(['host',5,'release-a']));
 const [,code]=JSON.parse((await next)[0]);
 const [,old]=await create(url,['join',code,'release-b']);
 assert.match(old[1],/Khác phiên bản/);
 const users=[];
 for(let id=1;id<=9;id++){
  const [c,hello]=await create(url,['join',code,'release-a']);
  users.push(c);assert.deepEqual(hello,['paired',code,5,id,'release-a'])
 }
 const [,full]=await create(url,['join',code,'release-a']);assert.match(full[1],/đã đầy/);
 assert.equal(inbox.filter(m=>m[0]==='join').length,9);
 const send=(ws,...frame)=>ws.send(JSON.stringify(frame));
 next=once(host,'message');
 send(users[6],'drop',1);
 send(users[6],'play',{id:1,t:'input'},1);
 assert.deepEqual(JSON.parse((await next)[0]),['play',{id:1,t:'input'},7]);
 const got=users.map(u=>once(u,'message'));
 send(host,'play',{private:true},3);
 send(host,'play',{round:1});
 for(const [i,[reply]] of (await Promise.all(got)).entries()){
  assert.deepEqual(JSON.parse(reply),['play',i===2?{private:true}:{round:1},0])
 }
 next=once(host,'message');send(host,'lock',true);users[5].close();
 assert.deepEqual(JSON.parse((await next)[0]),['part',6]);
 const [,busy]=await create(url,['join',code,'release-a']);assert.match(busy[1],/đã bắt đầu/);
 next=once(host,'message');send(host,'lock',false);send(users[0],'play',{ok:1});await next;
 const [u,last]=await create(url,['join',code,'release-a']);assert.equal(last[3],10);
 const stopped=once(u,'close');host.close();await stopped
});
