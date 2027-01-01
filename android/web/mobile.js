import { encode, decode, validate, readBoard, train, picks } from './coach.js';
const native = window.TinyAndroid;
const $ = id => document.getElementById(id);
const pending = new Map();
let token = 0, prefs = {}, tracks = [];
window.tinyReply = (id,json,problem) => {
  const job = pending.get(id);
  if (!job) return;
  pending.delete(id);
  try {
    if (problem) throw Error(problem);
    job.resolve(JSON.parse(json));
  } catch(e) { job.reject(e); }
};
function call(path,body={}) {
  return new Promise((resolve,reject)=>{
    pending.set(++token,{resolve,reject});
    native.send(token,path,JSON.stringify(body));
  });
}
async function api(path, body) {
  switch(path) {
    case 'boot': {
      const data = await call(path);
      prefs = data.prefs;
      const live = JSON.parse(native.state());
      if (live.id) prefs.player = {...prefs.player,id:live.id,position:live.ms/1000};
      return data;
    }
    case 'save': prefs[body.key] = body.value; break;
    case 'songs': {
      const data = await call(path);
      tracks = data.songs;
      return data;
    }
    case 'picks': return picks(tracks,body);
    case 'rate': {
      const result = await call(path,body);
      const t = tracks.find(t=>t.id===body.id);
      if (t && body.action!=='play') {
        t.passed = +(body.action==='pass');
        if (body.action!=='undo') t.liked = +(body.action==='like');
      }
      return result;
    }
    case 'train': return train(prefs.coach || [],body);
    case 'encode': return {code:encode(body)};
    case 'decode': return decode(body.code);
    case 'community': return readBoard(await call(path));
    case 'share': {
      const m = validate(body);
      const credit = m.parent ? 'Remix of #'+m.parent+'\n\n' : '';
      return call(path,{title:'[Move] '+m.name,body:credit+
        "I made this choreography available under the project's MIT license.\n\n"+
        'Paste this code into Tiny Dancer → Moves to rehearse it.\n\n'+encode(m)+'\n'});
    }
  }
  return call(path,body);
}

// Android owns the media clock, queue completion and audio focus. Interpolate the
// last playhead between polls. A notification skip must never restart the song.
let selected=0, at=0, since=0, muted=false, volume=.65, ignoreUntil=0, serial=0, lastError='';
function position(seconds, moving=false) {
  at=seconds;
  since=moving ? performance.now() : 0;
}
function control(action) {
  if (!selected) return;
  native.control(action,selected,Math.round(audio.currentTime*1000),muted?0:volume);
  if (action!=='volume') ignoreUntil=performance.now()+280;
}
const audio = {
  paused:true,
  get currentTime(){return at+(since ? (performance.now()-since)/1000 : 0);},
  set currentTime(seconds){
    position(seconds,!this.paused);
    control('seek');
    this.onseeked();
    this.ontimeupdate();
  },
  get muted(){return muted;},
  set muted(value){muted=value;control('volume');},
  get volume(){return volume;},
  set volume(value){volume=value;control('volume');},
  play(){
    control('play');
    this.paused=false;
    this.onplay();
  },
  pause(){
    if (this.paused) return;
    position(this.currentTime);
    control('pause');
    this.paused=true;
    this.onpause();
  },
  removeAttribute(){selected=0;this.src='';},
  hasAttribute(){return !!this.src;},
  load(){position(0);}
};
function connect(choose) {
  let syncing=false;
  async function poll(){
    if (syncing || document.hidden || performance.now()<ignoreUntil) return;
    const live=JSON.parse(native.state());
    if (!live.id) {
      if (!audio.paused) {
        position(0);
        audio.paused=true;
        audio.ontimeupdate();
        audio.onpause();
      }
      serial=0;
      return;
    }
    const playing=live.playing || live.waiting;
    const changed=live.serial!==serial;
    if (changed && (live.id!==selected || (serial && playing))) {
      syncing=true;
      try {
        const saved=(await call('boot')).prefs.player;
        if (performance.now()<ignoreUntil || JSON.parse(native.state()).serial!==live.serial ||
            !choose(live.id,live.ms/1000,saved?.queue)) return;
      } finally { syncing=false; }
    }
    if (live.id!==selected) return;
    const jump=Math.abs(audio.currentTime-live.ms/1000)>1;
    serial=live.serial;
    position(live.ms/1000,live.playing);
    if (!changed && jump) audio.onseeked();
    if (live.error && live.error!==lastError) audio.onerror();
    lastError=live.error;
    if (audio.paused===playing || changed) {
      audio.paused=!playing;
      if (playing) audio.onplay();
      else audio.onpause();
    }
    if (playing || changed || jump) audio.ontimeupdate();
  }
  document.addEventListener('visibilitychange',poll);
  setInterval(poll,150);
  poll();
}
function setup(){
  document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'mobile.css'}));
  const nav=document.querySelector('nav');
  const player=document.createElement('button');
  player.dataset.tab='player';
  player.textContent='Player';
  nav.prepend(player);
  nav.lastElementChild.textContent='Club';
  const folders=document.createElement('button');
  folders.id='folders';
  folders.textContent='Add folder';
  $('rescan').before(folders);
  $('add').textContent='+ Files';
  $('find').placeholder='Search music';
  $('artist').textContent='Tiny Dancer';
  $('empty').querySelector('p').textContent='Choose songs or a folder on this phone. Your music stays on your device.';
  const mini=document.createElement('div');
  mini.id='dock';
  mini.innerHTML='<button id="return"><img alt=""><span><b></b><small></small></span></button><button id="quickPlay"></button>';
  nav.before(mini);
  $('return').onclick=()=>player.click();
  $('quickPlay').onclick=()=>$('play').click();
  const intro=document.createElement('div');
  intro.id='intro';
  intro.innerHTML='<button id="begin">Choose music</button><button id="demo">Silent demo</button>';
  document.querySelector('.performance').append(intro);
  $('begin').onclick=()=>$('add').click();
  $('demo').onclick=()=>$('try').click();
  window.tinyBack=()=>{
    const dialog=document.querySelector('dialog[open]');
    if (dialog) dialog.close('cancel');
    else if (document.body.dataset.panel!=='player') player.click();
    else return false;
    return true;
  };
}
export const phone={
  audio,api,setup,connect,rate:48000,
  panel(tab){document.body.dataset.panel=tab;},
  select(id,resume){selected=id;position(resume||0);},
  update(t,playing,icon){
    document.body.classList.toggle('no-track',!t?.id);
    $('return').querySelector('b').textContent=t?.id?t.title:'Meet the band';
    $('return').querySelector('small').textContent=t?.artist||'Tiny Dancer';
    const pic=$('return').querySelector('img');
    if (pic.src!==$('cover').src) pic.src=$('cover').src;
    icon($('quickPlay'),playing?'pause':'play');
    $('quickPlay').setAttribute('aria-label',playing?'Pause':'Play');
    $('demo').textContent=playing?'Pause demo':'Silent demo';
  },
  spectrum(bins){
    const raw=native.bins();
    if (!raw) {bins.fill(0);return;}
    const [hz,data]=raw.split(':');
    this.rate=Number(hz);
    const frame=atob(data);
    for(let i=0;i<bins.length;i++) bins[i]=frame.charCodeAt(i);
  }
};
