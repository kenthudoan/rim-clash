'use strict';
const musicKey=()=>prefs.track===-1?stage:prefs.track;
function mixAudio(){
 const tipoff=playing&&!ended;
 const listening=modal.open&&sheet.lastElementChild?.id==='deck';
 const enabled=prefs.music&&!muted&&!document.hidden&&(!paused||listening);
 const gain=prefs.musicVolume*.0086*(listening||tipoff?1:ended?.47:.6);
 const pressure=tipoff&&state.mode!=='gym'&&(state.time<=900||state.p[0].hot||state.p[1].hot);
 Sfx.levels(prefs.fxVolume*.012);
 Sfx.backing(enabled,pressure,musicKey(),gain*(pressure?1.12:1))
}
function musicUI(){
 const state=Deck.info();
 const enabled=prefs.music&&!muted;
 const target=musicKey(),track=Deck.tracks[target];
 const button=$('#jukebox');
 button.setAttribute('aria-pressed',String(enabled));
 button.title=enabled?'Nhạc sân bóng · '+(track?.title||state.name):'Nhạc sân bóng';
 if(!modal.open||!$('#deck'))return;
 const name=target===-2?state.name:track.title;
 $('#nowName').textContent=name;
 $('#nowMode').textContent=!enabled?'Đã tắt nhạc':state.localError|| (state.error?'Đang dùng nhạc dự phòng · Chạm tên bài để thử lại':target===-2?
  ('Nhạc của tôi · '+(state.pos+1)+' / '+state.count):
  (state.loading?'Đang tải…':prefs.track===-1?stages[stage]+' · '+track.bpm+' BPM':track.style+' · '+track.bpm+' BPM'));
 $('#nowName').title=name;
 $('#now').classList.toggle('live',state.playing);
 $('#bgmLive').innerHTML=icon(enabled?'pause':'play');
 $('#bgmLive').setAttribute('aria-label',enabled?'Tạm dừng nhạc':'Phát nhạc');
 $('#follow').setAttribute('aria-pressed',String(prefs.track===-1));
 for(const b of document.querySelectorAll('[data-track]'))b.setAttribute('aria-pressed',String(+b.dataset.track===target));
 $('#myList').hidden=!state.count;
 $('#myList').setAttribute('aria-pressed',String(target===-2));
 $('#discard').hidden=!state.count;
 $('#userHint').hidden=!!state.count;
 $('#volumeText').textContent=prefs.musicVolume;
 $('#musicSlider').value=prefs.musicVolume;
 $('#fxText').textContent=prefs.fxVolume
}
function chooseTrack(id){
 const current=musicKey();
 prefs.track=id;prefs.music=true;
 if(!prefs.musicVolume)prefs.musicVolume=47;
 if(muted)setMute(false);
 Sfx.unlock();mixAudio();
 if(current===-2&&id===-2)Deck.nextLocal(0);
 else if(current===musicKey())Deck.retry();
 remember();musicUI()
}
function musicMenu(exit=hide){
 const list=Deck.tracks.map(t=>'<button data-track="'+t.id+'" aria-pressed="false">'+
  '<img src="'+mediaUrl('c'+(t.id===9?2:t.id))+'" alt=""><span>'+t.title+'<small>'+t.style+'</small></span></button>').join('');
 popup('Nhạc sân bóng','<div id="deck">'+
  '<div class="selector"><button id="follow">Nhạc theo sân</button><button id="bgmLive"></button></div>'+
  '<div id="now"><i><b></b><b></b><b></b><b></b></i><div><button id="nowName"></button><small id="nowMode"></small></div>'+
  '<button id="songPrev" aria-label="Bài trước">‹</button><button id="songNext" aria-label="Bài sau">›</button></div>'+
  '<div id="songs">'+list+'</div>'+
  '<div class="mixers"><label>Nhạc<input id="musicSlider" type="range" min="0" max="100" value="'+prefs.musicVolume+'"><b id="volumeText"></b></label>'+
  '<label>Âm thanh<input id="fxSlider" type="range" min="0" max="100" value="'+prefs.fxVolume+'"><b id="fxText"></b></label></div>'+
  '<div id="imports"><input id="songFiles" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac" multiple hidden>'+
  '<button id="importMusic">'+icon('note')+'Chọn nhạc trên máy</button><span id="userHint">Có thể chọn nhiều bài. Tệp chỉ phát trên máy, không tải lên.</span>'+
  '<button id="myList">Nhạc của tôi</button><button id="discard">Xóa danh sách</button></div></div>',exit);
 const toggle=()=>{
  prefs.music=muted||!prefs.music;
  if(prefs.music&&muted)setMute(false);
  Sfx.unlock();remember();mixAudio();musicUI()
 };
 wire('#bgmLive',toggle);
 wire('#nowName',()=>chooseTrack(prefs.track));
 wire('#follow',()=>chooseTrack(-1));
 for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>chooseTrack(+b.dataset.track);
 const jump=dir=>{
  if(musicKey()===-2){Deck.nextLocal(dir);if(!prefs.music||muted)toggle()}
  else chooseTrack((musicKey()+dir+Deck.tracks.length)%Deck.tracks.length)
 };
 wire('#songPrev',()=>jump(-1));wire('#songNext',()=>jump(1));
 wire('#importMusic',()=>$('#songFiles').click());
 wire('#myList',()=>chooseTrack(-2));
 wire('#discard',()=>{
  Deck.forget();
  if(prefs.track===-2){prefs.track=-1;remember();mixAudio()}
  musicUI()
 });
 $('#songFiles').onchange=e=>{
  if(Deck.setLocal(e.currentTarget.files))chooseTrack(-2);
  else toast('Hãy chọn tệp âm thanh');
  e.currentTarget.value=''
 };
 for(const k of ['music','fx']){
  const slider=$('#'+k+'Slider');
  slider.oninput=()=>{
   prefs[k+'Volume']=+slider.value;
   if(+slider.value>0){
    if(muted)setMute(false);
    if(k==='music')prefs.music=true
   }
   mixAudio();musicUI()
  };
  slider.onchange=()=>{remember();if(k==='fx')sound('bounce')}
 }
 mixAudio();musicUI()
}
Deck.onchange=musicUI;
wire('#jukebox',()=>musicMenu());
musicUI();
